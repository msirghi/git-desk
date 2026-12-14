// Everything Git Desk keeps on disk, in ~/.git-desk: which folders to scan, which diffs
// were marked as viewed, and the access token. Nothing leaves this machine.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { RepoSettings } from '../shared/types.ts'

export const HOME_DIR = process.env.GIT_DESK_HOME ?? join(homedir(), '.git-desk')
const CONFIG = join(HOME_DIR, 'config.json')
const REVIEWED = join(HOME_DIR, 'reviewed.json')
const TOKEN = join(HOME_DIR, 'token')

export class RootError extends Error {}

export interface Config {
  /** Folders scanned for repositories (the folder itself and two levels below). */
  roots: string[]
  /** Last folder chosen in Finder / Explorer: the picker opens there next time. */
  lastPicked?: string
  /** Fetch every repository in the background this often, in minutes; 0 = never. */
  fetchEvery: number
  /** Save a snapshot of changed files this often, in minutes; 0 = never. */
  snapshotEvery: number
  /** Per repository path. */
  repos: Record<string, RepoSettings>
}

function ensureDir() {
  if (!existsSync(HOME_DIR)) mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 })
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

function writeJson(file: string, data: unknown) {
  ensureDir()
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
}

export function expandHome(p: string): string {
  return resolve(p.replace(/^~(?=$|\/)/, homedir()))
}

export function readConfig(): Config {
  const c = readJson<Partial<Config>>(CONFIG, {})
  return {
    roots: Array.isArray(c.roots) ? c.roots : [],
    lastPicked: typeof c.lastPicked === 'string' ? c.lastPicked : undefined,
    fetchEvery: typeof c.fetchEvery === 'number' && c.fetchEvery >= 0 ? c.fetchEvery : 0,
    snapshotEvery: typeof c.snapshotEvery === 'number' && c.snapshotEvery >= 0 ? c.snapshotEvery : 0,
    repos: c.repos && typeof c.repos === 'object' ? c.repos : {},
  }
}

export function rememberPicked(path: string) {
  writeJson(CONFIG, { ...readConfig(), lastPicked: path })
}

/** Adds a folder to scan; returns the config and the folder as saved (absolute). */
export function addRoot(path: string): Config & { added: string } {
  const c = readConfig()
  const abs = expandHome(path.trim()).replace(/\/+$/, '') || '/'
  let isDir = false
  try {
    isDir = statSync(abs).isDirectory()
  } catch {
    /* missing */
  }
  if (!isDir) throw new RootError(`There is no folder at ${abs}`)
  const real = realpathSync.native(abs) // one spelling per folder, whatever case was typed
  if (!c.roots.includes(real)) c.roots.push(real)
  writeJson(CONFIG, c)
  return { ...c, added: real }
}

export function setFetchEvery(minutes: number): Config {
  const c = { ...readConfig(), fetchEvery: Math.max(0, Math.min(24 * 60, Math.round(minutes))) }
  writeJson(CONFIG, c)
  return c
}

export function setSnapshotEvery(minutes: number): Config {
  const c = { ...readConfig(), snapshotEvery: Math.max(0, Math.min(24 * 60, Math.round(minutes))) }
  writeJson(CONFIG, c)
  return c
}

export function repoSettings(path: string): RepoSettings {
  return readConfig().repos[path] ?? {}
}

export function setRepoSettings(path: string, s: RepoSettings): RepoSettings {
  const c = readConfig()
  // only what is given changes: a setting left out keeps its value
  const given = Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined))
  const next: RepoSettings = { ...c.repos[path], ...given }
  if (!next.prePush) delete next.prePush
  if (!next.checks?.length) delete next.checks
  if (!next.testUrl) delete next.testUrl
  if (next.testScope !== 'uncommitted') delete next.testScope
  if (!next.testNotes?.trim()) delete next.testNotes
  if (!next.testStart) delete next.testStart
  if (!next.testRounds) delete next.testRounds
  if (!next.testEnvs?.length) delete next.testEnvs
  writeJson(CONFIG, { ...c, repos: { ...c.repos, [path]: next } })
  return next
}

export function removeRoot(path: string): Config {
  const c = readConfig()
  c.roots = c.roots.filter((r) => r !== path)
  writeJson(CONFIG, c)
  return c
}

/** Token that the browser must present (as a cookie). Created once, kept private. */
export function readToken(): string {
  ensureDir()
  if (existsSync(TOKEN)) {
    const t = readFileSync(TOKEN, 'utf8').trim()
    if (t.length >= 32) return t
  }
  const t = randomBytes(24).toString('hex')
  writeFileSync(TOKEN, t + '\n', { mode: 0o600 })
  return t
}

type Reviewed = Record<string, string[]>
let reviewed: Reviewed | null = null

function load(): Reviewed {
  reviewed ??= readJson<Reviewed>(REVIEWED, {})
  return reviewed
}

const entry = (path: string, key: string) => `${key}:${path}`
const pathOf = (e: string) => e.slice(e.indexOf(':') + 1)

/** Marks are kept per scope: a repository's folder, or "pr:host/owner/name#n". One mark per file. */
export function isReviewed(scope: string, path: string, key: string): boolean {
  return load()[scope]?.includes(entry(path, key)) ?? false
}

/** The file was marked viewed once, but its diff has changed since. */
export function wasReviewed(scope: string, path: string): boolean {
  return load()[scope]?.some((e) => pathOf(e) === path) ?? false
}

export function setReviewed(scope: string, path: string, key: string, value: boolean) {
  const all = load()
  const kept = (all[scope] ?? []).filter((e) => pathOf(e) !== path)
  if (value) kept.push(entry(path, key))
  all[scope] = kept
  writeJson(REVIEWED, all)
}

/** Forget marks for files that are no longer changed, so the file does not grow forever. */
export function pruneReviewed(scope: string, live: { path: string }[]) {
  const all = load()
  const current = all[scope]
  if (!current?.length) return
  const paths = new Set(live.map((f) => f.path))
  const kept = current.filter((e) => paths.has(pathOf(e)))
  if (kept.length !== current.length) {
    all[scope] = kept
    writeJson(REVIEWED, all)
  }
}
