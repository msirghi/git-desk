import { Rocket } from 'lucide-react'

import type { RepoDeploys } from '../../../../../shared/types/index.ts'

import { cx } from '../../../../lib/format'

interface DeployDotProps {
  repo: RepoDeploys | undefined
}

export function DeployDot({ repo }: DeployDotProps) {
  const env = repo?.envs.find((e) => e.current || e.latest)
  if (!repo || !env) return null
  const failed = env.latest?.state === 'failure'
  const running = env.latest?.state === 'pending'
  const behind = env.current && env.behind ? env.behind : 0
  const title = failed
    ? `${env.name}: the last deployment failed`
    : running
      ? `${env.name}: deploying now`
      : behind
        ? `${env.name}: ${behind} ${behind === 1 ? 'commit' : 'commits'} on ${env.against} not deployed`
        : `${env.name}: up to date`
  return (
    <a
      href={`#/repo/${repo.repoId}?tab=deployments`}
      title={title}
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
      className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded px-1 text-[11px] whitespace-nowrap text-ink3 hover:bg-sunken hover:text-ink"
    >
      <Rocket size={11} />
      <span
        className={cx(
          'size-1.5 rounded-full',
          failed ? 'bg-del' : running ? 'bg-warn animate-pulse' : behind ? 'bg-warn' : 'bg-add',
        )}
      />
      {failed ? <span className="text-del">failed</span> : behind ? <span className="text-warn">+{behind}</span> : null}
    </a>
  )
}
