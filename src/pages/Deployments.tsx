// What is deployed where: every repository's GitHub environments, with the commit that runs
// there now, when and by whom it went out, and how far the base branch has moved on since.
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight, ExternalLink, Loader2, RefreshCw, Rocket, ScrollText } from 'lucide-react'
import type { Deployment, EnvDeploys, RepoDeploys, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { cx, short } from '../lib/format'
import { errorText } from '../lib/notify'
import { ago } from '../lib/time'
import { usePageKeys } from '../lib/usePageKeys'
import { Button, Empty } from '../ui'
import { JiraLink } from '../components/jira/IssueChip'

const DOT: Record<Deployment['state'], string> = {
  success: 'bg-add',
  failure: 'bg-del',
  pending: 'bg-warn animate-pulse',
  inactive: 'bg-ink3',
}
const WORD: Record<Deployment['state'], string> = {
  success: 'deployed',
  failure: 'failed',
  pending: 'in progress',
  inactive: 'inactive',
}

const when = (iso: string) => new Date(iso).toLocaleString()

export function Deployments({ repoFilter, onBack }: { repoFilter?: string; onBack: () => void }) {
  usePageKeys({ u: onBack })
  const [list, setList] = useState<RepoDeploys[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fetchList = (refresh: boolean) =>
    api.deployments(refresh).then(
      (l) => (setList(l), setError(null)),
      (e) => (setList([]), setError(errorText(e))),
    )
  const load = (refresh: boolean) => {
    setList(null)
    void fetchList(refresh)
  }
  useEffect(() => void fetchList(false), [])

  const shown = (list ?? []).filter((r) => !repoFilter || r.repo.toLowerCase() === repoFilter.toLowerCase())
  const deployed = shown.filter((r) => r.envs.length)
  const failed = shown.filter((r) => r.error)
  const none = shown.filter((r) => !r.envs.length && !r.error)

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> All repositories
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
        <Button kind="ghost" onClick={() => load(true)} disabled={!list}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>
      {error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{error}</div>}
      {!list && (
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Asking GitHub…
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

function EnvRow({ env, repo, withHistory }: { env: EnvDeploys; repo: RepoDeploys; withHistory?: boolean }) {
  const d = env.current ?? env.latest!
  const [open, setOpen] = useState(false)
  return (
    <li className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[11rem_1fr_auto]">
      <div className="flex min-w-0 items-center gap-2">
        <span className={cx('size-2 shrink-0 rounded-full', DOT[d.state])} title={WORD[d.state]} />
        <span className="truncate font-medium" title={env.name}>
          {env.name}
        </span>
      </div>
      <div className="min-w-0">
        <Line d={d} repo={repo} />
        <p className="mt-0.5 text-[12px] text-ink3">
          {d.ref && <span className="font-mono">{d.ref}</span>}
          {d.ref && ' · '}
          <span title={when(d.at)}>{ago(d.at)}</span>
          {d.by && ` · ${d.by}`}
          {!env.current && ` · ${WORD[d.state]}, nothing deployed before`}
          {env.current && env.behind !== null && (
            <span className={env.behind > 0 ? 'text-warn' : 'text-add'}>
              {' · '}
              {env.behind > 0
                ? `${env.behind} ${env.behind === 1 ? 'commit' : 'commits'} on ${env.against} not deployed`
                : `up to date with ${env.against}`}
            </span>
          )}
          {env.current && env.behind === null && (
            <span title={`The deployed commit is not in your copy of the repository`}>
              {' · '}fetch to compare with {env.against}
            </span>
          )}
        </p>
        {env.current && env.latest && (
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px]">
            <span className={cx('size-1.5 shrink-0 rounded-full', DOT[env.latest.state])} />
            <span className={env.latest.state === 'failure' ? 'text-del' : 'text-warn'}>
              Newer {WORD[env.latest.state]}:
            </span>
            <a
              href={`${repo.url}/commit/${env.latest.sha}`}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-acc hover:underline"
            >
              {short(env.latest.sha)}
            </a>
            <span className="truncate text-ink3" title={when(env.latest.at)}>
              {env.latest.ref} · {ago(env.latest.at)}
              {env.latest.by && ` · ${env.latest.by}`}
            </span>
            {env.latest.logUrl && (
              <a href={env.latest.logUrl} target="_blank" rel="noreferrer" className="text-ink3 hover:text-acc">
                log
              </a>
            )}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 sm:justify-end">
        {d.url && (
          <a
            href={d.url}
            target="_blank"
            rel="noreferrer"
            title={`Open ${d.url}`}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink2 hover:bg-sunken hover:text-ink"
          >
            <ExternalLink size={13} /> Open
          </a>
        )}
        {d.logUrl && (
          <a
            href={d.logUrl}
            target="_blank"
            rel="noreferrer"
            title="The run that deployed it"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink2 hover:bg-sunken hover:text-ink"
          >
            <ScrollText size={13} /> Log
          </a>
        )}
      </div>
      {withHistory && env.history.length > 1 && (
        <div className="sm:col-start-2 sm:col-end-4">
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="inline-flex items-center gap-1 text-[12px] text-ink2 hover:text-ink"
          >
            <ChevronRight size={13} className={cx('transition-transform', open && 'rotate-90')} />
            History · {env.history.length}
          </button>
          {open && (
            <ol aria-label={`Deployments to ${env.name}`} className="mt-1.5 space-y-1 border-l border-line pl-3">
              {env.history.map((h) => (
                <HistoryRow
                  key={`${h.sha}-${h.at}`}
                  d={h}
                  repo={repo}
                  current={!!env.current && h.sha === env.current.sha && h.at === env.current.at}
                />
              ))}
            </ol>
          )}
        </div>
      )}
    </li>
  )
}

function HistoryRow({ d, repo, current }: { d: Deployment; repo: RepoDeploys; current: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-2 text-[12px]">
      <span className={cx('size-1.5 shrink-0 rounded-full', DOT[d.state])} title={WORD[d.state]} />
      <a
        href={`${repo.url}/commit/${d.sha}`}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 font-mono text-acc hover:underline"
      >
        {short(d.sha)}
      </a>
      <span className="min-w-0 truncate" title={d.title ?? undefined}>
        {d.title ?? '—'}
      </span>
      <JiraLink text={d.title} />
      <span className="shrink-0 text-ink3" title={when(d.at)}>
        {d.ref && <span className="font-mono">{d.ref}</span>}
        {d.ref && ' · '}
        {ago(d.at)}
        {d.by && ` · ${d.by}`}
      </span>
      {current && <span className="shrink-0 rounded bg-add-soft px-1 text-[11px] text-add">running</span>}
      {d.state === 'failure' && <span className="shrink-0 text-del">failed</span>}
      {d.logUrl && (
        <a href={d.logUrl} target="_blank" rel="noreferrer" className="shrink-0 text-ink3 hover:text-acc">
          log
        </a>
      )}
    </li>
  )
}

/** The repository page's tab: its environments, what runs in each, and their history. */
export function RepoDeployments({ repo }: { repo: RepoSummary }) {
  const [data, setData] = useState<RepoDeploys | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const fetchOne = useCallback(
    (refresh: boolean) =>
      api.repoDeployments(repo.id, refresh).then(
        (d) => (setData(d), setError(d.error ?? null), setBusy(false)),
        (e) => (setError(errorText(e)), setBusy(false)),
      ),
    [repo.id],
  )
  useEffect(() => void fetchOne(false), [fetchOne])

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
        <Button
          kind="ghost"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void fetchOne(true)
          }}
        >
          <RefreshCw size={14} className={cx(busy && 'animate-spin')} /> Refresh
        </Button>
      </div>
      {error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{error}</div>}
      {!data && !error && (
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Asking GitHub…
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

function Line({ d, repo }: { d: Deployment; repo: RepoDeploys }) {
  return (
    <p className="flex min-w-0 items-baseline gap-2 text-[13px]">
      <a
        href={`${repo.url}/commit/${d.sha}`}
        target="_blank"
        rel="noreferrer"
        title="Open the commit on GitHub"
        className="shrink-0 font-mono text-acc hover:underline"
      >
        {short(d.sha)}
      </a>
      <span className="truncate" title={d.title ?? undefined}>
        {d.title ?? <span className="text-ink3">commit not on GitHub any more</span>}
      </span>
      <JiraLink text={d.title} />
    </p>
  )
}

/** One line under a repository's title: what runs in each of its environments. */
export function DeployedLine({ repoId }: { repoId: string }) {
  const [repo, setRepo] = useState<RepoDeploys | null>(null)
  useEffect(() => {
    let stale = false
    api.repoDeployments(repoId).then(
      (r) => !stale && setRepo(r),
      () => {},
    )
    return () => {
      stale = true
    }
  }, [repoId])
  const envs = repo?.envs.filter((e) => e.current) ?? []
  if (!repo || !envs.length) return null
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
