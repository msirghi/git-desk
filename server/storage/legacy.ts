// Reef before 1.2 kept its files in ~/.git-desk, under the app's old name. The first start of
// 1.2 moves that folder to ~/.reef, so settings, "Viewed" marks, the sign-in and to-dos stay.
// What only the old install script used (app/, app.old/) is left behind. Once nobody runs a
// version from before 1.2, this file goes.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const LEGACY_HOME = join(homedir(), '.git-desk')

/** Waits without a timer: the move happens before anything else runs. */
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** The command line of a running process, or null when there is none (or it cannot be read). */
function commandOf(pid: number): string | null {
  try {
    if (process.platform === 'win32')
      return execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' })
    return execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
  } catch {
    return null
  }
}

/**
 * An older Reef still running from the old folder would go on writing there. It is stopped
 * first, but only when the process is really Reef: a pid file can outlive its process, and the
 * number can belong to another program by now.
 */
function stopOldServer(legacy: string) {
  let pid: number
  try {
    pid = Number(readFileSync(join(legacy, 'server.pid'), 'utf8'))
    process.kill(pid, 0)
  } catch {
    return
  }
  const cmd = commandOf(pid) ?? ''
  const reef = process.platform === 'win32' ? /node/i.test(cmd) : /git-desk|reef/i.test(cmd)
  if (!reef) return
  process.kill(pid, 'SIGTERM')
  for (let i = 0; i < 50; i++) {
    try {
      process.kill(pid, 0)
    } catch {
      return
    }
    sleep(100)
  }
}

/** Moves ~/.git-desk to `home` when `home` is not there yet. True when something was moved. */
export function moveLegacyHome(home: string, legacy = LEGACY_HOME): boolean {
  if (existsSync(home) || !existsSync(legacy)) return false
  stopOldServer(legacy)
  try {
    renameSync(legacy, home)
  } catch {
    // another disk, or a file held open on Windows: copy, and leave the old folder to delete later
    cpSync(legacy, home, { recursive: true })
    try {
      rmSync(legacy, { recursive: true, force: true })
    } catch {
      // stays; it is not read again
    }
  }
  for (const name of ['app', 'app.old', 'server.pid']) rmSync(join(home, name), { recursive: true, force: true })
  return true
}
