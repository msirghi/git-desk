// "Test this branch": Copilot opens the app in a browser, goes through what the branch
// changed (and what its ticket asks for), and ends with a report. The task is put together
// by the server; you can read and change it before it starts.
import { useEffect, useMemo, useState } from 'react'
import { ClipboardCopy, ExternalLink, FlaskConical, Loader2, LogIn, Play, TriangleAlert, Wrench } from 'lucide-react'
import type { BranchTest, Job, RepoSummary, TestBrowser } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { renderMarkdown } from '../../lib/markdown'
import { errorText, notify } from '../../lib/notify'
import { cx } from '../../lib/format'
import { Button } from '../../ui'
import { Dialog } from '../../components/Dialog'

const START = '=== TEST REPORT ==='
const END = '=== END TEST REPORT ==='

/** The report at the end of a test run's output, or null before it is written. */
function reportIn(out: string, finished: boolean): string | null {
  // the last one: the agent may have quoted the markers while it worked
  const at = out.lastIndexOf(START)
  if (at < 0) return null
  const rest = out.slice(at + START.length)
  const end = rest.indexOf(END)
  if (end < 0 && !finished) return null
  const text = (end < 0 ? rest : rest.slice(0, end)).trim()
  return text || null
}

/** The card on the Copilot tab. */
export function TestBranchCard({ repo, onOpen }: { repo: RepoSummary; onOpen: () => void }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center gap-2 text-[13px] font-medium">
        <FlaskConical size={14} className="text-acc" /> Test this branch
      </div>
      <p className="mt-1 text-[12px] text-ink2">
        Copilot reads what <span className="font-mono">{repo.branch}</span> changed and its ticket, tries it in a
        browser, and reports what works and what does not. It changes no files.
      </p>
      <Button className="mt-2" onClick={onOpen}>
        <FlaskConical size={14} /> Test this branch…
      </Button>
    </div>
  )
}

export function TestBranchDialog({
  repo,
  model,
  onStarted,
  onClose,
}: {
  repo: RepoSummary
  model: string
  onStarted: (job: Job) => void
  onClose: () => void
}) {
  const [plan, setPlan] = useState<BranchTest | null>(null)
  const [prompt, setPrompt] = useState('')
  const [url, setUrl] = useState('')
  const [browser, setBrowser] = useState<TestBrowser>('profile')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.branchTest(repo.id).then(
      (p) => {
        setPlan(p)
        setPrompt(p.prompt)
        setUrl(p.url)
        setBrowser(p.browser)
      },
      (e) => {
        notify(errorText(e), 'error')
        onClose()
      },
    )
  }, [repo.id, onClose])

  // the address is in the task too: keep them the same
  const changeUrl = (next: string) => {
    setPrompt((p) => p.replaceAll(`running at ${url}.`, `running at ${next}.`))
    setUrl(next)
  }

  const start = async () => {
    if (busy || !prompt.trim() || !url.trim()) return
    setBusy(true)
    try {
      onStarted(await api.runBranchTest(repo.id, { prompt, url, browser, model }))
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      label="Test this branch"
      onClose={onClose}
      className="flex max-h-[90vh] w-[min(48rem,94vw)] flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="flex items-center gap-2 text-[16px] font-semibold">
        <FlaskConical size={16} className="text-acc" /> Test this branch
      </h2>
      {!plan ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-ink2">
          <Loader2 size={15} className="animate-spin" /> Reading the branch and its ticket…
        </div>
      ) : (
        <>
          <Summary plan={plan} />
          <label htmlFor="test-url" className="mt-4 text-[12px] text-ink3">
            Where the app runs (start it first)
          </label>
          <input
            id="test-url"
            value={url}
            onChange={(e) => changeUrl(e.target.value)}
            placeholder="http://localhost:3000"
            className="mt-1 h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
          />
          <BrowserChoice repoId={repo.id} url={url} browser={browser} onChange={setBrowser} />
          <label htmlFor="test-task" className="mt-3 text-[12px] text-ink3">
            The task for Copilot: change it if you like
          </label>
          <textarea
            id="test-task"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void start()
              }
            }}
            className="thin-scroll mt-1 min-h-[16rem] flex-1 resize-none rounded-lg border border-line2 bg-sunken p-3 font-mono text-[12px] leading-relaxed outline-none focus:border-acc"
          />
          <p className="mt-2 text-[11px] text-ink3">
            Copilot may run commands and use the browser (Playwright, fetched with npx the first time). Writing files,
            rm, and git commands that change the branch are refused.
            {model ? ` Model: ${model}.` : ''}
          </p>
        </>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!plan || busy || !prompt.trim() || !url.trim()} onClick={() => void start()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start testing
          <kbd className="ml-1 text-[11px] opacity-70">⌘↵</kbd>
        </Button>
      </div>
    </Dialog>
  )
}

const EXTENSION = 'https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm'

const BROWSERS: { id: TestBrowser; label: string }[] = [
  { id: 'profile', label: 'Test browser' },
  { id: 'chrome', label: 'My Chrome' },
]

/** Which browser Copilot drives: Git Desk's test browser (log in once), or your own Chrome. */
function BrowserChoice({
  repoId,
  url,
  browser,
  onChange,
}: {
  repoId: string
  url: string
  browser: TestBrowser
  onChange: (b: TestBrowser) => void
}) {
  const [opening, setOpening] = useState(false)
  const open = () => {
    setOpening(true)
    api
      .openTestBrowser(repoId, url)
      .then(
        () => notify('Log in there, then close that window: the tests keep the login'),
        (e) => notify(errorText(e), 'error'),
      )
      .finally(() => setOpening(false))
  }
  return (
    <fieldset className="mt-3">
      <legend className="text-[12px] text-ink3">The browser Copilot uses</legend>
      <div className="mt-1 flex w-fit rounded-md border border-line2 p-0.5">
        {BROWSERS.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={browser === b.id}
            onClick={() => onChange(b.id)}
            className={cx(
              'h-7 rounded px-2.5 text-[12px]',
              browser === b.id ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
            )}
          >
            {b.label}
          </button>
        ))}
      </div>
      {browser === 'profile' ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink3">
          <span>A Chrome window of its own that keeps its login between tests. Close it before you start.</span>
          <button
            type="button"
            disabled={opening || !url.trim()}
            onClick={open}
            className="inline-flex items-center gap-1 text-acc hover:underline disabled:opacity-50"
          >
            {opening ? <Loader2 size={11} className="animate-spin" /> : <LogIn size={11} />} Open it to log in
          </button>
        </div>
      ) : (
        <div className="mt-1.5 space-y-1 text-[11px] text-ink3">
          <p className="flex gap-1.5 text-warn">
            <TriangleAlert size={12} className="mt-px shrink-0" />
            Copilot works in your own Chrome with every account you are signed in to, and clicks without asking. Use
            test accounts and a dev environment.
          </p>
          <p>
            Needs the{' '}
            <a
              href={EXTENSION}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-acc hover:underline"
            >
              Playwright Extension <ExternalLink size={10} />
            </a>{' '}
            in Chrome. On the first step Chrome asks which tabs to share: choose the tab with the app, or none for a new
            one.
          </p>
        </div>
      )}
    </fieldset>
  )
}

function Summary({ plan }: { plan: BranchTest }) {
  const n = plan.files.length
  return (
    <ul className="mt-3 space-y-1 text-[13px] text-ink2">
      <li>
        <span className="font-mono text-ink">{plan.branch}</span>
        {plan.mergeBase ? (
          <>
            {' '}
            since it left <span className="font-mono">{plan.base}</span>
          </>
        ) : (
          ' (uncommitted changes only)'
        )}
        : {n} {n === 1 ? 'file' : 'files'}
        {plan.commits.length ? `, ${plan.commits.length} ${plan.commits.length === 1 ? 'commit' : 'commits'}` : ''}
      </li>
      <li>
        {plan.ticket ? (
          <>
            Ticket{' '}
            <a href={plan.ticket.url} target="_blank" rel="noreferrer" className="font-mono text-acc hover:underline">
              {plan.ticket.key}
            </a>
            : {plan.ticket.summary}
          </>
        ) : plan.ticketError ? (
          <span className="text-warn">Ticket not read: {plan.ticketError}</span>
        ) : (
          'No ticket in the branch name: Copilot judges from the changes'
        )}
      </li>
      {!n && <li className="text-warn">Nothing changed on this branch yet.</li>}
    </ul>
  )
}

/** The report of a finished test run, above its output. */
export function TestReport({
  out,
  finished,
  onFix,
}: {
  out: string
  finished: boolean
  onFix: (report: string) => void
}) {
  const report = useMemo(() => reportIn(out, finished), [out, finished])
  const [html, setHtml] = useState('')
  useEffect(() => {
    if (report) void renderMarkdown(report).then(setHtml)
  }, [report])

  if (!report)
    return finished ? (
      <p className="mb-3 rounded-lg border border-line p-3 text-[13px] text-ink2">
        The run ended without a report: see its output below.
      </p>
    ) : (
      <p className="mb-3 flex items-center gap-2 text-[13px] text-ink2">
        <Loader2 size={14} className="animate-spin" /> Testing… the report shows here when it is done.
      </p>
    )
  const copy = () =>
    navigator.clipboard.writeText(report).then(
      () => notify('Copied the test report'),
      (e) => notify(errorText(e), 'error'),
    )
  return (
    <section aria-label="Test report" className="mb-4 rounded-xl border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <h3 className="flex-1 text-[13px] font-semibold">Test report</h3>
        <Button onClick={() => void copy()}>
          <ClipboardCopy size={13} /> Copy
        </Button>
        <Button kind="primary" onClick={() => onFix(report)} title="Put the problems in the task form for Copilot">
          <Wrench size={13} /> Fix with Copilot
        </Button>
      </div>
      <div className="md-preview px-4 py-3" dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  )
}
