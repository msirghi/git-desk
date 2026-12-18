import { Square } from 'lucide-react'

import type { Job, RepoSummary } from '../../../../../../shared/types.ts'

import { ago } from '../../../../../lib/time'
import { Button } from '../../../../../ui'

import { SnapshotsButton } from '../../../../../components/snapshots/Snapshots'
import { LiveTestReport } from '../../../../../pages/copilot/TestReport'
import { Output } from '../../../../../pages/scripts/Output'
import { StatusIcon } from '../StatusIcon'
import type { State } from '../types'

interface RunViewProps {
  c: State
  repo: RepoSummary
}

export function RunView({ c, repo }: RunViewProps) {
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
