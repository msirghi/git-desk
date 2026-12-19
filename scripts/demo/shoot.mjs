// Takes the README screenshots of a running demo (run.sh) in headless Chrome, dark, at 2x.
//   node scripts/demo/shoot.mjs <folder> [name ...]
// It signs in with a one-time link made from the demo's own token, as `reef` does. Chrome runs
// with a profile of its own in a temporary folder and is closed at the end.
import { spawn } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = new URL('../../docs/screenshots/', import.meta.url)
const [folder, ...only] = process.argv.slice(2)
if (!folder) throw new Error('Pass the demo folder')
const token = readFileSync(join(resolve(folder), 'home/.reef/token'), 'utf8').trim()
const origin = 'http://localhost:4400'
const t = String(Date.now())
const n = randomBytes(16).toString('hex')
const s = createHmac('sha256', token).update(`login:${t}:${n}`).digest('hex')
const link = `${origin}/auth?${new URLSearchParams({ t, n, s })}`
const repoId = async (name) => {
  const r = await send('Runtime.evaluate', {
    expression: `fetch('/api/repos',{headers:{'x-reef':'1'}}).then(r=>r.json()).then(l=>(l.repos??l).find(r=>r.name==='${name}').id)`,
    awaitPromise: true,
    returnByValue: true,
  })
  return r.result.value
}

const TASK = 'Add tests for discountOf and findDiscount: no code, a percent off, the cap, an expired code'

/** Gives the stand-in Copilot its task, as a person would: type it, pick the mode, Start. */
const RUN_COPILOT = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  for (let i = 0; i < 50 && !document.querySelector('textarea'); i++) await sleep(100)
  const area = document.querySelector('textarea')
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, ${JSON.stringify(TASK)})
  area.dispatchEvent(new Event('input', { bubbles: true }))
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text))
  button('Edits + commands')?.click()
  await sleep(200)
  button('Start').click()
})()`

// the Copilot run first: the start page shows it too
const SHOTS = {
  copilot: async () => `#/repo/${await repoId('acme-web')}?tab=copilot`,
  home: async () => '#/',
  changes: async () => `#/repo/${await repoId('acme-web')}?tab=changes`,
  commits: async () => `#/repo/${await repoId('acme-web')}?tab=commits`,
  pulls: async () => '#/pulls',
}

const profile = mkdtempSync(join(tmpdir(), 'reef-shoot-'))
const chrome = spawn(
  CHROME,
  ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'],
  {
    stdio: ['ignore', 'ignore', 'pipe'],
  },
)
const wsUrl = await new Promise((ok, fail) => {
  let err = ''
  chrome.stderr.on('data', (d) => {
    err += d
    const m = /DevTools listening on (ws:\/\/\S+)/.exec(err)
    if (m) ok(m[1])
  })
  chrome.on('exit', () => fail(new Error(err)))
})
const browser = new WebSocket(wsUrl)
await new Promise((ok) => browser.addEventListener('open', ok))
let id = 0
const waiting = new Map()
let session
browser.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data)
  const w = waiting.get(msg.id)
  if (!w) return
  waiting.delete(msg.id)
  if (msg.error) w.fail(new Error(JSON.stringify(msg.error)))
  else w.ok(msg.result)
})
const send = (method, params = {}, toBrowser = false) =>
  new Promise((ok, fail) => {
    const n = ++id
    waiting.set(n, { ok, fail })
    browser.send(JSON.stringify({ id: n, method, params, ...(toBrowser ? {} : { sessionId: session }) }))
  })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, true)
  ;({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true }, true))
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
  await send('Page.navigate', { url: link })
  await sleep(2500)
  for (const [name, where] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue
    await send('Page.navigate', { url: `${origin}/${await where()}` })
    await sleep(3500)
    if (name === 'copilot') {
      await send('Runtime.evaluate', { expression: RUN_COPILOT, awaitPromise: true })
      await sleep(12000) // the run, then Reef noticing the file it wrote
    }
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(new URL(`${name}.png`, OUT), Buffer.from(data, 'base64'))
    console.log(`docs/screenshots/${name}.png`)
  }
} finally {
  chrome.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
}
process.exit(0)
