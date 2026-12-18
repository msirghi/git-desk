// Files Reef keeps for itself, in ~/.git-desk (or $GIT_DESK_HOME). Every write goes to a
// temporary file next to the target and is renamed over it, so a crash or a second Reef
// writing at the same moment never leaves half a file: readers see the old or the new one.
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const HOME_DIR = process.env.GIT_DESK_HOME ?? join(homedir(), '.git-desk')

/** Creates ~/.git-desk, readable by you only, if it is not there yet. */
export function ensureHome() {
  mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 })
}

/** Replaces a file in one step. Private (0600) unless a mode is given; folders are created. */
export function writeFileAtomic(file: string, data: string | Uint8Array, mode = 0o600) {
  const dir = dirname(file)
  mkdirSync(dir, { recursive: true, mode: dir === HOME_DIR ? 0o700 : undefined })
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
