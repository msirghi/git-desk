import { Bot, FlaskConical, Loader2, SquareTerminal } from 'lucide-react'

import type { RepoSummary } from '../../../../../shared/types.ts'

import { Button } from '../../../../ui'

import { TestHistory } from '../../../../pages/copilot/TestReport'
import { TestBranchDialog } from '../TestBranchDialog'

import { Install } from './Install'
import { NoRuns } from './NoRuns'
import { Rules } from './Rules'
import { Runs } from './Runs'
import { RunView } from './RunView'
import { TaskForm } from './TaskForm'
import { useCopilotPage } from './useCopilotPage'

interface CopilotProps {
  repo: RepoSummary
}

export function Copilot({ repo }: CopilotProps) {
  const { c, testing, setTesting, closeTest } = useCopilotPage(repo)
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
