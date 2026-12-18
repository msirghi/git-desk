// The app as a whole: the repository list, settings, folders, search, updates.
import { autostartOn, autostartSupported, setAutostart } from '../autostart.ts'
import { deleteMerged } from '../branches.ts'
import { codeSearch } from '../codeSearch.ts'
import { scheduleFetch } from '../fetcher.ts'
import { listFolders, pickFolder, suggestFolders } from '../folders.ts'
import { cleanupList, removeWorktrees } from '../housekeeping.ts'
import { countRepos, findRepo, listRepos, searchAll, summarize } from '../repos.ts'
import { HttpError, eventStream, get, obj, post, str, strs, type Route } from '../router.ts'
import { scheduleSnapshots } from '../snapshots.ts'
import { addRoot, readConfig, removeRoot, setFetchEvery, setSnapshotEvery } from '../store.ts'
import { PACKAGED, VERSION, install, latestVersion, newer, releaseNotes } from '../update.ts'
import { mutateRepository } from '../repository.ts'
import { subscribe } from '../watch.ts'

export const appRoutes: Route[] = [
  get('/api/repos', async () => Promise.all((await listRepos(true)).map(summarize))),
  get('/api/config', () => readConfig()),
  get('/api/code-search', (c) => codeSearch(c.q.get('q') ?? '')),
  get('/api/search', (c) => searchAll(c.q.get('q') ?? '')),

  get('/api/version', async (c) => {
    const latest = await latestVersion(c.q.has('check'))
    return { current: VERSION, latest, updateAvailable: !!latest && newer(latest, VERSION), canUpdate: PACKAGED }
  }),
  get('/api/releases', (c) => releaseNotes(c.q.has('refresh'))),
  post('/api/update', async (c) => {
    if (!PACKAGED) throw new HttpError(409, 'Running from the source folder: update it with git pull')
    const version = await install()
    setTimeout(c.onRestart, 200) // let the response reach the browser first
    return { version }
  }),

  get('/api/autostart', () => ({ supported: autostartSupported, on: autostartOn() })),
  post('/api/autostart', (c) => ({ supported: true, on: setAutostart(c.body.on === true, c.port) })),

  post('/api/config/snapshots', (c) => {
    const config = setSnapshotEvery(Number(c.body.minutes))
    scheduleSnapshots()
    return config
  }),
  post('/api/config/fetch', (c) => {
    const config = setFetchEvery(Number(c.body.minutes))
    scheduleFetch()
    return config
  }),
  post('/api/config/roots', async (c) => {
    const path = str(c.body.path, 'path')
    if (c.body.remove) return removeRoot(path)
    const config = addRoot(path)
    return { ...config, found: await countRepos(config.added) }
  }),

  get('/api/folders', () => listFolders()),
  get('/api/folders/suggestions', () => suggestFolders()),
  post('/api/folders/pick', async () => ({ path: await pickFolder() })),

  get('/api/cleanup', () => cleanupList()),
  post('/api/cleanup', async (c) => {
    const deleted: Record<string, string[]> = {}
    for (const id of strs(c.body.repoIds)) {
      const repo = await findRepo(id)
      deleted[id] = await mutateRepository(repo, () => deleteMerged(repo))
    }
    const removed: Record<string, string[]> = {}
    for (const [id, paths] of Object.entries(obj(c.body.worktrees) ?? {}))
      if (Array.isArray(paths)) {
        const repo = await findRepo(id)
        removed[id] = await mutateRepository(repo, () => removeWorktrees(repo, strs(paths)))
      }
    return { deleted, removed }
  }),

  // Server-sent events: a repository's id whenever its files change (for "the agent went quiet").
  get('/api/activity', async (c) => {
    const repos = await listRepos()
    return eventStream(c, (emit) => {
      const stops = repos.map((r) => subscribe(r, () => emit(r.id)))
      return () => stops.forEach((s) => s())
    })
  }),
]
