import { useCallback, useEffect, useState } from 'react'
import { IssueChip } from '../../../../components/jira/IssueChip'
import { UndoDialog } from '../../../../components/UndoDialog'
import { BisectBar } from '../../../../components/bisect/Bisect'
import { usePageKeys } from '../../../../lib/usePageKeys'
import { ArrowLeft, GitPullRequest, GitPullRequestCreate } from 'lucide-react'
import type { Commit, RepoSummary } from '../../../../../shared/types.ts'
import { api } from '../../../../lib/api'
import { cx } from '../../../../lib/format'
import { BranchDialog, BranchName, SyncButtons } from '../../../../ui'
import { useAsk } from '../../../../lib/commands'
import { Commits } from '../../../../pages/Commits'
import { Compare } from '../../../../pages/Compare'
import { Stashes } from '../../../../pages/Stashes'
import { Files } from '../../../files'
import { QuickOpen } from '../../../../components/QuickOpen'
import { OPEN_FILE_EVENT } from '../../../../lib/repoFiles'
import { Branches } from '../../../../pages/Branches'
import { Scripts } from '../../../../pages/Scripts'
import { PullDialog } from '../../../../components/PullDialog'
import { Copilot } from '../../../../pages/copilot/Copilot'
import { TerminalDock } from '../../../../components/terminal/TerminalDock'
import { DeployedLine, RepoDeployments } from '../../../../pages/Deployments'
import { startTab } from '../../../../lib/repoTabs'
import { useDeskContext } from '../../../../app/DeskContext'
import { BranchPullChip } from './BranchPullChip'
import { Changes } from './Changes'
import { RepoSwitch } from './RepoSwitch'
import { TabIcon } from './TabIcon'
import { TerminalButton } from './TerminalButton'
import { GROUPS, LABEL, TABS, tabInHash, type Tab } from './tabs'
import { useBranchPull } from './useBranchPull'
import { openPullsOf } from './utils'

export function RepoPage({
  repo,
  onBack,
  backLabel = 'Your work',
}: {
  repo: RepoSummary
  onBack: () => void
  backLabel?: string
}) {
  const desk = useDeskContext()
  const [tab, setTab] = useState<Tab>(() => tabInHash() ?? startTab(repo.changed))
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
      {undo && <UndoDialog repo={repo} onClose={() => setUndo(false)} />}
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
            desk.bumpRepo(repo.id)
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
      <BisectBar repo={repo} />
      {repo.error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{repo.error}</div>}

      <div id="repo-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-5">
        {tab === 'changes' && <Changes repo={repo} onBack={onBack} backLabel={backLabel} />}
        {tab === 'commits' && <Commits repo={repo} />}
        {tab === 'branches' && <Branches repo={repo} />}
        {tab === 'compare' && <Compare repo={repo} onBack={onBack} backLabel={backLabel} />}
        {tab === 'stash' && <Stashes repo={repo} />}
        {tab === 'files' && <Files repo={repo} />}
        {tab === 'scripts' && <Scripts repo={repo} />}
        {tab === 'copilot' && <Copilot repo={repo} />}
        {tab === 'deployments' && <RepoDeployments repo={repo} />}
      </div>
      <TerminalDock repo={repo} onError={pullError} />
    </>
  )
}
