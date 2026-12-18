// Files Reef keeps for itself, in ~/.git-desk (or $GIT_DESK_HOME). Every write goes to a
// temporary file next to the target and is renamed over it, so a crash or a second Reef
// writing at the same moment never leaves half a file: readers see the old or the new one.
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, sep } from 'node:path'

export const HOME_DIR = process.env.GIT_DESK_HOME ?? join(homedir(), '.git-desk')

/** Creates ~/.git-desk, readable by you only; one made open by an older installer is closed. */
export function ensureHome() {
  mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 })
  if (process.platform !== 'win32' && (statSync(HOME_DIR).mode & 0o077) !== 0) chmodSync(HOME_DIR, 0o700)
}

/** Replaces a file in one step. Private (0600) unless a mode is given; folders are created. */
export function writeFileAtomic(file: string, data: string | Uint8Array, mode = 0o600) {
  const dir = dirname(file)
  if (dir === HOME_DIR || dir.startsWith(HOME_DIR + sep)) ensureHome()
  mkdirSync(dir, { recursive: true })
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(tmp, data, { mode })
    renameSync(tmp, file)
  } catch (e) {
    rmSync(tmp, { force: true })
    throw e
  }
}

/** A JSON file, or the fallback when it is missing or unreadable. */
export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

export function writeJson(file: string, data: unknown, mode = 0o600) {
  writeFileAtomic(file, JSON.stringify(data, null, 2) + '\n', mode)
}
