/**
 * TEST ONLY. A small local stand-in for a Supabase project, so the real migrations, the real RLS
 * policies and the real supabase-js client can be tested without an account or the internet.
 *
 * The database is real PostgreSQL (PGlite). The HTTP part copies only the few Auth and Data API
 * calls this app makes. It is NOT secure and NOT Supabase: never use it for real data.
 *
 *   npm run test:supabase-server     -> http://127.0.0.1:54321, data in memory, e-mails printed to the console
 */
import { createHmac, randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const MIGRATIONS = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url))

/** What a new Supabase project already has: roles, the auth schema, and broad default grants our migrations must remove. */
const BOOTSTRAP = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text,
  raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

export async function createDb() {
  const db = new PGlite()
  await db.exec(BOOTSTRAP)
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(MIGRATIONS + f, 'utf8'))
    } catch (e) {
      throw new Error(`${f}: ${e.message}`, { cause: e })
    }
  }
  return db
}

/** Runs queries as a signed-in user (or as anon when uid is null), with RLS in force. Rolls back on error. */
export function as(db, uid, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    return fn(tx)
  })
}

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error(`bad name ${s}`), { code: '42601' })
  return `"${s}"`
}

function where(params, values) {
  const out = []
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
    const [, op, raw] = /^(eq|neq|gte|gt|lte|lt|is|in)\.(.*)$/s.exec(v) ?? []
    if (!op) throw Object.assign(new Error(`unsupported filter ${k}=${v}`), { code: 'TEST' })
    if (op === 'is') out.push(`${ident(k)} is ${raw === 'null' ? 'null' : 'not null'}`)
    else if (op === 'in') {
      const list = raw.slice(1, -1).split(',').filter(Boolean).map((x) => x.replace(/^"|"$/g, ''))
      values.push(list)
      out.push(`${ident(k)}::text = any($${values.length}::text[])`)
    } else {
      values.push(raw)
      out.push(`${ident(k)} ${{ eq: '=', neq: '<>', gte: '>=', gt: '>', lte: '<=', lt: '<' }[op]} $${values.length}`)
    }
  }
  return out.length ? ` where ${out.join(' and ')}` : ''
}

const cols = (s) => (!s || s === '*' ? '*' : s.split(',').map((c) => ident(c.trim())).join(', '))

export async function startServer({ port = 54321, confirmEmail = false, log = console.log } = {}) {
  const db = await createDb()
  const secret = randomBytes(32)
  const refresh = new Map()
  const mails = []
  let offline = false

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const sign = (body) => createHmac('sha256', secret).update(body).digest('base64url')
  const makeJwt = (user) => {
    const now = Math.floor(Date.now() / 1000)
    const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600, session_id: randomUUID() })}`
    return `${body}.${sign(body)}`
  }
  const verify = (token) => {
    const [h, p, s] = (token ?? '').split('.')
    if (!s || sign(`${h}.${p}`) !== s) return null
    const c = JSON.parse(Buffer.from(p, 'base64url').toString())
    return c.exp * 1000 > Date.now() ? c : null
  }
  const hash = (pw, salt = randomBytes(8).toString('hex')) => `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`
  const checkPw = (pw, stored) => hash(pw, stored.split(':')[0]) === stored
  const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.raw_user_meta_data, app_metadata: {}, identities: [{ id: u.id }], created_at: u.created_at })
  const session = (u) => {
    const r = randomUUID()
    refresh.set(r, u.id)
    return { access_token: makeJwt(u), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: r, user: userJson(u) }
  }
  const one = async (sql, v) => (await db.query(sql, v)).rows[0]

  async function auth(path, q, body, claims, method, apikey) {
    const fail = (status, code, msg) => ({ status, body: { code: status, error_code: code, msg } })
    if (path === 'signup') {
      if ((body.password ?? '').length < 8) return fail(422, 'weak_password', 'Password should be at least 8 characters.')
      if (await one('select 1 from auth.users where email = $1', [body.email])) return fail(422, 'user_already_exists', 'User already registered')
      const u = await one('insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning *', [body.email, hash(body.password), body.data ?? {}])
      return { status: 200, body: confirmEmail ? userJson(u) : session(u) }
    }
    if (path === 'token' && q.get('grant_type') === 'password') {
      const u = await one('select * from auth.users where email = $1', [body.email])
      if (!u || !checkPw(body.password, u.encrypted_password)) return fail(400, 'invalid_credentials', 'Invalid login credentials')
      return { status: 200, body: session(u) }
    }
    if (path === 'token') {
      const id = refresh.get(body.refresh_token)
      const u = id && (await one('select * from auth.users where id = $1', [id]))
      return u ? { status: 200, body: session(u) } : fail(400, 'refresh_token_not_found', 'Invalid Refresh Token')
    }
    if (path === 'recover') {
      const u = await one('select * from auth.users where email = $1', [body.email])
      if (u) {
        const s = session(u)
        const link = `${q.get('redirect_to')}#access_token=${s.access_token}&expires_at=${s.expires_at}&expires_in=3600&refresh_token=${s.refresh_token}&token_type=bearer&type=recovery`
        mails.push({ to: body.email, link })
        log(`[test e-mail, not sent] password reset for ${body.email}: ${link}`)
      }
      return { status: 200, body: {} }
    }
    if (path.startsWith('admin/users/') && method === 'DELETE') {
      if (apikey !== 'sb_secret_test') return fail(401, 'no_authorization', 'secret key required')
      await db.query('delete from auth.users where id = $1', [path.split('/')[2]])
      return { status: 200, body: {} }
    }
    const u = claims && (await one('select * from auth.users where id = $1', [claims.sub]))
    if (!u) return fail(403, 'bad_jwt', 'invalid JWT')
    if (path === 'user' && method === 'PUT') {
      if (body.password) {
        if (body.password.length < 8) return fail(422, 'weak_password', 'Password should be at least 8 characters.')
        await db.query('update auth.users set encrypted_password = $1 where id = $2', [hash(body.password), u.id])
      }
      return { status: 200, body: userJson(u) }
    }
    if (path === 'user') return { status: 200, body: userJson(u) }
    if (path === 'logout') return { status: 204, body: null }
    return fail(404, 'not_found', path)
  }

  async function rest(path, q, body, claims, method, headers) {
    return as(db, claims?.sub ?? null, async (tx) => {
      if (path.startsWith('rpc/')) {
        const args = Object.entries(body ?? {})
        const v = args.map(([, x]) => (x !== null && typeof x === 'object' ? JSON.stringify(x) : x))
        const fn = path.slice(4)
        const set = fn === 'my_connections'
        const r = await tx.query(`select ${set ? '*' : 'r'} from public.${ident(fn)}(${args.map(([k], i) => `${ident(k)} => $${i + 1}`).join(', ')}) as r`, v)
        return { status: 200, body: set ? r.rows : (r.rows[0]?.r ?? null) }
      }
      const table = `public.${ident(path)}`
      const prefer = headers.prefer ?? ''
      const values = []
      if (method === 'GET' || method === 'HEAD') {
        let sql = `select ${cols(q.get('select'))} from ${table}${where(q, values)}`
        if (q.get('order')) sql += ` order by ${q.get('order').split(',').map((o) => `${ident(o.split('.')[0])} ${o.includes('.desc') ? 'desc' : 'asc'}`).join(', ')}`
        if (q.get('limit')) sql += ` limit ${Number(q.get('limit'))}`
        const rows = (await tx.query(sql, values)).rows
        if ((headers.accept ?? '').includes('vnd.pgrst.object')) {
          return rows.length === 1 ? { status: 200, body: rows[0] } : { status: 406, body: { code: 'PGRST116', message: 'not exactly one row', details: `The result contains ${rows.length} rows` } }
        }
        return { status: 200, body: rows }
      }
      const back = prefer.includes('return=representation') ? ` returning ${cols(q.get('select'))}` : ''
      let r
      if (method === 'POST') {
        const list = Array.isArray(body) ? body : [body]
        const keys = [...new Set(list.flatMap((x) => Object.keys(x)))]
        const names = keys.map(ident).join(', ')
        let conflict = ''
        if (prefer.includes('resolution=')) {
          const target = (q.get('on_conflict') ?? 'id').split(',').map(ident).join(', ')
          const keysToSet = keys.filter((k) => !(q.get('on_conflict') ?? 'id').split(',').includes(k))
          conflict = prefer.includes('ignore-duplicates') ? ` on conflict (${target}) do nothing` : ` on conflict (${target}) do update set ${keysToSet.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', ')}`
        }
        r = await tx.query(`insert into ${table} (${names}) select ${names} from jsonb_populate_recordset(null::${table}, $1::jsonb)${conflict}${back}`, [JSON.stringify(list)])
      } else if (method === 'PATCH') {
        const keys = Object.keys(body)
        values.push(JSON.stringify(body))
        const set = keys.map((k) => `${ident(k)} = (select ${ident(k)} from jsonb_populate_record(null::${table}, $1::jsonb))`).join(', ')
        r = await tx.query(`update ${table} set ${set}${where(q, values)}${back}`, values)
      } else r = await tx.query(`delete from ${table}${where(q, values)}${back}`, values)
      if (!back) return { status: method === 'POST' ? 201 : 204, body: null }
      const single = (headers.accept ?? '').includes('vnd.pgrst.object')
      return { status: method === 'POST' ? 201 : 200, body: single ? r.rows[0] : r.rows }
    })
  }

  const server = createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-client-info, x-supabase-api-version, accept-profile, content-profile, x-retry-count', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS' }
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()
    if (offline) return req.socket.destroy()
    const url = new URL(req.url, 'http://x')
    const chunks = []
    for await (const c of req) chunks.push(c)
    let out
    try {
      const raw = Buffer.concat(chunks).toString()
      const body = raw ? JSON.parse(raw) : null
      const claims = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''))
      if (url.pathname.startsWith('/auth/v1/')) out = await auth(url.pathname.slice(9), url.searchParams, body, claims, req.method, req.headers.apikey)
      else if (url.pathname.startsWith('/rest/v1/')) out = await rest(url.pathname.slice(9), url.searchParams, body, claims, req.method, req.headers)
      else out = { status: 404, body: { message: 'not found' } }
    } catch (e) {
      out = { status: e.code === '42501' ? 403 : 400, body: { code: e.code ?? 'TEST', message: e.message, details: null, hint: null } }
    }
    res.writeHead(out.status, { ...cors, 'content-type': 'application/json' })
    res.end(out.body === null && out.status === 204 ? undefined : JSON.stringify(out.body))
  })
  await new Promise((ok, bad) => server.once('error', bad).listen(port, '127.0.0.1', ok))
  return {
    db,
    mails,
    url: `http://127.0.0.1:${server.address().port}`,
    setOffline: (v) => (offline = v),
    close: async () => {
      server.closeAllConnections()
      await new Promise((ok) => server.close(ok))
      await db.close()
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await startServer({ port: Number(process.env.PORT ?? 54321), confirmEmail: process.env.CONFIRM_EMAIL === '1' })
  console.log(`TEST Supabase stand-in on ${s.url} (in memory, not secure, test data only)`)
}
