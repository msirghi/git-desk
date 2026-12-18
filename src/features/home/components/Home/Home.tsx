import { Fragment, useState, type ReactNode } from 'react'
import { CircleDot, GitPullRequest, LayoutGrid, Loader2, Rocket, Settings } from 'lucide-react'
import { useDeskContext } from '../../../../app/DeskContext'
import { CopilotRuns } from '../../../../components/home/CopilotRuns'
import { Customize } from '../../../../components/home/Customize'
import { Morning } from '../../../../components/home/Morning'
import { PullsSection } from '../../../../components/home/PullsSection'
import { useMorning } from '../../../../components/home/useMorning'
import { Tickets } from '../../../../components/jira/Tickets'
import { Todos } from '../../../../components/todos/Todos'
import { UpdateBanner } from '../../../../components/UpdateBanner'
import { cx } from '../../../../lib/format'
import { useHomeLayout, type SectionId } from '../../../../lib/homeLayout'
import { jiraOn, useJiraSettings } from '../../../../lib/jira'
import { Button } from '../../../../ui'
import { FirstRun } from './FirstRun'
import { ReposSection } from './ReposSection'
import { useRepoList } from './useRepoList'

interface HomeProps {
  onOpen: (id: string) => void
  onSettings: () => void
  onPulls: () => void
}

/** The start page: what waits on you, then the sections you arranged. */
export function Home({ onOpen, onSettings, onPulls }: HomeProps) {
  const desk = useDeskContext()
  const layout = useHomeLayout()
  const [arranging, setArranging] = useState(false)
  const list = useRepoList()
  const { forgotten, toReview, setFilter } = list
  const jira = jiraOn(useJiraSettings())
  const morning = useMorning(jira)
  const waiting = desk.pulls?.reviewRequested.length ?? 0
  const failing = desk.pulls?.mine.filter((p) => p.checks === 'failure').length ?? 0
  // after a long absence the summary of what changed says it all; the one-line summary steps aside
  const away = !layout.hidden.includes('morning') && !!morning.since

  if (desk.repos && !desk.roots.length) return <FirstRun />

  const summary: ReactNode[] = []
  if (waiting)
    summary.push(
      <a key="w" href="#/pulls" className="text-acc hover:underline">
        {waiting} {waiting === 1 ? 'review waits' : 'reviews wait'} for you
      </a>,
    )
  if (failing)
    summary.push(
      <a key="f" href="#/pulls" className="text-del hover:underline">
        {failing} of your pull requests {failing === 1 ? 'is' : 'are'} failing
      </a>,
    )
  if (toReview) summary.push(<span key="r" className="text-ink">{`${toReview} changed files to review`}</span>)
  if (forgotten)
    summary.push(
      <button key="s" onClick={() => setFilter('changed')} className="text-warn hover:underline">
        {forgotten} {forgotten === 1 ? 'repository holds' : 'repositories hold'} changes older than a day
      </button>,
    )

  const sections: Record<SectionId, ReactNode> = {
    morning: null,
    copilot: <CopilotRuns />,
    todos: <Todos version={desk.version} />,
    pulls: <PullsSection compact={layout.compact} />,
    tickets: jira ? <Tickets version={desk.version} /> : null,
    repos: <ReposSection list={list} onOpen={onOpen} onSettings={onSettings} />,
  }

  return (
    <div>
      <UpdateBanner onError={(m) => desk.toast(m, 'error')} />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Your work</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink3">
            {away
              ? null
              : !desk.repos
                ? 'Reading repositories…'
                : summary.length
                  ? summary.flatMap((n, i) => (i ? [<span key={`d${i}`}>·</span>, n] : [n]))
                  : 'Nothing waits on you.'}
            {desk.stale && (
              <span className="ml-2 inline-flex items-center gap-1 text-[12px]" title="Showing the last known state">
                <Loader2 size={12} className="animate-spin" /> updating
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {/* the sidebar has these on wider screens */}
          <Button kind="ghost" className="md:hidden" onClick={onPulls} title="Pull requests that involve you">
            <GitPullRequest size={16} /> Pull requests
            {waiting > 0 && (
              <span className="rounded-full bg-acc px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {waiting}
              </span>
            )}
          </Button>
          <a
            href="#/issues"
            title="Issues assigned to you"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink md:hidden"
          >
            <CircleDot size={16} /> <span className="hidden sm:inline">Issues</span>
          </a>
          <a
            href="#/deployments"
            title="What is deployed where, in every repository"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-ink2 hover:bg-sunken hover:text-ink md:hidden"
          >
            <Rocket size={16} /> <span className="hidden sm:inline">Deployments</span>
          </a>
          <Button
            kind="ghost"
            className="px-2"
            title="Arrange the start page: hide sections, move them"
            aria-pressed={arranging}
            onClick={() => setArranging(!arranging)}
          >
            <LayoutGrid size={17} />
          </Button>
          <Button kind="ghost" className="px-2 md:hidden" title="Settings" onClick={onSettings}>
            <Settings size={17} />
          </Button>
        </div>
      </div>

      {away && !arranging && (
        <div className="mt-5">
          <Morning m={morning} />
        </div>
      )}

      {arranging ? (
        <Customize onDone={() => setArranging(false)} />
      ) : (
        <div className="mt-8 grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]">
          {layout.columns.map((ids, col) => (
            <div
              key={col}
              // on a phone the column with the repositories comes first
              className={cx(
                'flex min-w-0 flex-col gap-9',
                ids.includes('repos') ? 'order-1' : 'order-2',
                col === 0 ? 'lg:order-1' : 'lg:order-2',
              )}
            >
              {ids
                .filter((id) => !layout.hidden.includes(id))
                .map((id) => (
                  <Fragment key={id}>{sections[id]}</Fragment>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
