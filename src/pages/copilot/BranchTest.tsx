// "Test this branch": Copilot opens the app in a browser, goes through what the branch
// changed (and what its ticket asks for), and ends with a report. The task is put together
// by the server; you can read and change it before it starts. Where the app runs, the
// browser, the screen sizes, your own instructions and the rest are kept per repository.
import { useState } from 'react'
import { ExternalLink, FlaskConical, Loader2, LogIn, Play, Plus, TriangleAlert, X } from 'lucide-react'
import type {
  BranchTest,
  Job,
  RepoSummary,
  TestBrowser,
  TestEnv,
  TestScope,
  TestScreens,
} from '../../../shared/types.ts'
import { api, useApi } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'
import { cx } from '../../lib/format'
import { ago } from '../../lib/time'
import { Button } from '../../ui'
import { Dialog } from '../../components/Dialog'
import { keys } from '../../lib/keyLabel'

/** The card on the Copilot tab. */
export function TestBranchCard({ repo, onOpen }: { repo: RepoSummary; onOpen: () => void }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center gap-2 text-[13px] font-medium">
        <FlaskConical size={14} className="text-acc" /> Test this branch
      </div>
      <p className="mt-1 text-[12px] text-ink2">
        Copilot reads what <span className="font-mono">{repo.branch}</span> changed and its ticket, tries it in a
        browser, and reports what works and what does not, with screenshots. It changes no files.
      </p>
      <Button className="mt-2" onClick={onOpen}>
        <FlaskConical size={14} /> Test this branch…
      </Button>
    </div>
  )
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-md border border-line2 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            'h-7 rounded px-2.5 text-[12px]',
            value === o.id ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const Label = ({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) => (
  <label htmlFor={htmlFor} className="mt-3 block text-[12px] text-ink3">
    {children}
  </label>
)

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
  // null: the one kept for this repository, until you pick one
  const [scope, setScope] = useState<TestScope | null>(null)
  const [prompt, setPrompt] = useState('')
  const [url, setUrl] = useState('')
  const [browser, setBrowser] = useState<TestBrowser>('profile')
  const [screens, setScreens] = useState<TestScreens>('desktop')
  const [notes, setNotes] = useState('')
  const [start, setStart] = useState('')
  const [rounds, setRounds] = useState(0)
  const [envs, setEnvs] = useState<TestEnv[]>([])
  const [busy, setBusy] = useState(false)

  // the plan for this scope fills the form; you edit from there
  const { data: plan, setData: setPlan } = useApi(
    () =>
      api.branchTest(repo.id, scope ?? undefined).then((p) => {
        setPrompt(p.prompt)
        setUrl(p.url)
        setBrowser(p.browser)
        setScreens(p.screens)
        setNotes(p.notes)
        setStart(p.start)
        setRounds(p.rounds)
        setEnvs(p.envs)
        return p
      }),
    [repo.id, scope],
    {
      onError: (m) => {
        notify(m, 'error')
        onClose()
      },
    },
  )

  // the task is written for the scope: a new one comes with it (your edits to the task go)
  const changeScope = (next: TestScope) => {
    if (next === plan?.scope) return
    setPlan(null)
    setScope(next)
  }

  // the address is in the task too: keep them the same
  const changeUrl = (next: string) => {
    setPrompt((p) => p.replaceAll(`running at ${url}.`, `running at ${next}.`))
    setUrl(next)
  }

  const go = async () => {
    if (busy || !prompt.trim() || !url.trim()) return
    setBusy(true)
    try {
      onStarted(
        await api.runBranchTest(repo.id, {
          prompt,
          url,
          browser,
          scope: plan?.scope,
          screens,
          notes,
          start,
          rounds,
          model,
        }),
      )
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
      className="flex max-h-[92vh] w-[min(50rem,94vw)] flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="flex items-center gap-2 text-[16px] font-semibold">
        <FlaskConical size={16} className="text-acc" /> Test this branch
      </h2>
      {!plan ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-ink2">
          <Loader2 size={15} className="animate-spin" /> Reading the branch and its ticket…
        </div>
      ) : (
        <div className="thin-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <div className="mt-3">
            <Segmented
              label="What to test"
              value={plan.scope}
              onChange={changeScope}
              options={[
                { id: 'branch', label: 'The whole branch' },
                { id: 'uncommitted', label: 'Uncommitted changes only' },
              ]}
            />
          </div>
          <Summary plan={plan} />
          <Label htmlFor="test-url">Where the app runs</Label>
          <Envs repoId={repo.id} url={url} envs={envs} onEnvs={setEnvs} onPick={changeUrl} />
          <input
            id="test-url"
            value={url}
            onChange={(e) => changeUrl(e.target.value)}
            placeholder="http://localhost:3000"
            className="mt-1 h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-ink2">
            <label htmlFor="test-start">If nothing answers there, start it with</label>
            <select
              id="test-start"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="h-7 rounded-md border border-line2 bg-surface px-1.5 font-mono text-[12px]"
            >
              <option value="">nothing (I start it)</option>
              {plan.scripts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {start && <span className="text-ink3">stopped again when the test ends</span>}
          </div>

          <BrowserChoice repoId={repo.id} url={url} browser={browser} onChange={setBrowser} />

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            <div>
              <span className="block text-[12px] text-ink3">Screen sizes</span>
              <div className="mt-1">
                <Segmented
                  label="Screen sizes"
                  value={screens}
                  onChange={setScreens}
                  options={[
                    { id: 'desktop', label: 'Desktop' },
                    { id: 'mobile', label: 'Phone' },
                    { id: 'both', label: 'Both' },
                  ]}
                />
              </div>
            </div>
            <div>
              <label htmlFor="test-rounds" className="block text-[12px] text-ink3">
                When it fails
              </label>
              <select
                id="test-rounds"
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="mt-1 h-8 rounded-md border border-line2 bg-surface px-1.5 text-[12px]"
              >
                <option value={0}>Report and stop</option>
                {[1, 2, 3, 5].map((n) => (
                  <option key={n} value={n}>
                    {`Fix and test again, up to ${n} ${n === 1 ? 'time' : 'times'}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {rounds > 0 && (
            <p className="mt-1 text-[11px] text-ink3">
              Each fix is a Copilot run that changes files (not push or rm): one step each in Snapshots, to undo.
            </p>
          )}

          <Label htmlFor="test-notes">My instructions for every test here (kept in Reef, not in git)</Label>
          <textarea
            id="test-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="e.g. Log in as test@example.com first. Always check /orders."
            className="mt-1 w-full resize-y rounded-md border border-line2 bg-surface p-2 text-[12px]"
          />

          <Label htmlFor="test-task">The task for Copilot: change it if you like</Label>
          <textarea
            id="test-task"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void go()
              }
            }}
            className="thin-scroll mt-1 h-[14rem] w-full resize-y rounded-lg border border-line2 bg-sunken p-3 font-mono text-[12px] leading-relaxed outline-none focus:border-acc"
          />
          <p className="mt-2 text-[11px] text-ink3">
            Copilot may run commands and use the browser (Playwright, fetched with npx the first time). How to drive the
            browser is added at the end, with the screen sizes and your instructions. Writing files, rm, and git
            commands that change the branch are refused. {model ? ` Model: ${model}.` : ''}
          </p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!plan || busy || !prompt.trim() || !url.trim()} onClick={() => void go()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          {busy && start ? 'Starting the app…' : 'Start testing'}
          <kbd className="ml-1 text-[11px] opacity-70">{keys('⌘↵')}</kbd>
        </Button>
      </div>
    </Dialog>
  )
}

/** Saved places the app runs (Local, Dev, Staging): one click puts the address in. */
function Envs({
  repoId,
  url,
  envs,
  onEnvs,
  onPick,
}: {
  repoId: string
  url: string
  envs: TestEnv[]
  onEnvs: (e: TestEnv[]) => void
  onPick: (url: string) => void
}) {
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const save = (next: TestEnv[]) =>
    api.setRepoSettings(repoId, { testEnvs: next }).then(
      (s) => onEnvs(s.testEnvs ?? []),
      (e) => notify(errorText(e), 'error'),
    )
  const add = () => {
    const n = name.trim()
    if (!n || !/^https?:\/\//.test(url.trim())) return
    void save([...envs.filter((e) => e.name !== n), { name: n, url: url.trim() }])
    setNaming(false)
    setName('')
  }
  const known = envs.some((e) => e.url === url.trim())
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {envs.map((e) => (
        <span
          key={e.name}
          className={cx(
            'inline-flex h-7 items-center rounded-md border text-[12px]',
            e.url === url.trim() ? 'border-acc text-ink' : 'border-line2 text-ink2',
          )}
        >
          <button type="button" title={e.url} onClick={() => onPick(e.url)} className="h-full px-2 hover:text-ink">
            {e.name}
          </button>
          <button
            type="button"
            aria-label={`Forget ${e.name}`}
            onClick={() => void save(envs.filter((x) => x.name !== e.name))}
            className="flex h-full items-center pr-1.5 text-ink3 hover:text-del"
          >
            <X size={11} />
          </button>
        </span>
      ))}
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
          className="flex items-center gap-1"
        >
          <input
            autoFocus
            aria-label="Name for this address"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(false))}
            placeholder="Local, Dev, Staging…"
            className="h-7 w-36 rounded-md border border-line2 bg-surface px-2 text-[12px]"
          />
          <Button type="submit" className="h-7 px-2 text-[12px]" disabled={!name.trim()}>
            Save
          </Button>
        </form>
      ) : (
        !known &&
        url.trim() && (
          <button
            type="button"
            onClick={() => setNaming(true)}
            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-acc hover:underline"
          >
            <Plus size={12} /> Save this address
          </button>
        )
      )}
    </div>
  )
}

const EXTENSION = 'https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm'

/** Which browser Copilot drives: Reef's test browser (log in once), or your own Chrome. */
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
    <div className="mt-3">
      <span className="block text-[12px] text-ink3">The browser Copilot uses</span>
      <div className="mt-1">
        <Segmented
          label="The browser Copilot uses"
          value={browser}
          onChange={onChange}
          options={[
            { id: 'profile', label: 'Test browser' },
            { id: 'terminal', label: 'Test browser, no MCP' },
            { id: 'chrome', label: 'My Chrome' },
          ]}
        />
      </div>
      {browser !== 'chrome' ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink3">
          <span>
            {browser === 'terminal'
              ? 'The same test browser, driven by Playwright’s command line in the terminal instead of an MCP server: for where MCP servers are not allowed.'
              : 'A Chrome window of its own that keeps its login between tests.'}{' '}
            Close it before you start.
          </span>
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
    </div>
  )
}

function Summary({ plan }: { plan: BranchTest }) {
  const n = plan.files.length
  return (
    <ul className="mt-3 space-y-1 text-[13px] text-ink2">
      <li>
        <span className="font-mono text-ink">{plan.branch}</span>
        {plan.scope === 'uncommitted' ? (
          ', not committed yet'
        ) : plan.mergeBase ? (
          <>
            {' '}
            since it left <span className="font-mono">{plan.base}</span>
          </>
        ) : (
          ' (uncommitted changes only)'
        )}
        : {n} {n === 1 ? 'file' : 'files'}
        {plan.scope === 'branch' && plan.commits.length
          ? `, ${plan.commits.length} ${plan.commits.length === 1 ? 'commit' : 'commits'}`
          : ''}
        {n > 0 && (
          <details className="mt-0.5">
            <summary className="cursor-pointer text-[12px] text-ink3">Which files</summary>
            <ul className="thin-scroll mt-1 max-h-32 overflow-y-auto font-mono text-[11px] text-ink2">
              {plan.files.map((f) => (
                <li key={f.path}>
                  <span className="inline-block w-4 text-ink3">{f.status}</span>
                  {f.path}
                </li>
              ))}
            </ul>
          </details>
        )}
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
      {plan.lastFailed && (
        <li className="text-warn">
          The last test, {ago(plan.lastFailed.ended)}, found {plan.lastFailed.failed}{' '}
          {plan.lastFailed.failed === 1 ? 'problem' : 'problems'}: they are in the task, to check first.
        </li>
      )}
      {!n && (
        <li className="text-warn">
          {plan.scope === 'uncommitted' ? 'Nothing is uncommitted now.' : 'Nothing changed on this branch yet.'}
        </li>
      )}
    </ul>
  )
}
