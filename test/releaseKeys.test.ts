// Signed releases (server/app/releaseKeys.ts, server/app/update.ts, install.sh): only an archive signed
// with a release key is installed; a local one without a signature needs --unsigned.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { RELEASE_KEYS, checkSignature, keyId, signatureValid } from '../server/app/releaseKeys.ts'
import { checkedLocal } from '../server/app/update.ts'

const ROOT = join(import.meta.dirname, '..')
const pair = () => generateKeyPairSync('ed25519')
const ours = pair()
const theirs = pair()
const KEYS = [keyId(ours.publicKey)]
const signed = (data: Buffer, key = ours.privateKey) => sign(null, data, key).toString('base64')

const work = mkdtempSync(join(tmpdir(), 'reef-sign-'))
after(() => rmSync(work, { recursive: true, force: true }))

describe('signatureValid', () => {
  const archive = Buffer.from('a release')

  it('takes a signature made with a release key', () => {
    assert.equal(signatureValid(archive, signed(archive) + '\n', KEYS), true)
  })

  it('refuses another key, a changed archive and anything that is not a signature', () => {
    assert.equal(signatureValid(archive, signed(archive, theirs.privateKey), KEYS), false)
    assert.equal(signatureValid(Buffer.from('a release!'), signed(archive), KEYS), false)
    assert.equal(signatureValid(archive, 'not base64 at all', KEYS), false)
    assert.equal(signatureValid(archive, signed(archive), ['bm90IGEga2V5']), false)
  })

  it('takes any key of the list, for a new key next to an old one', () => {
    const both = [keyId(theirs.publicKey), ...KEYS]
    assert.equal(signatureValid(archive, signed(archive), both), true)
  })

  it('installs nothing when the app has no key at all', () => {
    assert.throws(() => checkSignature(archive, signed(archive), []), /no release key/)
  })
})

describe('checkedLocal', () => {
  const file = (name: string, data: string) => {
    const path = join(work, name)
    writeFileSync(path, data)
    return path
  }

  it('refuses an archive with no signature next to it, unless --unsigned', () => {
    const path = file('own.tgz', 'my build')
    assert.throws(() => checkedLocal(path, false, KEYS), /--unsigned/)
    assert.equal(checkedLocal(path, true, KEYS).toString(), 'my build')
  })

  it('takes a signed archive and refuses a badly signed one, --unsigned or not', () => {
    const path = file('rel.tgz', 'release')
    writeFileSync(`${path}.sig`, signed(Buffer.from('release')))
    assert.equal(checkedLocal(path, false, KEYS).toString(), 'release')
    writeFileSync(`${path}.sig`, signed(Buffer.from('release'), theirs.privateKey))
    assert.throws(() => checkedLocal(path, true, KEYS), /not signed with Reef/)
  })
})

describe('install.sh', () => {
  const script = readFileSync(join(ROOT, 'install.sh'), 'utf8')

  it('holds the same release keys as the app', () => {
    const list = /^RELEASE_KEYS="([^"]*)"$/m.exec(script)
    assert.ok(list, 'RELEASE_KEYS line in install.sh')
    assert.deepEqual(list[1].split(' ').filter(Boolean), RELEASE_KEYS)
  })

  // The real script, with a test key in place of Reef's.
  const testScript = join(work, 'install.sh')
  writeFileSync(testScript, script.replace(/^RELEASE_KEYS="[^"]*"$/m, `RELEASE_KEYS="${KEYS[0]}"`))
  const release = join(work, 'release')
  mkdirSync(join(release, 'git-desk'), { recursive: true })
  writeFileSync(join(release, 'git-desk', 'git-desk.mjs'), '')
  writeFileSync(join(release, 'git-desk', 'VERSION'), '9.9.9\n')
  const tgz = join(work, 'git-desk.tgz')
  execFileSync('tar', ['-czf', tgz, '-C', release, 'git-desk'])

  const install = (...args: string[]) => {
    const home = mkdtempSync(join(work, 'home-'))
    const r = spawnSync('sh', [testScript, tgz, ...args], {
      env: { ...process.env, GIT_DESK_HOME: home, GIT_DESK_BIN: join(home, 'bin') },
      encoding: 'utf8',
    })
    return { ...r, installed: existsSync(join(home, 'app', 'VERSION')) }
  }

  it('refuses an archive with no signature, and takes it with --unsigned', () => {
    rmSync(`${tgz}.sig`, { force: true })
    const refused = install()
    assert.equal(refused.installed, false)
    assert.match(refused.stderr, /--unsigned/)
    assert.equal(install('--unsigned').installed, true)
  })

  it('installs a signed archive and refuses one signed with another key', () => {
    writeFileSync(`${tgz}.sig`, signed(readFileSync(tgz)) + '\n')
    assert.equal(install().installed, true)
    writeFileSync(`${tgz}.sig`, signed(readFileSync(tgz), theirs.privateKey))
    const refused = install()
    assert.equal(refused.installed, false)
    assert.match(refused.stderr, /not signed with Reef/)
  })
})
