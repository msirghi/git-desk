// Search the code of every repository at once (git grep on the files as they are now,
// new files included), for the ⇧U search.
import { execFile } from 'node:child_process'
import type { CodeHit } from '../shared/types.ts'
import { listRepos, type RepoRef } from './repos.ts'

const PER_REPO = 15
const TOTAL = 60

function grep(repo: RepoRef, q: string): Promise<CodeHit[]> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['grep', '-n', '-I', '-i', '-F', '--untracked', '--max-count=3', '--full-name', '-e', q, '--', '.'],
      { cwd: repo.path, timeout: 8_000, maxBuffer: 8 * 1024 * 1024 },
      (_err, stdout) => {
        // exit 1 is "nothing found"; a timeout gives what came so far
        const hits: CodeHit[] = []
        for (const l of (stdout ?? '').split('\n')) {
          const m = /^(.+?):(\d+):(.*)$/.exec(l)
          if (!m) continue
          hits.push({
            repoId: repo.id,
            repoName: repo.name,
            path: m[1],
            line: Number(m[2]),
            text: m[3].trim().slice(0, 200),
          })
          if (hits.length >= PER_REPO) break
        }
        resolve(hits)
      },
    )
  })
}

export async function codeSearch(q: string): Promise<CodeHit[]> {
  const query = q.trim()
  if (query.length < 3) return []
  const all = await Promise.all(listRepos().map((r) => grep(r, query)))
  return all.flat().slice(0, TOTAL)
}
