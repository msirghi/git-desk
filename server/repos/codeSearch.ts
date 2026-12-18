// Search the code of every repository at once (git grep on the files as they are now,
// new files included), for the ⇧U search.
import type { CodeHit } from '../../shared/types/index.ts'
import { gitRun } from '../git/index.ts'
import { listRepos } from './scan.ts'
import type { RepoRef } from '../git/index.ts'

const PER_REPO = 15
const TOTAL = 60

async function grep(repo: RepoRef, q: string): Promise<CodeHit[]> {
  // exit 1 is "nothing found"; a timeout gives what came so far
  const { stdout } = await gitRun(
    repo.path,
    ['grep', '-n', '-I', '-i', '-F', '--untracked', '--max-count=3', '--full-name', '-e', q, '--', '.'],
    { timeoutMs: 8_000, maxBuffer: 8 * 1024 * 1024 },
  )
  const hits: CodeHit[] = []
  for (const l of stdout.split('\n')) {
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
  return hits
}

export async function codeSearch(q: string): Promise<CodeHit[]> {
  const query = q.trim()
  if (query.length < 3) return []
  const all = await Promise.all((await listRepos()).map((r) => grep(r, query)))
  return all.flat().slice(0, TOTAL)
}
