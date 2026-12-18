// Branches of one repository: switch, see how far each is from its remote, and clean up
// the ones already merged.
import { Tags } from './Tags'
import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, GitBranch, Loader2, Trash2 } from 'lucide-react'
import type { Branch, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { useListNav } from '../../../../lib/useListNav'
import { cx } from '../../../../lib/format'
import { ago } from '../../../../lib/time'
import { Button, Confirm } from '../../../../ui'
import { useDeskContext } from '../../../../app/DeskContext'

export function Branches({ repo }: { repo: RepoSummary }) {
  const desk = useDeskContext()
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const nav = useListNav({ primary: true })
  const { toast } = desk
  const version = desk.repoVersion(repo.id)
  const bump = () => desk.bumpRepo(repo.id)

  const branches = useApi(() => api.branches(repo.id), [repo.id, version], { onError: (m) => toast(m, 'error') })
  const list: Branch[] | null = branches.error ? [] : branches.data

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key)
    try {
      await fn()
      toast(done)
      bump()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
      branches.reload()
    }
  }

  if (!list)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Reading branches…
      </div>
    )
  const q = filter.trim().toLowerCase()
  const shown = q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list
  const local = shown.filter((b) => !b.remote)
  const remote = shown.filter((b) => b.remote)
  const merged = list.filter((b) => b.merged && !b.current && !b.remote)

  return (
    <div ref={nav} className="max-w-4xl">
      <div className="flex flex-wrap items-center gap-3">
        <input
          data-list-filter
          aria-label="Filter branches"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter branches"
          className="h-8 w-64 rounded-md border border-line2 bg-surface px-2.5 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
        />
        <span className="text-[13px] text-ink3">
          {list.filter((b) => !b.remote).length} local · {list.filter((b) => b.remote).length} only on the remote
        </span>
        {merged.length > 0 && (
          <span className="ml-auto">
            <Confirm
              question={`Delete ${merged.length} merged ${merged.length === 1 ? 'branch' : 'branches'}?`}
              confirm="Delete"
              onConfirm={() =>
                void run(
                  'merged',
                  () => api.deleteMerged(repo.id),
                  `Deleted ${merged.length} merged ${merged.length === 1 ? 'branch' : 'branches'}`,
                )
              }
            >
              <Trash2 size={13} /> Delete {merged.length} merged
            </Confirm>
          </span>
        )}
      </div>

      <Section title="Local">
        {local.map((b) => (
          <Row
            key={b.name}
            b={b}
            busy={busy === b.name}
            onEnter={
              b.current
                ? undefined
                : () => void run(b.name, () => api.switchBranch(repo.id, b.name, false), `Switched to ${b.name}`)
            }
          >
            {!b.current && (
              <Button
                kind="secondary"
                className="h-7 px-2.5 text-[12px]"
                disabled={!!busy}
                onClick={() =>
                  void run(b.name, () => api.switchBranch(repo.id, b.name, false), `Switched to ${b.name}`)
                }
              >
                Switch
              </Button>
            )}
            {!b.current && !b.base && (
              <Confirm
                question={b.merged ? `Delete ${b.name}?` : `${b.name} is not merged. Delete and lose its commits?`}
                confirm="Delete"
                label={`Delete ${b.name}`}
                onConfirm={() =>
                  void run(b.name, () => api.deleteBranch(repo.id, b.name, !b.merged), `Deleted ${b.name}`)
                }
              >
                <Trash2 size={13} />
              </Confirm>
            )}
          </Row>
        ))}
      </Section>

      <Tags repo={repo} version={version} onChange={bump} />

      {remote.length > 0 && (
        <Section title="Only on the remote">
          {remote.map((b) => (
            <Row
              key={b.name}
              b={b}
              busy={busy === b.name}
              onEnter={() =>
                void run(
                  b.name,
                  () => api.switchBranch(repo.id, b.name, true),
                  `Switched to ${b.name.replace(/^[^/]+\//, '')}`,
                )
              }
            >
              <Button
                kind="secondary"
                className="h-7 px-2.5 text-[12px]"
                disabled={!!busy}
                onClick={() =>
                  void run(
                    b.name,
                    () => api.switchBranch(repo.id, b.name, true),
                    `Switched to ${b.name.replace(/^[^/]+\//, '')}`,
                  )
                }
              >
                Check out
              </Button>
            </Row>
          ))}
        </Section>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-[12px] font-medium text-ink3">{title}</h3>
      <ul aria-label={title} className="divide-y divide-line rounded-xl border border-line bg-surface">
        {children}
      </ul>
    </section>
  )
}

function Row({
  b,
  busy,
  onEnter,
  children,
}: {
  b: Branch
  busy: boolean
  /** Enter on the row: switch to it / check it out. */
  onEnter?: () => void
  children: React.ReactNode
}) {
  return (
    <li
      data-nav
      tabIndex={-1}
      aria-label={`${b.name}${b.current ? ', current branch' : ''}${b.merged ? ', merged' : ''}`}
      aria-keyshortcuts="Enter Delete"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' && onEnter && !busy) {
          e.preventDefault()
          onEnter()
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault()
          e.currentTarget.querySelector<HTMLButtonElement>('[data-confirm]')?.click()
        }
      }}
      className={cx('flex items-center gap-3 px-4 py-2.5', b.current && 'bg-acc-soft/40')}
    >
      {b.current ? (
        <Check size={15} className="shrink-0 text-acc" />
      ) : (
        <GitBranch size={15} className="shrink-0 text-ink3" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-[13px]">{b.name}</span>
          {b.base && <Tag>base</Tag>}
          {b.merged && <Tag tone="add">merged</Tag>}
          {b.gone && <Tag tone="warn">deleted on remote</Tag>}
          {b.ahead > 0 && (
            <span className="flex items-center text-[12px] text-ink2" title={`${b.ahead} to push`}>
              <ArrowUp size={12} />
              {b.ahead}
            </span>
          )}
          {b.behind > 0 && (
            <span className="flex items-center text-[12px] text-ink2" title={`${b.behind} to pull`}>
              <ArrowDown size={12} />
              {b.behind}
            </span>
          )}
        </div>
        <div className="truncate text-[12px] text-ink3">
          {b.subject} · {ago(b.date)}
        </div>
      </div>
      {busy ? (
        <Loader2 size={15} className="animate-spin text-ink3" />
      ) : (
        <div className="flex items-center gap-1">{children}</div>
      )}
    </li>
  )
}

function Tag({ children, tone }: { children: React.ReactNode; tone?: 'add' | 'warn' }) {
  return (
    <span
      className={cx(
        'shrink-0 rounded px-1.5 text-[11px]',
        tone === 'add' ? 'bg-add-soft text-add' : tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-sunken text-ink2',
      )}
    >
      {children}
    </span>
  )
}
