// Copilot on the start page: every task given to it, in every repository and task folder,
// with whether it is still working and how many files that folder has changed.
import { useEffect, useState } from 'react'
import { Bot, CircleCheck, CircleX, Loader2 } from 'lucide-react'
import type { Job } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { ago } from '../../../../lib/time'
import { useDeskContext } from '../../../../app/DeskContext'
import { CARD } from '../../../../ui'

function useAgentRuns(): Job[] {
  const [runs, setRuns] = useState<Job[]>([])
  useEffect(() => {
    let live = true
    let timer: number | undefined
    const poll = () =>
      api.agents().then(
        (list) => {
          if (!live) return
          setRuns(list)
          timer = window.setTimeout(poll, list.some((j) => j.status === 'running') ? 3000 : 15000)
        },
        () => {
          if (live) timer = window.setTimeout(poll, 15000)
        },
      )
    void poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [])
  return runs
}

export function CopilotRuns() {
  const desk = useDeskContext()
  const runs = useAgentRuns()
  if (!runs.length) return null
  const repos = new Map((desk.repos ?? []).map((r) => [r.id, r]))
  const running = runs.filter((r) => r.status === 'running').length
  return (
    <section aria-label="Copilot" className={CARD}>
      <h2 className="text-[14px] font-semibold">
        Copilot{' '}
        <span className="text-[13px] font-normal text-ink3">{running ? `${running} working` : 'all finished'}</span>
      </h2>
      <ul className="mt-2 flex flex-col gap-0.5">
        {runs.slice(0, 8).map((j) => {
          const repo = repos.get(j.repoId)
          return (
            <li key={j.id}>
              <a
                href={`#/repo/${j.repoId}?tab=copilot`}
                data-nav
                className="-mx-2 flex items-start gap-3 rounded-md px-2 py-2 hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none"
              >
                <span className="mt-0.5 shrink-0">
                  {j.status === 'running' ? (
                    <Loader2 size={15} className="animate-spin text-acc" />
                  ) : j.status === 'ok' ? (
                    <CircleCheck size={15} className="text-add" />
                  ) : (
                    <CircleX size={15} className={j.status === 'stopped' ? 'text-ink3' : 'text-del'} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{j.prompt}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-ink3">
                    <span className="inline-flex items-center gap-1">
                      <Bot size={12} /> {repo?.name ?? 'a folder no longer shown'}
                    </span>
                    {repo && <span className="font-mono">{repo.branch}</span>}
                    {repo && repo.changed > 0 && <span>{repo.changed} changed files</span>}
                    <span>
                      {j.status === 'running' ? 'started' : 'finished'} {ago(j.ended ?? j.started)}
                    </span>
                  </span>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
