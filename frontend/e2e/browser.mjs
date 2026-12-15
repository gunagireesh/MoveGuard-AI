/**
 * Drives the installed Chrome over its DevTools protocol, without extra packages.
 * TEST ONLY. All /api calls are answered here: no AI, voice or SMS service is ever reached.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export async function launch() {
  if (!CHROME) throw new Error('Chrome not found. Set CHROME_PATH.')
  const dir = mkdtempSync(join(tmpdir(), 'moveguard-e2e-'))
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--use-fake-device-for-media-stream', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=MediaFoundationVideoCapture', '--use-fake-ui-for-media-stream', ...(process.env.CHROME_FLAGS ?? '--disable-gpu').split(' '), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const endpoint = await new Promise((ok, bad) => {
    let s = ''
    proc.stderr.on('data', (d) => {
      s += d
      const m = /ws:\/\/\S+/.exec(s)
      if (m) ok(m[0])
    })
    proc.once('exit', () => bad(new Error(`Chrome stopped: ${s}`)))
  })
  const ws = new WebSocket(endpoint)
  await new Promise((ok) => (ws.onopen = ok))
  let id = 0
  const waiting = new Map()
  const listeners = []
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id) {
      const w = waiting.get(m.id)
      waiting.delete(m.id)
      if (m.error) w?.bad(new Error(m.error.message))
      else w?.ok(m.result)
    } else listeners.forEach((l) => l(m))
  }
  const send = (method, params = {}, sessionId) => new Promise((ok, bad) => {
    waiting.set(++id, { ok, bad })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })
  return {
    /** A new, empty browser profile with one page. */
    async person(base, { width = 390, height = 844, api = () => null } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const s = (m, p) => send(m, p, sessionId)
      const problems = []
      const api_calls = []
      listeners.push((m) => {
        if (m.sessionId !== sessionId) return
        if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.value ?? a.description).join(' '))
        if (m.method === 'Page.javascriptDialogOpening') void s('Page.handleJavaScriptDialog', { accept: true, promptText: 'test note' })
        if (m.method === 'Fetch.requestPaused') {
          const { request, requestId } = m.params
          const path = new URL(request.url).pathname
          const body = request.postData ? JSON.parse(request.postData) : null
          api_calls.push({ path, body })
          const out = api(path, body) ?? { status: 503, body: {} }
          void s('Fetch.fulfillRequest', { requestId, responseCode: out.status ?? 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(out.body)).toString('base64') })
        }
      })
      await s('Page.enable')
      await s('Runtime.enable')
      await s('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] })
      const size = (w, h) => s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 800 })
      await size(width, height)
      const js = async (expression) => {
        const r = await s('Runtime.evaluate', { expression: `(async()=>{${HELPERS};return (${expression})})()`, awaitPromise: true, returnByValue: true, userGesture: true })
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return r.result.value
      }
      const until = async (expression, what, ms = 10000) => {
        const end = Date.now() + ms
        for (;;) {
          const v = await js(expression).catch(() => null)
          if (v) return v
          if (Date.now() > end) throw new Error(`Timed out: ${what}. Page shows: ${(await js('document.body.innerText').catch(() => '')).slice(0, 600)}`)
          await wait(60)
        }
      }
      const q = JSON.stringify
      return {
        problems, api_calls, js, size, until, wait,
        goto: async (path) => {
          await s('Page.navigate', { url: path.startsWith('http') ? path : base + path })
          await until(`document.readyState==='complete' && document.getElementById('root')?.children.length>0`, `open ${path}`)
        },
        /** Moves inside the app without reloading. */
        visit: (path) => js(`(history.pushState({},'',${q(path)}),dispatchEvent(new PopStateEvent('popstate')),true)`),
        see: (text, ms) => until(`document.body.innerText.toLowerCase().includes(${q(text.toLowerCase())})`, `see "${text}"`, ms),
        gone: (text, ms) => until(`!document.body.innerText.toLowerCase().includes(${q(text.toLowerCase())})`, `"${text}" to go away`, ms),
        click: (text, nth = 0) => until(`click(${q(text)},${nth})`, `click "${text}"`),
        fill: (label, value) => until(`fill(${q(label)},${q(value)})`, `fill "${label}"`),
        path: () => js('location.pathname'),
        offline: (on) => s('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
        /** Elements that stick out of the screen sideways. Empty = fine. */
        overflow: () => js(`(()=>{const w=document.documentElement.clientWidth;if(document.documentElement.scrollWidth<=w&&document.body.scrollWidth<=w)return [];return [...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>w+1}).slice(0,5).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right))})()`),
        /** Visible buttons and links without a name, and controls smaller than 24 px. */
        unnamed: () => js(`[...document.querySelectorAll('button,a,input,select,textarea')].filter(visible).filter(e=>!nameOf(e)).map(e=>e.outerHTML.slice(0,120))`),
        shot: async (file, full = false) => {
          mkdirSync(join(file, '..'), { recursive: true })
          const { data } = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full })
          writeFileSync(file, Buffer.from(data, 'base64'))
        },
        close: () => send('Target.disposeBrowserContext', { browserContextId }),
      }
    },
    async close() {
      const gone = new Promise((r) => proc.once('exit', r))
      await send('Browser.close').catch(() => {})
      await gone
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    },
  }
}

const HELPERS = `
const visible=e=>{if(e.checkVisibility&&!e.checkVisibility())return false;const d=e.closest('details:not([open])');if(d&&!d.querySelector('summary')?.contains(e))return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
const nameOf=e=>(e.getAttribute('aria-label')||(e.labels&&[...e.labels].map(l=>l.innerText).join(' '))||e.innerText||e.placeholder||'').trim();
const top=()=>document.querySelector('dialog[open]')||document.querySelector('.emergency')||document;
const click=(t,n)=>{const l=[...top().querySelectorAll('button,a,summary,label')].filter(visible).filter(e=>!e.disabled&&(e.innerText.trim()===t||e.getAttribute('aria-label')===t||e.innerText.trim().split('\\n')[0]===t));if(!l[n])return false;l[n].click();return true};
const fill=(t,v)=>{const e=[...top().querySelectorAll('input,textarea,select')].filter(visible).find(e=>nameOf(e).startsWith(t));if(!e)return false;const P=e.tagName==='SELECT'?HTMLSelectElement:e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(e,v);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));return true};
`
