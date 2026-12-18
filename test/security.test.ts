// The rules from docs/SECURITY_REVIEW.md that live in code: one-time sign-in links, the port
// check, requests from other pages, updates that never go back, and what Copilot may run.
import assert from 'node:assert/strict'
import type { IncomingMessage } from 'node:http'
import { describe, it } from 'node:test'
import { LINK_MS, loginChecker, loginQuery, proofOf } from '../server/http/login.ts'
import { fromThisApp } from '../server/http/server.ts'
import { checkNewer } from '../server/app/update.ts'
import { NPX_ENV, browserMcp, permissions } from '../server/copilot/copilot.ts'

const TOKEN = 'a'.repeat(48)

describe('sign-in links', () => {
  it('work once', () => {
    const check = loginChecker(TOKEN)
    const q = new URLSearchParams(loginQuery(TOKEN))
    assert.equal(check(q), true)
    assert.equal(check(q), false)
  })

  it('never carry the token', () => {
    assert.ok(!loginQuery(TOKEN).includes(TOKEN))
  })

  it('expire', () => {
    const now = Date.now()
    const q = new URLSearchParams(loginQuery(TOKEN, now - LINK_MS - 1))
    assert.equal(loginChecker(TOKEN)(q, now), false)
  })

  it('are refused when made with another token or changed', () => {
    const q = new URLSearchParams(loginQuery('b'.repeat(48)))
    assert.equal(loginChecker(TOKEN)(q), false)
    const mine = new URLSearchParams(loginQuery(TOKEN))
    mine.set('t', String(Number(mine.get('t')) + 1))
    assert.equal(loginChecker(TOKEN)(mine), false)
  })

  it('cannot be made from the port proof', () => {
    const q = new URLSearchParams(loginQuery(TOKEN))
    const forged = new URLSearchParams({
      t: q.get('t')!,
      n: q.get('n')!,
      s: proofOf(TOKEN, `${q.get('t')}:${q.get('n')}`),
    })
    assert.equal(loginChecker(TOKEN)(forged), false)
  })
})

describe('requests from other pages', () => {
  const req = (site?: string) => ({ headers: site ? { 'sec-fetch-site': site } : {} }) as IncomingMessage
  it('are refused, also from another port on localhost', () => {
    assert.equal(fromThisApp(req('same-site')), false)
    assert.equal(fromThisApp(req('cross-site')), false)
  })
  it('from the page itself, or typed, pass', () => {
    assert.equal(fromThisApp(req('same-origin')), true)
    assert.equal(fromThisApp(req('none')), true)
    assert.equal(fromThisApp(req()), true)
  })
})

describe('updates', () => {
  it('only go forward', () => {
    assert.equal(checkNewer('v1.2.4', '1.2.3'), '1.2.4')
    assert.throws(() => checkNewer('v1.2.3', '1.2.3'), /up to date/)
    assert.throws(() => checkNewer('v1.1.9', '1.2.3'), /up to date/)
    assert.throws(() => checkNewer('latest', '1.2.3'), /not a release version/)
  })
})

describe('Copilot permissions', () => {
  it('edit runs no command', () => {
    assert.deepEqual(permissions('edit'), ['--allow-tool=write'])
  })
  it('safe refuses network tools, shells and npx', () => {
    const p = permissions('safe')
    for (const c of ['curl', 'ssh', 'gh', 'bash', 'sh', 'npx', 'rm', 'git push', 'security'])
      assert.ok(p.includes(`--deny-tool=shell(${c})`), c)
  })
  it('test may run npx (Playwright’s CLI) but writes nothing', () => {
    const p = permissions('test')
    assert.ok(!p.includes('--deny-tool=shell(npx)'))
    assert.ok(p.includes('--deny-tool=write'))
    assert.ok(p.includes('--deny-tool=shell(curl)'))
  })
  it('the browser server is fetched without install scripts', () => {
    const config = JSON.parse(browserMcp('profile')) as { mcpServers: { playwright: { env: unknown } } }
    assert.deepEqual(config.mcpServers.playwright.env, NPX_ENV)
  })
})
