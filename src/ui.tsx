// Small shared pieces of the Git Desk UI.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleAlert,
  CircleCheck,
  FileMinus,
  FileSymlink,
  FilePen,
  FilePlus,
  GitBranch,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type { Commit, FileChange, RepoSummary, SyncOp } from '../shared/types.ts'
import type { Toast } from './useDesk'
import { ago } from './lib/time'
import { cx, isBranchName, short } from './lib/format'
import { highlightHunk } from './lib/highlight'

type Repo = RepoSummary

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
  busy,
  onSync,
  compact = false,
}: {
  repo: Repo
  busy: SyncOp | undefined
  onSync: (op: SyncOp) => void
  compact?: boolean
}) {
  const spin = (op: SyncOp) => busy === op
  const icon = (op: SyncOp, Icon: typeof ArrowDown) =>
    spin(op) ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />
  return (
    <div className="flex items-center gap-1.5">
      <Button kind="ghost" disabled={!!busy} onClick={() => onSync('fetch')} title="git fetch">
        {icon('fetch', RefreshCw)}
        {!compact && 'Fetch'}
      </Button>
      <Button
        kind={repo.behind ? 'secondary' : 'ghost'}
        disabled={!!busy}
        onClick={() => onSync('pull')}
        title="git pull"
      >
        {icon('pull', ArrowDown)}
        {!compact && 'Pull'}
        {repo.behind > 0 && <Count tone="warn">{repo.behind}</Count>}
      </Button>
      <Button
        kind={repo.ahead ? 'secondary' : 'ghost'}
        disabled={!!busy}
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
export function RepoStatus({ repo, busy }: { repo: Repo; busy?: SyncOp }) {
  if (busy)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-ink3">
        <Loader2 size={12} className="animate-spin" />{' '}
        {busy === 'fetch' ? 'Fetching' : busy === 'pull' ? 'Pulling' : 'Pushing'}…
      </span>
    )
  if (repo.error)
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-del"
        title={repo.error}
      >
        <CircleAlert size={12} /> Can't read
      </span>
    )
  const clean = !repo.ahead && !repo.behind && !repo.changed
  if (clean)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-ink3">
        <CircleCheck size={12} /> Up to date
      </span>
    )
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] whitespace-nowrap tabular-nums">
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
      {repo.changed > 0 && (
        <span className="text-ink2" title="Uncommitted files">
          ● {repo.changed}
        </span>
      )}
    </span>
  )
}

export function BranchName({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-1 font-mono text-[12px]', className)}>
      <GitBranch size={13} className="shrink-0" />
      <span className="truncate" title={name}>
        {name}
      </span>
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
  if (status === 'renamed') return <FileSymlink size={size} className="shrink-0 text-acc" />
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
  if (file.directory)
    return <div className="px-4 py-3 text-[13px] text-ink2">Untracked folder (or a nested repository) — no diff.</div>
  if (file.binary) return <div className="px-4 py-3 text-[13px] text-ink2">Binary file — no text diff.</div>
  if (!file.hunks.length)
    return <div className="px-4 py-3 text-[13px] text-ink2">No content changes (mode or rename only).</div>
  return (
    <div className="overflow-x-auto font-mono text-[12px] leading-[20px]">
      {file.oldPath && <div className="px-3 py-1 text-ink3">Renamed from {file.oldPath}</div>}
      {file.hunks.map((hunk, i) => (
        <div key={i}>
          <div className="bg-sunken px-3 text-ink3">{hunk.header}</div>
          <Hunk path={file.path} lines={hunk.lines} split={split} />
        </div>
      ))}
      {file.truncated && (
        <div className="bg-warn-soft px-3 py-2 font-sans text-[12px] text-warn">
          Large diff — only the first part is shown.
        </div>
      )}
    </div>
  )
}

const rowTone = {
  add: 'bg-add-soft',
  del: 'bg-del-soft',
  ctx: '',
}

type Lines = FileChange['hunks'][number]['lines']

function Hunk({ path, lines, split }: { path: string; lines: Lines; split: boolean }) {
  const colored = useMemo(() => {
    const html = highlightHunk(path, lines)
    return html && new Map(lines.map((l, i) => [l, { __html: html[i] ?? '' }]))
  }, [path, lines])
  const code = (l: Lines[number] | undefined) => (l && colored ? colored.get(l) : undefined)
  return split ? <SplitHunk lines={lines} code={code} /> : <UnifiedHunk lines={lines} code={code} />
}

/** Code cell: highlighted HTML when the language is known, else plain text. */
function Code({ html, text, className }: { html?: { __html: string }; text?: string; className: string }) {
  return html ? <td className={className} dangerouslySetInnerHTML={html} /> : <td className={className}>{text}</td>
}

type CodeOf = (l: Lines[number] | undefined) => { __html: string } | undefined

function UnifiedHunk({ lines, code }: { lines: Lines; code: CodeOf }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((l, i) => (
          <tr key={i} className={rowTone[l.type]}>
            <td className="w-10 pr-2 text-right text-ink3 select-none">{l.oldNo ?? ''}</td>
            <td className="w-10 pr-2 text-right text-ink3 select-none">{l.newNo ?? ''}</td>
            <td className={cx('w-4 select-none', l.type === 'add' && 'text-add', l.type === 'del' && 'text-del')}>
              {l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}
            </td>
            <Code className="pr-4 whitespace-pre" html={code(l)} text={l.text} />
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SplitHunk({ lines, code }: { lines: Lines; code: CodeOf }) {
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
      <Code
        className={cx('w-1/2 pr-4 whitespace-pre', l ? rowTone[l.type] : 'bg-sunken/60')}
        html={code(l)}
        text={l?.text}
      />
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
  repoName,
  commit,
  onCreate,
  onClose,
}: {
  repoName: string
  commit: Commit
  onCreate: (name: string) => Promise<boolean>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const valid = isBranchName(name)
  const submit = async () => {
    if (!valid || saving) return
    setSaving(true)
    const ok = await onCreate(name)
    setSaving(false)
    if (ok) onClose()
  }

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
          <p className="mt-0.5 text-[13px] text-ink2">{repoName}</p>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="rounded-lg bg-sunken px-3 py-2.5">
            <div className="font-mono text-[12px] text-acc">{short(commit.hash)}</div>
            <div className="mt-0.5 truncate text-[13px]">{commit.message}</div>
            <div className="mt-0.5 text-[12px] text-ink3">
              {commit.author} · {ago(commit.date)}
            </div>
          </div>
          <label className="block">
            <span className="text-[13px] font-medium">Branch name</span>
            <input
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
              placeholder="hotfix/payment-timeout"
              className="mt-1.5 h-9 w-full rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
            />
          </label>
          <p className="text-[12px] text-ink3">
            Runs{' '}
            <code className="font-mono text-ink2">
              git switch -c {name || '<name>'} {short(commit.hash)}
            </code>
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <Button kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button kind="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />} Create and switch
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
          className="pointer-events-auto flex items-start gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[13px] shadow-lg"
        >
          {t.tone === 'error' ? (
            <CircleAlert size={15} className="shrink-0 text-del" />
          ) : (
            <CircleCheck size={15} className="shrink-0 text-add" />
          )}
          <span className="max-w-md">{t.text}</span>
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
