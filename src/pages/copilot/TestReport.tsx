// The report of a branch test, as it was saved: the verdict next to the last test of the
// branch, the report with its screenshots, and what to do with it: post it on the pull
// request or the ticket, fix what it found, or keep the checks as end-to-end tests.
import { useEffect, useMemo, useState } from 'react'
import {
  CircleCheck,
  CircleX,
  ClipboardCopy,
  FlaskConical,
  GitPullRequest,
  History,
  Loader2,
  MessageSquare,
  TestTubes,
  Wrench,
} from 'lucide-react'
import type { Job, RepoSummary, TestRun } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { renderMarkdown } from '../../lib/markdown'
import { errorText, notify } from '../../lib/notify'
import { cx } from '../../lib/format'
import { ago } from '../../lib/time'
import { Button } from '../../ui'
import { Dialog } from '../../components/Dialog'
import { ImageViewer, type Shot } from '../../components/ImageViewer'

type Loaded = { run: TestRun; report: string; previous: TestRun | null }

export interface ReportActions {
  /** The problems as the next task for Copilot. */
  onFix: (report: string) => void
  /** The passing checks as end-to-end tests, as the next task. */
  onE2e: (report: string) => void
}

const shot = (id: string, name: string) => `/api/test-runs/${id}/files/${encodeURIComponent(name)}`

const VerdictIcon = ({ run }: { run: TestRun }) =>
  run.verdict === 'passed' ? (
    <CircleCheck size={14} className="shrink-0 text-add" />
  ) : run.verdict === 'failed' ? (
    <CircleX size={14} className="shrink-0 text-del" />
  ) : (
    <CircleX size={14} className="shrink-0 text-ink3" />
  )

const Counts = ({ run }: { run: TestRun }) => (
  <span className="font-mono text-[12px] whitespace-nowrap">
    <span className="text-add">✓{run.passed}</span> <span className="text-del">✗{run.failed}</span>
  </span>
)

/** One saved run: header, comparison, actions and the report with screenshots. */
function RunReport({ data, actions }: { data: Loaded; actions: ReportActions }) {
  const { run, report, previous } = data
  const [html, setHtml] = useState('')
  const [posted, setPosted] = useState(run.posted)
  const [posting, setPosting] = useState<'pull' | 'jira' | null>(null)
  const [viewing, setViewing] = useState<{ shots: Shot[]; at: number } | null>(null)

  const withShots = useMemo(
    () => report.replace(/!\[([^\]]*)\]\(([\w.-]+\.(?:png|jpe?g))\)/gi, (_, alt, f) => `![${alt}](${shot(run.id, f)})`),
    [report, run.id],
  )
  // screenshots the report does not show itself
  const extra = run.shots.filter((f) => !report.includes(`(${f})`))
  const extraShots: Shot[] = extra.map((f) => ({ src: shot(run.id, f), name: f }))
  useEffect(() => {
    void renderMarkdown(withShots).then(setHtml)
  }, [withShots])

  const copy = () =>
    navigator.clipboard.writeText(report).then(
      () => notify('Copied the test report'),
      (e) => notify(errorText(e), 'error'),
    )
  const post = (to: 'pull' | 'jira') => {
    setPosting(to)
    api
      .postTestRun(run.id, to)
      .then(
        ({ link }) => {
          setPosted((p) => ({ ...p, [to]: link }))
          notify(to === 'pull' ? 'Posted the report on the pull request' : `Posted the report on ${link}`)
        },
        (e) => notify(errorText(e), 'error'),
      )
      .finally(() => setPosting(null))
  }

  return (
    <section aria-label="Test report" className="rounded-xl border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <VerdictIcon run={run} />
        <h3 className="text-[13px] font-semibold capitalize">{run.verdict}</h3>
        <Counts run={run} />
        {previous && (
          <span className="text-[12px] text-ink3" title={`Tested ${ago(previous.ended)}`}>
            last time {previous.verdict}, ✓{previous.passed} ✗{previous.failed}
            {previous.failed > run.failed ? ' — better' : previous.failed < run.failed ? ' — worse' : ''}
          </span>
        )}
        {run.round > 1 && <span className="text-[12px] text-ink3">round {run.round}</span>}
        <span className="flex-1" />
        <Button onClick={() => void copy()} disabled={!report} title="Copy the report as Markdown">
          <ClipboardCopy size={13} />
        </Button>
        {posted.pull ? (
          <a href={posted.pull} target="_blank" rel="noreferrer" className="text-[12px] text-acc hover:underline">
            On the PR
          </a>
        ) : (
          <Button onClick={() => post('pull')} disabled={!report || !!posting} title="Comment on the branch’s open PR">
            {posting === 'pull' ? <Loader2 size={13} className="animate-spin" /> : <GitPullRequest size={13} />} PR
          </Button>
        )}
        {run.ticket &&
          (posted.jira ? (
            <span className="text-[12px] text-ink3">On {posted.jira}</span>
          ) : (
            <Button onClick={() => post('jira')} disabled={!report || !!posting} title={`Comment on ${run.ticket}`}>
              {posting === 'jira' ? <Loader2 size={13} className="animate-spin" /> : <MessageSquare size={13} />}{' '}
              {run.ticket}
            </Button>
          ))}
        <Button
          onClick={() => actions.onE2e(report)}
          disabled={!report}
          title="Turn what passed into Playwright end-to-end tests"
        >
          <TestTubes size={13} /> E2E tests
        </Button>
        {run.verdict === 'failed' && (
          <Button kind="primary" onClick={() => actions.onFix(report)} title="Make the problems the task for Copilot">
            <Wrench size={13} /> Fix
          </Button>
        )}
      </div>
      {report ? (
        <div
          className="md-preview px-4 py-3 [&_img]:cursor-zoom-in"
          onClick={(e) => {
            const img = (e.target as HTMLElement).closest('img')
            if (!img) return
            e.preventDefault()
            const all = [...e.currentTarget.querySelectorAll('img')].map((i) => ({
              src: i.getAttribute('src') ?? '',
              name: i.alt || (i.getAttribute('src') ?? '').split('/').pop() || 'screenshot',
            }))
            setViewing({ shots: [...all, ...extraShots], at: all.findIndex((x) => x.src === img.getAttribute('src')) })
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p className="px-4 py-3 text-[13px] text-ink2">
          {run.verdict === 'stopped' ? 'Stopped before the report.' : 'The run ended without a report.'}
        </p>
      )}
      {extra.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
          {extraShots.map((x, i) => (
            <button
              key={x.src}
              type="button"
              title={`${x.name}: see it at full size`}
              onClick={() => setViewing({ shots: extraShots, at: i })}
              className="cursor-zoom-in rounded focus-visible:ring-2 focus-visible:ring-acc focus-visible:outline-none"
            >
              <img src={x.src} alt={x.name} className="h-28 rounded border border-line object-cover" />
            </button>
          ))}
        </div>
      )}
      {viewing && (
        <ImageViewer shots={viewing.shots} start={Math.max(0, viewing.at)} onClose={() => setViewing(null)} />
      )}
    </section>
  )
}

/** The report of the test run being watched, once it is saved. */
export function LiveTestReport({ job, finished, actions }: { job: Job; finished: boolean; actions: ReportActions }) {
  // what was loaded, for which run
  const [got, setGot] = useState<{ id: string; data: Loaded | null } | null>(null)
  useEffect(() => {
    const id = job.testRun
    if (!finished || !id) return
    api.testRun(id).then(
      (data) => setGot({ id, data }),
      () => setGot({ id, data: null }),
    )
  }, [finished, job.testRun])
  const loaded = got && got.id === job.testRun ? got : null
  const data = loaded?.data ?? null
  const missing = !!loaded && !loaded.data

  if (!finished)
    return (
      <p className="mb-3 flex items-center gap-2 text-[13px] text-ink2">
        <Loader2 size={14} className="animate-spin" /> Testing… the report shows here when it is done.
      </p>
    )
  if (missing)
    return <p className="mb-3 text-[13px] text-ink2">The report of this run was not saved: see its output below.</p>
  if (!data) return null
  return (
    <div className="mb-4">
      <RunReport data={data} actions={actions} />
    </div>
  )
}

/** Earlier tests of this repository, newest first. */
export function TestHistory({
  repo,
  refresh,
  actions,
}: {
  repo: RepoSummary
  refresh: unknown
  actions: ReportActions
}) {
  const [runs, setRuns] = useState<TestRun[] | null>(null)
  const [open, setOpen] = useState<Loaded | null>(null)
  useEffect(() => {
    api.testRuns(repo.id).then(setRuns, () => setRuns([]))
  }, [repo.id, refresh])
  if (!runs?.length) return null
  const show = (id: string) => api.testRun(id).then(setOpen, (e) => notify(errorText(e), 'error'))
  const act = (fn: (r: string) => void) => (r: string) => {
    setOpen(null)
    fn(r)
  }
  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
        <History size={13} /> Earlier tests
      </h3>
      <ul className="mt-1 space-y-0.5">
        {runs.slice(0, 8).map((r) => (
          <li key={r.id}>
            <button
              onClick={() => void show(r.id)}
              className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] hover:bg-sunken"
            >
              <VerdictIcon run={r} />
              <span className="min-w-0 flex-1 truncate font-mono" title={r.branch}>
                {r.branch}
                {r.round > 1 ? ` · ${r.round}` : ''}
              </span>
              <Counts run={r} />
              <span className="shrink-0 text-ink3">{ago(r.ended)}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Dialog
          label="Test report"
          onClose={() => setOpen(null)}
          className="thin-scroll max-h-[90vh] w-[min(56rem,94vw)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        >
          <h2 className="mb-3 flex items-center gap-2 text-[15px] font-semibold">
            <FlaskConical size={15} className="text-acc" />
            <span className="font-mono">{open.run.branch}</span>
            <span className={cx('text-[12px] font-normal text-ink3')}>
              {ago(open.run.ended)} · {open.run.url}
            </span>
          </h2>
          <RunReport data={open} actions={{ onFix: act(actions.onFix), onE2e: act(actions.onE2e) }} />
        </Dialog>
      )}
    </div>
  )
}
