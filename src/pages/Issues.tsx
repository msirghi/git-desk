// Issues assigned to you on GitHub, and a new issue in one of your repositories
// (for something you noticed in a review that is not for this pull request).
import { useEffect, useState } from 'react'
import { ArrowLeft, CircleDot, ExternalLink, Loader2, Plus, RefreshCw } from 'lucide-react'
import type { Issue } from '../../shared/types.ts'
import { api } from '../lib/api'
import { errorText, notify } from '../lib/notify'
import { ago } from '../lib/time'
import { useListNav } from '../lib/useListNav'
import { usePageKeys } from '../lib/usePageKeys'
import type { Desk } from '../useDesk'
import { Button, Empty, Skeleton } from '../ui'

const field =
  'h-9 w-full rounded-md border border-line2 bg-surface px-3 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function Issues({
  desk,
  onBack,
  backLabel = 'Your work',
}: {
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  usePageKeys({ u: onBack })
  const [list, setList] = useState<Issue[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const nav = useListNav({ primary: true })
  const fetchList = () =>
    api.issues().then(
      (l) => (setList(l), setError(null)),
      (e) => (setList([]), setError(errorText(e))),
    )
  const load = () => {
    setList(null)
    void fetchList()
  }
  useEffect(() => void fetchList(), [])

  const byRepo = new Map<string, Issue[]>()
  for (const i of list ?? []) byRepo.set(i.repo, [...(byRepo.get(i.repo) ?? []), i])

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> {backLabel}
      </button>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Issues</h1>
          <p className="mt-1 text-[13px] text-ink2">Open, assigned to you, on every GitHub you are signed in to.</p>
        </div>
        <div className="flex gap-2">
          <Button kind="ghost" onClick={load} disabled={!list}>
            <RefreshCw size={14} /> Refresh
          </Button>
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            <Plus size={14} /> New issue
          </Button>
        </div>
      </div>
      {adding && <NewIssue desk={desk} onDone={() => (setAdding(false), load())} />}
      {error && <div className="mt-4 rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{error}</div>}
      {!list && (
        <div className="mt-6">
          <Skeleton rows={4} label="Asking GitHub" />
        </div>
      )}
      {list && !list.length && !error && (
        <Empty
          icon={<CircleDot size={18} />}
          title="Nothing assigned to you"
          text="No open issues are assigned to you."
        />
      )}
      <div ref={nav}>
        {[...byRepo].map(([repo, issues]) => (
          <section key={repo} className="mt-8">
            <h2 className="font-mono text-[13px] text-ink2">{repo}</h2>
            <ul aria-label={repo} className="mt-2 divide-y divide-line border-y border-line">
              {issues.map((i) => (
                <li key={i.url}>
                  <a
                    href={i.url}
                    target="_blank"
                    rel="noreferrer"
                    data-nav
                    className="group flex items-center gap-3 py-3 hover:bg-surface"
                  >
                    <CircleDot size={15} className="shrink-0 text-add" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{i.title}</span>
                      <span className="block truncate text-[12px] text-ink3">
                        #{i.number} · updated {ago(i.updatedAt)}
                        {i.labels.length > 0 && ` · ${i.labels.join(', ')}`}
                      </span>
                    </span>
                    <ExternalLink size={14} className="shrink-0 text-ink3 group-hover:text-acc" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

function NewIssue({ desk, onDone }: { desk: Desk; onDone: () => void }) {
  const repos = (desk.repos ?? []).filter((r) => r.remote && r.remoteHost)
  const [repoId, setRepoId] = useState(repos[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const repo = repos.find((r) => r.id === repoId)
  const create = async () => {
    if (!repo || !title.trim() || busy) return
    setBusy(true)
    try {
      const { url } = await api.createIssue({ host: repo.remoteHost!, repo: repo.remote!, title, body })
      notify(`Opened ${url.split('/').slice(-3).join('/').replace('/issues/', '#')}`)
      onDone()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  if (!repos.length) return <p className="mt-4 text-[13px] text-ink2">None of your repositories has a GitHub remote.</p>
  return (
    <div className="mt-4 space-y-2 rounded-xl border border-line p-4">
      <select aria-label="Repository" value={repoId} onChange={(e) => setRepoId(e.target.value)} className={field}>
        {repos.map((r) => (
          <option key={r.id} value={r.id}>
            {r.remote} ({r.name})
          </option>
        ))}
      </select>
      <input
        autoFocus
        aria-label="Title"
        placeholder="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={field}
      />
      <textarea
        aria-label="Description"
        placeholder="What and why (Markdown)"
        rows={5}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void create()}
        className={`${field} h-auto py-2`}
      />
      <div className="flex justify-end">
        <Button kind="primary" disabled={!title.trim() || busy} onClick={() => void create()}>
          {busy && <Loader2 size={14} className="animate-spin" />} Open the issue
        </Button>
      </div>
    </div>
  )
}
