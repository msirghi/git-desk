import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, it } from 'node:test'

const home = mkdtempSync(join(tmpdir(), 'reef-jira-'))
process.env.GIT_DESK_HOME = home
const { jiraMe, saveJiraSettings } = await import('../server/jira.ts')
after(() => rmSync(home, { recursive: true, force: true }))

it('reports the underlying TLS error when a Jira connection fails before receiving HTTP', async (t) => {
  saveJiraSettings({ site: 'https://example.atlassian.net', email: 'test@example.invalid', token: 'fake-token' })
  const cause = Object.assign(new Error('self-signed certificate in certificate chain'), {
    code: 'SELF_SIGNED_CERT_IN_CHAIN',
  })
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('fetch failed', { cause })
  })
  await assert.rejects(jiraMe(), /SELF_SIGNED_CERT_IN_CHAIN/)
})
