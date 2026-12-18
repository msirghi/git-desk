// "While you were away": when the start page opens after a few hours, one short list of
// what needs you: reviews asked of you, your pull requests' checks and reviews, tickets
// that changed, repositories behind origin and changes left uncommitted for a day.
import type { ReactNode } from 'react'
import { Sun, X } from 'lucide-react'
import { pullHash } from '../../../../lib/format'
import { openIssue } from '../../../../lib/jira'
import { ago } from '../../../../lib/time'
import type { useMorning } from '../../hooks/useMorning'
import { useDeskContext } from '../../../../app/DeskContext'

const DAY = 24 * 3600_000

function Line({ tone, children }: { tone?: 'bad' | 'good'; children: ReactNode }) {
  return (
    <li className="flex gap-2 text-[13px] leading-relaxed">
      <span
        aria-hidden
        className={`mt-[7px] size-1.5 shrink-0 rounded-full ${tone === 'bad' ? 'bg-del' : tone === 'good' ? 'bg-add' : 'bg-ink3'}`}
      />
      <span className="min-w-0">{children}</span>
    </li>
  )
}

const link = 'text-acc hover:underline'

export function Morning({ m }: { m: ReturnType<typeof useMorning> }) {
  const desk = useDeskContext()
  if (!m.since) return null
  const mine = desk.pulls?.mine ?? []
  const asked = desk.pulls?.reviewRequested ?? []
  const failed = mine.filter((p) => p.checks === 'failure')
  const changes = mine.filter((p) => p.review === 'changes')
  const approved = mine.filter((p) => p.review === 'approved' && p.checks !== 'failure')
  const repos = desk.repos ?? []
  const behind = repos.filter((r) => r.behind > 0)
  const stale = repos.filter((r) => r.changedSince && m.now - Date.parse(r.changedSince) > DAY)

  const lines: ReactNode[] = []
  if (asked.length)
    lines.push(
      <Line key="asked" tone="bad">
        {`${asked.length} ${asked.length === 1 ? 'pull request waits' : 'pull requests wait'} for your review:`}{' '}
        {asked.slice(0, 3).map((p, i) => (
          <span key={pullHash(p)}>
            {i > 0 && ', '}
            <a className={link} href={pullHash(p)}>
              {p.repo.split('/')[1]}#{p.number}
            </a>
          </span>
        ))}
      </Line>,
    )
  for (const p of failed)
    lines.push(
      <Line key={`f${pullHash(p)}`} tone="bad">
        Checks failed on{' '}
        <a className={link} href={pullHash(p)}>
          {p.title}
        </a>
      </Line>,
    )
  for (const p of changes)
    lines.push(
      <Line key={`c${pullHash(p)}`} tone="bad">
        Changes requested on{' '}
        <a className={link} href={pullHash(p)}>
          {p.title}
        </a>
      </Line>,
    )
  for (const p of approved)
    lines.push(
      <Line key={`a${pullHash(p)}`} tone="good">
        <a className={link} href={pullHash(p)}>
          {p.title}
        </a>{' '}
        is approved
      </Line>,
    )
  if (m.tickets?.length)
    lines.push(
      <Line key="tickets">
        {m.tickets.length === 1 ? 'One of your tickets changed:' : `${m.tickets.length} of your tickets changed:`}{' '}
        {m.tickets.slice(0, 4).map((t, i) => (
          <span key={t.key}>
            {i > 0 && ', '}
            <button className={link} onClick={() => openIssue(t.key)} title={t.summary} data-tip-info>
              {t.key}
            </button>
          </span>
        ))}
      </Line>,
    )
  if (behind.length)
    lines.push(
      <Line key="behind">
        {`Behind origin: ${behind.map((r) => `${r.name} (${r.behind})`).join(', ')}. Pull all brings them up to date.`}
      </Line>,
    )
  if (stale.length)
    lines.push(<Line key="stale">{`Uncommitted for over a day: ${stale.map((r) => r.name).join(', ')}`}</Line>)
  if (!lines.length) lines.push(<Line key="calm">Nothing waits on you. A quiet start.</Line>)

  return (
    <section aria-label="While you were away" className="rounded-xl bg-acc-soft px-[18px] py-3">
      <div className="flex items-center gap-2">
        <Sun size={15} className="text-acc" />
        <h2 className="flex-1 text-[14px] font-semibold">While you were away</h2>
        <span className="hidden text-[12px] whitespace-nowrap text-ink3 sm:inline">{`last here ${ago(m.since)}`}</span>
        <button
          onClick={m.hide}
          title="Close the summary"
          className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>
      <ul className="mt-1 flex flex-col gap-0.5">{lines}</ul>
    </section>
  )
}
