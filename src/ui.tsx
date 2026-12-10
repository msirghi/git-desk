// Small shared pieces of the Git Desk UI.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
import type { Commit, DiffLine, FileChange, RepoSummary, SyncOp } from '../shared/types.ts'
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

/** A destructive button that asks inline first: "Discard changes? Discard · Cancel". */
export function Confirm({
  question,
  confirm,
  onConfirm,
  children,
}: {
  question: string
  confirm: string
  onConfirm: () => void
  children: ReactNode
}) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button
        onClick={() => setAsking(true)}
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink3 hover:bg-sunken hover:text-del"
      >
        {children}
      </button>
    )
  return (
    <span className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap">
      <span className="text-ink2">{question}</span>
      <button
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
        className="h-7 rounded-md bg-del-soft px-2 font-medium text-del hover:opacity-80"
      >
        {confirm}
      </button>
      <button onClick={() => setAsking(false)} className="h-7 rounded-md px-2 text-ink2 hover:bg-sunken">
        Cancel
      </button>
    </span>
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

/** Extras a diff can carry: comment threads under lines, and starting a comment. */
export interface Annotations {
  below?: (path: string, line: DiffLine) => ReactNode
  onComment?: (path: string, line: DiffLine) => void
}

export function DiffView({
  file,
  split = false,
  annotations,
}: {
  file: FileChange
  split?: boolean
  annotations?: Annotations
}) {
  if (file.directory)
    return <div className="px-4 py-3 text-[13px] text-ink2">Untracked folder (or a nested repository) — no diff.</div>
  if (file.binary) return <div className="px-4 py-3 text-[13px] text-ink2">Binary file — no text diff.</div>
  if (!file.hunks.length)
    return (
      <div className="px-4 py-3 text-[13px] text-ink2">
        {file.whitespaceOnly
          ? 'Only whitespace changes (hidden).'
          : file.truncated
            ? 'Too large to show here.'
            : 'No content changes (mode or rename only).'}
      </div>
    )
  return (
    <div className="quiet-scroll overflow-x-auto font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)]">
      {file.oldPath && <div className="px-3 py-1 text-ink3">Renamed from {file.oldPath}</div>}
      {/* As wide as the longest line, so row colours run to the end when scrolled sideways. */}
      <div className={split ? '' : 'w-max min-w-full'} style={split ? splitWidth(file) : undefined}>
        {file.hunks.map((hunk, i) => (
          <div key={i}>
            <div className="bg-sunken px-3 text-ink3">{hunk.header}</div>
            <Hunk path={file.path} lines={hunk.lines} split={split} annotations={annotations} />
          </div>
        ))}
      </div>
      {file.truncated && (
        <div className="bg-warn-soft px-3 py-2 font-sans text-[12px] text-warn">
          Large diff — only the first part is shown.
        </div>
      )}
    </div>
  )
}

/**
 * Side by side: both halves equally wide in every hunk of the file, and as wide as the
 * longest line (in characters of the monospace font), so the middle line never moves and
 * the whole file scrolls sideways together.
 */
function splitWidth(file: FileChange): React.CSSProperties {
  let longest = 0
  for (const h of file.hunks) for (const l of h.lines) longest = Math.max(longest, l.text.replace(/\t/g, '    ').length)
  // per half: line-number gutter (2.5rem) + code + right padding (1rem)
  return { width: `max(100%, calc(${2 * longest}ch + 7rem + 1px))`, tabSize: 4 }
}

const rowTone = {
  add: 'bg-add-soft',
  del: 'bg-del-soft',
  ctx: '',
}

type Lines = FileChange['hunks'][number]['lines']
type Line = Lines[number]
type CodeOf = (l: Line | undefined) => { __html: string } | undefined
interface HunkProps {
  path: string
  lines: Lines
  code: CodeOf
  annotations?: Annotations
}

function Hunk({
  path,
  lines,
  split,
  annotations,
}: {
  path: string
  lines: Lines
  split: boolean
  annotations?: Annotations
}) {
  const colored = useMemo(() => {
    const html = highlightHunk(path, lines)
    return html && new Map(lines.map((l, i) => [l, { __html: html[i] ?? '' }]))
  }, [path, lines])
  const code = (l: Line | undefined) => (l && colored ? colored.get(l) : undefined)
  const props = { path, lines, code, annotations }
  return split ? <SplitHunk {...props} /> : <UnifiedHunk {...props} />
}

/** Code cell: highlighted HTML when the language is known, else plain text. */
function Code({ html, text, className }: { html?: { __html: string }; text?: string; className: string }) {
  return html ? <td className={className} dangerouslySetInnerHTML={html} /> : <td className={className}>{text}</td>
}

/** Line number; with comments on, clicking it starts a comment on that line. */
function Gutter({ n, onClick, className }: { n?: number; onClick?: () => void; className?: string }) {
  return (
    <td
      onClick={n !== undefined ? onClick : undefined}
      title={onClick && n !== undefined ? 'Comment on this line' : undefined}
      className={cx(
        'w-10 pr-2 text-right text-ink3 select-none',
        onClick && n !== undefined && 'cursor-pointer hover:bg-acc-soft hover:text-acc',
        className,
      )}
    >
      {n ?? ''}
    </td>
  )
}

/** Rows under a line (comment threads, a draft), kept in view when the diff scrolls sideways. */
function Below({ node, span }: { node: ReactNode; span: number }) {
  if (!node) return null
  return (
    <tr>
      <td colSpan={span} className="border-y border-line bg-bg p-0 font-sans text-[13px] leading-normal">
        <div className="sticky left-0 w-[min(46rem,88vw)] px-3 py-2">{node}</div>
      </td>
    </tr>
  )
}

function UnifiedHunk({ path, lines, code, annotations }: HunkProps) {
  const start = annotations?.onComment && ((l: Line) => () => annotations.onComment!(path, l))
  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((l, i) => (
          <Fragment key={i}>
            <tr className={cx('group', rowTone[l.type])}>
              <Gutter n={l.oldNo} onClick={start ? start(l) : undefined} />
              <Gutter n={l.newNo} onClick={start ? start(l) : undefined} />
              <td className={cx('w-4 select-none', l.type === 'add' && 'text-add', l.type === 'del' && 'text-del')}>
                {start ? (
                  <button
                    onClick={start(l)}
                    title="Comment on this line"
                    className="w-full text-left group-hover:hidden"
                  >
                    {l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}
                  </button>
                ) : l.type === 'add' ? (
                  '+'
                ) : l.type === 'del' ? (
                  '−'
                ) : (
                  ''
                )}
                {start && (
                  <button
                    onClick={start(l)}
                    title="Comment on this line"
                    className="hidden h-4 w-4 items-center justify-center rounded bg-acc text-[11px] leading-none text-white group-hover:flex"
                  >
                    +
                  </button>
                )}
              </td>
              <Code className="pr-4 whitespace-pre" html={code(l)} text={l.text} />
            </tr>
            <Below node={annotations?.below?.(path, l)} span={4} />
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

function SplitHunk({ path, lines, code, annotations }: HunkProps) {
  // pair deletions with the additions that follow them
  const rows: { left?: Line; right?: Line }[] = []
  let i = 0
  while (i < lines.length) {
    if (lines[i].type === 'ctx') {
      rows.push({ left: lines[i], right: lines[i] })
      i++
      continue
    }
    const dels: Line[] = []
    const adds: Line[] = []
    while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++])
    while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++])
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] })
  }
  const start = (l: Line | undefined) =>
    l && annotations?.onComment ? () => annotations.onComment!(path, l) : undefined
  const cell = (l: Line | undefined, side: 'left' | 'right') => {
    const html = code(l)
    return (
      <>
        <Gutter n={side === 'left' ? l?.oldNo : l?.newNo} onClick={start(l)} className={l && rowTone[l.type]} />
        <Code
          className={cx('overflow-hidden pr-4 whitespace-pre', l ? rowTone[l.type] : 'bg-sunken/60')}
          html={html}
          text={l?.text}
        />
      </>
    )
  }
  return (
    <table className="w-full table-fixed border-collapse">
      <tbody>
        {rows.map((r, k) => (
          <Fragment key={k}>
            <tr>
              {cell(r.left, 'left')}
              <td className="w-px bg-line" />
              {cell(r.right, 'right')}
            </tr>
            {r.left && <Below node={annotations?.below?.(path, r.left)} span={5} />}
            {r.right && r.right !== r.left && <Below node={annotations?.below?.(path, r.right)} span={5} />}
          </Fragment>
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
