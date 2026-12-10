// PROTOTYPE — small shared pieces. Layouts live in the variants.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleCheck,
  FileMinus,
  FilePen,
  FilePlus,
  GitBranch,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type { Commit, FileChange, Repo, SyncOp } from './data'
import type { Toast } from './useGitStore'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export const short = (hash: string) => hash.slice(0, 7)

type ButtonKind = 'primary' | 'secondary' | 'ghost'
export function Button({
  kind = 'secondary',
  children,
  className,
  ...rest
}: { kind?: ButtonKind } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-50',
        kind === 'primary' && 'bg-acc text-white hover:opacity-90',
        kind === 'secondary' && 'border border-line2 bg-surface text-ink hover:bg-sunken',
        kind === 'ghost' && 'text-ink2 hover:bg-sunken hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Fetch / Pull / Push with the numbers that matter right on the button. */
export function SyncButtons({
  repo,
  onSync,
  compact = false,
}: {
  repo: Repo
  onSync: (op: SyncOp) => void
  compact?: boolean
}) {
  const spin = (op: SyncOp) => repo.busy === op
  const icon = (op: SyncOp, Icon: typeof ArrowDown) =>
    spin(op) ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />
  return (
    <div className="flex items-center gap-1.5">
      <Button kind="ghost" disabled={!!repo.busy} onClick={() => onSync('fetch')} title="git fetch">
        {icon('fetch', RefreshCw)}
        {!compact && 'Fetch'}
      </Button>
      <Button
        kind={repo.behind ? 'secondary' : 'ghost'}
        disabled={!!repo.busy}
        onClick={() => onSync('pull')}
        title="git pull"
      >
        {icon('pull', ArrowDown)}
        {!compact && 'Pull'}
        {repo.behind > 0 && <Count tone="warn">{repo.behind}</Count>}
      </Button>
      <Button
        kind={repo.ahead ? 'secondary' : 'ghost'}
        disabled={!!repo.busy}
        onClick={() => onSync('push')}
        title="git push"
      >
        {icon('push', ArrowUp)}
        {!compact && 'Push'}
        {repo.ahead > 0 && <Count tone="acc">{repo.ahead}</Count>}
      </Button>
    </div>
  )
}

export function Count({ children, tone }: { children: ReactNode; tone: 'warn' | 'acc' | 'muted' }) {
  return (
    <span
      className={cx(
        'rounded px-1.5 py-px text-[11px] font-semibold tabular-nums',
        tone === 'warn' && 'bg-warn-soft text-warn',
        tone === 'acc' && 'bg-acc-soft text-acc',
        tone === 'muted' && 'bg-sunken text-ink2',
      )}
    >
      {children}
    </span>
  )
}

/** One-glance status: ↓ behind, ↑ ahead, • local changes, or "Up to date". */
export function RepoStatus({ repo }: { repo: Repo }) {
  if (repo.busy)
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-ink3">
        <Loader2 size={12} className="animate-spin" /> {repo.busy}ing…
      </span>
    )
  const clean = !repo.ahead && !repo.behind && !repo.changes.length
  if (clean)
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-ink3">
        <CircleCheck size={12} /> Up to date
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] tabular-nums">
      {repo.behind > 0 && (
        <span className="text-warn" title={`${repo.behind} commits to pull`}>
          ↓{repo.behind}
        </span>
      )}
      {repo.ahead > 0 && (
        <span className="text-acc" title={`${repo.ahead} commits to push`}>
          ↑{repo.ahead}
        </span>
      )}
      {repo.changes.length > 0 && (
        <span className="text-ink2" title="Uncommitted files">
          ● {repo.changes.length}
        </span>
      )}
    </span>
  )
}

export function BranchName({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-1 font-mono text-[12px]', className)}>
      <GitBranch size={13} className="shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  )
}

export function Refs({ refs }: { refs: string[] }) {
  return (
    <>
      {refs.map((ref) => (
        <span
          key={ref}
          className={cx(
            'rounded px-1.5 py-px font-mono text-[11px] whitespace-nowrap',
            ref === 'HEAD' && 'bg-acc text-white',
            ref.startsWith('origin/') && 'bg-sunken text-ink2',
            ref.startsWith('v') && 'bg-warn-soft text-warn',
            ref !== 'HEAD' && !ref.startsWith('origin/') && !ref.startsWith('v') && 'bg-acc-soft text-acc',
          )}
        >
          {ref}
        </span>
      ))}
    </>
  )
}

export function FileIcon({ status, size = 14 }: { status: FileChange['status']; size?: number }) {
  if (status === 'added') return <FilePlus size={size} className="shrink-0 text-add" />
  if (status === 'deleted') return <FileMinus size={size} className="shrink-0 text-del" />
  return <FilePen size={size} className="shrink-0 text-warn" />
}

export function LineStats({ file }: { file: FileChange }) {
  return (
    <span className="font-mono text-[11px] tabular-nums">
      <span className="text-add">+{file.additions}</span> <span className="text-del">−{file.deletions}</span>
    </span>
  )
}

export function ReviewCheck({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={cx(
        'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
        checked ? 'border-add bg-add-soft text-add' : 'border-line2 text-ink2 hover:bg-sunken',
      )}
    >
      <span
        className={cx(
          'grid size-3.5 place-items-center rounded-[3px] border',
          checked ? 'border-add bg-add text-surface' : 'border-ink3',
        )}
      >
        {checked && <Check size={10} strokeWidth={3} />}
      </span>
      Viewed
    </button>
  )
}

export function DiffView({ file, split = false }: { file: FileChange; split?: boolean }) {
  return (
    <div className="overflow-x-auto font-mono text-[12px] leading-[20px]">
      {file.hunks.map((hunk, i) => (
        <div key={i}>
          <div className="bg-sunken px-3 text-ink3">{hunk.header}</div>
          {split ? <SplitHunk lines={hunk.lines} /> : <UnifiedHunk lines={hunk.lines} />}
        </div>
      ))}
    </div>
  )
}

const rowTone = {
  add: 'bg-add-soft',
  del: 'bg-del-soft',
  ctx: '',
}

function UnifiedHunk({ lines }: { lines: FileChange['hunks'][number]['lines'] }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((l, i) => (
          <tr key={i} className={rowTone[l.type]}>
            <td className="w-10 pr-2 text-right text-ink3 select-none">{l.oldNo ?? ''}</td>
            <td className="w-10 pr-2 text-right text-ink3 select-none">{l.newNo ?? ''}</td>
            <td
              className={cx(
                'w-4 select-none',
                l.type === 'add' && 'text-add',
                l.type === 'del' && 'text-del',
              )}
            >
              {l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}
            </td>
            <td className="pr-4 whitespace-pre">{l.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SplitHunk({ lines }: { lines: FileChange['hunks'][number]['lines'] }) {
  // pair deletions with the additions that follow them
  const rows: { left?: (typeof lines)[number]; right?: (typeof lines)[number] }[] = []
  let i = 0
  while (i < lines.length) {
    if (lines[i].type === 'ctx') {
      rows.push({ left: lines[i], right: lines[i] })
      i++
      continue
    }
    const dels: typeof lines = []
    const adds: typeof lines = []
    while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++])
    while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++])
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] })
  }
  const cell = (l: (typeof lines)[number] | undefined, side: 'left' | 'right') => (
    <>
      <td className={cx('w-10 pr-2 text-right text-ink3 select-none', l && rowTone[l.type])}>
        {side === 'left' ? l?.oldNo : l?.newNo}
      </td>
      <td className={cx('w-1/2 pr-4 whitespace-pre', l ? rowTone[l.type] : 'bg-sunken/60')}>{l?.text}</td>
    </>
  )
  return (
    <table className="w-full table-fixed border-collapse">
      <tbody>
        {rows.map((r, k) => (
          <tr key={k}>
            {cell(r.left, 'left')}
            <td className="w-px bg-line" />
            {cell(r.right, 'right')}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The one action you do most: new branch from a commit. Enter to confirm, Esc to close. */
export function BranchDialog({
  repo,
  commit,
  onCreate,
  onClose,
}: {
  repo: Repo
  commit: Commit
  onCreate: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const valid = /^[\w./-]+$/.test(name) && !name.endsWith('/')
  const submit = () => valid && onCreate(name)

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center bg-black/30 p-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        className="w-full max-w-md rounded-xl border border-line bg-surface shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold">New branch from commit</h2>
          <p className="mt-0.5 text-[13px] text-ink2">{repo.name}</p>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="rounded-lg bg-sunken px-3 py-2.5">
            <div className="font-mono text-[12px] text-acc">{short(commit.hash)}</div>
            <div className="mt-0.5 truncate text-[13px]">{commit.message}</div>
            <div className="mt-0.5 text-[12px] text-ink3">
              {commit.author} · {commit.when}
            </div>
          </div>
          <label className="block">
            <span className="text-[13px] font-medium">Branch name</span>
            <input
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder="hotfix/payment-timeout"
              className="mt-1.5 h-9 w-full rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
            />
          </label>
          <p className="text-[12px] text-ink3">
            Runs <code className="font-mono text-ink2">git switch -c {name || '<name>'} {short(commit.hash)}</code>
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <Button kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button kind="primary" disabled={!valid} onClick={submit}>
            <GitBranch size={14} /> Create and switch
          </Button>
        </div>
      </div>
    </div>
  )
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed top-4 right-4 z-50 flex flex-col items-end gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[13px] shadow-lg"
        >
          <CircleCheck size={15} className="text-add" />
          {t.text}
        </div>
      ))}
    </div>
  )
}

export function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="grid h-full place-items-center p-10 text-center">
      <div>
        <div className="mx-auto grid size-10 place-items-center rounded-full bg-sunken text-ink3">{icon}</div>
        <div className="mt-3 font-medium">{title}</div>
        <div className="mt-1 text-[13px] text-ink2">{text}</div>
      </div>
    </div>
  )
}
