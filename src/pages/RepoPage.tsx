import { useCallback, useEffect, useRef, useState } from 'react'
import { IssueChip } from '../components/jira/IssueChip'
import { UndoDialog } from '../components/UndoDialog'
import { BisectBar } from '../components/bisect/Bisect'
import { SnapshotsButton } from '../components/snapshots/Snapshots'
import { ImpactButton } from '../components/impact/Impact'
import { usePageKeys } from '../lib/usePageKeys'
import {
  Archive,
  ArrowLeft,
  Bot,
  FileDiff,
  FolderTree,
  GitBranch,
  GitCompare,
  Play,
  Rocket,
  Check,
  ChevronDown,
  FlaskConical,
  GitCommitHorizontal,
  GitPullRequest,
  GitPullRequestDraft,
  GitPullRequestCreate,
  Loader2,
  Plus,
  SquareTerminal,
  Undo2,
} from 'lucide-react'
import type { BranchPull, Commit, ConflictState, FileChange, RepoSummary } from '../../shared/types.ts'
import { Review } from '../components/Review'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import type { Desk } from '../useDesk'
import { BranchDialog, BranchName, Button, Confirm, Empty, SyncButtons } from '../ui'
import { CommitDialog } from '../components/CommitDialog'
import { useAgentNotes } from '../components/AgentNotes'
import { useCheckpoint } from '../components/useCheckpoint'
import { ask, useAsk } from '../lib/commands'
import { Conflicts } from '../components/Conflicts'
import { UndoCommit } from '../components/commit/UndoCommit'
import { Commits } from './Commits'
import { Compare } from './Compare'
import { Stashes } from './Stashes'
import { Files } from './Files'
import { QuickOpen } from '../components/QuickOpen'
import { OPEN_FILE_EVENT } from '../lib/repoFiles'
import { Branches } from './Branches'
import { Scripts } from './Scripts'
import { PullDialog } from '../components/PullDialog'
import { ChecksButton } from '../components/Checks'
import { Copilot } from './copilot/Copilot'
import { MarkdownButton } from '../components/markdown/MarkdownViewer'
import { TerminalDock } from '../components/terminal/TerminalDock'
import { DeployedLine, RepoDeployments } from './Deployments'

type Tab = 'changes' | 'files' | 'commits' | 'branches' | 'compare' | 'stash' | 'scripts' | 'copilot' | 'deployments'
const TABS: Tab[] = ['files', 'changes', 'commits', 'branches', 'compare', 'stash', 'scripts', 'copilot', 'deployments']
const tabInHash = (): Tab | null => {
  const t = new URLSearchParams(location.hash.split('?')[1] ?? '').get('tab')
  return TABS.includes(t as Tab) ? (t as Tab) : null
}
/** Work on the code, then things about the project. */
const GROUPS: Tab[][] = [
  ['files', 'changes', 'commits', 'branches', 'compare', 'stash'],
  ['scripts', 'copilot', 'deployments'],
]
const ICON: Record<Tab, typeof FileDiff> = {
  changes: FileDiff,
  commits: GitCommitHorizontal,
  branches: GitBranch,
  compare: GitCompare,
  stash: Archive,
  files: FolderTree,
  scripts: Play,
  copilot: Bot,
  deployments: Rocket,
}
const LABEL: Record<Tab, string> = {
  changes: 'Changes',
  commits: 'Commits',
  branches: 'Branches',
  compare: 'Compare',
  stash: 'Stash',
  files: 'Files',
  scripts: 'Scripts',
  copilot: 'Copilot',
  deployments: 'Deployments',
}

function TabIcon({ tab }: { tab: Tab }) {
  const Icon = ICON[tab]
  return <Icon size={14} className="shrink-0 opacity-80" />
}

/** The repository's name; opens a short list to jump to another one. */
/** A menu that closes on a click outside it or Esc. */
function useMenu() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return { open, setOpen, box }
}

/** Terminal, with a menu beside it: a new shell, or Copilot in a new terminal. */
function TerminalButton() {
  const { open, setOpen, box } = useMenu()
  const item = (label: string, hint: string, run: () => void, icon: React.ReactNode) => (
    <button
      role="menuitem"
      onClick={() => {
        setOpen(false)
        run()
      }}
      className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-sunken"
    >
      <span className="text-ink3">{icon}</span>
      <span className="flex-1">{label}</span>
      <span className="text-[11px] text-ink3">{hint}</span>
    </button>
  )
  return (
    <div ref={box} className="relative flex">
      <Button
        onClick={() => ask('terminal')}
        title="Show or hide the terminal, in this repository's folder (Ctrl+`)"
        className="rounded-r-none"
      >
        <SquareTerminal size={14} /> <span className="hidden sm:inline">Terminal</span>
      </Button>
      <Button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More terminals"
        title="New terminal, or Copilot in a terminal"
        className="-ml-px rounded-l-none px-1.5"
      >
        <ChevronDown size={13} />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 w-56 rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          {item('New terminal', '', () => ask('new-terminal'), <Plus size={14} />)}
          {item('Copilot', 'in a new terminal', () => ask('copilot-terminal'), <Bot size={14} />)}
        </div>
      )}
    </div>
  )
}

function RepoSwitch({ repo, repos }: { repo: RepoSummary; repos: RepoSummary[] }) {
  const { open, setOpen, box } = useMenu()
  const others = repos.filter((r) => r.id !== repo.id).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div ref={box} className="relative min-w-0">
      <h1 className="min-w-0">
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-haspopup="menu"
          title={`${repo.path}\nSwitch to another repository`}
          className="flex min-w-0 items-center gap-1.5 rounded-md px-1 text-xl font-semibold tracking-tight hover:bg-sunken"
        >
          <span className="truncate">{repo.name}</span>
          <ChevronDown size={15} className="shrink-0 text-ink3" />
        </button>
      </h1>
      {open && (
        <div
          role="menu"
          className="quiet-scroll absolute top-full left-0 z-30 mt-1 max-h-80 w-72 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          <p className="truncate px-2.5 pt-1 pb-1.5 font-mono text-[11px] text-ink3" title={repo.path}>
            {repo.path.replace(/^\/(Users|home)\/[^/]+/, '~')}
          </p>
          {others.map((r) => (
            <a
              key={r.id}
              role="menuitem"
              href={`#/repo/${r.id}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-[13px] hover:bg-sunken"
            >
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              {r.changed > 0 && <span className="text-[11px] text-warn">{r.changed}</span>}
              <span className="max-w-[7rem] truncate font-mono text-[11px] text-ink3">{r.branch}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

/** Open pull requests in this repository that involve you. */
function openPullsOf(desk: Desk, repoId: string): number {
  const p = desk.pulls
  if (!p) return 0
  const all = [...p.reviewRequested, ...p.reviewed, ...p.mine].filter((x) => x.localRepoId === repoId)
  return new Set(all.map((x) => `${x.repo}#${x.number}`)).size
}

/** The open pull request from the branch checked out now, when it is one of yours or waits on you. */
function pullOfBranch(desk: Desk, repo: RepoSummary) {
  const p = desk.pulls
  if (!p || repo.detached) return null
  return (
    [...p.mine, ...p.reviewRequested, ...p.reviewed].find(
      (x) => x.localRepoId === repo.id && x.headRef === repo.branch,
    ) ?? null
  )
}

/** The open pull request from this branch: from the lists already loaded at once, then asked of GitHub. */
function useBranchPull(desk: Desk, repo: RepoSummary): BranchPull | null {
  const known = pullOfBranch(desk, repo)
  const branch = repo.detached || repo.branch === repo.base ? '' : repo.branch
  const key = `${repo.id}:${branch}`
  const [asked, setAsked] = useState<{ key: string; pull: BranchPull | null } | null>(null)
  const fetchedAt = desk.pulls?.fetchedAt
  useEffect(() => {
    if (!branch || !repo.remote) return
    let stale = false
    api.branchPull(repo.id, branch).then(
      (pull) => !stale && setAsked({ key, pull }),
      () => {},
    )
    return () => {
      stale = true
    }
  }, [repo.id, repo.remote, branch, key, fetchedAt])
  if (!branch) return null
  if (asked?.key === key) return asked.pull
  return known
}

function BranchPullChip({ pull }: { pull: BranchPull }) {
  const state = pull.draft
    ? { tone: 'bg-sunken text-ink2', word: 'Draft' }
    : pull.review === 'approved'
      ? { tone: 'bg-add-soft text-add', word: 'Approved' }
      : pull.review === 'changes'
        ? { tone: 'bg-del-soft text-del', word: 'Changes requested' }
        : { tone: 'bg-acc-soft text-acc', word: 'Open' }
  const Icon = pull.draft ? GitPullRequestDraft : GitPullRequest
  return (
    <a
      href={`#/pull/${pull.host}/${pull.repo}/${pull.number}`}
      title={`#${pull.number} ${pull.title}\n${state.word} · open the pull request`}
      data-tip-info
      className={cx(
        'inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium tabular-nums hover:brightness-110',
        state.tone,
      )}
    >
      <Icon size={13} /> #{pull.number}
    </a>
  )
}

export function RepoPage({
  repo,
  desk,
  onBack,
  backLabel = 'Your work',
}: {
  repo: RepoSummary
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  const [tab, setTab] = useState<Tab>(() => tabInHash() ?? 'files')
  useEffect(() => {
    // "?tab=changes" in the address opens a tab (after a cherry-pick stopped on conflicts)
    const onHash = () => {
      const t = tabInHash()
      if (t) setTab(t)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  // ⌘P (Ctrl+P): go to a file; the Files tab shows it
  const [quickOpen, setQuickOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === 'KeyP') {
        e.preventDefault()
        e.stopPropagation()
        setQuickOpen(true)
      }
    }
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<{ repoId: string }>).detail.repoId === repo.id) setTab('files')
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener(OPEN_FILE_EVENT, onOpen)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener(OPEN_FILE_EVENT, onOpen)
    }
  }, [repo.id])
  // 1–9 open a tab, u goes back to all repositories
  usePageKeys({
    ...Object.fromEntries(TABS.map((t, i) => [String(i + 1), () => setTab(t)])),
    u: onBack,
  })
  const pulls = openPullsOf(desk, repo.id)
  const branchPull = useBranchPull(desk, repo)
  const [newPull, setNewPull] = useState(false)
  const { toast } = desk
  const closePull = useCallback(() => setNewPull(false), [])
  const pullError = useCallback((m: string) => toast(m, 'error'), [toast])
  const canPull = !!repo.remote && !repo.detached && repo.branch !== repo.base
  const [branchFrom, setBranchFrom] = useState<Commit | null>(null)
  const [undo, setUndo] = useState(false)
  useAsk('undo', () => setUndo(true))
  useAsk('new-pull', () =>
    canPull ? setNewPull(true) : toast('Switch to a branch other than the base, with a remote, first', 'error'),
  )
  useAsk('new-branch', () => {
    api.commits(repo.id).then(
      ([head]) => head && setBranchFrom(head),
      (e: Error) => toast(e.message, 'error'),
    )
  })

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <button
          onClick={onBack}
          className="-ml-1 flex shrink-0 items-center gap-1 text-[13px] text-ink2 hover:text-ink"
        >
          <ArrowLeft size={14} /> {backLabel}
        </button>
        <span aria-hidden="true" className="text-ink3">
          /
        </span>
        <RepoSwitch repo={repo} repos={desk.repos ?? []} />
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink2">
          <BranchName name={repo.branch} className="min-w-[6rem] shrink text-ink" />
          {branchPull && <BranchPullChip pull={branchPull} />}
          <IssueChip text={repo.detached ? null : repo.branch} statusOnly />
          {repo.detached && <span className="shrink-0 text-warn">(detached)</span>}
          {!repo.detached && repo.branch !== repo.base && (
            <span className="shrink-0 whitespace-nowrap">
              into <span className="font-mono text-[12px]">{repo.base}</span>
            </span>
          )}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <TerminalButton />
          <SyncButtons repo={repo} busy={desk.busy[repo.id]} onSync={(op) => void desk.sync(repo.id, op)} />
        </div>
      </div>

      {quickOpen && <QuickOpen repoId={repo.id} repoName={repo.name} onClose={() => setQuickOpen(false)} />}
      {undo && <UndoDialog repo={repo} desk={desk} onClose={() => setUndo(false)} />}
      {branchFrom && (
        <BranchDialog
          repoName={repo.name}
          commit={branchFrom}
          onClose={() => setBranchFrom(null)}
          onCreate={(name) => desk.createBranch(repo.id, name, branchFrom.hash)}
        />
      )}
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
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div
          role="tablist"
          aria-label="Repository"
          onKeyDown={(e) => {
            // ← → move between tabs, Home / End to the first / last
            const i = TABS.indexOf(tab)
            const to =
              e.key === 'ArrowRight'
                ? (i + 1) % TABS.length
                : e.key === 'ArrowLeft'
                  ? (i - 1 + TABS.length) % TABS.length
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? TABS.length - 1
                      : -1
            if (to < 0) return
            e.preventDefault()
            setTab(TABS[to])
            e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus()
          }}
          className="flex flex-wrap items-center gap-2"
        >
          {GROUPS.map((group, g) => (
            <div key={g} className="flex gap-0.5 rounded-lg bg-sunken p-[3px]">
              {group.map((t) => (
                <button
                  key={t}
                  role="tab"
                  id={`tab-${t}`}
                  aria-selected={tab === t}
                  aria-controls="repo-panel"
                  aria-keyshortcuts={String(TABS.indexOf(t) + 1)}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => setTab(t)}
                  title={`${t === 'stash' ? 'Stashes and worktrees' : LABEL[t]} (${TABS.indexOf(t) + 1})`}
                  className={cx(
                    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap',
                    tab === t ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
                  )}
                >
                  <TabIcon tab={t} />
                  {LABEL[t]}
                  {t === 'changes' && repo.changed > 0 && <span className="ml-1 text-warn">{repo.changed}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="ml-auto flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {canPull && !branchPull && (
            <button
              onClick={() => setNewPull(true)}
              className="inline-flex items-center gap-1.5 text-[13px] text-acc hover:underline"
            >
              <GitPullRequestCreate size={14} /> New PR
            </button>
          )}
          {repo.remote && <DeployedLine repoId={repo.id} compact />}
          {pulls > 0 && (
            <a
              href={`#/pulls?repo=${encodeURIComponent(repo.remote ?? '')}`}
              title={`${pulls} open pull ${pulls === 1 ? 'request' : 'requests'} in this repository that involve you`}
              className="inline-flex shrink-0 items-center gap-1 text-[13px] whitespace-nowrap text-ink2 hover:text-ink"
            >
              <GitPullRequest size={14} /> {pulls} for you
            </a>
          )}
        </div>
      </div>
      <div className="mt-3 border-t border-line" />
      <BisectBar repo={repo} desk={desk} />
      {repo.error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{repo.error}</div>}

      <div id="repo-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-5">
        {tab === 'changes' && <Changes repo={repo} desk={desk} onBack={onBack} backLabel={backLabel} />}
        {tab === 'commits' && <Commits repo={repo} desk={desk} />}
        {tab === 'branches' && <Branches repo={repo} desk={desk} />}
        {tab === 'compare' && <Compare repo={repo} desk={desk} onBack={onBack} backLabel={backLabel} />}
        {tab === 'stash' && <Stashes repo={repo} desk={desk} />}
        {tab === 'files' && <Files repo={repo} />}
        {tab === 'scripts' && <Scripts repo={repo} />}
        {tab === 'copilot' && <Copilot repo={repo} />}
        {tab === 'deployments' && <RepoDeployments repo={repo} />}
      </div>
      <TerminalDock repo={repo} onError={pullError} />
    </>
  )
}

function Changes({
  repo,
  desk,
  onBack,
  backLabel,
}: {
  repo: RepoSummary
  desk: Desk
  onBack: () => void
  backLabel: string
}) {
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [committing, setCommitting] = useState(false)
  useAsk('commit', () => setCommitting(true))
  const [tick, setTick] = useState(0)
  const [conflicts, setConflicts] = useState<ConflictState | null>(null)
  const notes = useAgentNotes(repo)
  const cp = useCheckpoint(repo, tick)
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
      {cp.active && (
        <p className="mb-3 text-[13px] text-ink2">
          Only what changed since the checkpoint
          {cp.files && ` · ${cp.files.length} ${cp.files.length === 1 ? 'file' : 'files'}`}. Viewed marks are kept for
          the full list (All).
        </p>
      )}
      <Review
        key={cp.active ? 'since' : 'all'}
        files={cp.active ? (cp.files ?? []) : files}
        onViewed={cp.active ? undefined : viewed}
        source={{ kind: 'local', repoId: repo.id, baseRev: cp.active ? cp.hash : 'HEAD' }}
        live
        annotations={
          cp.active
            ? notes.annotations
            : {
                ...notes.annotations,
                onDiscardHunk: (path, header) =>
                  void api.discardHunk(repo.id, path, header).then(
                    () => {
                      toast(`Discarded a part of ${path.split('/').pop()}`)
                      bump()
                    },
                    (e: Error) => toast(e.message, 'error'),
                  ),
              }
        }
        back={{ label: backLabel, onClick: onBack }}
        barActions={
          <>
            <div className="flex items-center gap-0.5">
              {cp.controls}
              <SnapshotsButton repo={repo} />
              <ImpactButton repoId={repo.id} />
              <button
                onClick={() => {
                  location.hash = `/repo/${repo.id}?tab=copilot`
                  ask('test-branch')
                }}
                title="Test this branch: Copilot tries what it changed in a browser and reports"
                aria-label="Test this branch"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
              >
                <FlaskConical size={15} />
              </button>
              <MarkdownButton repo={repo} />
              <ChecksButton repo={repo} />
            </div>
            {notes.button}
            <Button
              kind="primary"
              className="h-7 px-2.5 text-[12px]"
              onClick={() => setCommitting(true)}
              title="Choose the files and write the message, then save them as a commit"
            >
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
              label={f.status === 'added' ? 'Delete this new file' : 'Discard the changes in this file'}
            >
              <Undo2 size={13} /> <span className="hidden sm:inline">Discard</span>
            </Confirm>
          )
        }
      />
    </>
  )
}
