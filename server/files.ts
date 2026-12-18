// One file at a time: its text (to show lines around a change), blame, history, and
// opening it in the editor. Every path is checked against the repository first.
import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { BlameLine, Commit, EditorId } from '../shared/types.ts'
import { GitError, LOG_FORMAT, git, gitBytes, parseLog } from './git.ts'
import { verifyRef, type RepoRef } from './repository.ts'
import { checkPath, inTree } from './repoPaths.ts'
export { checkPath, inTree } from './repoPaths.ts'

const MAX_BYTES = 4 * 1024 * 1024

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
  const out = await git(
    repo.path,
    ['--literal-pathspecs', 'log', '--follow', '-n', '200', LOG_FORMAT, '--', checkPath(path)],
    60_000,
  )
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

/** Opened in the app the system picks for them: what they hold is only looked at, never run. */
const VIEW_ONLY = new Set(
  'png jpg jpeg gif webp bmp tif tiff heic ico avif pdf mp3 m4a wav flac ogg aac mp4 m4v mov webm mkv avi'.split(' '),
)
/** Never handed to xdg-open: it would start them, or what they point at. */
const LAUNCHES = new Set('desktop appimage jar run bin exe msi deb rpm flatpakref'.split(' '))

/**
 * How the system's own app opens a file of a repository, which anyone may have written. The
 * system's choice for a .command, .app, .terminal, .scpt or .py is to run it, so on macOS only
 * pictures, PDFs and media go to their app and everything else to the text editor (open -t);
 * on Linux, where xdg-open has no such switch, a program or launcher is refused.
 */
export function systemOpen(
  file: string,
  how: { platform?: NodeJS.Platform; isFile: boolean; executable: boolean },
): [string, string[]] {
  const platform = how.platform ?? process.platform
  if (!how.isFile) throw new GitError('Only a file opens in the default app')
  const ext = /\.([^./\\]+)$/.exec(file)?.[1]?.toLowerCase() ?? ''
  if (platform === 'darwin') return ['open', VIEW_ONLY.has(ext) && !how.executable ? [file] : ['-t', file]]
  if (how.executable || LAUNCHES.has(ext))
    throw new GitError('This file is a program: Reef does not start it. Pick an editor in Settings to open it.')
  return ['xdg-open', [file]]
}

/** Opens the file at a line in the chosen editor: its command-line launcher, or the app. */
export async function openInEditor(repo: RepoRef, path: string, line: number, editor: EditorId): Promise<void> {
  const e = EDITORS[editor]
  if (!e) throw new GitError('Unknown editor')
  const file = inTree(repo, path)
  const n = Number.isInteger(line) && line > 0 ? line : 1
  if (editor === 'system') {
    const st = statSync(file)
    const [cmd, args] = systemOpen(file, { isFile: st.isFile(), executable: (st.mode & 0o111) !== 0 })
    if (await run(cmd, args)) return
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
