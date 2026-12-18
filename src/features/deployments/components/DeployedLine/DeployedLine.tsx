import { Rocket } from 'lucide-react'

import { api, useApi } from '../../../../lib/api'
import { cx, short } from '../../../../lib/format'
import { ago } from '../../../../lib/time'

import { DOT } from '../../deploymentLabels'

interface DeployedLineProps {
  repoId: string
  compact?: boolean
}

export function DeployedLine({ repoId, compact = false }: DeployedLineProps) {
  const repo = useApi(() => api.repoDeployments(repoId), [repoId]).data
  const envs = repo?.envs.filter((e) => e.current) ?? []
  if (!repo || !envs.length) return null
  if (compact) {
    // One dot per environment; names, commits and times in the tooltip.
    const behind = Math.max(...envs.map((e) => e.behind ?? 0))
    const title = envs
      .map((e) => `${e.name}: ${short(e.current!.sha)}, ${ago(e.current!.at)}${e.behind ? `, ${e.behind} behind` : ''}`)
      .join('\n')
    return (
      <a
        href={`#/repo/${repoId}?tab=deployments`}
        title={title}
        data-tip-info
        className="inline-flex shrink-0 items-center gap-1.5 text-[13px] whitespace-nowrap text-ink2 hover:text-ink"
      >
        <Rocket size={14} />
        <span className="inline-flex items-center gap-0.5">
          {envs.slice(0, 5).map((e) => (
            <span key={e.name} className={cx('size-1.5 rounded-full', DOT[(e.latest ?? e.current!).state])} />
          ))}
        </span>
        {envs.length === 1 ? envs[0].name : `${envs.length} envs`}
        {behind > 0 && <span className="text-warn">+{behind}</span>}
      </a>
    )
  }
  return (
    <a
      href={`#/repo/${repoId}?tab=deployments`}
      title="What is deployed where"
      className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-ink2 hover:text-ink"
    >
      <Rocket size={14} className="shrink-0" />
      {envs.slice(0, 3).map((e, i) => (
        <span key={e.name} className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
          {i > 0 && <span className="text-ink3">·</span>}
          <span className={cx('size-1.5 rounded-full', DOT[(e.latest ?? e.current!).state])} />
          {e.name} <span className="font-mono text-[12px] text-acc">{short(e.current!.sha)}</span>
          <span className="text-ink3">{ago(e.current!.at)}</span>
          {!!e.behind && <span className="text-warn">+{e.behind}</span>}
        </span>
      ))}
      {envs.length > 3 && <span className="text-ink3">+{envs.length - 3} more</span>}
    </a>
  )
}
