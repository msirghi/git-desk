// Reef's version, and updates through npm. Reef is installed with `npm install -g @msirghi/reef`;
// npm puts new versions in place, from the registry in the person's .npmrc (npm.ts). What changed
// in each version comes from the GitHub releases of the repository: their text only.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ReleaseNote } from '../../shared/types/index.ts'
import { HOME_DIR, readJson, writeJson } from '../storage/index.ts'
import { npmInstall, npmLatest } from './npm.ts'

declare const __REEF_VERSION__: string | undefined

export const REPO = process.env.REEF_REPO ?? 'msirghi/reef'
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
  typeof __REEF_VERSION__ === 'string'
    ? __REEF_VERSION__
    : (JSON.parse(readFileSync(join(SOURCE, 'package.json'), 'utf8')) as { version: string }).version

/** True for the npm package; false when running from the source folder. */
export const PACKAGED = existsSync(join(HERE, 'ui', 'index.html'))

/** Where the built UI is: next to the bundle, or dist/ in the source folder. */
export const UI_DIR = PACKAGED ? join(HERE, 'ui') : join(SOURCE, 'dist')

/** How this copy runs, as Settings and `reef version` say it. */
export const CHANNEL: 'npm' | 'source' = PACKAGED ? 'npm' : 'source'

/** The script that starts this Reef again after an update: npm replaces it where it lies. */
export const APP_ENTRY = join(HERE, 'reef.mjs')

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

/** The latest version on the person's npm registry, asked at most once a day (or when forced). */
export async function latestVersion(force = false): Promise<string | null> {
  const cached = readJson<Check | null>(CHECK_FILE, null)
  if (!force && cached && Date.now() - cached.checkedAt < DAY) return cached.latest
  try {
    const latest = await npmLatest()
    writeJson(CHECK_FILE, { checkedAt: Date.now(), latest })
    return latest
  } catch {
    return cached?.latest ?? null // npm or its registry unreachable: keep what we knew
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
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'reef' },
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

/**
 * Refuses a release that is not newer than the running one: an old release is still on npm,
 * and whoever could move "latest" back to it would bring back what it got wrong.
 */
export function checkNewer(tag: string, current = VERSION): string {
  const version = tag.replace(/^v/, '')
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`“${tag}” is not a release version. Nothing was installed.`)
  if (!newer(version, current))
    throw new Error(`Reef ${current} is up to date (the latest release is ${version}). Nothing was installed.`)
  return version
}

/** Installs the latest version with npm. Returns the installed version. */
export async function install(): Promise<string> {
  const latest = await npmLatest()
  if (!latest) throw new Error('npm did not say which version of Reef is the latest.')
  const version = checkNewer(latest)
  await npmInstall(version)
  writeJson(CHECK_FILE, { checkedAt: Date.now(), latest: version })
  return version
}
