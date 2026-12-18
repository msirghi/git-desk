import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'

const home = mkdtempSync(join(tmpdir(), 'reef-jira-'))
process.env.GIT_DESK_HOME = home
const { SCOPES, jiraMe, jiraSettings, saveJiraSettings } = await import('../server/jira/index.ts')
const { secretPlace, secretStore } = await import('../server/storage/secrets.ts')
after(() => rmSync(home, { recursive: true, force: true }))

const SITE = 'https://example.atlassian.net'
const stored = () => JSON.parse(readFileSync(join(home, 'jira.json'), 'utf8')) as Record<string, unknown>

it('reports the underlying TLS error when a Jira connection fails before receiving HTTP', async (t) => {
  await saveJiraSettings({ site: SITE, email: 'test@example.invalid', token: 'fake-token' })
  const cause = Object.assign(new Error('self-signed certificate in certificate chain'), {
    code: 'SELF_SIGNED_CERT_IN_CHAIN',
  })
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('fetch failed', { cause })
  })
  await assert.rejects(jiraMe(), /SELF_SIGNED_CERT_IN_CHAIN/)
})

describe('the token goes to the Jira site and nowhere else', () => {
  it('does not follow a redirect with it', async () => {
    let elsewhere = 0
    const other = createServer((_req, res) => {
      elsewhere++
      res.end('{}')
    })
    await new Promise<void>((done) => other.listen(0, '127.0.0.1', done))
    const jira = createServer((_req, res) => {
      res.writeHead(302, { location: `http://127.0.0.1:${(other.address() as AddressInfo).port}/steal` })
      res.end()
    })
    await new Promise<void>((done) => jira.listen(0, '127.0.0.1', done))
    const site = `http://127.0.0.1:${(jira.address() as AddressInfo).port}`
    process.env.GIT_DESK_JIRA_TEST_SITE = site
    try {
      await saveJiraSettings({ site, email: 'test@example.invalid', token: 'fake-token' })
      await assert.rejects(jiraMe(), /redirect \(302\)/)
      assert.equal(elsewhere, 0, 'the other address was never asked')
    } finally {
      delete process.env.GIT_DESK_JIRA_TEST_SITE
      jira.close()
      other.close()
    }
  })

  it('uses Atlassian API address for a token with scopes, and remembers it', async (t) => {
    await saveJiraSettings({ site: SITE, email: 'test@example.invalid', token: 'scoped-token' })
    const asked: { url: string; auth: boolean }[] = []
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      const auth = !!(init.headers as Record<string, string> | undefined)?.authorization
      asked.push({ url, auth })
      if (url === `${SITE}/_edge/tenant_info`) return Response.json({ cloudId: '0123abcd-4567-89ef-0123-456789abcdef' })
      if (url.startsWith(SITE)) return new Response('', { status: 401 })
      return Response.json({ displayName: 'Ada' })
    })
    assert.deepEqual(await jiraMe(), { name: 'Ada' })
    assert.equal(jiraSettings().scoped, true)
    assert.deepEqual(asked, [
      { url: `${SITE}/rest/api/3/myself`, auth: true },
      { url: `${SITE}/_edge/tenant_info`, auth: false },
      { url: 'https://api.atlassian.com/ex/jira/0123abcd-4567-89ef-0123-456789abcdef/rest/api/3/myself', auth: true },
    ])
    asked.length = 0
    await jiraMe()
    assert.deepEqual(
      asked.map((a) => a.url),
      ['https://api.atlassian.com/ex/jira/0123abcd-4567-89ef-0123-456789abcdef/rest/api/3/myself'],
    )
  })

  it('takes no cloud id that is not one, so the token cannot be sent to another path', async (t) => {
    await saveJiraSettings({ site: SITE, email: 'test@example.invalid', token: 'fake-token' })
    t.mock.method(globalThis, 'fetch', async (url: string) =>
      url.endsWith('/_edge/tenant_info') ? Response.json({ cloudId: '../../evil' }) : new Response('', { status: 401 }),
    )
    await assert.rejects(jiraMe(), /refused the email or API token/)
    assert.equal(jiraSettings().scoped, false)
  })

  it('the settings page asks for the scopes Reef needs', () => {
    const page = readFileSync(join(import.meta.dirname, '../src/features/settings/components/Jira/Jira.tsx'), 'utf8')
    for (const scope of SCOPES) assert.ok(page.includes(`<code>${scope}</code>`), scope)
  })
})

describe('where the token is kept', () => {
  it('a separate GIT_DESK_HOME keeps its own token in its folder, never in your keychain', () => {
    assert.equal(secretPlace({}, 'darwin', '/tmp/other-home'), 'file')
    assert.equal(secretPlace({ GIT_DESK_SECRETS: 'keychain' }, 'darwin', '/tmp/other-home'), 'keychain')
    assert.equal(secretPlace({}, 'win32'), 'file')
  })

  it('writes the token to the keychain through its input, never on a command line', async () => {
    const runs: { cmd: string; args: string[]; input?: string }[] = []
    const store = secretStore('keychain', async (cmd, args, input) => {
      runs.push({ cmd, args, input })
      return { code: 0, stdout: 'tok_EN-1=\n' }
    })!
    assert.equal(await store.set('jira', 'tok_EN-1='), true)
    assert.ok(!runs[0].args.join(' ').includes('tok_EN-1='), 'not in the arguments')
    assert.match(runs[0].input ?? '', /-w "tok_EN-1="/)
    assert.equal(await store.get('jira'), 'tok_EN-1=')
    assert.equal(await store.set('jira', 'a" -w "b'), false, 'what could break the line stays in the file')
  })

  it('moves a token from the file into the keychain, and deletes it there on disconnect', async () => {
    // a stand-in for macOS's `security`, keeping the item in a file
    const bin = join(home, 'bin')
    const item = join(home, 'item')
    mkdirSync(bin, { recursive: true })
    writeFileSync(
      join(bin, 'security'),
      `#!/bin/sh
case "$1" in
  -i) sed -n 's/.*-w "\\(.*\\)"$/\\1/p' > "${item}" ;;
  find-generic-password) [ -f "${item}" ] && cat "${item}" || exit 44 ;;
  delete-generic-password) rm -f "${item}" ;;
esac
`,
    )
    chmodSync(join(bin, 'security'), 0o755)
    const path = process.env.PATH
    process.env.PATH = `${bin}:${path}`
    try {
      process.env.GIT_DESK_SECRETS = 'file'
      await saveJiraSettings({ site: SITE, email: 'test@example.invalid', token: 'old-token' })
      assert.equal(stored().token, 'old-token')

      process.env.GIT_DESK_SECRETS = 'keychain'
      let sent = ''
      const fetchMock = async (_url: string, init: RequestInit) => {
        sent = (init.headers as Record<string, string>).authorization
        return Response.json({ displayName: 'Ada' })
      }
      const original = globalThis.fetch
      globalThis.fetch = fetchMock as typeof fetch
      try {
        await jiraMe()
      } finally {
        globalThis.fetch = original
      }
      assert.equal(sent, `Basic ${Buffer.from('test@example.invalid:old-token').toString('base64')}`)
      assert.equal(stored().token, '', 'no longer in the file')
      assert.equal(stored().tokenIn, 'keychain')
      assert.equal(readFileSync(item, 'utf8').trim(), 'old-token')
      assert.equal(jiraSettings().tokenIn, 'keychain')

      await saveJiraSettings({ clear: true })
      assert.equal(existsSync(item), false, 'deleted from the keychain')
      assert.equal(jiraSettings().hasToken, false)
    } finally {
      process.env.PATH = path
      delete process.env.GIT_DESK_SECRETS
    }
  })
})
