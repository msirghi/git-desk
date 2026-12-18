import { RefreshCw, Rocket } from 'lucide-react'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { cx } from '../../../../lib/format'
import { Button, Empty, Skeleton } from '../../../../ui'

import { EnvRow } from '../EnvRow'

import { useRepoDeployments } from './useRepoDeployments'

interface RepoDeploymentsProps {
  repo: RepoSummary
}

export function RepoDeployments({ repo }: RepoDeploymentsProps) {
  const { data, error, busy, refresh } = useRepoDeployments(repo)
  if (!repo.remote)
    return (
      <Empty
        icon={<Rocket size={18} />}
        title="No GitHub remote"
        text="Deployments come from GitHub: this repository has no origin there."
      />
    )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink2">
          What runs in each environment, from GitHub deployments
          {data && (
            <>
              {' · '}
              <a href={`${data.url}/deployments`} target="_blank" rel="noreferrer" className="text-acc hover:underline">
                on GitHub
              </a>
            </>
          )}
        </p>
        <Button kind="ghost" disabled={busy} onClick={refresh}>
          <RefreshCw size={14} className={cx(busy && 'animate-spin')} /> Refresh
        </Button>
      </div>
      {error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{error}</div>}
      {!data && !error && (
        <div className="mt-6">
          <Skeleton rows={3} label="Asking GitHub" />
        </div>
      )}
      {data && !data.envs.length && !error && (
        <Empty
          icon={<Rocket size={18} />}
          title="Nothing deployed"
          text="This repository has no GitHub deployments. A workflow job with environment: creates them, and so do Vercel, Netlify and the like when linked to GitHub."
        />
      )}
      {data && data.envs.length > 0 && (
        <ul aria-label="Environments" className="mt-4 divide-y divide-line border-y border-line">
          {data.envs.map((e) => (
            <EnvRow key={e.name} env={e} repo={data} withHistory />
          ))}
        </ul>
      )}
    </>
  )
}
