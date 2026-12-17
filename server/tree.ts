// Every file of a repository (tracked, plus new files git doesn't ignore), and a search
// through their text, for the Files tab.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { GrepHit } from '../shared/types.ts'
import type { RepoRef } from './repos.ts'

const MAX_FILES = 50_000
const MAX_HITS = 500

function run(cwd: string, args: string[], timeout: number): Promise<string> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, timeout, maxBuffer: 64 * 1024 * 1024 }, (_err, stdout) =>
      // grep exits 1 when nothing is found; a timeout gives what came so far
      resolve(stdout ?? ''),
    )
  })
}

export async function allFiles(repo: RepoRef): Promise<{ files: string[]; cut: boolean }> {
  const out = await run(repo.path, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], 20_000)
  const seen = new Set<string>()
  for (const p of out.split('\0')) {
    // a file deleted but not yet committed is still in the index
    if (p && !seen.has(p) && existsSync(join(repo.path, p))) seen.add(p)
    if (seen.size >= MAX_FILES) break
  }
  return { files: [...seen].sort(), cut: seen.size >= MAX_FILES }
}

export interface GrepOptions {
  q: string
  caseSensitive: boolean
  word: boolean
  regex: boolean
  /** Only paths that contain this, e.g. "src/" or ".tsx". */
  path: string
}

export async function grepRepo(repo: RepoRef, o: GrepOptions): Promise<{ hits: GrepHit[]; cut: boolean }> {
  if (!o.q.trim()) return { hits: [], cut: false }
  const args = ['grep', '-n', '--column', '-I', '--untracked', '--full-name', '--no-color']
  if (!o.caseSensitive) args.push('-i')
  if (o.word) args.push('-w')
  args.push(o.regex ? '-E' : '-F', '-e', o.q, '--')
  const glob = o.path.trim()
  args.push(glob ? `*${glob.replace(/[*?[\]]/g, '')}*` : '.')
  const out = await run(repo.path, args, 15_000)
  const hits: GrepHit[] = []
  let cut = false
  for (const l of out.split('\n')) {
    const m = /^(.+?):(\d+):(\d+):(.*)$/.exec(l)
    if (!m) continue
    if (hits.length >= MAX_HITS) {
      cut = true
      break
    }
    hits.push({ path: m[1], line: Number(m[2]), column: Number(m[3]), text: m[4].slice(0, 300) })
  }
  return { hits, cut }
}
