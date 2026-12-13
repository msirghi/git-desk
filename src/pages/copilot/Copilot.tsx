// GitHub Copilot CLI from the app: give it a task in this repository or a new task folder,
// watch it work, then review what changed. Each run is one step in Snapshots, to undo.
import { useCallback, useState } from 'react'
import { Bot, CircleCheck, CircleX, FileText, Loader2, Play, Square, SquareTerminal } from 'lucide-react'
import type { CopilotMode, Job, RepoSummary } from '../../../shared/types.ts'
import { openFile } from '../../lib/editor'
import { cx } from '../../lib/format'
import { errorText, notify } from '../../lib/notify'
import { ago } from '../../lib/time'
import { SnapshotsButton } from '../../components/snapshots/Snapshots'
import { Button } from '../../ui'
import { Output } from '../scripts/Output'
import { useCopilot } from './useCopilot'
import { useAsk } from '../../lib/commands'
import { TestBranchCard, TestBranchDialog } from './BranchTest'
import { LiveTestReport, TestHistory } from './TestReport'

type State = ReturnType<typeof useCopilot>

const MODES: { id: CopilotMode; label: string; hint: string }[] = [
  {
    id: 'safe',
    label: 'Edits and commands',
    hint: 'Changes files and runs commands, except git push and rm',
  },
  { id: 'edit', label: 'Only edits', hint: 'Changes files; every command is refused' },
  { id: 'all', label: 'Everything', hint: 'Anything you could do in a terminal, push included' },
]

export function Copilot({ repo }: { repo: RepoSummary }) {
  const c = useCopilot(repo)
  const [testing, setTesting] = useState(false)
  const closeTest = useCallback(() => setTesting(false), [])
  useAsk('test-branch', () => setTesting(true))
  if (!c.info)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Looking for Copilot CLI…
      </div>
    )
  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="space-y-5">
        {c.info.version ? (
          <>
            <TestBranchCard repo={repo} onOpen={() => setTesting(true)} />
            <TaskForm c={c} repo={repo} />
            <TestHistory repo={repo} refresh={c.status} actions={{ onFix: c.fix, onE2e: c.e2e }} />
          </>
        ) : (
          <Install />
        )}
        <Rules repo={repo} rules={c.info.rules} />
      </div>
      <div className="min-w-0">
        <Runs c={c} />
        {c.job ? <RunView c={c} repo={repo} /> : <NoRuns />}
      </div>
      {testing && c.info.version && (
        <TestBranchDialog repo={repo} model={c.model} onStarted={c.started} onClose={closeTest} />
      )}
    </div>
  )
}

function Install() {
  return (
    <div className="rounded-lg border border-line p-4 text-[13px]">
      <p className="font-medium">Copilot CLI is not installed</p>
      <p className="mt-1 text-ink2">Install it, sign in once in a terminal, then come back:</p>
      <pre className="mt-2 rounded-md bg-sunken p-2 font-mono text-[12px]">
        npm install -g @github/copilot{'\n'}copilot
      </pre>
      <p className="mt-2 text-[12px] text-ink3">
        Or <span className="font-mono">brew install copilot-cli</span>. It needs a Copilot subscription. Git Desk looks
        for the <span className="font-mono">copilot</span> command on the PATH it was started with.
      </p>
    </div>
  )
}

function TaskForm({ c, repo }: { c: State; repo: RepoSummary }) {
  const folder = `../${repo.name}--${c.folder.replace(/[^\w.-]+/g, '-') || '<branch>'}`
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void c.run()
      }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="copilot-task" className="text-[13px] font-medium">
          Task for Copilot
        </label>
        <span className="truncate font-mono text-[11px] text-ink3" title="Copilot CLI version">
          {c.info?.version}
        </span>
      </div>
      <textarea
        id="copilot-task"
        value={c.prompt}
        onChange={(e) => c.setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            void c.run()
          }
        }}
        rows={6}
        placeholder="What should it do? e.g. Add tests for the date helpers"
        className="w-full resize-y rounded-md border border-line2 bg-surface p-2 text-[13px]"
      />
      {c.notes > 0 && (
        <button type="button" onClick={c.takeNotes} className="text-[12px] text-acc hover:underline">
          Use my {c.notes} review {c.notes === 1 ? 'note' : 'notes'} as the task
        </button>
      )}
      <fieldset>
        <legend className="mb-1 text-[12px] text-ink3">It may, without asking</legend>
        <div className="flex w-fit flex-wrap rounded-md border border-line2 p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.hint}
              aria-pressed={c.mode === m.id}
              onClick={() => c.setMode(m.id)}
              className={cx(
                'h-7 rounded px-2 text-[12px]',
                c.mode === m.id ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-ink3">{MODES.find((m) => m.id === c.mode)?.hint}</p>
      </fieldset>
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={c.resume} onChange={(e) => c.setResume(e.target.checked)} />
        Continue the last conversation here
      </label>
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={c.inFolder} onChange={(e) => c.setInFolder(e.target.checked)} />
        In a new task folder
      </label>
      {c.inFolder && (
        <div>
          <input
            aria-label="Branch for the new folder"
            value={c.folder}
            onChange={(e) => c.setFolder(e.target.value)}
            placeholder="branch, e.g. copilot/date-tests"
            className="h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
          />
          <p className="mt-1 text-[11px] text-ink3">
            {`A branch from ${repo.branch} in`} <span className="font-mono">{folder}</span>: your files here stay as
            they are.
          </p>
        </div>
      )}
      <input
        aria-label="Model (optional)"
        value={c.model}
        onChange={(e) => c.setModel(e.target.value)}
        placeholder="Model (optional), e.g. claude-sonnet-4.5"
        className="h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
      />
      <div className="flex flex-wrap gap-2">
        <Button kind="primary" type="submit" disabled={!c.prompt.trim() || c.busy}>
          {c.busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start
          <kbd className="ml-1 text-[11px] opacity-70">⌘↵</kbd>
        </Button>
        <Button type="button" onClick={() => void c.terminal()} title="Work with Copilot by hand in a terminal here">
          <SquareTerminal size={14} /> Open in a terminal
        </Button>
      </div>
      <p className="text-[11px] text-ink3">
        Copilot cannot ask you anything while it runs here: what the mode does not allow is refused. If a run stops at
        once, open it in a terminal one time to sign in and trust this folder.
      </p>
    </form>
  )
}

function Rules({ repo, rules }: { repo: RepoSummary; rules: string[] }) {
  const open = (path: string) => openFile(repo.id, path, 1).catch((e) => notify(errorText(e), 'error'))
  return (
    <div>
      <h3 className="text-[13px] font-medium">Rules Copilot reads here</h3>
      {rules.length ? (
        <ul className="mt-1 space-y-0.5">
          {rules.map((r) => (
            <li key={r}>
              <button
                onClick={() => void open(r)}
                className="flex items-center gap-1.5 font-mono text-[12px] text-ink2 hover:text-acc"
              >
                <FileText size={12} /> {r}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[12px] text-ink3">
          None. Copilot reads <span className="font-mono">AGENTS.md</span>,{' '}
          <span className="font-mono">.github/copilot-instructions.md</span> and{' '}
          <span className="font-mono">.github/instructions/*.instructions.md</span>.
        </p>
      )}
    </div>
  )
}

const StatusIcon = ({ status }: { status: Job['status'] | null | undefined }) =>
  status === 'running' ? (
    <Loader2 size={14} className="animate-spin text-acc" />
  ) : status === 'ok' ? (
    <CircleCheck size={14} className="text-add" />
  ) : (
    <CircleX size={14} className={status === 'stopped' ? 'text-ink3' : 'text-del'} />
  )

function Runs({ c }: { c: State }) {
  if (c.runs.length < 2) return null
  return (
    <ul aria-label="Copilot runs" className="mb-3 flex gap-1 overflow-x-auto thin-scroll">
      {c.runs.map((r) => (
        <li key={r.id}>
          <button
            aria-pressed={c.job?.id === r.id}
            onClick={() => c.setJob(r)}
            title={r.prompt}
            className={cx(
              'flex max-w-56 items-center gap-1.5 rounded-md border px-2 py-1 text-[12px]',
              c.job?.id === r.id ? 'border-acc' : 'border-line2 hover:bg-sunken',
            )}
          >
            <StatusIcon status={c.job?.id === r.id ? c.status : r.status} />
            <span className="truncate">{r.prompt}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function RunView({ c, repo }: { c: State; repo: RepoSummary }) {
  const job = c.job as Job
  const done = c.status && c.status !== 'running'
  const go = (tab: string) => (location.hash = `#/repo/${repo.id}?tab=${tab}`)
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px]">
        <StatusIcon status={c.status} />
        <span className="min-w-0 flex-1 truncate font-medium" title={job.prompt}>
          {job.prompt}
        </span>
        <span className="text-[12px] text-ink3">{ago(job.started)}</span>
        {c.status === 'running' ? (
          <Button onClick={() => void c.stop()}>
            <Square size={13} /> Stop
          </Button>
        ) : (
          done && (
            <>
              <Button onClick={() => go('changes')}>See the changes</Button>
              <span title="Each run is one step there: undo it as a whole">
                <SnapshotsButton repo={repo} />
              </span>
            </>
          )
        )}
      </div>
      {job.test && <LiveTestReport job={job} finished={!!done} actions={{ onFix: c.fix, onE2e: c.e2e }} />}
      <Output text={c.out} repoId={repo.id} repoPath={repo.path} />
    </>
  )
}

function NoRuns() {
  return (
    <div className="grid h-[40vh] place-items-center rounded-xl border border-dashed border-line2 text-center">
      <div className="max-w-sm text-[13px] text-ink2">
        <Bot size={20} className="mx-auto mb-2 text-ink3" />
        Give Copilot a task. Its output shows here; when it finishes, review what it changed in Changes and undo the
        whole run in Snapshots if you don't want it.
      </div>
    </div>
  )
}
