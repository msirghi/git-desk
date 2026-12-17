// One ticket across every repository: the branches named after it, the pull requests about
// it and the commits that mention it. Opened from the search with a key like PROJ-123.
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, GitBranch, GitCommitHorizontal, GitPullRequest, Loader2, Ticket } from 'lucide-react'
import type { TicketRepo, TicketResult } from '../../shared/types.ts'
import { IssueLine } from '../components/jira/IssueChip'
import { api } from '../lib/api'
import { cx, pullHash, short } from '../lib/format'
import { jiraOn, openIssue, useJiraSettings } from '../lib/jira'
import { errorText } from '../lib/notify'
import { ago } from '../lib/time'
import { usePageKeys } from '../lib/usePageKeys'
import { useListNav } from '../lib/useListNav'
import type { Desk } from '../useDesk'
import { Button } from '../ui'

function useTicket(key: string) {
  const [result, setResult] = useState<TicketResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    api.ticket(key).then(
      (r) => (setResult(r), setError(null)),
      (e) => setError(errorText(e)),
    )
  }, [key])
  useEffect(load, [load])
  return { result, error, load }
}

export function TicketPage({
  ticketKey,
  desk,
  onBack,
  backLabel = 'Your work',
}: {
  ticketKey: string
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  usePageKeys({ u: onBack })
  const { result, error, load } = useTicket(ticketKey)
  const jira = jiraOn(useJiraSettings())
  const nav = useListNav<HTMLDivElement>({})
  return (
    <div>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> {backLabel}
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Ticket size={20} className="text-acc" />
        <h1 className="font-mono text-2xl font-semibold tracking-tight" data-no-translate>
          {ticketKey}
        </h1>
        {jira && (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-2 text-ink2">
              <IssueLine issueKey={ticketKey} />
            </span>
            <Button kind="ghost" onClick={() => openIssue(ticketKey)}>
              <ExternalLink size={14} /> Open in Jira
            </Button>
          </>
        )}
      </div>
      <p className="mt-1 text-ink2">Branches named after it, pull requests about it and commits that mention it.</p>

      {error && <p className="mt-6 text-del">{error}</p>}
      {!result && !error && (
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Looking in every repository…
        </div>
      )}
      {result && !result.repos.length && (
        <p className="mt-6 text-ink2">Nothing mentions {ticketKey} in any repository.</p>
      )}
      <div ref={nav} className="mt-6 space-y-8">
        {result?.repos.map((r) => (
          <RepoBlock key={r.repoId} r={r} desk={desk} onChange={load} />
        ))}
      </div>
    </div>
  )
}

function RepoBlock({ r, desk, onChange }: { r: TicketRepo; desk: Desk; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const switchTo = async (name: string, remote: boolean) => {
    setBusy(name)
    try {
      await api.switchBranch(r.repoId, name, remote)
      desk.toast(`Switched ${r.repoName} to ${remote ? name.replace(/^[^/]+\//, '') : name}`)
      desk.bump()
      onChange()
    } catch (e) {
      desk.toast(errorText(e), 'error')
    } finally {
      setBusy(null)
    }
  }
  const row =
    'flex items-center gap-3 rounded-lg px-2 py-2 text-[14px] hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none'
  return (
    <section aria-label={r.repoName}>
      <h2 className="flex items-baseline gap-3">
        <a href={`#/repo/${r.repoId}`} className="text-[17px] font-semibold hover:text-acc">
          {r.repoName}
        </a>
        <span className="font-mono text-[12px] text-ink3">on {r.current}</span>
      </h2>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {r.branches.map((b) => {
          const here = b.name === r.current
          return (
            <li key={b.name} className={row}>
              <GitBranch size={15} className={cx('shrink-0', here ? 'text-acc' : 'text-ink3')} />
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{b.name}</span>
              <span className="shrink-0 text-[12px] text-ink3">{ago(b.date)}</span>
              {here ? (
                <span className="shrink-0 rounded bg-acc-soft px-1.5 text-[12px] text-acc">current</span>
              ) : (
                <Button
                  data-nav
                  disabled={busy !== null}
                  onClick={() => void switchTo(b.name, b.remote)}
                  title={b.remote ? 'Check out this branch from the remote' : 'Switch to this branch'}
                >
                  {busy === b.name && <Loader2 size={13} className="animate-spin" />}
                  {b.remote ? 'Check out' : 'Switch'}
                </Button>
              )}
            </li>
          )
        })}
        {r.pulls.map((p) => (
          <li key={p.number}>
            <a data-nav href={pullHash(p)} className={row}>
              <GitPullRequest
                size={15}
                className={cx(
                  'shrink-0',
                  p.state === 'merged' ? 'text-acc' : p.state === 'closed' ? 'text-del' : 'text-add',
                )}
              />
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="shrink-0 text-[12px] text-ink3">
                {p.draft && p.state === 'open' ? 'draft' : p.state} · #{p.number}
              </span>
            </a>
          </li>
        ))}
        {r.commits.map((c) => (
          <li key={c.hash}>
            <a
              data-nav
              href={`#/repo/${r.repoId}?tab=compare&from=${c.hash}~1&to=${c.hash}`}
              title="See what this commit changed"
              className={row}
            >
              <GitCommitHorizontal size={15} className="shrink-0 text-ink3" />
              <span className="min-w-0 flex-1 truncate" data-no-translate>
                {c.subject}
              </span>
              <span className="shrink-0 font-mono text-[12px] text-ink3">{short(c.hash)}</span>
              <span className="hidden shrink-0 text-[12px] text-ink3 sm:inline">
                {c.author} · {ago(c.date)}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {r.pullsError && <p className="mt-1 text-[12px] text-ink3">Pull requests: {r.pullsError}</p>}
    </section>
  )
}
