// Review notes as a file the agent can read: REVIEW_NOTES.md at the top of the
// repository, kept out of git through .git/info/exclude so it never shows as a change.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { git } from './git.ts'
import type { RepoRef } from './repository.ts'
import { treeEntry, inTree } from './repoPaths.ts'

export const NOTES_FILE = 'REVIEW_NOTES.md'

export async function writeNotesFile(repo: RepoRef, text: string): Promise<string> {
  return writeLocalFile(repo.path, NOTES_FILE, text)
}

/** A file for you and the agent only: written at the top of the folder, ignored by git. */
export async function writeLocalFile(folder: string, name: string, text: string): Promise<string> {
  const file = treeEntry({ path: folder }, name)
  const existing = existsSync(file) ? inTree({ path: folder }, name) : null
  const rel = (await git(folder, ['rev-parse', '--git-path', 'info/exclude'])).trim()
  const exclude = isAbsolute(rel) ? rel : join(folder, rel)
  const line = `/${name}`
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  if (!current.split('\n').includes(line)) {
    mkdirSync(dirname(exclude), { recursive: true })
    writeFileSync(exclude, `${current}${current && !current.endsWith('\n') ? '\n' : ''}${line}\n`)
  }
  if (existing) writeFileSync(existing, text)
  else writeFileSync(file, text, { flag: 'wx' })
  return name
}
