// Reef installed with npm (server/app/npm.ts): what `npm view` prints is read as a version.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseNpmVersion } from '../server/app/npm.ts'

describe('parseNpmVersion', () => {
  it('reads the version npm prints', () => {
    assert.equal(parseNpmVersion('"1.2.3"\n'), '1.2.3')
  })

  it('takes the last one when npm prints a list', () => {
    assert.equal(parseNpmVersion('["1.0.0","1.1.0"]'), '1.1.0')
  })

  it('refuses anything that is not a release version', () => {
    assert.equal(parseNpmVersion(''), null)
    assert.equal(parseNpmVersion('"1.2.3-beta.1"'), null)
    assert.equal(parseNpmVersion('{"error":{"code":"E404"}}'), null)
    assert.equal(parseNpmVersion('not json'), null)
  })
})
