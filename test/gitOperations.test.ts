import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'
import { commitChanges, rawHunks } from '../server/repos/commit.ts'
import { git, gitOptional, parseDiff } from '../server/git/git.ts'
import { changesOf, commitsOf, discardFile } from '../server/repos/index.ts'
import type { RepoRef } from '../server/git/index.ts'
import { clearCheckpoint, getCheckpoint, setCheckpoint, sinceCheckpoint } from '../server/undo/checkpoint.ts'
import { mutateRepository } from '../server/git/repository.ts'
import { rebase } from '../server/repos/rewrite.ts'
import { takeFile } from '../server/copilot/tasks.ts'
import { restoreFromSnapshot, snapshotStep, snapshotsOf, takeSnapshot, undoStep } from '../server/undo/snapshots.ts'

async function repository(run: (repo: RepoRef) => Promise<void>, prefix = 'reef-git-test-') {
  const path = await mkdtemp(join(tmpdir(), prefix))
  try {
    await git(path, ['init', '-q'])
    await git(path, ['config', 'user.name', 'Test'])
    await git(path, ['config', 'user.email', 'test@example.invalid'])
    await run({ path, id: 'test', name: 'test' })
  } finally {
    await rm(path, { recursive: true, force: true })
  }
}

async function commitAll(repo: RepoRef) {
  await git(repo.path, ['add', '-A'])
  await git(repo.path, ['commit', '-qm', 'test'])
}

it('partially commits a file while retaining another staged hunk and unrelated staged files', () =>
  repository(async (repo) => {
    const file = join(repo.path, 'file.txt')
    const original = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n') + '\n'
    await writeFile(file, original)
    await writeFile(join(repo.path, 'other'), 'old')
    await commitAll(repo)
    const staged = original.replace('line 25\n', 'staged\n')
    await writeFile(file, staged)
    await writeFile(join(repo.path, 'other'), 'new')
    await git(repo.path, ['add', 'file.txt', 'other'])
    await writeFile(file, staged.replace('line 2\n', 'selected\n'))
    const { hunks } = await rawHunks(repo, 'file.txt')
    await commitChanges(repo, {
      message: 'partial',
      paths: ['file.txt'],
      hunks: { 'file.txt': [hunks[0].header] },
      amend: false,
    })
    assert.equal(await git(repo.path, ['show', 'HEAD:file.txt']), original.replace('line 2\n', 'selected\n'))
    assert.equal(await git(repo.path, ['show', ':file.txt']), staged.replace('line 2\n', 'selected\n'))
    assert.equal(await git(repo.path, ['show', ':other']), 'new')
  }))

it('reads quoted names and discards only the exact file', () =>
  repository(async (repo) => {
    const names = ['file[1].txt', 'file1.txt', 'кириллица\t.txt']
    for (const name of names) await writeFile(join(repo.path, name), 'old\n')
    await commitAll(repo)
    for (const name of names) await writeFile(join(repo.path, name), 'new\n')
    const diff = await git(repo.path, ['diff'])
    assert.deepEqual(
      parseDiff(diff)
        .map((f) => f.path)
        .sort(),
      names.sort(),
    )
    await discardFile(repo, 'file[1].txt')
    assert.equal(await readFile(join(repo.path, 'file[1].txt'), 'utf8'), 'old\n')
    assert.equal(await readFile(join(repo.path, 'file1.txt'), 'utf8'), 'new\n')
  }))

it('uses the original snapshot base after HEAD changes and backs up a clean working tree before undo', () =>
  repository(async (repo) => {
    const file = join(repo.path, 'file')
    await writeFile(file, 'old\n')
    await commitAll(repo)
    await writeFile(file, 'new\n')
    const first = (await takeSnapshot(repo))!
    await commitAll(repo)
    assert.equal((await snapshotStep(repo, first.hash))[0].hunks[0].lines[0].text, 'old')
    await undoStep(repo, first.hash)
    assert.equal(await readFile(file, 'utf8'), 'old\n')
    await restoreFromSnapshot(repo, first.hash, 'file')
    assert.equal(await readFile(file, 'utf8'), 'new\n')
    assert.equal((await snapshotsOf(repo)).length, 2)
  }))

it('does not overwrite changes if the backup ref cannot be updated', () =>
  repository(async (repo) => {
    const file = join(repo.path, 'file')
    await writeFile(file, 'old\n')
    await commitAll(repo)
    await writeFile(file, 'snapshot\n')
    const first = (await takeSnapshot(repo))!
    await writeFile(file, 'current\n')
    await writeFile(join(repo.path, '.git/refs/git-desk/snapshots.lock'), '')
    await assert.rejects(restoreFromSnapshot(repo, first.hash, 'file'))
    assert.equal(await readFile(file, 'utf8'), 'current\n')
  }))

it('keeps the newest 200 snapshots when the history reaches its limit', () =>
  repository(async (repo) => {
    await writeFile(join(repo.path, 'file'), 'old\n')
    await commitAll(repo)
    const tree = (await git(repo.path, ['rev-parse', 'HEAD^{tree}'])).trim()
    const hashes: string[] = []
    // Populate the old snapshot chain without running a full working-tree scan 200 times.
    for (let i = 0; i < 200; i++) {
      const parent = hashes.length ? ['-p', hashes.at(-1)!] : []
      hashes.push((await git(repo.path, ['commit-tree', tree, ...parent, '-m', `snapshot ${i}`])).trim())
    }
    await git(repo.path, ['update-ref', 'refs/git-desk/snapshots', hashes.at(-1)!])
    await writeFile(join(repo.path, 'file'), 'new\n')
    const newest = (await takeSnapshot(repo))!
    const history = await snapshotsOf(repo)
    assert.equal(history.length, 200)
    assert.equal(history[0].hash, newest.hash)
    assert.equal(history[1].hash, hashes[199])
    assert.equal(history.at(-1)?.hash, hashes[1])
    await writeFile(join(repo.path, 'file'), 'newer\n')
    const next = (await takeSnapshot(repo))!
    const rotated = await snapshotsOf(repo)
    assert.equal(rotated.length, 200)
    assert.equal(rotated[0].hash, next.hash)
    assert.equal(rotated[1].hash, newest.hash)
    assert.equal(rotated.at(-1)?.hash, hashes[2])
    assert.equal(
      (await git(repo.path, ['for-each-ref', '--format=%(refname)', 'refs/git-desk/snapshot-history/']))
        .trim()
        .split('\n').length,
      200,
    )
  }))

it('refuses to delete an ignored file that was not backed up', () =>
  repository(async (repo) => {
    await writeFile(join(repo.path, '.gitignore'), 'ignored\n')
    await writeFile(join(repo.path, 'file'), 'old\n')
    await commitAll(repo)
    await writeFile(join(repo.path, 'file'), 'new\n')
    const first = (await takeSnapshot(repo))!
    const ignored = join(repo.path, 'ignored')
    await writeFile(ignored, 'keep me')
    await assert.rejects(restoreFromSnapshot(repo, first.hash, 'ignored'), /not included/)
    assert.equal(await readFile(ignored, 'utf8'), 'keep me')
  }))

it('rejects incompatible staged edits before moving HEAD or changing the index', () =>
  repository(async (repo) => {
    const file = join(repo.path, 'file')
    const original = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n') + '\n'
    await writeFile(file, original)
    await commitAll(repo)
    const head = await git(repo.path, ['rev-parse', 'HEAD'])
    const staged = original.replace('line 2\n', 'staged\n')
    await writeFile(file, staged)
    await git(repo.path, ['add', 'file'])
    const working = original.replace('line 2\n', 'selected\n').replace('line 25\n', 'other\n')
    await writeFile(file, working)
    const { hunks } = await rawHunks(repo, 'file')
    await assert.rejects(
      commitChanges(repo, {
        message: 'partial',
        paths: ['file'],
        hunks: { file: [hunks[0].header] },
        amend: false,
      }),
      /conflict with staged changes/,
    )
    assert.equal(await git(repo.path, ['rev-parse', 'HEAD']), head)
    assert.equal(await git(repo.path, ['show', ':file']), staged)
    assert.equal(await readFile(file, 'utf8'), working)
  }))

it('backs up a clean working tree that differs from the latest snapshot', () =>
  repository(async (repo) => {
    const file = join(repo.path, 'file')
    await writeFile(file, 'old\n')
    await commitAll(repo)
    await writeFile(file, 'snapshot\n')
    const first = (await takeSnapshot(repo))!
    await writeFile(file, 'clean new HEAD\n')
    await commitAll(repo)
    await restoreFromSnapshot(repo, first.hash, 'file')
    const backup = (await snapshotsOf(repo))[0]
    assert.notEqual(backup.hash, first.hash)
    assert.equal(await git(repo.path, ['show', `${backup.hash}:file`]), 'clean new HEAD\n')
    assert.equal(await readFile(file, 'utf8'), 'snapshot\n')
  }))

it('refuses to undo a step that would delete an ignored file missing from the backup', () =>
  repository(async (repo) => {
    await writeFile(join(repo.path, '.gitignore'), '')
    await commitAll(repo)
    const file = join(repo.path, 'new-file')
    await writeFile(file, 'keep me\n')
    const first = (await takeSnapshot(repo))!
    await writeFile(join(repo.path, '.gitignore'), 'new-file\n')
    await assert.rejects(undoStep(repo, first.hash), /not included/)
    assert.equal(await readFile(file, 'utf8'), 'keep me\n')
  }))

it('isolates recovery state in linked worktrees and preserves the primary worktree history', () =>
  repository(async (main) => {
    const linkedPath = await mkdtemp(join(tmpdir(), 'reef-linked-'))
    const linked = { id: 'linked', name: 'linked', path: linkedPath }
    try {
      await writeFile(join(main.path, 'file'), 'base\n')
      await commitAll(main)
      await git(main.path, ['worktree', 'add', '-qb', 'linked', linkedPath])
      await writeFile(join(main.path, 'file'), 'main\n')
      const primaryCheckpoint = await setCheckpoint(main)
      const primarySnapshot = (await takeSnapshot(main))!
      assert.equal(await getCheckpoint(linked), null)
      assert.deepEqual(await snapshotsOf(linked), [])
      await writeFile(join(linkedPath, 'file'), 'linked\n')
      const linkedCheckpoint = await setCheckpoint(linked)
      const linkedSnapshot = (await takeSnapshot(linked))!
      assert.notEqual(linkedCheckpoint.hash, primaryCheckpoint.hash)
      assert.equal((await getCheckpoint(main))?.hash, primaryCheckpoint.hash)
      assert.deepEqual(await sinceCheckpoint(main), [])
      assert.deepEqual(
        (await snapshotsOf(main)).map((s) => s.hash),
        [primarySnapshot.hash],
      )
      assert.deepEqual(
        (await snapshotsOf(linked)).map((s) => s.hash),
        [linkedSnapshot.hash],
      )
      for (const worktree of [main, linked]) {
        const commits = await commitsOf(worktree, '', 100, true)
        assert.equal(
          commits.some((c) => c.hash === primarySnapshot.hash || c.hash === linkedSnapshot.hash),
          false,
        )
      }
      await assert.rejects(restoreFromSnapshot(linked, primarySnapshot.hash, 'file'), /Unknown snapshot/)
      await clearCheckpoint(linked)
      assert.equal((await getCheckpoint(main))?.hash, primaryCheckpoint.hash)
      await writeFile(join(linkedPath, 'file'), 'newer\n')
      await restoreFromSnapshot(linked, linkedSnapshot.hash, 'file')
      assert.equal(await readFile(join(linkedPath, 'file'), 'utf8'), 'linked\n')
      assert.equal(await readFile(join(main.path, 'file'), 'utf8'), 'main\n')
    } finally {
      await rm(linkedPath, { recursive: true, force: true })
    }
  }))

it('rejects a duplicate rebase plan before changing history', () =>
  repository(async (repo) => {
    await writeFile(join(repo.path, 'base'), 'base')
    await commitAll(repo)
    const base = (await git(repo.path, ['rev-parse', 'HEAD'])).trim()
    await writeFile(join(repo.path, 'a'), 'a')
    await commitAll(repo)
    const first = (await git(repo.path, ['rev-parse', 'HEAD'])).trim()
    await writeFile(join(repo.path, 'b'), 'b')
    await commitAll(repo)
    const head = await git(repo.path, ['rev-parse', 'HEAD'])
    await assert.rejects(
      rebase(repo, base, [
        { hash: first, action: 'pick' },
        { hash: first, action: 'drop' },
      ]),
      /history changed/,
    )
    assert.equal(await git(repo.path, ['rev-parse', 'HEAD']), head)
    assert.equal(await readFile(join(repo.path, 'b'), 'utf8'), 'b')
  }))

it('shows a symlink target path instead of reading the external file', () =>
  repository(async (repo) => {
    const outside = await mkdtemp(join(tmpdir(), 'reef-outside-'))
    try {
      await writeFile(join(repo.path, 'file'), 'base')
      await commitAll(repo)
      const target = join(outside, 'secret')
      await writeFile(target, 'external content')
      await symlink(target, join(repo.path, 'link'))
      const diff = (await changesOf(repo)).find((f) => f.path === 'link')
      assert.equal(diff?.hunks[0].lines[0].text, target)
      assert.doesNotMatch(JSON.stringify(diff), /external content/)
      await symlink(outside, join(repo.path, 'external-directory'))
      await assert.rejects(takeFile(repo, 'HEAD', 'external-directory/secret'), /Not a file/)
      assert.equal(await readFile(target, 'utf8'), 'external content')
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  }))

it('rejects overlapping mutations from linked worktrees and releases the lock after failure', () =>
  repository(async (main) => {
    const linkedPath = await mkdtemp(join(tmpdir(), 'reef-linked-lock-'))
    const linked = { id: 'linked', name: 'linked', path: linkedPath }
    try {
      await writeFile(join(main.path, 'file'), 'base')
      await commitAll(main)
      await git(main.path, ['worktree', 'add', '-qb', 'linked', linkedPath])
      let enter!: () => void
      let release!: () => void
      const entered = new Promise<void>((resolve) => {
        enter = resolve
      })
      const waiting = new Promise<void>((resolve) => {
        release = resolve
      })
      const active = mutateRepository(main, async () => {
        enter()
        await waiting
        throw new Error('failed mutation')
      })
      await entered
      try {
        await assert.rejects(
          mutateRepository(linked, () => assert.fail('must not start')),
          /Another Git operation/,
        )
      } finally {
        release()
        await assert.rejects(active, /failed mutation/)
      }
      assert.equal(await mutateRepository(linked, () => 'ok'), 'ok')
    } finally {
      await rm(linkedPath, { recursive: true, force: true })
    }
  }))

it('only treats an expected missing reference as absent and propagates diff errors', () =>
  repository(async (repo) => {
    assert.equal(await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD'], [1]), null)
    await assert.rejects(gitOptional(repo.path, ['cat-file', '-t', 'missing-object'], [1]))
    await writeFile(join(repo.path, 'file'), 'base')
    await commitAll(repo)
    await writeFile(join(repo.path, 'file'), 'change')
    await git(repo.path, ['config', 'diff.algorithm', 'invalid'])
    await assert.rejects(changesOf(repo), /algorithm/i)
  }))

it('rewords a commit even when the repository path contains shell metacharacters', () =>
  repository(async (repo) => {
    await writeFile(join(repo.path, 'base'), 'base')
    await commitAll(repo)
    const base = (await git(repo.path, ['rev-parse', 'HEAD'])).trim()
    await writeFile(join(repo.path, 'file'), 'work')
    await commitAll(repo)
    const hash = (await git(repo.path, ['rev-parse', 'HEAD'])).trim()
    assert.deepEqual(await rebase(repo, base, [{ hash, action: 'reword', message: 'updated message' }]), {
      conflicts: false,
    })
    assert.equal((await git(repo.path, ['log', '-1', '--format=%s'])).trim(), 'updated message')
  }, "reef-'$literal-"))
