// Small edits from the diff: throw away one hunk, or save a file edited in place.
import { randomBytes } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rawHunks } from './commit.ts'
import { checkPath, inTree } from './repoPaths.ts'
import { GitError, git } from './git.ts'
import type { RepoRef } from './repos.ts'
import { changesOf } from './repos.ts'

export async function discardHunk(repo: RepoRef, path: string, header: string): Promise<void> {
  const file = (await changesOf(repo)).find((f) => f.path === path)
  if (!file) throw new GitError('That file has no changes')
  if (file.status !== 'modified') throw new GitError('Only a changed file can lose one part: discard the whole file')
  const { head, hunks } = await rawHunks(repo, path)
  const hunk = hunks.find((h) => h.header === header)
  if (!hunk) throw new GitError(`${path} changed since you opened it: reload`)
  const patchFile = join(tmpdir(), `git-desk-hunk-${randomBytes(6).toString('hex')}.patch`)
  try {
    await writeFile(patchFile, `${head}\n${hunk.text.replace(/\n$/, '')}\n`)
    const apply = (extra: string[]) =>
      git(repo.path, ['apply', '-R', '--recount', '--whitespace=nowarn', ...extra, patchFile], 60_000)
    // staged too? take it out of both; else only the file
    await apply(['--index']).catch(() => apply([]))
  } finally {
    await rm(patchFile, { force: true })
  }
}

const MAX = 2 * 1024 * 1024

export async function saveFile(repo: RepoRef, path: string, text: string): Promise<void> {
  checkPath(path)
  if (text.length > MAX) throw new GitError('Too large to save from here')
  await writeFile(inTree(repo, path), text)
}
