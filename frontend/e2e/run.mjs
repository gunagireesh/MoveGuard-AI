/**
 * Browser checks of the built app: `npm run test:browser`
 * Uses a local stand-in for Supabase (memory only), a fake camera and fake /api answers.
 * Screenshots go to e2e/shots/ (git-ignored).
 */
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { startServer } from '../test-server/supabaseTestServer.mjs'
import { launch } from './browser.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url))
const only = process.argv[2]
const results = []

async function serve(outDir, env) {
  Object.assign(process.env, env)
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } })
  const s = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1' } })
  return { url: `http://127.0.0.1:${s.httpServer.address().port}`, close: () => new Promise((r) => { s.httpServer.closeAllConnections?.(); s.httpServer.close(r) }) }
}
export const ok = (v, what) => {
  if (!v) throw new Error(`Not true: ${what}`)
}
const api = (path) => (path === '/api/status' ? { body: { status: 'ok', ai: { available: false, provider: null }, sms: { available: false, test_mode: false }, voice: { available: false } } } : null)

const sb = await startServer({ port: 0, log: () => {} })
const withAccounts = await serve('node_modules/.e2e/accounts', { VITE_SUPABASE_URL: sb.url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' })
const onDevice = await serve('node_modules/.e2e/device', { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' })
const chrome = await launch()

const ctx = { sb, ok, SHOTS, accounts: withAccounts.url, device: onDevice.url, person: (base, o = {}) => chrome.person(base, { api, ...o }) }
const { tests } = await import('./tests.mjs')
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue
  const people = []
  const t0 = Date.now()
  try {
    await fn({ ...ctx, person: async (b, o) => { const p = await ctx.person(b, o); people.push(p); return p } })
    const bad = people.flatMap((p) => p.problems)
    if (bad.length) throw new Error(`Browser errors: ${[...new Set(bad)].join('\n').slice(0, 1500)}`)
    results.push(true)
    console.log(`ok    ${name} (${Date.now() - t0} ms)`)
  } catch (e) {
    results.push(false)
    console.log(`FAIL  ${name}\n      ${e.message}`)
    if (people[0]) await people[people.length - 1].shot(`${SHOTS}fail-${name.replace(/\W+/g, '-')}.png`).catch(() => {})
  }
  for (const p of people) await p.close().catch(() => {})
}
await chrome.close()
await withAccounts.close()
await onDevice.close()
await sb.close()
console.log(`${results.filter(Boolean).length} of ${results.length} browser checks passed`)
process.exit(results.every(Boolean) ? 0 : 1)
