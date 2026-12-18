// One file at a time: its text (to show lines around a change), blame, history, and
// opening it in the editor. Every path is checked against the repository first.
import { spawn } from 'node:child_process'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import type { BlameLine, Commit, EditorId } from '../shared/types.ts'
import { GitError, LOG_FORMAT, git, gitBytes, parseLog } from './git.ts'
import { verifyRef, type RepoRef } from './repos.ts'

const MAX_BYTES = 4 * 1024 * 1024

export function checkPath(path: string): string {
  if (
    !path ||
    path.startsWith('-') ||
    path.startsWith('/') ||
    path.split(/[\\/]/).includes('..') ||
    path.includes('\0')
  )
    throw new GitError('Not a file in this repository')
  return path
}

/** Absolute path of a file in the working tree, refusing anything that leads outside it. */
export function inTree(repo: RepoRef, path: string): string {
  const full = join(repo.path, checkPath(path))
  if (!existsSync(full)) throw new GitError('The file is not there any more')
  const real = realpathSync(full)
  const root = realpathSync(repo.path)
  if (!real.startsWith(root + sep)) throw new GitError('Not a file in this repository')
  return real
}

/** The file's text as it is now (no rev) or at a commit, branch or stash. */
export async function fileText(repo: RepoRef, path: string, rev: string | null): Promise<string> {
  if (!rev) {
    const full = inTree(repo, path)
    if (statSync(full).size > MAX_BYTES) throw new GitError('The file is too large to show')
    return readFile(full, 'utf8')
  }
  const hash = await verifyRef(repo, rev)
  return git(repo.path, ['show', `${hash}:${checkPath(path)}`])
}

export const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
}

export const imageType = (path: string) => IMAGE_TYPES[path.split('.').pop()?.toLowerCase() ?? '']

/** An image's bytes, now or at a revision, to show it before and after. */
export async function imageBytes(repo: RepoRef, path: string, rev: string | null): Promise<Buffer> {
  if (!imageType(path)) throw new GitError('Not an image')
  if (!rev) {
    const full = inTree(repo, path)
    if (statSync(full).size > MAX_BYTES * 4) throw new GitError('The image is too large')
    return readFile(full)
  }
  const hash = await verifyRef(repo, rev)
  return gitBytes(repo.path, ['show', `${hash}:${checkPath(path)}`])
}

/** Who last changed each line; without rev, the working copy (uncommitted lines included). */
export async function blame(repo: RepoRef, path: string, rev: string | null): Promise<BlameLine[]> {
  const args = ['--literal-pathspecs', 'blame', '--porcelain']
  if (rev) args.push(await verifyRef(repo, rev))
  const out = await git(repo.path, [...args, '--', checkPath(path)], 60_000)
  const info = new Map<string, { author: string; time: string; summary: string }>()
  const lines: BlameLine[] = []
  let hash = ''
  let pending: { author?: string; time?: string; summary?: string } = {}
  for (const l of out.split('\n')) {
    const head = /^([0-9a-f]{40}) \d+ (\d+)/.exec(l)
    if (head) {
      hash = head[1]
      pending = {}
      continue
    }
    if (l.startsWith('author ')) pending.author = l.slice(7)
    else if (l.startsWith('author-time ')) pending.time = new Date(Number(l.slice(12)) * 1000).toISOString()
    else if (l.startsWith('summary ')) pending.summary = l.slice(8)
    else if (l.startsWith('\t')) {
      if (!info.has(hash) && pending.author !== undefined)
        info.set(hash, { author: pending.author, time: pending.time ?? '', summary: pending.summary ?? '' })
      const i = info.get(hash) ?? { author: '', time: '', summary: '' }
      const uncommitted = /^0+$/.test(hash)
      lines.push({
        hash: uncommitted ? '' : hash,
        author: uncommitted ? 'You' : i.author,
        time: i.time,
        summary: uncommitted ? 'Not committed yet' : i.summary,
        text: l.slice(1),
      })
    }
  }
  return lines
}

/** Commits that touched the file, following renames. */
export async function history(repo: RepoRef, path: string): Promise<Commit[]> {
  const out = await git(repo.path, ['--literal-pathspecs', 'log', '--follow', '-n', '200', LOG_FORMAT, '--', checkPath(path)], 60_000)
  return parseLog(out)
}

const EDITORS: Record<EditorId, { cli: string; args: (file: string, line: number) => string[]; app: string }> = {
  webstorm: { cli: 'webstorm', args: (f, n) => ['--line', String(n), f], app: 'WebStorm' },
  idea: { cli: 'idea', args: (f, n) => ['--line', String(n), f], app: 'IntelliJ IDEA' },
  vscode: { cli: 'code', args: (f, n) => ['-g', `${f}:${n}`], app: 'Visual Studio Code' },
  cursor: { cli: 'cursor', args: (f, n) => ['-g', `${f}:${n}`], app: 'Cursor' },
  zed: { cli: 'zed', args: (f, n) => [`${f}:${n}`], app: 'Zed' },
  system: { cli: '', args: (f) => [f], app: '' },
}

function run(cmd: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' })
    child.once('error', () => resolve(false))
    child.once('spawn', () => {
      child.unref()
      resolve(true)
    })
  })
}

/** Opens the file at a line in the chosen editor: its command-line launcher, or the app. */
export async function openInEditor(repo: RepoRef, path: string, line: number, editor: EditorId): Promise<void> {
  const e = EDITORS[editor]
  if (!e) throw new GitError('Unknown editor')
  const file = inTree(repo, path)
  const n = Number.isInteger(line) && line > 0 ? line : 1
  if (editor === 'system') {
    if (await run(process.platform === 'darwin' ? 'open' : 'xdg-open', [file])) return
    throw new GitError('Could not open the file')
  }
  if (await run(e.cli, e.args(file, n))) return
  if (process.platform === 'darwin') {
    // No launcher on PATH: start the app itself (JetBrains apps take --line through --args).
    const args =
      editor === 'webstorm' || editor === 'idea' ? ['-na', e.app, '--args', ...e.args(file, n)] : ['-a', e.app, file]
    const ok = await new Promise<boolean>((resolve) => {
      const child = spawn('open', args, { stdio: 'ignore' })
      child.once('error', () => resolve(false))
      child.once('close', (code) => resolve(code === 0))
    })
    if (ok) return
  }
  throw new GitError(`${e.app} was not found. Pick another editor in Settings.`)
}
