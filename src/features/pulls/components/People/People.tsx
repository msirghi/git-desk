// Who reviews the pull request and its labels: ask someone (again), remove a request,
// add or remove labels. Each change goes to GitHub when you click it.
import { useState } from 'react'
import { Check, CircleDot, Loader2, MessageSquare, Plus, RotateCcw, Tag, UserPlus, X } from 'lucide-react'
import type { Label, PullDetail, Reviewer } from '../../../../../shared/types/index.ts'
import { api, type PullKey } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'

const STATE: Record<Reviewer['state'], { icon: React.ReactNode; text: string }> = {
  requested: { icon: <CircleDot size={12} className="text-warn" />, text: 'review requested' },
  approved: { icon: <Check size={12} className="text-add" />, text: 'approved' },
  changes: { icon: <X size={12} className="text-del" />, text: 'requested changes' },
  commented: { icon: <MessageSquare size={12} className="text-ink3" />, text: 'commented' },
}

export function People({ pr, detail, onChange }: { pr: PullKey; detail: PullDetail; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState<'reviewer' | 'label' | null>(null)
  const [login, setLogin] = useState('')
  const [labels, setLabels] = useState<Label[] | null>(null)
  const open = detail.state === 'open'

  const edit = async (o: Parameters<typeof api.editPull>[1], done: string) => {
    setBusy(true)
    try {
      await api.editPull(pr, o)
      notify(done)
      onChange()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const startLabel = () => {
    setAdding('label')
    if (!labels) api.repoLabels(pr).then(setLabels, (e) => (notify(errorText(e), 'error'), setAdding(null)))
  }
  const chip = 'inline-flex h-6 items-center gap-1 rounded-full border border-line px-2 text-[12px]'
  const unused = (labels ?? []).filter((l) => !detail.labels.some((x) => x.name === l.name))

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-ink3">Reviewers</span>
        {!detail.reviewers.length && !open && <span className="text-ink3">none</span>}
        {detail.reviewers.map((r) => (
          <span key={r.login} className={chip} title={`${r.login}: ${STATE[r.state].text}`}>
            {STATE[r.state].icon} {r.login}
            {open && r.state !== 'requested' && (
              <button
                disabled={busy}
                title="Ask for a review again"
                className="text-ink3 hover:text-acc"
                onClick={() => void edit({ addReviewers: [r.login] }, `Asked ${r.login} to review again`)}
              >
                <RotateCcw size={11} />
              </button>
            )}
            {open && r.state === 'requested' && (
              <button
                disabled={busy}
                title="Remove the review request"
                className="text-ink3 hover:text-del"
                onClick={() => void edit({ removeReviewers: [r.login] }, `Removed ${r.login}`)}
              >
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        {open &&
          (adding === 'reviewer' ? (
            <input
              autoFocus
              value={login}
              onChange={(e) => setLogin(e.target.value.trim())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && login)
                  void edit({ addReviewers: [login] }, `Asked ${login} to review`).then(() => {
                    setLogin('')
                    setAdding(null)
                  })
                if (e.key === 'Escape') setAdding(null)
              }}
              onBlur={() => !login && setAdding(null)}
              placeholder="login or org/team, ↵"
              className="h-6 w-44 rounded-full border border-acc px-2.5 text-[12px] outline-none"
            />
          ) : (
            <button className={`${chip} text-ink2 hover:text-ink`} onClick={() => setAdding('reviewer')}>
              <UserPlus size={12} /> Add
            </button>
          ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-ink3">Labels</span>
        {!detail.labels.length && !open && <span className="text-ink3">none</span>}
        {detail.labels.map((l) => (
          <span key={l.name} className={chip}>
            <span className="size-2 rounded-full" style={{ background: `#${l.color}` }} /> {l.name}
            {open && (
              <button
                disabled={busy}
                className="text-ink3 hover:text-del"
                title="Remove the label"
                onClick={() => void edit({ removeLabels: [l.name] }, `Removed “${l.name}”`)}
              >
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        {open &&
          (adding === 'label' ? (
            labels ? (
              <select
                autoFocus
                value=""
                onChange={(e) =>
                  e.target.value &&
                  void edit({ addLabels: [e.target.value] }, `Added “${e.target.value}”`).then(() => setAdding(null))
                }
                onBlur={() => setAdding(null)}
                className="h-6 rounded-full border border-acc bg-surface px-2 text-[12px] outline-none"
              >
                <option value="">{unused.length ? 'Pick a label…' : 'No more labels'}</option>
                {unused.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            ) : (
              <Loader2 size={13} className="animate-spin text-ink3" />
            )
          ) : (
            <button className={`${chip} text-ink2 hover:text-ink`} onClick={startLabel}>
              <Tag size={12} /> <Plus size={11} />
            </button>
          ))}
        {busy && <Loader2 size={13} className="animate-spin text-ink3" />}
      </div>
    </div>
  )
}
