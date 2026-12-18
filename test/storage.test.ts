import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, test } from 'node:test'

// Before anything reads HOME_DIR: everything this file writes stays in a temporary folder.
const home = mkdtempSync(join(tmpdir(), 'reef-storage-'))
process.env.GIT_DESK_HOME = home
const { readJson, writeJson, writeFileAtomic } = await import('../server/storage.ts')
const { findRepo, listRepos, repoId } = await import('../server/repos.ts')

after(() => rmSync(home, { recursive: true, force: true }))

describe('storage', () => {
  test('writeJson then readJson gives the data back, private, with no temporary file left', () => {
    const file = join(home, 'a.json')
    writeJson(file, { n: 1, list: ['x'] })
    assert.deepEqual(readJson(file, null), { n: 1, list: ['x'] })
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.deepEqual(
      readdirSync(home).filter((f) => f.endsWith('.tmp')),
      [],
    )
  })

  test('a write replaces the whole file', () => {
    const file = join(home, 'b.json')
    writeJson(file, { long: 'x'.repeat(1000) })
    writeJson(file, { short: 1 })
    assert.deepEqual(readJson(file, null), { short: 1 })
  })

  test('readJson falls back when the file is missing or broken', () => {
    assert.deepEqual(readJson(join(home, 'missing.json'), []), [])
    const broken = join(home, 'broken.json')
    writeFileSync(broken, '{"half":')
    assert.equal(readJson(broken, 'fallback'), 'fallback')
  })

  test('writeFileAtomic creates folders and keeps the mode it is given', () => {
    const file = join(home, 'deep', 'er', 'run.sh')
    writeFileAtomic(file, 'echo hi\n', 0o755)
    assert.equal(readFileSync(file, 'utf8'), 'echo hi\n')
    assert.equal(statSync(file).mode & 0o777, 0o755)
  })
})

describe('repository list cache', () => {
  const root = join(home, 'code')
  const repo = (name: string) => {
    const path = join(root, name)
    mkdirSync(join(path, '.git'), { recursive: true })
    return path
  }

  test('a new repository shows up on a fresh scan, and findRepo finds it right away', () => {
    repo('alpha')
    writeJson(join(home, 'config.json'), { roots: [root] })
    assert.deepEqual(
      listRepos().map((r) => r.name),
      ['alpha'],
    )

    const beta = repo('beta')
    assert.deepEqual(
      listRepos().map((r) => r.name),
      ['alpha'],
      'kept between scans',
    )
    assert.equal(findRepo(repoId(beta)).name, 'beta', 'an unknown id scans again')
    assert.deepEqual(
      listRepos().map((r) => r.name),
      ['alpha', 'beta'],
    )
  })

  test('a deleted repository is not returned', () => {
    const alpha = join(root, 'alpha')
    rmSync(alpha, { recursive: true })
    assert.throws(() => findRepo(repoId(alpha)), /Repository not found/)
  })

  test('changing the folders scans again', () => {
    const other = join(home, 'other')
    mkdirSync(join(other, 'gamma', '.git'), { recursive: true })
    writeJson(join(home, 'config.json'), { roots: [other] })
    assert.deepEqual(
      listRepos().map((r) => r.name),
      ['gamma'],
    )
  })
})
