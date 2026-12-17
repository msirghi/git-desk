// GitHub Copilot CLI from the app: give it a task in this repository or a new task folder,
// watch it work, then review what changed. Each run is one step in Snapshots, to undo.
import { useCallback, useState } from 'react'
import {
  Bot,
  CircleCheck,
  CircleX,
  FileText,
  FlaskConical,
  FolderGit2,
  History,
  Loader2,
  MessageSquareText,
  Play,
  Square,
  SquareTerminal,
} from 'lucide-react'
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
import { TestBranchDialog } from './BranchTest'
import { LiveTestReport, TestHistory } from './TestReport'
import { keys } from '../../lib/keyLabel'

type State = ReturnType<typeof useCopilot>

const MODES: { id: CopilotMode; label: string; hint: string }[] = [
  {
    id: 'safe',
    label: 'Edits + commands',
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
  const ready = !!c.info.version
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Bot size={15} className="text-ink3" /> Copilot CLI
          {ready ? (
            <span className="font-mono text-[11px] font-normal text-ink3">{c.info.version}</span>
          ) : (
            <span className="font-normal text-warn">not installed</span>
          )}
        </span>
        <Rules repo={repo} rules={c.info.rules} />
        {ready && (
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={() => setTesting(true)}>
              <FlaskConical size={14} /> Test this branch…
            </Button>
            <Button
              onClick={() => void c.terminal()}
              title="Work with Copilot by hand in a terminal here. Do it once if a run stops at once: to sign in and trust this folder"
              data-tip-info
            >
              <SquareTerminal size={14} /> Open in a terminal
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {ready ? <TaskForm c={c} repo={repo} /> : <Install />}
          <Runs c={c} />
          {ready && <TestHistory repo={repo} refresh={c.status} actions={{ onFix: c.fix, onE2e: c.e2e }} />}
        </div>
        <div className="min-w-0">{c.job ? <RunView c={c} repo={repo} /> : <NoRuns />}</div>
      </div>
      {testing && ready && <TestBranchDialog repo={repo} model={c.model} onStarted={c.started} onClose={closeTest} />}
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
        Or <span className="font-mono">brew install copilot-cli</span>. It needs a Copilot subscription. Reef looks for
        the <span className="font-mono">copilot</span> command on the PATH it was started with.
      </p>
    </div>
  )
}

/** A small on/off chip, for the switches under the task. */
function Chip({
  on,
  onChange,
  icon,
  label,
  tip,
}: {
  on: boolean
  onChange: (v: boolean) => void
  icon: React.ReactNode
  label: string
  tip: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      title={tip}
      data-tip-info
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded-md px-2 text-[12px]',
        on ? 'bg-acc-soft text-acc' : 'text-ink3 hover:bg-sunken hover:text-ink2',
      )}
    >
      {icon} {label}
    </button>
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
    >
      <div className="rounded-lg border border-line2 bg-surface focus-within:border-acc">
        <label htmlFor="copilot-task" className="sr-only">
          Task for Copilot
        </label>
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
          rows={5}
          placeholder="What should Copilot do? e.g. Add tests for the date helpers"
          className="block w-full resize-y bg-transparent p-3 text-[13px] outline-none placeholder:text-ink3"
        />
        {c.notes > 0 && (
          <button
            type="button"
            onClick={c.takeNotes}
            className="mx-3 mb-2 inline-flex items-center gap-1 text-[12px] text-acc hover:underline"
          >
            <MessageSquareText size={12} /> Use my {c.notes} review {c.notes === 1 ? 'note' : 'notes'}
          </button>
        )}
        {c.inFolder && (
          <div className="mx-3 mb-2">
            <input
              aria-label="Branch for the new folder"
              value={c.folder}
              onChange={(e) => c.setFolder(e.target.value)}
              placeholder="branch, e.g. copilot/date-tests"
              className="h-7 w-full rounded-md border border-line2 bg-bg px-2 font-mono text-[12px] outline-none focus:border-acc"
            />
            <p className="mt-1 truncate text-[11px] text-ink3" title={folder} data-tip-info>
              From {repo.branch} in <span className="font-mono">{folder}</span>; your files here stay as they are
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t border-line px-2 py-2">
          <div role="group" aria-label="It may, without asking" className="flex w-fit rounded-md bg-sunken p-0.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                data-tip-info
                aria-pressed={c.mode === m.id}
                onClick={() => c.setMode(m.id)}
                className={cx(
                  'h-6 rounded px-2 text-[12px] whitespace-nowrap',
                  c.mode === m.id ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Chip
              on={c.resume}
              onChange={c.setResume}
              icon={<History size={12} />}
              label="Continue"
              tip="Continue the last conversation here"
            />
            <Chip
              on={c.inFolder}
              onChange={c.setInFolder}
              icon={<FolderGit2 size={12} />}
              label="New folder"
              tip="Work in a new task folder on its own branch; your files here stay as they are"
            />
            <input
              aria-label="Model (optional)"
              value={c.model}
              onChange={(e) => c.setModel(e.target.value)}
              placeholder="model"
              title="Model (optional), e.g. claude-sonnet-4.5"
              className="h-6 w-20 min-w-0 rounded-md bg-transparent px-2 font-mono text-[11px] outline-none placeholder:text-ink3 hover:bg-sunken focus:bg-sunken"
            />
            <Button
              kind="primary"
              type="submit"
              className="ml-auto h-7 px-2.5 text-[12px]"
              disabled={!c.prompt.trim() || c.busy}
            >
              {c.busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Start
              <kbd className="text-[10px] opacity-70">{keys('⌘↵')}</kbd>
            </Button>
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-ink3">
        It can't ask you anything while it runs: what the mode doesn't allow is refused.
      </p>
    </form>
  )
}

function Rules({ repo, rules }: { repo: RepoSummary; rules: string[] }) {
  const open = (path: string) => openFile(repo.id, path, 1).catch((e) => notify(errorText(e), 'error'))
  if (!rules.length)
    return (
      <span
        className="text-[12px] text-ink3"
        title="Copilot reads AGENTS.md, .github/copilot-instructions.md and .github/instructions/*.instructions.md"
        data-tip-info
      >
        No rules file
      </span>
    )
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink3">
      Rules:
      {rules.map((r) => (
        <button
          key={r}
          onClick={() => void open(r)}
          title={`Open ${r} in your editor`}
          data-tip-info
          className="inline-flex items-center gap-1 font-mono text-[11px] text-ink2 hover:text-acc"
        >
          <FileText size={11} /> {r.split('/').pop()}
        </button>
      ))}
    </span>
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
  if (!c.runs.length) return null
  return (
    <div>
      <h3 className="mb-1 flex items-center gap-1.5 text-[13px] font-medium">
        <Bot size={13} /> Runs
      </h3>
      <ul aria-label="Copilot runs" className="flex flex-col gap-0.5">
        {c.runs.slice(0, 10).map((r) => {
          const on = c.job?.id === r.id
          return (
            <li key={r.id}>
              <button
                aria-pressed={on}
                onClick={() => c.setJob(r)}
                title={r.prompt}
                className={cx(
                  'flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px]',
                  on ? 'bg-sunken text-ink' : 'text-ink2 hover:bg-sunken',
                )}
              >
                <StatusIcon status={on ? c.status : r.status} />
                <span className="min-w-0 flex-1 truncate">{r.prompt}</span>
                <span className="shrink-0 text-ink3">{ago(r.started)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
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
    <div className="grid h-[40vh] place-items-center rounded-lg border border-dashed border-line2 text-center">
      <div className="max-w-sm text-[13px] text-ink2">
        <Bot size={20} className="mx-auto mb-2 text-ink3" />
        Give Copilot a task. Its output shows here; when it finishes, review what it changed in Changes and undo the
        whole run in Snapshots if you don't want it.
      </div>
    </div>
  )
}
