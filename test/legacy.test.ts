// The move from Reef's old name (git-desk) in 1.2: the data folder and the undo refs come along.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { recoveryRefs } from '../server/git/index.ts'
import { moveLegacyHome } from '../server/storage/legacy.ts'

const work = mkdtempSync(join(tmpdir(), 'reef-legacy-'))
after(() => rmSync(work, { recursive: true, force: true }))

describe('moveLegacyHome', () => {
  it('moves ~/.git-desk to the new folder, without what only the old installer used', () => {
    const legacy = join(work, 'a', '.git-desk')
    const home = join(work, 'a', '.reef')
    mkdirSync(join(legacy, 'app'), { recursive: true })
    writeFileSync(join(legacy, 'config.json'), '{"roots":["/work"]}')
    writeFileSync(join(legacy, 'token'), 'secret')

    assert.equal(moveLegacyHome(home, legacy), true)
    assert.equal(readFileSync(join(home, 'config.json'), 'utf8'), '{"roots":["/work"]}')
    assert.equal(readFileSync(join(home, 'token'), 'utf8'), 'secret')
    assert.equal(existsSync(join(home, 'app')), false)
    assert.equal(existsSync(legacy), false)
  })

  it('leaves both alone once the new folder is there', () => {
    const legacy = join(work, 'b', '.git-desk')
    const home = join(work, 'b', '.reef')
    mkdirSync(legacy, { recursive: true })
    mkdirSync(home, { recursive: true })
    writeFileSync(join(legacy, 'token'), 'old')

    assert.equal(moveLegacyHome(home, legacy), false)
    assert.equal(existsSync(join(home, 'token')), false)
    assert.equal(existsSync(join(legacy, 'token')), true)
  })

  it('does nothing when there was no older Reef', () => {
    assert.equal(moveLegacyHome(join(work, 'c', '.reef'), join(work, 'c', '.git-desk')), false)
  })
})

describe('recoveryRefs', () => {
  it('moves checkpoints and snapshots made before 1.2 to refs/reef', async () => {
    const path = join(work, 'repo')
    const git = (...args: string[]) => execFileSync('git', args, { cwd: path, encoding: 'utf8' }).trim()
    mkdirSync(path)
    git('init', '-q')
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'first')
    const head = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/git-desk/snapshots', head)
    git('update-ref', 'refs/git-desk/snapshot-history/1', head)

    const refs = await recoveryRefs({ id: 'repo', name: 'repo', path })
    assert.equal(refs.snapshots, 'refs/reef/snapshots')
    assert.equal(git('rev-parse', 'refs/reef/snapshots'), head)
    assert.equal(git('rev-parse', 'refs/reef/snapshot-history/1'), head)
    assert.equal(git('for-each-ref', 'refs/git-desk/'), '')
  })
})
