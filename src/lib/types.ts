// Types the UI shares between features: the desk state every page reads (app/DeskContext).
import type { PullLists, RepoSummary, SyncOp } from '../../shared/types/index.ts'
import type { Toast } from './notify'

export interface Desk {
  repos: RepoSummary[] | null
  /** The repositories shown are the last session's, until the first fresh answer. */
  stale: boolean
  roots: string[]
  locked: boolean
  busy: Record<string, SyncOp | undefined>
  toasts: Toast[]
  version: number
  bump: () => void
  repoVersion: (repoId: string) => number
  bumpRepo: (repoId: string) => void
  sync: (id: string, op: SyncOp) => Promise<void>
  syncAll: (op: SyncOp) => Promise<void>
  createBranch: (id: string, name: string, hash: string) => Promise<boolean>
  /** Runs a history change (cherry-pick, revert, rebase, stash); conflicts send you to Changes. */
  rewrite: (
    id: string,
    run: () => Promise<RepoSummary | { conflicts: boolean; summary: RepoSummary }>,
    done: string,
  ) => Promise<boolean>
  addRoot: (path: string) => Promise<void>
  removeRoot: (path: string) => Promise<void>
  toast: (text: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  /** Pull requests that involve you (null until loaded); pullsError when gh is missing or fails. */
  pulls: PullLists | null
  pullsError: string | null
  loadPulls: (refresh?: boolean) => Promise<void>
}
