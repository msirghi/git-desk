// Small shared pieces of the Reef UI.
import { Dialog } from './components/Dialog'
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FindContext, findRanges } from './lib/find'
import { isImage, isMarkdown } from './lib/raw'
import { ImageDiff } from './components/diff/ImageDiff'
import { MarkdownPreview } from './components/diff/MarkdownPreview'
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
  Undo2,
  X,
} from 'lucide-react'
import type { Commit, DiffLine, FileChange, FileSource, RepoSummary, SyncOp } from '../shared/types.ts'
import { api } from './lib/api'
import { editorName } from './lib/editor'
import { contextLines, gapsOf, splitLines } from './lib/gaps'
import type { Toast } from './useDesk'
import { ago } from './lib/time'
import { cx, isBranchName, short } from './lib/format'
import { highlightHunk } from './lib/highlight'
import { escapeHtml, markHtml, wordMarks } from './lib/worddiff'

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
  label,
}: {
  question: string
  confirm: string
  onConfirm: () => void
  children: ReactNode
  /** Name for screen readers when the button shows only an icon. */
  label?: string
}) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button
        data-confirm
        aria-label={label}
        title={label ?? question.replace(/\?$/, '')}
        onClick={() => setAsking(true)}
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink3 hover:bg-sunken hover:text-del"
      >
        {children}
      </button>
    )
  return (
    <span
      role="group"
      aria-label={question}
      className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          setAsking(false)
        }
      }}
    >
      <span className="text-ink2">{question}</span>
      <button
        autoFocus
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
      <Button
        kind="ghost"
        disabled={!!busy}
        onClick={() => onSync('fetch')}
        title="Fetch: check the remote for new commits, without changing your files"
      >
        {icon('fetch', RefreshCw)}
        {!compact && 'Fetch'}
      </Button>
      <Button
        kind={repo.behind ? 'secondary' : 'ghost'}
        disabled={!!busy}
        onClick={() => onSync('pull')}
        title="Pull: bring the new commits from the remote into your branch"
      >
        {icon('pull', ArrowDown)}
        {!compact && 'Pull'}
        {repo.behind > 0 && <Count tone="warn">{repo.behind}</Count>}
      </Button>
      <Button
        kind={repo.ahead ? 'secondary' : 'ghost'}
        disabled={!!busy}
        onClick={() => onSync('push')}
        title="Push: send your commits to the remote"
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
  const clean = !repo.ahead && !repo.behind && !repo.changed && !repo.baseBehind
  if (clean)
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] whitespace-nowrap text-ink3">
        <CircleCheck size={12} /> Up to date
      </span>
    )
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] whitespace-nowrap tabular-nums">
      {repo.behind > 0 && (
        <span
          className="text-warn"
          title={`${repo.behind} ${repo.behind === 1 ? 'commit' : 'commits'} on the remote to pull`}
        >
          ↓{repo.behind}
        </span>
      )}
      {!!repo.baseBehind && (
        <span
          className="text-ink3"
          title={`origin/${repo.base} has ${repo.baseBehind} ${repo.baseBehind === 1 ? 'commit' : 'commits'} this branch doesn't have yet: merge or rebase ${repo.base} to catch up`}
        >
          {`${repo.baseBehind} behind ${repo.base}`}
        </span>
      )}
      {repo.ahead > 0 && (
        <span className="text-acc" title={`${repo.ahead} local ${repo.ahead === 1 ? 'commit' : 'commits'} to push`}>
          ↑{repo.ahead}
        </span>
      )}
      {repo.changed > 0 && (
        <span className="text-ink2" title={`${repo.changed} uncommitted ${repo.changed === 1 ? 'file' : 'files'}`}>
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
    <span className="shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums">
      <span className="text-add">+{file.additions}</span> <span className="text-del">−{file.deletions}</span>
    </span>
  )
}

export function ReviewCheck({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button
      aria-pressed={checked}
      aria-keyshortcuts="v"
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
  /** ⌥-click on a line number: open the file there in the editor. */
  onOpen?: (path: string, line: number) => void
  /** Throw away one hunk of an uncommitted change. */
  onDiscardHunk?: (path: string, header: string) => void
}

export function DiffView({
  file,
  split = false,
  annotations,
  source,
  whole = false,
  preview = false,
}: {
  file: FileChange
  split?: boolean
  annotations?: Annotations
  /** Where to load the whole file from, to show the lines around a change. */
  source?: FileSource
  /** Show every line of the file, not only the changes. */
  whole?: boolean
  /** Markdown: show it rendered. */
  preview?: boolean
}) {
  const ctx = useGaps(file, source, whole)
  if (source && isImage(file.path)) return <ImageDiff file={file} source={source} />
  if (preview && source && isMarkdown(file.path)) return <MarkdownPreview source={source} path={file.path} />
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
      <div className={split ? '' : 'w-max min-w-full'}>
        {file.hunks.map((hunk, i) => (
          <div key={i}>
            {annotations?.onDiscardHunk && file.hunks.length > 1 && (
              <div className="sticky left-0 flex w-fit items-center px-1 font-sans">
                <Confirm
                  question="Discard this part?"
                  confirm="Discard"
                  label={`Discard this part (${hunk.header.split('@@')[1]?.trim() ?? ''})`}
                  onConfirm={() => annotations.onDiscardHunk!(file.path, hunk.header)}
                >
                  <Undo2 size={12} /> <span className="text-[11px]">Discard this part</span>
                </Confirm>
              </div>
            )}
            <GapView ctx={ctx} i={i} header={hunk.header} path={file.path} split={split} annotations={annotations} />
            <Hunk path={file.path} lines={hunk.lines} split={split} annotations={annotations} />
          </div>
        ))}
        <GapView ctx={ctx} i={file.hunks.length} path={file.path} split={split} annotations={annotations} />
      </div>
      {file.truncated && (
        <div className="bg-warn-soft px-3 py-2 font-sans text-[12px] text-warn">
          Large diff — only the first part is shown.
        </div>
      )}
    </div>
  )
}

const STEP = 20
type Reveal = Record<number, { top: number; bottom: number }>
type GapCtx = ReturnType<typeof useGaps>

/** Unchanged lines between hunks, loaded from the whole file when asked for. */
function useGaps(file: FileChange, source: FileSource | undefined, whole: boolean) {
  const hasSource = !!source
  const gaps = useMemo(() => (hasSource ? gapsOf(file) : null), [file, hasSource])
  const [text, setText] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [reveal, setReveal] = useState<Reveal>({})

  const load = async () => {
    if (text) return text
    if (!source) return null
    setLoading(true)
    try {
      const t = splitLines(await api.fileText(source, file.path))
      setText(t)
      setError(null)
      return t
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return null
    } finally {
      setLoading(false)
    }
  }
  const length = (i: number, t = text) => {
    const g = gaps?.[i]
    if (!g) return 0
    if (g.end !== null) return Math.max(0, g.end - g.start + 1)
    return t ? Math.max(0, t.length - g.start + 1) : null
  }
  const expand = async (i: number, how: 'up' | 'down' | 'all') => {
    const t = await load()
    if (!t) return
    setReveal((r) => {
      const cur = r[i] ?? { top: 0, bottom: 0 }
      const len = length(i, t) ?? 0
      const left = len - cur.top - cur.bottom
      const next =
        how === 'all'
          ? { top: cur.top + left, bottom: cur.bottom }
          : how === 'down'
            ? { top: cur.top + Math.min(STEP, left), bottom: cur.bottom }
            : { top: cur.top, bottom: cur.bottom + Math.min(STEP, left) }
      return { ...r, [i]: next }
    })
  }
  // "Whole file": every gap open while it is on; off, the diff is back as it was.
  useEffect(() => {
    if (!whole || text || !source) return
    let live = true
    api.fileText(source, file.path).then(
      (t) => live && setText(splitLines(t)),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the switch flips
  }, [whole])
  const shownReveal = useMemo<Reveal>(
    () =>
      whole && text && gaps
        ? Object.fromEntries(gaps.map((_, i) => [i, { top: length(i, text) ?? 0, bottom: 0 }]))
        : reveal,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- length depends on gaps and text only
    [whole, text, gaps, reveal],
  )
  return { gaps, text, error, loading, reveal: shownReveal, length, expand }
}

function GapView({
  ctx,
  i,
  header,
  path,
  split,
  annotations,
}: {
  ctx: GapCtx
  i: number
  header?: string
  path: string
  split: boolean
  annotations?: Annotations
}) {
  const g = ctx.gaps?.[i]
  const r = ctx.reveal[i] ?? { top: 0, bottom: 0 }
  const len = ctx.length(i)
  const top = useMemo(
    () => (g && ctx.text && r.top ? contextLines(ctx.text, g.start, g.start + r.top - 1, g.delta) : null),
    [g, ctx.text, r.top],
  )
  const bottom = useMemo(() => {
    if (!g || !ctx.text || !r.bottom) return null
    const end = g.end ?? ctx.text.length
    return contextLines(ctx.text, end - r.bottom + 1, end, g.delta)
  }, [g, ctx.text, r.bottom])

  // No whole file to load from: only the hunk header, as git prints it.
  if (!g) return header ? <div className="bg-sunken px-3 text-ink3">{header}</div> : null
  if (len === 0) return header ? <div className="bg-sunken px-3 text-ink3">{header}</div> : null
  const hidden = len === null ? null : len - r.top - r.bottom
  const last = header === undefined
  const btn = 'rounded px-1.5 font-sans text-[11px] text-acc hover:bg-acc-soft disabled:opacity-50'
  return (
    <>
      {top && <Hunk path={path} lines={top} split={split} annotations={annotations} />}
      {hidden !== 0 && (
        <div className="flex items-center gap-1 bg-sunken px-2 text-ink3">
          {i > 0 && (
            <button
              className={btn}
              disabled={ctx.loading}
              onClick={() => void ctx.expand(i, 'down')}
              title="Show more lines below the change above"
            >
              ↓ {STEP}
            </button>
          )}
          {!last && (
            <button
              className={btn}
              disabled={ctx.loading}
              onClick={() => void ctx.expand(i, 'up')}
              title="Show more lines above this change"
            >
              ↑ {STEP}
            </button>
          )}
          <button className={btn} disabled={ctx.loading} onClick={() => void ctx.expand(i, 'all')}>
            {hidden === null ? 'Show the rest of the file' : `All ${hidden} lines`}
          </button>
          <span className="ml-1 truncate">{ctx.error ?? header}</span>
        </div>
      )}
      {bottom && <Hunk path={path} lines={bottom} split={split} annotations={annotations} />}
    </>
  )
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
  const find = useContext(FindContext)
  const colored = useMemo(() => {
    const html = highlightHunk(path, lines)
    const marks = wordMarks(lines)
    return new Map(
      lines.map((l, i) => {
        let out = html ? (html[i] ?? '') : escapeHtml(l.text)
        const m = marks.get(l)
        if (m && l.type !== 'ctx') out = markHtml(out, m, l.type)
        if (find) out = markHtml(out, findRanges(l.text, find), 'find')
        return [l, { __html: out }]
      }),
    )
  }, [path, lines, find])
  const code = (l: Line | undefined) => (l ? colored.get(l) : undefined)
  const props = { path, lines, code, annotations }
  return split ? <SplitHunk {...props} /> : <UnifiedHunk {...props} />
}

/** Code cell: highlighted HTML when the language is known, else plain text. */
function Code({ html, text, className }: { html?: { __html: string }; text?: string; className: string }) {
  return html ? <td className={className} dangerouslySetInnerHTML={html} /> : <td className={className}>{text}</td>
}

/** Line number; with comments on, clicking it starts a comment on that line. */
function Gutter({
  n,
  onClick,
  onOpen,
  className,
}: {
  n?: number
  onClick?: () => void
  onOpen?: (line: number) => void
  className?: string
}) {
  const active = n !== undefined && (onClick || onOpen)
  const title = [onClick && 'Comment on this line', onOpen && `⌥-click: open in ${editorName()}`]
    .filter(Boolean)
    .join(' · ')
  return (
    <td
      onClick={
        active
          ? (e) => {
              if (onOpen && (e.altKey || !onClick)) onOpen(n!)
              else onClick?.()
            }
          : undefined
      }
      title={active ? title : undefined}
      className={cx(
        'w-10 pr-2 text-right text-ink3 select-none',
        active && 'cursor-pointer hover:bg-acc-soft hover:text-acc',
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
  const open = annotations?.onOpen && ((n: number) => annotations.onOpen!(path, n))
  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((l, i) => (
          <Fragment key={i}>
            <tr className={cx('group', rowTone[l.type])}>
              <Gutter n={l.oldNo} onClick={start ? start(l) : undefined} />
              <Gutter n={l.newNo} onClick={start ? start(l) : undefined} onOpen={open} />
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
  const open = annotations?.onOpen && ((n: number) => annotations.onOpen!(path, n))
  const cell = (l: Line | undefined, side: 'left' | 'right') => {
    const html = code(l)
    return (
      <>
        <Gutter
          n={side === 'left' ? l?.oldNo : l?.newNo}
          onClick={start(l)}
          onOpen={side === 'right' ? open : undefined}
          className={l && rowTone[l.type]}
        />
        <Code
          className={cx('pr-4 break-all whitespace-pre-wrap', l ? rowTone[l.type] : 'bg-sunken/60')}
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
    <Dialog
      label="New branch from commit"
      onClose={onClose}
      className="w-full max-w-md rounded-xl border border-line bg-surface shadow-2xl"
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
    </Dialog>
  )
}

/** How long a toast stays: longer for errors and for a toast that holds several messages. */
const toastMs = (t: Toast) => Math.min(t.tone === 'error' ? 10_000 : 5_000 + (t.items.length - 1) * 1_500, 12_000)
/** Lines shown in a grouped toast; the rest are counted. */
const TOAST_LINES = 5

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-4 right-4 z-50 flex flex-col items-end gap-2"
    >
      {toasts.map((t) => (
        <ToastView key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>
  )
}

function ToastView({ toast: t, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  // stays while the pointer is on it, and starts its time again when it grows
  const [held, setHeld] = useState(false)
  const dismiss = useRef(onDismiss)
  useEffect(() => {
    dismiss.current = onDismiss
  })
  useEffect(() => {
    if (held) return
    const timer = setTimeout(() => dismiss.current(), toastMs(t))
    return () => clearTimeout(timer)
  }, [held, t])
  const many = t.items.length > 1
  const shown = t.items.slice(-TOAST_LINES)
  return (
    <div
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      className="pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border border-line bg-surface py-2.5 pr-2 pl-3.5 text-[13px] shadow-lg"
    >
      {t.tone === 'error' ? (
        <CircleAlert size={15} className="mt-px shrink-0 text-del" />
      ) : (
        <CircleCheck size={15} className="mt-px shrink-0 text-add" />
      )}
      {many ? (
        <ul className="min-w-0 flex-1 space-y-1">
          {t.items.length > TOAST_LINES && (
            <li className="text-[12px] text-ink3">{t.items.length - TOAST_LINES} more before these</li>
          )}
          {shown.map((line, i) => (
            <li key={i} className="leading-snug">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <span className="min-w-0 flex-1">{t.items[0]}</span>
      )}
      <button
        onClick={onDismiss}
        aria-label="Close"
        className="-my-0.5 grid h-6 w-6 shrink-0 place-items-center rounded text-ink3 hover:bg-sunken hover:text-ink"
      >
        <X size={13} />
      </button>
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

/** Grey bars where a list will be, while it loads: the page keeps its shape. */
export function Skeleton({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <ul aria-busy="true" aria-label={label} className="mt-2 divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="py-4">
          <div className="h-3.5 animate-pulse rounded bg-sunken" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
          <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-sunken/70" />
        </li>
      ))}
    </ul>
  )
}
