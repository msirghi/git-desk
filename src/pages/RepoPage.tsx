import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  GitCommitHorizontal,
  GitPullRequest,
  GitPullRequestCreate,
  Loader2,
  Undo2,
} from 'lucide-react'
import type { ConflictState, FileChange, RepoSummary } from '../../shared/types.ts'
import { Review } from '../components/Review'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import type { Desk } from '../useDesk'
import { BranchName, Button, Confirm, Empty, SyncButtons } from '../ui'
import { CommitDialog } from '../components/CommitDialog'
import { useAgentNotes } from '../components/AgentNotes'
import { Conflicts } from '../components/Conflicts'
import { UndoCommit } from '../components/commit/UndoCommit'
import { Commits } from './Commits'
import { Compare } from './Compare'
import { Stashes } from './Stashes'
import { Branches } from './Branches'
import { PullDialog } from '../components/PullDialog'

type Tab = 'changes' | 'commits' | 'branches' | 'compare' | 'stash'
const TABS: Tab[] = ['changes', 'commits', 'branches', 'compare', 'stash']
const LABEL: Record<Tab, string> = {
  changes: 'Changes',
  commits: 'Commits',
  branches: 'Branches',
  compare: 'Compare',
  stash: 'Stash & worktrees',
}

/** Open pull requests in this repository that involve you. */
function openPullsOf(desk: Desk, repoId: string): number {
  const p = desk.pulls
  if (!p) return 0
  const all = [...p.reviewRequested, ...p.reviewed, ...p.mine].filter((x) => x.localRepoId === repoId)
  return new Set(all.map((x) => `${x.repo}#${x.number}`)).size
}

export function RepoPage({ repo, desk, onBack }: { repo: RepoSummary; desk: Desk; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>(repo.changed ? 'changes' : 'commits')
  const pulls = openPullsOf(desk, repo.id)
  const [newPull, setNewPull] = useState(false)
  const { toast } = desk
  const closePull = useCallback(() => setNewPull(false), [])
  const pullError = useCallback((m: string) => toast(m, 'error'), [toast])
  const canPull = !!repo.remote && !repo.detached && repo.branch !== repo.base

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> All repositories
      </button>

      {/* Narrow windows: the sync buttons wrap below the title instead of squeezing it. */}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[min(100%,18rem)] flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight" title={repo.name}>
            {repo.name}
          </h1>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink2">
            <BranchName name={repo.branch} className="min-w-[6rem] shrink text-ink" />
            {repo.detached && <span className="shrink-0 text-warn">(detached)</span>}
            {!repo.detached && repo.branch !== repo.base && (
              <span className="shrink-0 whitespace-nowrap">
                into <span className="font-mono text-[12px]">{repo.base}</span>
              </span>
            )}
          </p>
          <p className="mt-0.5 truncate font-mono text-[12px] text-ink3" title={repo.path}>
            {repo.path.replace(/^\/(Users|home)\/[^/]+/, '~')}
          </p>
        </div>
        <SyncButtons repo={repo} busy={desk.busy[repo.id]} onSync={(op) => void desk.sync(repo.id, op)} />
      </div>

      {newPull && (
        <PullDialog
          repo={repo}
          onClose={closePull}
          onError={pullError}
          onDone={(url, n) => {
            setNewPull(false)
            desk.toast(`Opened pull request #${n}`)
            desk.bump()
            void desk.loadPulls(true)
            const m = /^https?:\/\/([^/]+)\/([^/]+\/[^/]+)\/pull\/(\d+)/.exec(url)
            if (m) location.hash = `/pull/${m[1]}/${m[2]}/${m[3]}`
          }}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        {canPull && (
          <button
            onClick={() => setNewPull(true)}
            className="inline-flex items-center gap-1.5 text-[13px] text-acc hover:underline"
          >
            <GitPullRequestCreate size={14} /> New pull request
          </button>
        )}
        {pulls > 0 && (
          <a
            href={`#/pulls?repo=${encodeURIComponent(repo.remote ?? '')}`}
            className="inline-flex items-center gap-1.5 text-[13px] text-acc hover:underline"
          >
            <GitPullRequest size={14} /> {pulls} open pull {pulls === 1 ? 'request' : 'requests'} for you
          </a>
        )}
      </div>

      {repo.error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{repo.error}</div>}

      <div className="quiet-scroll mt-6 flex gap-6 overflow-x-auto border-b border-line whitespace-nowrap">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              '-mb-px border-b-2 pb-2.5 text-[14px] font-medium',
              tab === t ? 'border-ink text-ink' : 'border-transparent text-ink3 hover:text-ink2',
            )}
          >
            {t === 'changes' ? `Changes · ${repo.changed}` : LABEL[t]}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'changes' && <Changes repo={repo} desk={desk} onBack={onBack} />}
        {tab === 'commits' && <Commits repo={repo} desk={desk} />}
        {tab === 'branches' && <Branches repo={repo} desk={desk} />}
        {tab === 'compare' && <Compare repo={repo} desk={desk} onBack={onBack} />}
        {tab === 'stash' && <Stashes repo={repo} desk={desk} />}
      </div>
    </>
  )
}

function Changes({ repo, desk, onBack }: { repo: RepoSummary; desk: Desk; onBack: () => void }) {
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [committing, setCommitting] = useState(false)
  const [tick, setTick] = useState(0)
  const [conflicts, setConflicts] = useState<ConflictState | null>(null)
  const notes = useAgentNotes(repo)
  const { toast, version, bump } = desk

  // Live: reread the changes whenever files change on disk (an agent at work).
  useEffect(() => {
    const events = new EventSource(`/api/repos/${repo.id}/watch`)
    events.onmessage = () => setTick((t) => t + 1)
    return () => events.close()
  }, [repo.id])

  useEffect(() => {
    let stale = false
    api
      .changes(repo.id)
      .then((f) => !stale && setFiles(f))
      .catch((e: Error) => !stale && (setFiles([]), toast(e.message, 'error')))
    return () => {
      stale = true
    }
    // reload after any action and when the window regains focus
  }, [repo.id, version, tick, toast])

  useEffect(() => {
    let stale = false
    api.conflicts(repo.id).then(
      (c) => !stale && setConflicts(c.op || c.files.length ? c : null),
      () => !stale && setConflicts(null),
    )
    return () => {
      stale = true
    }
  }, [repo.id, version, tick])
  const conflictPanel = conflicts && <Conflicts repo={repo} state={conflicts} onChange={bump} />

  if (!files)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Reading changes…
      </div>
    )
  if (!files.length)
    return (
      <>
        {conflictPanel}
        <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />
        <div className="mt-2 flex justify-center">
          <UndoCommit repo={repo} onDone={bump} />
        </div>
      </>
    )

  const viewed = (f: FileChange, value: boolean) => {
    setFiles(
      (list) =>
        list?.map((x) => (x.path === f.path ? { ...x, reviewed: value, changedSinceReview: false } : x)) ?? list,
    )
    api
      .reviewed(repo.id, f.path, f.key, value)
      .then(() => bump())
      .catch((e: Error) => toast(e.message, 'error'))
  }

  const discard = (f: FileChange) => {
    setFiles((list) => list?.filter((x) => x.path !== f.path) ?? list)
    api
      .discard(repo.id, f.path)
      .then(() => {
        toast(`Discarded changes in ${f.path.split('/').pop()}`)
        bump()
      })
      .catch((e: Error) => {
        toast(e.message, 'error')
        bump()
      })
  }

  return (
    <>
      {conflictPanel}
      {notes.dialog}
      {committing && (
        <CommitDialog
          repo={repo}
          files={files}
          onClose={() => setCommitting(false)}
          onError={(m) => toast(m, 'error')}
          onDone={(hash, pushed) => {
            setCommitting(false)
            toast(`Committed ${hash}${pushed ? ' and pushed' : ''}`)
            bump()
          }}
        />
      )}
      <Review
        files={files}
        onViewed={viewed}
        source={{ kind: 'local', repoId: repo.id }}
        annotations={notes.annotations}
        back={{ label: 'All repositories', onClick: onBack }}
        barActions={
          <>
            {notes.button}
            <Button kind="primary" className="h-7 px-2.5 text-[12px]" onClick={() => setCommitting(true)}>
              <GitCommitHorizontal size={14} /> Commit…
            </Button>
          </>
        }
        fileActions={(f) =>
          !f.directory && (
            <Confirm
              question={f.status === 'added' ? 'Delete this new file?' : 'Discard changes?'}
              confirm={f.status === 'added' ? 'Delete' : 'Discard'}
              onConfirm={() => discard(f)}
            >
              <Undo2 size={13} /> <span className="hidden sm:inline">Discard</span>
            </Confirm>
          )
        }
      />
    </>
  )
}
