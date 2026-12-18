// Committing from the review: whole files or only some hunks of a file, a new commit or
// an amend, and undoing the last commit. Other staged work is never swept in.
import { randomBytes } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { LastCommit } from '../../shared/types/index.ts'
import { GitError, git, gitOptional, literalPath } from '../git/index.ts'
import { changesOf } from './changes.ts'
import type { RepoRef } from '../git/index.ts'

export interface CommitRequest {
  message: string
  paths: string[]
  /** Files committed only in part: path → the headers of the hunks to commit. */
  hunks: Record<string, string[]>
  amend: boolean
}

export async function lastCommit(repo: RepoRef): Promise<LastCommit | null> {
  const head = await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD'], [1])
  if (!head) return null
  const out = await git(repo.path, ['log', '-1', '--format=%H%x1f%P%x1f%B', head.trim()])
  const [hash, parents, message] = out.split('\x1f')
  const remote = await git(repo.path, ['branch', '-r', '--contains', hash])
  return {
    hash,
    message: message.trim(),
    pushed: !!remote?.trim(),
    merge: parents.trim().split(' ').length > 1,
    root: !parents.trim(),
  }
}

/** Raw `git diff` of one file, split into the part before the hunks and each hunk. */
export async function rawHunks(repo: RepoRef, path: string) {
  const out = await git(repo.path, [
    'diff',
    'HEAD',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '-U3',
    '--',
    literalPath(path),
  ])
  const lines = out.split('\n')
  const first = lines.findIndex((l) => l.startsWith('@@'))
  if (first < 0) throw new GitError(`${path} has no changes any more: reload`)
  const head = lines.slice(0, first).join('\n')
  const hunks: { header: string; text: string }[] = []
  for (let i = first; i < lines.length;) {
    let j = i + 1
    while (j < lines.length && !lines[j].startsWith('@@')) j++
    hunks.push({ header: lines[i], text: lines.slice(i, j).join('\n') })
    i = j
  }
  return { head, hunks }
}

export async function commitChanges(repo: RepoRef, req: CommitRequest): Promise<string> {
  const message = req.message.trim()
  if (!message) throw new GitError('Write a commit message')
  const changes = await changesOf(repo)
  const byPath = new Map(changes.map((f) => [f.path, f]))
  const picked = req.paths.map((p) => byPath.get(p))
  if (picked.some((f) => !f)) throw new GitError('Some files have no changes any more: reload')
  if (!picked.length && !req.amend) throw new GitError('Pick at least one file')

  const partial = Object.entries(req.hunks).filter(([path, headers]) => {
    const f = byPath.get(path)
    if (!f || !req.paths.includes(path)) return false
    if (
      !headers.length ||
      new Set(headers).size !== headers.length ||
      headers.some((header) => !f.hunks.some((h) => h.header === header))
    )
      throw new GitError(`${path} changed since you opened it: reload`)
    return headers.length < f.hunks.length
  })
  const whole = picked.filter((f) => !partial.some(([p]) => p === f!.path))
  const specs = (list: typeof picked) => [
    ...new Set(list.flatMap((f) => [f!.path, f!.oldPath].filter((x): x is string => !!x).map(literalPath))),
  ]
  const amend = req.amend ? ['--amend'] : []

  if (!partial.length) {
    const s = specs(whole)
    if (s.length) await git(repo.path, ['add', '-A', '--', ...s])
    // A path list commits those paths only (amend with no paths: just the message).
    await git(repo.path, ['commit', ...amend, '-m', message, ...(s.length ? ['--', ...s] : ['--only'])], 180_000)
  } else {
    for (const [path] of partial)
      if (byPath.get(path)!.status !== 'modified')
        throw new GitError(`Only changed files can be committed in part: ${path}`)
    // Build the commit in a throwaway index: HEAD + whole files + the chosen hunks.
    const index = join(tmpdir(), `git-desk-index-${randomBytes(6).toString('hex')}`)
    const patchFile = `${index}.patch`
    const stagedIndex = `${index}.staged`
    const stagedEnv = { GIT_INDEX_FILE: stagedIndex }
    const env = { GIT_INDEX_FILE: index }
    try {
      await git(repo.path, ['read-tree', 'HEAD'], 60_000, env)
      const s = specs(whole)
      if (s.length) await git(repo.path, ['add', '-A', '--', ...s], 60_000, env)
      let patch = ''
      for (const [path, headers] of partial) {
        const { head, hunks } = await rawHunks(repo, path)
        const chosen = hunks.filter((h) => headers.includes(h.header))
        if (chosen.length !== headers.length) throw new GitError(`${path} changed since you opened it: reload`)
        patch += `${head}\n${chosen.map((h) => h.text.replace(/\n$/, '')).join('\n')}\n`
      }
      await writeFile(patchFile, patch)
      await git(repo.path, ['apply', '--cached', '--recount', '--whitespace=nowarn', patchFile], 60_000, env)
      // Merge the selected hunks into the existing index before moving HEAD. This keeps
      // previously staged edits and refuses incompatible staged content before committing.
      const stagedTree = (await git(repo.path, ['write-tree'])).trim()
      await git(repo.path, ['read-tree', stagedTree], 60_000, stagedEnv)
      try {
        await git(
          repo.path,
          ['apply', '--cached', '--3way', '--recount', '--whitespace=nowarn', patchFile],
          60_000,
          stagedEnv,
        )
      } catch {
        throw new GitError('Selected hunks conflict with staged changes. Resolve the staging differences first.')
      }
      const mergedTree = (await git(repo.path, ['write-tree'], 60_000, stagedEnv)).trim()
      await git(repo.path, ['commit', ...amend, '-m', message], 180_000, env)
      await git(repo.path, [
        'restore',
        `--source=${mergedTree}`,
        '--staged',
        '--',
        ...partial.map(([path]) => literalPath(path)),
      ])
      if (s.length) await git(repo.path, ['reset', '-q', 'HEAD', '--', ...s])
    } finally {
      await rm(index, { force: true })
      await rm(patchFile, { force: true })
      await rm(stagedIndex, { force: true })
    }
  }
  return (await git(repo.path, ['rev-parse', '--short', 'HEAD'])).trim()
}

/** Takes the last commit back: its changes stay in the files, uncommitted. */
export async function undoLastCommit(repo: RepoRef): Promise<void> {
  const last = await lastCommit(repo)
  if (!last) throw new GitError('There is no commit to undo')
  if (last.root) throw new GitError('This is the first commit of the repository: it can’t be undone here')
  if (last.merge) throw new GitError('The last commit is a merge: undo it in the terminal')
  await git(repo.path, ['reset', '--soft', 'HEAD~1'])
}
