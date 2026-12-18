import assert from 'node:assert/strict'
import { it } from 'node:test'
import { trustSystemCertificates } from '../server/platform/systemCa.ts'

/** A stand-in for node:tls that records what becomes the default list. */
function fakeTls(lists: Record<string, string[]>) {
  const set: string[][] = []
  return {
    set,
    tls: {
      getCACertificates: (type: string) => lists[type] ?? [],
      setDefaultCACertificates: (certs: string[]) => void set.push(certs),
    } as unknown as Parameters<typeof trustSystemCertificates>[0],
  }
}

it("adds the system's certificates to Node's own, once each", () => {
  const f = fakeTls({ default: ['node-a', 'shared'], system: ['company-root', 'shared'] })
  assert.equal(trustSystemCertificates(f.tls), true)
  assert.deepEqual(f.set, [['node-a', 'shared', 'company-root']])
})

it('leaves the list alone when the system has none', () => {
  const f = fakeTls({ default: ['node-a'], system: [] })
  assert.equal(trustSystemCertificates(f.tls), false)
  assert.deepEqual(f.set, [])
})

it('does nothing on a Node without the API', () => {
  assert.equal(trustSystemCertificates({} as Parameters<typeof trustSystemCertificates>[0]), false)
})
