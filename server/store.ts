// Everything Git Desk keeps on disk, in ~/.git-desk: which folders to scan, which diffs
// were marked as viewed, and the access token. Nothing leaves this machine.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

export const HOME_DIR = process.env.GIT_DESK_HOME ?? join(homedir(), '.git-desk')
const CONFIG = join(HOME_DIR, 'config.json')
const REVIEWED = join(HOME_DIR, 'reviewed.json')
const TOKEN = join(HOME_DIR, 'token')

export interface Config {
  /** Folders scanned for repositories (the folder itself and two levels below). */
  roots: string[]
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
  return { roots: Array.isArray(c.roots) ? c.roots : [] }
}

export function addRoot(path: string): Config {
  const c = readConfig()
  const abs = expandHome(path)
  if (!c.roots.includes(abs)) c.roots.push(abs)
  writeJson(CONFIG, c)
  return c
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

export function isReviewed(repoPath: string, path: string, key: string): boolean {
  return load()[repoPath]?.includes(entry(path, key)) ?? false
}

export function setReviewed(repoPath: string, path: string, key: string, value: boolean) {
  const all = load()
  const set = new Set(all[repoPath] ?? [])
  if (value) set.add(entry(path, key))
  else set.delete(entry(path, key))
  all[repoPath] = [...set]
  writeJson(REVIEWED, all)
}

/** Forget marks for diffs that no longer exist, so the file does not grow forever. */
export function pruneReviewed(repoPath: string, liveEntries: { path: string; key: string }[]) {
  const all = load()
  const current = all[repoPath]
  if (!current?.length) return
  const live = new Set(liveEntries.map((e) => entry(e.path, e.key)))
  const kept = current.filter((e) => live.has(e))
  if (kept.length !== current.length) {
    all[repoPath] = kept
    writeJson(REVIEWED, all)
  }
}
