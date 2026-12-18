import { useState } from 'react'

import { ChevronRight, ExternalLink, ScrollText } from 'lucide-react'

import type { EnvDeploys, RepoDeploys } from '../../../../../shared/types/index.ts'

import { cx, short } from '../../../../lib/format'
import { ago } from '../../../../lib/time'

import { DOT, WORD, when } from '../../deploymentLabels'

import { HistoryRow } from './HistoryRow'
import { Line } from './Line'

interface EnvRowProps {
  env: EnvDeploys
  repo: RepoDeploys
  withHistory?: boolean
}

export function EnvRow({ env, repo, withHistory }: EnvRowProps) {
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
          <span title={when(d.at)} data-tip-info>
            {ago(d.at)}
          </span>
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
            <span className="truncate text-ink3" title={when(env.latest.at)} data-tip-info>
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
