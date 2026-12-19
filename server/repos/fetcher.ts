// Background fetch: every few minutes (Settings), fetch every repository so "behind"
// counts are current without pressing Fetch. Quiet: a failing remote is skipped.
import { NO_HOOKS, backgroundAllowed, git, mutateRepository, inBackground, ownedByMe } from '../git/index.ts'
import { listRepos } from './scan.ts'
import { readConfig } from '../storage/index.ts'

let timer: NodeJS.Timeout | null = null
let running = false
export let lastFetch: string | null = null

async function fetchAll() {
  if (running) return
  running = true
  try {
    const all = await listRepos()
    const owned = await Promise.all(all.map(ownedByMe))
    const repos = all.filter((r, i) => owned[i] && backgroundAllowed(r.path))
    for (let i = 0; i < repos.length; i += 4)
      await Promise.all(
        repos
          .slice(i, i + 4)
          .map((r) =>
            mutateRepository(r, () =>
              git(r.path, [...NO_HOOKS, 'fetch', '--all', '--prune', '--quiet', '--no-recurse-submodules'], 120_000),
            ).catch(() => {}),
          ),
      )
    lastFetch = new Date().toISOString()
  } finally {
    running = false
  }
}

/** (Re)starts the schedule from the saved setting. */
export function scheduleFetch() {
  if (timer) clearInterval(timer)
  timer = null
  const minutes = readConfig().fetchEvery
  if (minutes > 0) {
    timer = inBackground(() => setInterval(() => void fetchAll(), minutes * 60_000))
    timer.unref()
  }
}
