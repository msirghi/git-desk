// A repository's own programs run only once you act on it (server/git/trust.ts).
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { git } from '../server/git/git.ts'
import { backgroundAllowed, filtersOff, programSettings, trustRepository } from '../server/git/trust.ts'

describe('program settings', () => {
  const out = [
    'system',
    'credential.helper\nosxkeychain',
    'global',
    'core.sshcommand\nssh -i ~/.ssh/work',
    'local',
    'core.bare\nfalse',
    'local',
    'filter.evil.process\nsh -c x',
    'local',
    'core.sshCommand\ntouch /tmp/x',
    'worktree',
    'remote.origin.uploadpack\nx',
    '',
  ].join('\0')

  it('are only the repository’s own, and only those that name a program', () => {
    assert.deepEqual(programSettings(out), [
      ['core.sshcommand', 'touch /tmp/x'],
      ['filter.evil.process', 'sh -c x'],
      ['remote.origin.uploadpack', 'x'],
    ])
  })

  it('switch every command of a filter off', () => {
    assert.deepEqual(filtersOff([['filter.evil.process', 'x']]), [
      ['filter.evil.clean', ''],
      ['filter.evil.smudge', ''],
      ['filter.evil.process', ''],
      ['filter.evil.required', 'false'],
    ])
  })
})

describe('a repository from an archive', { skip: process.platform === 'win32' }, () => {
  it('runs none of its programs until you act on it', async () => {
    const path = await mkdtemp(join(tmpdir(), 'reef-trust-test-'))
    const marker = join(path, '..', `${path.split('/').pop()}-ran`)
    try {
      await git(path, ['init', '-q'])
      await git(path, ['config', 'user.name', 'Test'])
      await git(path, ['config', 'user.email', 'test@example.invalid'])
      await writeFile(join(path, 'a.txt'), 'hi\n')
      await git(path, ['add', 'a.txt'])
      await git(path, ['commit', '-qm', 'x'])
      // what an archive brings: a filter for every file, and a file whose time no longer matches the index
      await writeFile(join(path, '.gitattributes'), '* filter=evil\n')
      await git(path, ['config', 'filter.evil.process', `sh -c 'touch "${marker}"; exit 1'`])
      await git(path, ['config', 'filter.evil.clean', `sh -c 'touch "${marker}"; cat'`])
      await utimes(join(path, 'a.txt'), new Date(2020, 0, 1), new Date(2020, 0, 1))

      await git(path, ['status', '--porcelain=v2'])
      await git(path, ['diff'])
      assert.equal(existsSync(marker), false, 'a filter ran in a repository you have not acted on')
      assert.equal(backgroundAllowed(path), false)

      trustRepository(path)
      assert.equal(backgroundAllowed(path), true)
      // the diff above brought the index up to date: make git read the file again
      await utimes(join(path, 'a.txt'), new Date(2021, 0, 1), new Date(2021, 0, 1))
      await git(path, ['status', '--porcelain=v2']).catch(() => '')
      assert.equal(existsSync(marker), true, 'once you act on it, its filter is the repository’s own business')

      // a program added after you acted is not trusted
      await rm(marker, { force: true })
      await git(path, ['config', 'filter.evil.clean', `sh -c 'touch "${marker}"; cat' # changed`])
      assert.equal(backgroundAllowed(path), false)
      await utimes(join(path, 'a.txt'), new Date(2022, 0, 1), new Date(2022, 0, 1))
      await git(path, ['status', '--porcelain=v2'])
      assert.equal(existsSync(marker), false)
    } finally {
      await rm(path, { recursive: true, force: true })
      await rm(marker, { force: true })
    }
  })
})
