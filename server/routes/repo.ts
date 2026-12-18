// One repository's Git work: status, history, branches, commits, stashes, conflicts, tags.
// A change that returns nothing else answers with the repository's fresh summary.
import type { RebaseStep, SyncOp } from '../../shared/types.ts'
import { deleteBranch, deleteMerged, listBranches, switchBranch } from '../branches.ts'
import { commitChanges, lastCommit, undoLastCommit } from '../commit.ts'
import { conflictsOf, finishOp, markResolved, resolveConflict } from '../conflicts.ts'
import { commitStyle } from '../housekeeping.ts'
import { checkedPush } from '../push.ts'
import { mergePreview } from '../mergePreview.ts'
import {
  changesOf,
  commitDetail,
  commitsOf,
  compare,
  createBranch,
  markReviewed,
  stashAction,
  stashDiff,
  stashes,
  summarize,
  sync,
  worktrees,
} from '../repos.ts'
import { cherryPick, createStash, rebase, revertCommit } from '../rewrite.ts'
import { eventStream, obj, oneOf, repoChange, repoGet, repoPost, strs, str, text, type Route } from '../router.ts'
import { repoSettings, setRepoSettings } from '../store.ts'
import { createTag, deleteTag, pushTag, tagsOf } from '../tasks.ts'
import { subscribe } from '../watch.ts'

const OPS: SyncOp[] = ['fetch', 'pull', 'push']

export const repoRoutes: Route[] = [
  repoGet('summary', (repo) => summarize(repo)),
  repoGet('changes', (repo) => changesOf(repo)),
  repoGet('compare', (repo, c) => compare(repo, c.q.get('from') ?? '', c.q.get('to') ?? '')),
  repoGet('commits', (repo, c) => commitsOf(repo, c.q.get('q') ?? '', 300, c.q.get('all') === '1')),
  repoGet('commits/:hash', (repo, c) => commitDetail(repo, c.params.hash)),
  repoGet('worktrees', (repo) => worktrees(repo)),
  repoGet('merge-preview', (repo) => mergePreview(repo)),
  repoGet('commit-style', (repo) => commitStyle(repo)),
  repoGet('settings', (repo) => repoSettings(repo.path)),
  // Server-sent events: "change" whenever files in the repository change.
  repoGet('watch', (repo, c) => eventStream(c, (emit) => subscribe(repo, () => emit('change')))),

  repoChange('sync', async (repo, c) => {
    const op = oneOf(c.body.op, 'op', OPS, 'Unknown operation')
    if (op === 'push') await checkedPush(repo)
    else await sync(repo, op)
  }),
  repoPost('reviewed', (repo, c) => {
    markReviewed(repo, str(c.body.path, 'path'), str(c.body.key, 'key'), c.body.value === true)
    return { ok: true }
  }),

  // Commits
  repoPost('commit', async (repo, c) => {
    const b = c.body
    const hunks: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(obj(b.hunks) ?? {})) if (Array.isArray(v)) hunks[k] = strs(v)
    const hash = await commitChanges(repo, {
      message: str(b.message, 'message'),
      paths: strs(b.paths),
      hunks,
      amend: b.amend === true,
    })
    if (b.push === true) await checkedPush(repo)
    return { hash, summary: await summarize(repo) }
  }),
  repoGet('last-commit', (repo) => lastCommit(repo)),
  repoChange('undo-commit', (repo) => undoLastCommit(repo)),
  repoPost('cherry-pick', async (repo, c) => ({
    ...(await cherryPick(repo, str(c.body.hash, 'hash'))),
    summary: await summarize(repo),
  })),
  repoPost('revert', async (repo, c) => ({
    ...(await revertCommit(repo, str(c.body.hash, 'hash'))),
    summary: await summarize(repo),
  })),
  repoPost('rebase', async (repo, c) => {
    const steps = Array.isArray(c.body.steps)
      ? c.body.steps.map((s) => {
          const o = (s ?? {}) as Record<string, unknown>
          return {
            hash: str(o.hash, 'hash'),
            action: str(o.action, 'action') as RebaseStep['action'],
            message: typeof o.message === 'string' ? o.message : undefined,
          }
        })
      : []
    const r = await rebase(repo, text(c.body.base) || null, steps)
    return { ...r, summary: await summarize(repo) }
  }),

  // Branches
  repoGet('branches', (repo) => listBranches(repo)),
  repoChange('branch', (repo, c) => createBranch(repo, str(c.body.name, 'name').trim(), str(c.body.hash, 'hash'))),
  repoChange('switch', (repo, c) => switchBranch(repo, str(c.body.name, 'name'), c.body.remote === true)),
  repoChange('delete-branch', (repo, c) => deleteBranch(repo, str(c.body.name, 'name'), c.body.force === true)),
  repoPost('delete-merged', async (repo) => {
    const deleted = await deleteMerged(repo)
    return { deleted, summary: await summarize(repo) }
  }),

  // Stashes
  repoGet('stashes', (repo) => stashes(repo)),
  repoGet('stashes/:index', (repo, c) => stashDiff(repo, Number(c.params.index))),
  repoChange('stash', (repo, c) =>
    stashAction(
      repo,
      Number(c.body.index),
      oneOf(c.body.action, 'action', ['apply', 'pop', 'drop'] as const, 'Unknown stash action'),
    ),
  ),
  repoChange('stash-create', (repo, c) =>
    createStash(repo, {
      message: text(c.body.message),
      untracked: c.body.untracked === true,
      paths: strs(c.body.paths),
    }),
  ),

  // Conflicts
  repoGet('conflicts', (repo) => conflictsOf(repo)),
  repoChange('resolve', (repo, c) =>
    typeof c.body.text === 'string'
      ? resolveConflict(repo, str(c.body.path, 'path'), c.body.text)
      : markResolved(repo, str(c.body.path, 'path')),
  ),
  repoChange('merge-op', (repo, c) =>
    finishOp(repo, oneOf(c.body.how, 'how', ['continue', 'abort'] as const, 'Unknown operation')),
  ),

  // Tags
  repoGet('tags', (repo) => tagsOf(repo)),
  repoChange('tag-create', (repo, c) =>
    createTag(repo, str(c.body.name, 'name').trim(), text(c.body.hash), text(c.body.message)),
  ),
  repoChange('tag-push', (repo, c) => pushTag(repo, str(c.body.name, 'name'))),
  repoChange('tag-delete', (repo, c) => deleteTag(repo, str(c.body.name, 'name'), c.body.remote === true)),

  repoPost('settings', (repo, c) => {
    const b = c.body
    return setRepoSettings(repo.path, {
      prePush: typeof b.prePush === 'string' ? b.prePush : undefined,
      checks: Array.isArray(b.checks) ? strs(b.checks).slice(0, 10) : undefined,
      testEnvs: Array.isArray(b.testEnvs)
        ? b.testEnvs
            .filter(
              (x): x is { name: string; url: string } =>
                !!x && typeof x === 'object' && typeof x.name === 'string' && typeof x.url === 'string',
            )
            .map((x) => ({ name: x.name.trim().slice(0, 40), url: x.url.trim() }))
            .filter((x) => x.name && /^https?:\/\//.test(x.url))
            .slice(0, 12)
        : undefined,
    })
  }),
]
