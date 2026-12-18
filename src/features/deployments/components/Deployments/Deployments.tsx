import { ArrowLeft, RefreshCw, Rocket } from 'lucide-react'

import { Button, Empty, Skeleton } from '../../../../ui'

import { EnvRow } from '../EnvRow'

import { useDeployments } from './useDeployments'

interface DeploymentsProps {
  repoFilter?: string
  onBack: () => void
  backLabel?: string
}

export function Deployments({ repoFilter, onBack, backLabel = 'Your work' }: DeploymentsProps) {
  const { list, error, deployed, failed, none, refresh } = useDeployments(repoFilter, onBack)

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> {backLabel}
      </button>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Deployments</h1>
          <p className="mt-1 text-[13px] text-ink2">
            {repoFilter ? (
              <>
                <span className="font-mono">{repoFilter}</span> ·{' '}
                <a href="#/deployments" className="text-acc hover:underline">
                  all repositories
                </a>
              </>
            ) : (
              'What runs in each environment of your repositories, from GitHub deployments.'
            )}
          </p>
        </div>
        <Button kind="ghost" onClick={refresh} disabled={!list}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>
      {error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{error}</div>}
      {!list && (
        <div className="mt-6">
          <Skeleton rows={3} label="Asking GitHub" />
        </div>
      )}
      {list && !deployed.length && !error && (
        <Empty
          icon={<Rocket size={18} />}
          title="No deployments"
          text="None of these repositories has GitHub deployments. Workflows with an environment: and services like Vercel or Netlify create them."
        />
      )}

      {deployed.map((r) => (
        <section key={r.repoId} className="mt-8">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="truncate">
              <a href={`#/repo/${r.repoId}`} className="font-semibold hover:underline">
                {r.name}
              </a>{' '}
              <a
                href={`${r.url}/deployments`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[12px] text-ink3 hover:text-acc"
              >
                {r.repo}
              </a>
            </h2>
          </div>
          <ul aria-label={`Environments of ${r.repo}`} className="mt-2 divide-y divide-line border-y border-line">
            {r.envs.map((e) => (
              <EnvRow key={e.name} env={e} repo={r} />
            ))}
          </ul>
        </section>
      ))}

      {failed.length > 0 && (
        <section className="mt-8 text-[13px]">
          <h2 className="text-ink2">Could not read</h2>
          <ul className="mt-1 space-y-0.5">
            {failed.map((r) => (
              <li key={r.repoId}>
                <span className="font-mono">{r.repo}</span> <span className="text-del">{r.error}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {none.length > 0 && list && deployed.length > 0 && (
        <p className="mt-8 text-[13px] text-ink3">No deployments in {none.map((r) => r.name).join(', ')}.</p>
      )}
    </>
  )
}
