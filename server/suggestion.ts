// Apply a review suggestion to the checked-out pull request branch: the lines the comment
// is on are replaced with the suggested text, in the working copy (commit it yourself).
import { readFile, writeFile } from 'node:fs/promises'
import { GitError, git } from './git.ts'
import { checkPath, inTree } from './repoPaths.ts'
import type { RepoRef } from './repos.ts'

export async function applySuggestion(
  repo: RepoRef,
  o: { path: string; startLine: number; line: number; text: string; branch: string },
): Promise<void> {
  const branch = (await git(repo.path, ['branch', '--show-current'])).trim()
  if (branch !== o.branch)
    throw new GitError(`Check out ${o.branch} first: ${repo.name} is on ${branch || 'a detached HEAD'}`)
  const full = inTree(repo, checkPath(o.path))
  const text = await readFile(full, 'utf8')
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const from = Math.min(o.startLine, o.line)
  if (!Number.isInteger(from) || from < 1 || o.line > lines.length)
    throw new GitError('The file no longer has those lines')
  const replacement = o.text === '' ? [] : o.text.replace(/\r?\n$/, '').split(/\r?\n/)
  lines.splice(from - 1, o.line - from + 1, ...replacement)
  await writeFile(full, lines.join(eol))
}
