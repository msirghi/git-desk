// Versions and self-update. A release is one archive on GitHub (git-desk.tgz) holding
// git-desk/git-desk.mjs (the whole server) and git-desk/ui (the built UI). Installing
// unpacks it into ~/.git-desk/app; settings next to it are never touched.
// Next to the archive are git-desk.tgz.sha256 and git-desk.tgz.sig (releaseKeys.ts): an
// archive whose SHA-256 does not match, or that is not signed with a release key, is never
// unpacked.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ReleaseNote } from '../../shared/types/index.ts'
import { HOME_DIR, ensureHome, readJson, writeJson } from '../storage/index.ts'
import { ensureReefCommand } from './launcher.ts'
import { npmInstall, npmLatest } from './npm.ts'
import { RELEASE_KEYS, checkSignature } from './releaseKeys.ts'

declare const __GIT_DESK_VERSION__: string | undefined

export const REPO = process.env.GIT_DESK_REPO ?? 'msirghi/reef'
export const APP_DIR = join(HOME_DIR, 'app')
const HERE = dirname(fileURLToPath(import.meta.url))
/** The source folder, when running from it: this file is server/app/update.ts. */
const SOURCE = join(HERE, '..', '..')
const CHECK_FILE = join(HOME_DIR, 'update.json')
const NOTES_FILE = join(HOME_DIR, 'releases.json')
const NOTES_MS = 6 * 3600 * 1000
const NOTES_COUNT = 5
const DAY = 24 * 3600 * 1000

/** Set by the release bundle; when running from source, read package.json. */
export const VERSION: string =
  typeof __GIT_DESK_VERSION__ === 'string'
    ? __GIT_DESK_VERSION__
    : (JSON.parse(readFileSync(join(SOURCE, 'package.json'), 'utf8')) as { version: string }).version

/** True for an installed release; false when running from the source folder. */
export const PACKAGED = existsSync(join(HERE, 'ui', 'index.html'))

/** Where the built UI is: next to the bundle, or dist/ in the source folder. */
export const UI_DIR = PACKAGED ? join(HERE, 'ui') : join(SOURCE, 'dist')

const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return p
  }
}

/**
 * Installed with npm (`npm install -g @msirghi/reef`) rather than by install.sh into
 * ~/.git-desk/app: npm then installs new versions, and they come from the person's registry.
 */
export const VIA_NPM = PACKAGED && real(HERE) !== real(APP_DIR) && existsSync(join(HERE, 'package.json'))

/** How this copy was installed, as Settings and `reef version` say it. */
export const CHANNEL: 'npm' | 'archive' | 'source' = VIA_NPM ? 'npm' : PACKAGED ? 'archive' : 'source'

/** The script that starts this Reef again after an update: npm replaces it where it lies. */
export const APP_ENTRY = VIA_NPM ? join(HERE, 'git-desk.mjs') : join(APP_DIR, 'git-desk.mjs')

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

/** Latest released version, asked from GitHub (or npm, for an npm install) at most once a day, or when forced. */
export async function latestVersion(force = false): Promise<string | null> {
  const cached = readJson<Check | null>(CHECK_FILE, null)
  if (!force && cached && Date.now() - cached.checkedAt < DAY) return cached.latest
  if (VIA_NPM) {
    try {
      const latest = await npmLatest()
      writeJson(CHECK_FILE, { checkedAt: Date.now(), latest })
      return latest
    } catch {
      return cached?.latest ?? null // npm or its registry unreachable: keep what we knew
    }
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'git-desk' },
      signal: AbortSignal.timeout(8000),
    })
    const latest = res.ok ? ((await res.json()) as { tag_name: string }).tag_name.replace(/^v/, '') : null
    writeJson(CHECK_FILE, { checkedAt: Date.now(), latest })
    return latest
  } catch {
    return cached?.latest ?? null // offline: keep what we knew
  }
}

/** A release's notes as Settings shows them: no install lines, no commit-type prefixes. */
export function cleanNotes(body: string): string {
  return body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^(Update|First install):/.test(l) && !/^\s*Co-Authored-By:/i.test(l))
    .join('\n')
    .replace(/^(\s*- (?:\*\*)?)[a-z]+(?:\([^)]*\))?!?: (\S)/gm, (_, lead: string, c: string) => lead + c.toUpperCase())
    .trim()
}

/** The latest releases on GitHub, newest first: asked at most every few hours, or when forced. */
export async function releaseNotes(force = false): Promise<ReleaseNote[]> {
  type Cache = { checkedAt: number; notes: ReleaseNote[] }
  const cached = readJson<Cache | null>(NOTES_FILE, null)
  // A version newer than the list (just updated) means the list is old.
  const stale = !cached?.notes.length || newer(VERSION, cached.notes[0].version)
  if (!force && cached && !stale && Date.now() - cached.checkedAt < NOTES_MS) return cached.notes
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=${NOTES_COUNT}`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'git-desk' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
    const list = (await res.json()) as {
      tag_name: string
      published_at: string
      body: string | null
      html_url: string
      draft: boolean
      prerelease: boolean
    }[]
    const notes = list
      .filter((r) => !r.draft && !r.prerelease)
      .map((r) => ({
        version: r.tag_name.replace(/^v/, ''),
        date: r.published_at,
        body: cleanNotes(r.body ?? ''),
        url: r.html_url,
      }))
    writeJson(NOTES_FILE, { checkedAt: Date.now(), notes })
    return notes
  } catch (e) {
    if (cached) return cached.notes // offline: what we knew
    throw e
  }
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile(cmd, args, (err, _out, stderr) => (err ? reject(new Error(stderr.trim() || err.message)) : resolve())),
  )
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { 'user-agent': 'git-desk' }, signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`Download failed (${res.status}) from ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

/** The hash in a `shasum -a 256` line ("<hex>  git-desk.tgz"). */
export function parseChecksum(text: string): string {
  const m = /^([0-9a-f]{64})\b/i.exec(text.trim())
  if (!m) throw new Error('The release checksum file is not a SHA-256')
  return m[1].toLowerCase()
}

/** Throws unless the archive's SHA-256 is the expected one. */
export function verifyChecksum(archive: Buffer, expected: string) {
  const actual = createHash('sha256').update(archive).digest('hex')
  if (actual !== expected)
    throw new Error(
      `The archive does not match its checksum (expected ${expected}, got ${actual}). Nothing was installed.`,
    )
}

/**
 * Refuses a release that is not newer than the running one: an old release is still signed,
 * and whoever could move "latest" back to it would bring back what it got wrong.
 */
export function checkNewer(tag: string, current = VERSION): string {
  const version = tag.replace(/^v/, '')
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`“${tag}” is not a release version. Nothing was installed.`)
  if (!newer(version, current))
    throw new Error(`Reef ${current} is up to date (the latest release is ${version}). Nothing was installed.`)
  return version
}

/** The latest release's archive, checked against its checksum and its signature. */
async function downloadLatest(): Promise<{ archive: Buffer; version: string }> {
  // Both files from one tag: "latest" could move between two requests.
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'git-desk' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Could not find the latest release (${res.status})`)
  const { tag_name: tag } = (await res.json()) as { tag_name: string }
  const version = checkNewer(tag)
  const base = `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}`
  let expected: string
  try {
    expected = parseChecksum((await download(`${base}/git-desk.tgz.sha256`)).toString('utf8'))
  } catch (e) {
    throw new Error(`Release ${tag} has no usable checksum, so it was not installed: ${(e as Error).message}`)
  }
  let signature: string
  try {
    signature = (await download(`${base}/git-desk.tgz.sig`)).toString('utf8')
  } catch (e) {
    throw new Error(`Release ${tag} is not signed, so it was not installed: ${(e as Error).message}`)
  }
  const archive = await download(`${base}/git-desk.tgz`)
  verifyChecksum(archive, expected)
  checkSignature(archive, signature)
  return { archive, version }
}

/** A release archive from disk, checked against the .sha256 and .sig next to it. */
export function checkedLocal(path: string, unsigned = false, keys: readonly string[] = RELEASE_KEYS): Buffer {
  const bytes = readFileSync(path)
  const sum = `${path}.sha256`
  if (existsSync(sum)) verifyChecksum(bytes, parseChecksum(readFileSync(sum, 'utf8')))
  const sig = `${path}.sig`
  if (existsSync(sig)) checkSignature(bytes, readFileSync(sig, 'utf8'), keys)
  else if (!unsigned)
    throw new Error(
      `There is no signature next to the archive (${sig}), so it was not installed. Your own build? Add --unsigned.`,
    )
  return bytes
}

/**
 * Install a release archive into ~/.git-desk/app. `source` is a local .tgz path, or
 * omitted for the latest release on GitHub. Returns the installed version.
 * The latest release is always checked against its checksum and its signature. A local
 * archive needs `<archive>.sig` next to it, unless `unsigned` (your own build); its
 * `<archive>.sha256` is checked when it lies there too.
 */
export async function install(source?: string, opts: { unsigned?: boolean } = {}): Promise<string> {
  if (VIA_NPM) {
    if (source) throw new Error('This Reef was installed with npm: install an archive with install.sh instead.')
    const latest = await npmLatest()
    if (!latest) throw new Error('npm did not say which version of Reef is the latest.')
    const version = checkNewer(latest)
    await npmInstall(version)
    writeJson(CHECK_FILE, { checkedAt: Date.now(), latest: version })
    return version
  }
  // Unpack next to the app (same disk), so the final rename is atomic.
  ensureHome()
  const work = mkdtempSync(join(HOME_DIR, 'tmp-'))
  try {
    // What is unpacked is the copy that was checked, never the file again.
    const archive = join(work, 'git-desk.tgz')
    const latest = source ? null : await downloadLatest()
    writeFileSync(archive, latest ? latest.archive : checkedLocal(source!, opts.unsigned))
    await run('tar', ['-xzf', archive, '--no-same-owner', '-C', work])
    const unpacked = join(work, 'git-desk')
    if (!existsSync(join(unpacked, 'git-desk.mjs')) || !existsSync(join(unpacked, 'ui', 'index.html')))
      throw new Error('This archive is not a Reef release')
    const version = readFileSync(join(unpacked, 'VERSION'), 'utf8').trim()
    // the signed archive must be the release it was published as, not an older one renamed
    if (latest && version !== latest.version)
      throw new Error(`The archive holds Reef ${version}, not ${latest.version}. Nothing was installed.`)

    // Swap in one step, keeping the previous version until the new one is in place.
    const old = `${APP_DIR}.old`
    rmSync(old, { recursive: true, force: true })
    if (existsSync(APP_DIR)) renameSync(APP_DIR, old)
    renameSync(unpacked, APP_DIR)
    rmSync(old, { recursive: true, force: true })
    writeJson(CHECK_FILE, { checkedAt: Date.now(), latest: version })
    try {
      ensureReefCommand()
    } catch {
      // the new version adds it when it starts
    }
    return version
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
