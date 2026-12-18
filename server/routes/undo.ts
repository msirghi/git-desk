// Getting work back: the reflog, snapshots of changed files, and checkpoints.
import { clearCheckpoint, getCheckpoint, setCheckpoint, sinceCheckpoint } from '../checkpoint.ts'
import { repoChange, repoGet, repoPost, str, type Route } from '../router.ts'
import { restoreFromSnapshot, snapshotDiff, snapshotStep, snapshotsOf, takeSnapshot, undoStep } from '../snapshots.ts'
import { reflogOf, restoreTo } from '../undo.ts'

export const undoRoutes: Route[] = [
  repoGet('reflog', (repo) => reflogOf(repo)),
  repoChange('restore', (repo, c) => restoreTo(repo, str(c.body.hash, 'hash'))),

  repoGet('snapshots', (repo) => snapshotsOf(repo)),
  repoGet('snapshot-diff', (repo, c) => snapshotDiff(repo, c.q.get('hash') ?? '')),
  repoGet('snapshot-step', (repo, c) => snapshotStep(repo, c.q.get('hash') ?? '')),
  repoPost('snapshot', async (repo) => ({ snapshot: await takeSnapshot(repo) })),
  repoChange('snapshot-undo', (repo, c) => undoStep(repo, str(c.body.hash, 'hash'))),
  repoChange('snapshot-restore', (repo, c) =>
    restoreFromSnapshot(repo, str(c.body.hash, 'hash'), str(c.body.path, 'path')),
  ),

  repoGet('checkpoint', async (repo) => ({ checkpoint: await getCheckpoint(repo) })),
  repoPost('checkpoint', async (repo, c) => {
    if (c.body.clear !== true) return { checkpoint: await setCheckpoint(repo) }
    await clearCheckpoint(repo)
    return { checkpoint: null }
  }),
  repoGet('since-checkpoint', (repo) => sinceCheckpoint(repo)),
]
