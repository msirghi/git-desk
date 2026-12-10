// History of the current branch; a query searches every branch of this repo.
// Clicking a commit opens an inline form: name → Enter creates the branch and switches to it.
import { useEffect, useState } from 'react'
import { GitBranch, GitCommitHorizontal, Loader2, Search } from 'lucide-react'
import type { Commit, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { ago } from '../lib/time'
import type { Desk } from '../useDesk'
import { Button, Refs } from '../ui'
import { cx, isBranchName, short } from '../lib/format'

export function Commits({ repo, desk }: { repo: RepoSummary; desk: Desk }) {
  const [query, setQuery] = useState('')
  const [list, setList] = useState<Commit[] | null>(null)
  const { toast, version } = desk
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(
      () => {
        api
          .commits(repo.id, query.trim())
          .then((c) => !stale && setList(c))
          .catch((e: Error) => !stale && (setList([]), toast(e.message, 'error')))
      },
      query ? 180 : 0,
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [repo.id, query, version, toast])

  return (
    <div>
      <div className="relative">
        <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-ink3" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPicked(null)
          }}
          placeholder="Paste a hash or search messages on all branches"
          className="h-11 w-full rounded-xl border border-line2 bg-surface pr-4 pl-11 text-[14px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
        />
      </div>

      {!list && (
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Reading history…
        </div>
      )}

      {list && (
        <ol className="relative mt-6 ml-1.5 border-l border-line2 pl-6">
          {list.map((c) => (
            <li key={c.hash} className="relative pb-2">
              <span
                className={cx(
                  'absolute top-4 -left-[31px] size-3 rounded-full border-2',
                  c.refs.includes('HEAD') ? 'border-acc bg-acc' : 'border-line2 bg-bg',
                )}
              />
              <button
                onClick={() => setPicked(picked === c.hash ? null : c.hash)}
                className={cx(
                  'w-full rounded-xl border px-4 py-3 text-left transition-colors',
                  picked === c.hash ? 'border-acc bg-surface' : 'border-transparent hover:border-line hover:bg-surface',
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium">{c.message}</span>
                  <Refs refs={c.refs} />
                </div>
                <div className="mt-1 flex items-center gap-2 text-[12px] text-ink3">
                  <GitCommitHorizontal size={13} />
                  <span className="font-mono text-acc">{short(c.hash)}</span>·<span>{c.author}</span>·
                  <span title={new Date(c.date).toLocaleString()}>{ago(c.date)}</span>
                </div>
              </button>
              {picked === c.hash && (
                <InlineBranch
                  commit={c}
                  onCreate={(name) => desk.createBranch(repo.id, name, c.hash)}
                  onDone={() => setPicked(null)}
                />
              )}
            </li>
          ))}
          {list.length === 0 && (
            <li className="py-4 text-[13px] text-ink2">{query ? `No commit matches “${query}”.` : 'No commits yet.'}</li>
          )}
        </ol>
      )}
    </div>
  )
}

function InlineBranch({
  commit,
  onCreate,
  onDone,
}: {
  commit: Commit
  onCreate: (name: string) => Promise<boolean>
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const valid = isBranchName(name)
  const submit = async () => {
    if (!valid || saving) return
    setSaving(true)
    const ok = await onCreate(name)
    setSaving(false)
    if (ok) onDone()
  }
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-acc-soft p-3">
      <GitBranch size={15} className="shrink-0 text-acc" />
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void submit()
          if (e.key === 'Escape') onDone()
        }}
        placeholder={`New branch from ${short(commit.hash)}`}
        className="h-8 min-w-0 flex-1 rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc"
      />
      <Button kind="primary" disabled={!valid || saving} onClick={() => void submit()}>
        {saving && <Loader2 size={14} className="animate-spin" />} Create and switch
      </Button>
    </div>
  )
}
