// What differs from HEAD (staged, unstaged and untracked), what you marked reviewed, and
// putting a file back.
import { lstat, open, readlink, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { FileChange } from '../../shared/types/index.ts'
import {
  GitError,
  fingerprint,
  git,
  parseDiff,
  headTree,
  treeHasFile,
  verifyRef,
  type RepoRef,
  inTree,
} from '../git/index.ts'
import { isReviewed, pruneReviewed, setReviewed, wasReviewed } from '../storage/index.ts'

const MAX_UNTRACKED_BYTES = 512 * 1024

async function untrackedFile(repoPath: string, path: string): Promise<FileChange> {
  const file: FileChange = {
    path,
    status: 'added',
    additions: 0,
    deletions: 0,
    hunks: [],
    binary: false,
    truncated: false,
    key: '',
    reviewed: false,
  }
  // git lists an untracked folder it won't look into (e.g. a nested repo) as "dir/".
  if (path.endsWith('/')) return { ...file, path: path.slice(0, -1), directory: true, key: fingerprint(path) }
  const full = join(repoPath, path)
  const info = await lstat(full)
  // Git stores a symlink's target string, never the target file's contents.
  if (info.isSymbolicLink()) {
    const target = await readlink(full)
    return {
      ...file,
      additions: 1,
      key: fingerprint(target),
      hunks: [
        {
          header: '@@ -0,0 +1 @@ new symlink',
          lines: [{ type: 'add', newNo: 1, text: target }],
        },
      ],
    }
  }
  if (!info.isFile()) return { ...file, binary: true, key: fingerprint(path) }
  const handle = await open(inTree({ path: repoPath }, path), 'r').catch(() => null)
  if (!handle) return { ...file, key: fingerprint(path) }
  try {
    const { size } = await handle.stat()
    const buf = Buffer.alloc(Math.min(size, MAX_UNTRACKED_BYTES))
    await handle.read(buf, 0, buf.length, 0)
    if (buf.includes(0)) return { ...file, binary: true, key: fingerprint(path + size) }
    const text = buf.toString('utf8')
    const lines = text.replace(/\n$/, '').split('\n')
    return {
      ...file,
      additions: lines.length,
      truncated: size > MAX_UNTRACKED_BYTES || lines.length > 2000,
      hunks: [
        {
          header: `@@ -0,0 +1,${lines.length} @@ new file`,
          lines: lines.slice(0, 2000).map((t, i) => ({ type: 'add' as const, newNo: i + 1, text: t })),
        },
      ],
      key: fingerprint(path + text),
    }
  } finally {
    await handle.close()
  }
}

/** Everything that differs from HEAD: staged, unstaged and untracked. */
export async function changesOf(repo: RepoRef): Promise<FileChange[]> {
  const head = await headTree(repo)
  const base =
    head ?? (await git(repo.path, ['hash-object', '-w', '-t', 'tree', '--stdin'], 20_000, undefined, '')).trim()
  const [diff, untracked] = await Promise.all([
    git(repo.path, ['diff', base, '--no-color', '--no-ext-diff', '--no-textconv', '-M', '-U3']),
    git(repo.path, ['ls-files', '--others', '--exclude-standard', '-z']),
  ])
  const files = parseDiff(diff)
  const extra = untracked.split('\0').filter(Boolean).slice(0, 200)
  // One unreadable file must never hide the whole repository.
  const safe = (p: string) =>
    untrackedFile(repo.path, p).catch((): FileChange => ({
      path: p,
      status: 'added',
      additions: 0,
      deletions: 0,
      hunks: [],
      binary: true,
      truncated: false,
      key: fingerprint(p),
      reviewed: false,
    }))
  files.push(...(await Promise.all(extra.map(safe))))
  for (const f of files) {
    f.reviewed = isReviewed(repo.path, f.path, f.key)
    f.changedSinceReview = !f.reviewed && wasReviewed(repo.path, f.path)
  }
  // When each file last changed: "Latest first" shows what an agent touched just now.
  await Promise.all(
    files.map((f) =>
      stat(join(repo.path, f.path)).then(
        (s) => (f.modifiedAt = s.mtime.toISOString()),
        () => {},
      ),
    ),
  )
  pruneReviewed(repo.path, files)
  return files.sort((a, b) => a.path.localeCompare(b.path))
}

export function markReviewed(repo: RepoRef, path: string, key: string, value: boolean) {
  setReviewed(repo.path, path, key, value)
}

/** Puts one changed file back as it is in HEAD; a new file is deleted. */
export async function discardFile(repo: RepoRef, path: string): Promise<void> {
  const file = (await changesOf(repo)).find((f) => f.path === path)
  if (!file) throw new GitError('That file has no changes')
  if (file.directory) throw new GitError('This is a whole folder (or a nested repository): delete it yourself')
  const head = await headTree(repo)
  for (const p of [file.path, file.oldPath].filter((x): x is string => !!x)) {
    if (head && (await treeHasFile(repo, head, p))) {
      await git(repo.path, ['--literal-pathspecs', 'restore', '--source=HEAD', '--staged', '--worktree', '--', p])
    } else {
      await git(repo.path, ['--literal-pathspecs', 'rm', '-r', '--cached', '--quiet', '--ignore-unmatch', '--', p])
      await git(repo.path, ['--literal-pathspecs', 'clean', '-f', '-q', '--', p])
    }
  }
}

/** Differences between two points; without `to`, up to the files as they are now. */
export async function compare(repo: RepoRef, from: string, to: string): Promise<FileChange[]> {
  const a = await verifyRef(repo, from)
  const range = to.trim() ? [a, await verifyRef(repo, to)] : [a]
  const out = await git(repo.path, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    '-M',
    '-U3',
    ...range,
    '--',
  ])
  return parseDiff(out)
}
