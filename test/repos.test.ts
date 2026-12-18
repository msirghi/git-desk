// Reading origin's address (server/repos/scan.ts).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseRemote } from '../server/repos/index.ts'

describe('parseRemote', () => {
  const cases: [string, { host: string; slug: string } | null][] = [
    ['git@github.com:Acme/API.git', { host: 'github.com', slug: 'acme/api' }],
    ['git@github.com:acme/api', { host: 'github.com', slug: 'acme/api' }],
    ['https://github.com/acme/api.git', { host: 'github.com', slug: 'acme/api' }],
    ['https://github.com/acme/api/', { host: 'github.com', slug: 'acme/api' }],
    ['https://user@ghe.corp.com:8443/acme/api.git', { host: 'ghe.corp.com', slug: 'acme/api' }],
    ['ssh://git@github.com/acme/api.git', { host: 'github.com', slug: 'acme/api' }],
    ['ssh://git@bitbucket.corp:7999/team/repo.git', { host: 'bitbucket.corp', slug: 'team/repo' }],
    ['git://example.org/acme/api.git', { host: 'example.org', slug: 'acme/api' }],
    ['/Users/me/repos/api', null],
    ['https://github.com/acme', null],
    ['', null],
  ]
  for (const [url, expected] of cases)
    it(`reads ${url || '(empty)'}`, () => {
      assert.deepEqual(parseRemote(url), expected)
    })
})
