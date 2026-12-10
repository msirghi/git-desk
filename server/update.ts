// Versions and self-update. A release is one archive on GitHub (git-desk.tgz) holding
// git-desk/git-desk.mjs (the whole server) and git-desk/ui (the built UI). Installing
// unpacks it into ~/.git-desk/app; settings next to it are never touched.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOME_DIR } from './store.ts'

declare const __GIT_DESK_VERSION__: string | undefined

export const REPO = process.env.GIT_DESK_REPO ?? 'msirghi/git-desk'
export const APP_DIR = join(HOME_DIR, 'app')
const HERE = dirname(fileURLToPath(import.meta.url))
const CHECK_FILE = join(HOME_DIR, 'update.json')
const DAY = 24 * 3600 * 1000

/** Set by the release bundle; when running from source, read package.json. */
export const VERSION: string =
  typeof __GIT_DESK_VERSION__ === 'string'
    ? __GIT_DESK_VERSION__
    : (JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')) as { version: string }).version

/** True for an installed release; false when running from the source folder. */
export const PACKAGED = existsSync(join(HERE, 'ui', 'index.html'))

/** Where the built UI is: next to the bundle, or dist/ in the source folder. */
export const UI_DIR = PACKAGED ? join(HERE, 'ui') : join(HERE, '..', 'dist')

export function newer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0)
  }
  return false
}

interface Check {
  checkedAt: number
  latest: string | null
}

/** Latest released version, asked from GitHub at most once a day (or when forced). */
export async function latestVersion(force = false): Promise<string | null> {
  let cached: Check | null = null
  try {
    cached = JSON.parse(readFileSync(CHECK_FILE, 'utf8')) as Check
  } catch {
    /* first check */
  }
  if (!force && cached && Date.now() - cached.checkedAt < DAY) return cached.latest
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'git-desk' },
      signal: AbortSignal.timeout(8000),
    })
    const latest = res.ok ? ((await res.json()) as { tag_name: string }).tag_name.replace(/^v/, '') : null
    writeFileSync(CHECK_FILE, JSON.stringify({ checkedAt: Date.now(), latest }))
    return latest
  } catch {
    return cached?.latest ?? null // offline: keep what we knew
  }
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile(cmd, args, (err, _out, stderr) => (err ? reject(new Error(stderr.trim() || err.message)) : resolve())),
  )
}

async function download(url: string, to: string) {
  const res = await fetch(url, { headers: { 'user-agent': 'git-desk' }, signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`Download failed (${res.status}) from ${url}`)
  writeFileSync(to, Buffer.from(await res.arrayBuffer()))
}

/**
 * Install a release archive into ~/.git-desk/app. `source` is a local .tgz path, or
 * omitted for the latest release on GitHub. Returns the installed version.
 */
export async function install(source?: string): Promise<string> {
  // Unpack next to the app (same disk), so the final rename is atomic.
  mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 })
  const work = mkdtempSync(join(HOME_DIR, 'tmp-'))
  try {
    let archive = source
    if (!archive) {
      archive = join(work, 'git-desk.tgz')
      await download(`https://github.com/${REPO}/releases/latest/download/git-desk.tgz`, archive)
    }
    await run('tar', ['-xzf', archive, '-C', work])
    const unpacked = join(work, 'git-desk')
    if (!existsSync(join(unpacked, 'git-desk.mjs')) || !existsSync(join(unpacked, 'ui', 'index.html')))
      throw new Error('This archive is not a Git Desk release')
    const version = readFileSync(join(unpacked, 'VERSION'), 'utf8').trim()

    // Swap in one step, keeping the previous version until the new one is in place.
    const old = `${APP_DIR}.old`
    rmSync(old, { recursive: true, force: true })
    if (existsSync(APP_DIR)) renameSync(APP_DIR, old)
    renameSync(unpacked, APP_DIR)
    rmSync(old, { recursive: true, force: true })
    writeFileSync(CHECK_FILE, JSON.stringify({ checkedAt: Date.now(), latest: version }))
    return version
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
