// Tags: create one on a commit (with a message: an annotated tag), push it, delete it here
// or on the remote, and compare two tags (what went into a release).
import { useState } from 'react'
import { ArrowUpFromLine, GitCompare, Loader2, Plus, Tag as TagIcon, Trash2 } from 'lucide-react'
import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../../lib/api'
import { short } from '../../../../../lib/format'
import { errorText, notify } from '../../../../../lib/notify'
import { ago } from '../../../../../lib/time'
import { Button, Confirm } from '../../../../../ui'

const field =
  'h-8 rounded-md border border-line2 bg-surface px-2.5 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function Tags({ repo, version, onChange }: { repo: RepoSummary; version: number; onChange: () => void }) {
  const loaded = useApi(() => api.tags(repo.id), [repo.id, version], { onError: (m) => notify(m, 'error') })
  const tags = loaded.error ? [] : loaded.data
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [at, setAt] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key)
    try {
      await fn()
      notify(done)
      onChange()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(null)
    }
  }
  const create = () =>
    void run('new', () => api.createTag(repo.id, name.trim(), at.trim(), message), `Tagged ${name.trim()}`).then(() => {
      setAdding(false)
      setName('')
      setAt('')
      setMessage('')
    })
  const compare = (from: string, to: string) => {
    location.hash = `/repo/${repo.id}?tab=compare&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  }

  return (
    <section className="mt-8">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex-1 text-[12px] font-medium text-ink3">Tags</h3>
        <button
          onClick={() => setAdding(!adding)}
          aria-expanded={adding}
          className="inline-flex items-center gap-1 text-[12px] text-acc hover:underline"
        >
          <Plus size={12} /> New tag
        </button>
      </div>
      {adding && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
          <input
            autoFocus
            aria-label="Tag name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="v1.4.0"
            className={`${field} w-36 font-mono`}
          />
          <input
            aria-label="Commit (empty: the current one)"
            value={at}
            onChange={(e) => setAt(e.target.value)}
            placeholder={`on ${repo.branch} (or a hash)`}
            className={`${field} w-48 font-mono`}
          />
          <input
            aria-label="Message (makes an annotated tag)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && create()}
            placeholder="Message (optional)"
            className={`${field} min-w-48 flex-1`}
          />
          <Button kind="primary" disabled={!name.trim() || busy === 'new'} onClick={create}>
            {busy === 'new' ? <Loader2 size={14} className="animate-spin" /> : <TagIcon size={14} />} Create
          </Button>
        </div>
      )}
      {!tags ? (
        <Loader2 size={14} className="animate-spin text-ink3" />
      ) : !tags.length ? (
        <p className="text-[13px] text-ink3">No tags yet.</p>
      ) : (
        <ul aria-label="Tags" className="divide-y divide-line rounded-xl border border-line bg-surface">
          {tags.slice(0, 50).map((t, i) => (
            <li
              key={t.name}
              data-nav
              tabIndex={-1}
              aria-label={`${t.name}${t.pushed ? '' : ', not pushed'}`}
              className="flex items-center gap-3 px-4 py-2.5"
            >
              <TagIcon size={14} className="shrink-0 text-ink3" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-mono text-[13px]">{t.name}</span>
                  {!t.pushed && <span className="rounded bg-warn-soft px-1.5 text-[11px] text-warn">not pushed</span>}
                </div>
                <div className="truncate text-[12px] text-ink3">
                  {short(t.hash)} · {t.subject} · {ago(t.date)}
                </div>
              </div>
              {busy === t.name ? (
                <Loader2 size={14} className="animate-spin text-ink3" />
              ) : (
                <div className="flex items-center gap-1">
                  {tags[i + 1] && (
                    <button
                      onClick={() => compare(tags[i + 1].name, t.name)}
                      title={`What changed since ${tags[i + 1].name}`}
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink2 hover:bg-sunken"
                    >
                      <GitCompare size={13} /> <span className="hidden sm:inline">since {tags[i + 1].name}</span>
                    </button>
                  )}
                  {!t.pushed && repo.remote && (
                    <button
                      onClick={() => void run(t.name, () => api.pushTag(repo.id, t.name), `Pushed ${t.name}`)}
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-acc hover:bg-acc-soft"
                    >
                      <ArrowUpFromLine size={13} /> Push
                    </button>
                  )}
                  <Confirm
                    question={t.pushed ? `Delete ${t.name} here?` : `Delete ${t.name}?`}
                    confirm="Delete"
                    label={`Delete ${t.name}`}
                    onConfirm={() => void run(t.name, () => api.deleteTag(repo.id, t.name, false), `Deleted ${t.name}`)}
                  >
                    <Trash2 size={13} />
                  </Confirm>
                  {t.pushed && (
                    <Confirm
                      question={`Delete ${t.name} on the remote, for everyone?`}
                      confirm="Delete there"
                      label={`Delete ${t.name} on the remote`}
                      onConfirm={() =>
                        void run(t.name, () => api.deleteTag(repo.id, t.name, true), `Deleted ${t.name} on the remote`)
                      }
                    >
                      <span className="text-[12px]">remote</span>
                    </Confirm>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
