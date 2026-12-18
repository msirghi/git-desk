// The project's scripts (package.json): run one and read its output here.
import { BeforePush } from './BeforePush'
import { useState } from 'react'
import { CircleCheck, CircleX, Loader2, Play, Square } from 'lucide-react'
import type { Job, ProjectScripts, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { Empty } from '../../../../ui'
import { Output } from '../Output'
import { useJob } from '../../hooks/useJob'
import { useListNav } from '../../../../lib/useListNav'

const FIRST = ['test', 'lint', 'typecheck', 'type-check', 'check', 'build', 'format', 'dev']

export function Scripts({ repo }: { repo: RepoSummary }) {
  const [job, setJob] = useState<Job | null>(null)
  const { out, status } = useJob(job)
  const nav = useListNav<HTMLUListElement>({ primary: true })

  const scripts = useApi(() => api.scripts(repo.id), [repo.id], { onError: (m) => notify(m, 'error') })
  const info: ProjectScripts | null = scripts.error ? { runner: null, scripts: [] } : scripts.data
  // the last script run here is shown again, still running or with its output
  useApi(
    () =>
      api.jobs(repo.id).then((list) => {
        const last = list.filter((j) => j.kind !== 'copilot').at(-1)
        if (last) setJob(last)
        return list
      }),
    [repo.id],
  )

  if (!info)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Reading package.json…
      </div>
    )
  if (!info.scripts.length)
    return <Empty icon={<Play size={18} />} title="No scripts" text="This repository has no package.json scripts." />

  const sorted = info.scripts.toSorted((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
  const run = (name: string) => api.run(repo.id, name).then(setJob, (e) => notify(errorText(e), 'error'))

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div>
        <BeforePush repo={repo} info={info} />
        <ul ref={nav} aria-label="Scripts" className="space-y-0.5">
          {sorted.map((s) => {
            const mine = job?.script === s.name
            return (
              <li key={s.name}>
                <button
                  data-nav
                  aria-label={`Run ${s.name}: ${s.command}`}
                  onClick={() => void run(s.name)}
                  title={s.command}
                  className={cx(
                    'group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-sunken',
                    mine && 'bg-sunken',
                  )}
                >
                  <Play size={13} className="shrink-0 text-ink3 group-hover:text-acc" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[13px]">{s.name}</span>
                    <span className="block truncate font-mono text-[11px] text-ink3">{s.command}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="min-w-0">
        {job ? (
          <>
            <div className="mb-2 flex items-center gap-2 text-[13px]">
              {status === 'running' ? (
                <Loader2 size={14} className="animate-spin text-acc" />
              ) : status === 'ok' ? (
                <CircleCheck size={14} className="text-add" />
              ) : (
                <CircleX size={14} className="text-del" />
              )}
              <span className="font-mono">
                {info.runner} run {job.script}
              </span>
              <span className="text-ink3">
                {status === 'running'
                  ? 'running…'
                  : status === 'ok'
                    ? 'passed'
                    : status === 'stopped'
                      ? 'stopped'
                      : 'failed'}
              </span>
              {status === 'running' && (
                <button
                  onClick={() => void api.stopJob(job.id)}
                  className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink2 hover:bg-sunken hover:text-del"
                >
                  <Square size={11} /> Stop
                </button>
              )}
            </div>
            <Output text={out} repoId={repo.id} repoPath={repo.path} />
          </>
        ) : (
          <p className="pt-2 text-[13px] text-ink2">
            Pick a script to run it. File paths in the output open in your editor.
          </p>
        )}
      </div>
    </div>
  )
}

const rank = (name: string) => {
  const i = FIRST.findIndex((f) => name === f || name.startsWith(`${f}:`))
  return i < 0 ? FIRST.length : i
}
