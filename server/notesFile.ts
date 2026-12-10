// Review notes as a file the agent can read: REVIEW_NOTES.md at the top of the
// repository, kept out of git through .git/info/exclude so it never shows as a change.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { git } from './git.ts'
import type { RepoRef } from './repos.ts'

export const NOTES_FILE = 'REVIEW_NOTES.md'

export async function writeNotesFile(repo: RepoRef, text: string): Promise<string> {
  const rel = (await git(repo.path, ['rev-parse', '--git-path', 'info/exclude'])).trim()
  const exclude = isAbsolute(rel) ? rel : join(repo.path, rel)
  const line = `/${NOTES_FILE}`
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  if (!current.split('\n').includes(line)) {
    mkdirSync(dirname(exclude), { recursive: true })
    writeFileSync(exclude, `${current}${current && !current.endsWith('\n') ? '\n' : ''}${line}\n`)
  }
  writeFileSync(join(repo.path, NOTES_FILE), text)
  return NOTES_FILE
}
