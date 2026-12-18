// One review screen for every list of changed files: uncommitted changes, a pull request,
// a comparison, a stash. Tree with a filter on the left (drag its edge to resize, or hide
// it), diffs on the right; "Viewed" marks and comments when the caller provides them.
import { useDialog } from '../lib/useDialog'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Keyboard,
  SlidersHorizontal,
  Pilcrow,
  Search,
  Columns2,
  FolderTree,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Rows2,
  Clock,
  LocateFixed,
} from 'lucide-react'
import type { FileChange } from '../../shared/types.ts'
import { cx } from '../lib/format'
import { matchesFilter, treeOrder } from '../lib/paths'
import type { FileSource } from '../../shared/types.ts'
import { localRepo, openFile } from '../lib/editor'
import { errorText, notify } from '../lib/notify'
import { FileTools } from './review/FileTools'
import { Flags } from './review/Flags'
import { FindBar } from './review/FindBar'
import { useFind } from './review/useFind'
import { useBarHeight } from './review/useBarHeight'
import { FindContext } from '../lib/find'
import { isGenerated } from '../lib/generated'
import { Button, DiffView, FileIcon, LineStats, ReviewCheck, type Annotations } from '../ui'
import { hideWhitespace } from '../lib/whitespace'
import { SHORTCUTS, fileId, useReviewNav } from './review/useReviewNav'
import { FileFilter, FileTree } from './FileTree'
import { sinceText, useLatest } from './review/useLatest'
import { recordFile } from '../lib/recentFiles'
import { Deps } from './review/Deps'
import { keys } from '../lib/keyLabel'
import { MENU_ITEM, MenuButton, MenuLine, MenuToggle } from './MenuButton'

const WIDTH_KEY = 'git-desk:tree-width'
const HIDDEN_KEY = 'git-desk:tree-hidden'
const MIN = 180
const MAX = 640

function useTreeWidth() {
  const [width, setWidth] = useState(() => Number(localStorage.getItem(WIDTH_KEY)) || 300)
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1')
  const drag = useRef<{ x: number; w: number } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    drag.current = { x: e.clientX, w: width }
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    const w = Math.min(MAX, Math.max(MIN, drag.current.w + e.clientX - drag.current.x))
    setWidth(w)
  }
  const onPointerUp = () => {
    if (!drag.current) return
    drag.current = null
    localStorage.setItem(WIDTH_KEY, String(width))
  }
  const toggle = () => {
    localStorage.setItem(HIDDEN_KEY, hidden ? '0' : '1')
    setHidden(!hidden)
  }
  return { width, hidden, toggle, handle: { onPointerDown, onPointerMove, onPointerUp } }
}

export interface ReviewProps {
  files: FileChange[]
  /** Turns on the progress bar and the Viewed checkboxes. */
  onViewed?: (file: FileChange, value: boolean) => void
  /** Buttons in each file's header (say, Discard). */
  fileActions?: (file: FileChange) => ReactNode
  annotations?: Annotations
  /** Shown above the tree, next to the totals. */
  aside?: ReactNode
  /** A back button at the start of the sticky bar, so it is always one click away. */
  back?: { label: string; onClick: () => void }
  /** Buttons at the end of the sticky bar (Commit…, Review). */
  barActions?: ReactNode
  /** Keyboard shortcuts (off for reviews nested in a list, like a stash). Default on. */
  keys?: boolean
  /** Where the files come from: lines around changes, whole file, blame, open in editor. */
  source?: FileSource
  /** Files change on disk while you look (uncommitted changes): offers Latest first and Follow. */
  live?: boolean
}

export function Review({
  files,
  onViewed,
  fileActions,
  annotations,
  aside,
  back,
  barActions,
  keys = true,
  source,
  live = false,
}: ReviewProps) {
  const [whole, setWhole] = useState<Record<string, boolean>>({})
  const [preview, setPreview] = useState<Record<string, boolean>>({})
  const repoId = localRepo(source)
  const notes = useMemo<Annotations | undefined>(
    () =>
      repoId
        ? {
            ...annotations,
            onOpen: (path, line) => openFile(repoId, path, line).catch((e) => notify(errorText(e), 'error')),
          }
        : annotations,
    [annotations, repoId],
  )
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [split, setSplit] = useState(() => localStorage.getItem('git-desk:split') === '1')
  const [filter, setFilter] = useState('')
  const [treeOpen, setTreeOpen] = useState(false)
  const [ws, setWs] = useState(() => localStorage.getItem('git-desk:ws') === '1')
  const [help, setHelp] = useState(false)
  const tree = useTreeWidth()

  const done = files.filter((f) => f.reviewed).length
  const all = done === files.length
  const changedAgain = files.filter((f) => f.changedSinceReview).length
  const added = files.reduce((n, f) => n + f.additions, 0)
  const removed = files.reduce((n, f) => n + f.deletions, 0)
  const isOpen = (f: FileChange) => open[f.path] ?? (!(onViewed && f.reviewed) && !isGenerated(f.path))
  const latest = useLatest(files, live, (path) => setOpen((o) => ({ ...o, [path]: true })))
  const byPath = useMemo(() => {
    const list = (filter ? files.filter((f) => matchesFilter(f.path, filter)) : files).toSorted((a, b) =>
      treeOrder(a.path, b.path),
    )
    return ws ? list.map(hideWhitespace) : list
  }, [files, filter, ws])
  const shown = latest.latest ? latest.order(byPath) : byPath
  const allOpen = shown.length > 0 && shown.every(isOpen)

  const jumpTo = (path: string) => {
    if (repoId) recordFile(repoId, path)
    setOpen((o) => ({ ...o, [path]: true }))
    setTreeOpen(false)
    // after React has opened (or collapsed) files, so the position is final
    setTimeout(() => document.getElementById(fileId(path))?.scrollIntoView({ block: 'start' }), 0)
  }
  const toggleAll = () => setOpen(Object.fromEntries(shown.map((f) => [f.path, !allOpen])))
  const setWhitespace = (v: boolean) => {
    setWs(v)
    localStorage.setItem('git-desk:ws', v ? '1' : '0')
  }
  const toggleViewed = (f: FileChange) => {
    const value = !f.reviewed
    setOpen((o) => ({ ...o, [f.path]: !value }))
    onViewed?.(f, value)
  }
  const setMode = (v: boolean) => {
    setSplit(v)
    localStorage.setItem('git-desk:split', v ? '1' : '0')
  }

  const find = useFind(shown, setOpen)
  const barRef = useBarHeight()
  const nav = useReviewNav(
    shown,
    {
      jump: jumpTo,
      toggleViewed: onViewed ? (f) => toggleViewed(f) : undefined,
      toggleSplit: () => setMode(!split),
      toggleWhitespace: () => setWhitespace(!ws),
      toggleAll,
      toggleHelp: () => setHelp((h) => !h),
      openFind: find.open,
      toggleLatest: live ? () => latest.setLatest(!latest.latest) : undefined,
    },
    keys,
  )

  const totals = <Totals files={files.length} added={added} removed={removed} />

  return (
    <FindContext.Provider value={find.q}>
      <div
        data-review-root
        className="lg:grid lg:gap-0"
        style={{ gridTemplateColumns: tree.hidden ? 'minmax(0,1fr)' : `${tree.width}px minmax(0,1fr)` }}
      >
        {!tree.hidden && (
          <aside className="relative hidden lg:block">
            <div className="thin-scroll sticky top-4 max-h-[calc(100vh-2rem-var(--dock-h,0px))] overflow-y-auto pr-4">
              {aside}
              {totals}
              <FileFilter value={filter} onChange={setFilter} />
              <div className="mt-2">
                <FileTree files={shown} onSelect={jumpTo} />
              </div>
            </div>
            {/* drag to resize */}
            <div
              {...tree.handle}
              title="Drag to resize"
              className="group absolute top-0 right-0 bottom-0 w-3 cursor-col-resize touch-none"
            >
              <div className="mx-auto h-full w-px bg-line group-hover:w-0.5 group-hover:bg-acc" />
            </div>
          </aside>
        )}

        <div className={cx('min-w-0', !tree.hidden && 'lg:pl-5')}>
          {/* Stays at the top while you scroll; each file's header sticks just below it. */}
          <div
            ref={barRef}
            className="sticky top-0 z-20 flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1.5 bg-bg py-1.5"
          >
            {back && (
              <button
                onClick={back.onClick}
                title={`Back to ${back.label}`}
                aria-label={`Back to ${back.label}`}
                className="-ml-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
              >
                <ArrowLeft size={15} />
              </button>
            )}
            <button
              onClick={tree.toggle}
              title={tree.hidden ? 'Show the file tree' : 'Hide the file tree'}
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink lg:flex"
            >
              {tree.hidden ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
            {find.active ? (
              <FindBar find={find} />
            ) : (
              <button
                onClick={find.open}
                title="Find in the diffs (f)"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
              >
                <Search size={15} />
              </button>
            )}
            {!find.active && nav.current ? (
              <span
                className="hidden max-w-[16rem] min-w-0 truncate text-[13px] font-medium xl:inline"
                title={nav.current}
              >
                {nav.current.split('/').pop()}
              </span>
            ) : null}
            {onViewed ? (
              <>
                <div className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-add transition-all"
                    style={{ width: `${(done / Math.max(files.length, 1)) * 100}%` }}
                  />
                </div>
                <span
                  title={`${done} of ${files.length} files marked as viewed`}
                  className={cx(
                    'hidden text-[13px] whitespace-nowrap tabular-nums md:inline',
                    all ? 'text-add' : 'text-ink2',
                  )}
                >
                  {all ? 'All reviewed' : `${done}/${files.length}`}
                </span>
                {!all && (
                  <Button
                    kind="secondary"
                    className="h-7 px-2.5 text-[12px]"
                    onClick={nav.nextUnviewed}
                    title="Go to the next file you haven't marked as viewed (n)"
                  >
                    Next <Kbd>n</Kbd>
                  </Button>
                )}
              </>
            ) : (
              <div className="flex-1">{tree.hidden && totals}</div>
            )}
            <div className="flex shrink-0 items-center gap-1">
              <div className="flex rounded-md border border-line2 p-0.5">
                <ModeButton
                  active={!split}
                  onClick={() => setMode(false)}
                  title="One column: removed and added lines one under the other (s)"
                >
                  <Rows2 size={14} />
                </ModeButton>
                <ModeButton
                  active={split}
                  onClick={() => setMode(true)}
                  title="Two columns: the old file on the left, the new on the right (s)"
                >
                  <Columns2 size={14} />
                </ModeButton>
              </div>
              <div className="relative">
                <MenuButton
                  label="View"
                  title="How the changes are shown"
                  icon={<SlidersHorizontal size={14} />}
                  width="w-72"
                >
                  {live && (
                    <>
                      <MenuToggle
                        on={latest.latest}
                        onChange={() => latest.setLatest(!latest.latest)}
                        icon={<Clock size={15} />}
                        label="Latest changed first"
                        shortcut="l"
                      />
                      <MenuToggle
                        on={latest.follow}
                        onChange={() => latest.setFollow(!latest.follow)}
                        icon={<LocateFixed size={15} />}
                        label="Follow each change"
                      />
                    </>
                  )}
                  <MenuToggle
                    on={ws}
                    onChange={() => setWhitespace(!ws)}
                    icon={<Pilcrow size={15} />}
                    label="Hide whitespace changes"
                    shortcut="w"
                  />
                  <MenuLine />
                  <button role="menuitem" onClick={toggleAll} className={MENU_ITEM}>
                    {allOpen ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />}
                    <span className="flex-1">{allOpen ? 'Collapse all files' : 'Expand all files'}</span>
                    <kbd className="font-mono text-[11px] text-ink3">e</kbd>
                  </button>
                  {keys && (
                    <button role="menuitem" onClick={() => setHelp(true)} className={MENU_ITEM}>
                      <Keyboard size={15} />
                      <span className="flex-1">Keyboard shortcuts</span>
                      <kbd className="font-mono text-[11px] text-ink3">?</kbd>
                    </button>
                  )}
                </MenuButton>
                {help && <Shortcuts onClose={() => setHelp(false)} />}
              </div>
            </div>
            {barActions && <div className="ml-auto flex flex-wrap items-center gap-2">{barActions}</div>}
          </div>

          {ws && (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink2">
              <Pilcrow size={13} /> Whitespace changes are hidden ·{' '}
              <button onClick={() => setWhitespace(false)} className="text-acc hover:underline">
                show them
              </button>
            </p>
          )}

          {changedAgain > 0 && (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-warn">
              <RefreshCw size={13} /> {changedAgain} {changedAgain === 1 ? 'file has' : 'files have'} changed since you
              viewed {changedAgain === 1 ? 'it' : 'them'}
            </p>
          )}

          {/* Narrow windows: totals, filter and an on-demand tree above the diffs. */}
          <div className="mt-4 lg:hidden">
            {aside}
            {totals}
          </div>
          <div className="mt-2 flex items-center gap-2 lg:hidden">
            <div className="min-w-0 flex-1">
              <FileFilter value={filter} onChange={setFilter} />
            </div>
            <button
              onClick={() => setTreeOpen(!treeOpen)}
              className={cx(
                'flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
                treeOpen ? 'border-acc text-acc' : 'border-line2 text-ink2',
              )}
            >
              <FolderTree size={14} /> Files
            </button>
          </div>
          {treeOpen && (
            <div className="mt-2 rounded-lg border border-line bg-surface p-1 lg:hidden">
              <FileTree files={shown} onSelect={jumpTo} />
            </div>
          )}
          {filter && (
            <p className="mt-3 text-[12px] text-ink3">
              Showing {shown.length} of {files.length} files
            </p>
          )}

          <Flags files={files} onJump={jumpTo} />

          <div className="mt-5 space-y-3">
            {shown.map((f) => {
              const expanded = isOpen(f)
              const dir = f.path.split('/').slice(0, -1).join('/')
              return (
                <section
                  key={f.path}
                  id={fileId(f.path)}
                  className={cx(
                    'scroll-mt-[calc(var(--bar-h,3rem)+0.5rem)] rounded-xl border bg-surface transition-colors duration-700',
                    latest.latest && latest.fresh(f.path)
                      ? 'border-acc'
                      : onViewed && f.reviewed
                        ? 'border-line'
                        : 'border-line2',
                  )}
                >
                  <header
                    className={cx(
                      'sticky top-[var(--bar-h,3rem)] z-10 flex cursor-pointer items-center justify-between gap-3 bg-surface px-4 py-3',
                      expanded ? 'rounded-t-xl border-b border-line' : 'rounded-xl',
                    )}
                    onClick={() => setOpen((o) => ({ ...o, [f.path]: !expanded }))}
                  >
                    <span className={cx('flex min-w-0 items-center gap-2', onViewed && f.reviewed && 'opacity-60')}>
                      {expanded ? (
                        <ChevronDown size={15} className="shrink-0 text-ink3" />
                      ) : (
                        <ChevronRight size={15} className="shrink-0 text-ink3" />
                      )}
                      <FileIcon status={f.status} />
                      <span className="truncate text-[13px] font-medium">{f.path.split('/').pop()}</span>
                      {isGenerated(f.path) && (
                        <span
                          className="shrink-0 rounded bg-sunken px-1.5 py-0.5 text-[11px] text-ink3"
                          title="Lock file, snapshot, build output or generated code: folded at first"
                        >
                          Generated
                        </span>
                      )}
                      {dir && <span className="hidden truncate text-[12px] text-ink3 sm:inline">{dir}</span>}
                      {(f.hunks.length > 0 || f.truncated) && <LineStats file={f} />}
                      {latest.latest && latest.at(f.path) && (
                        <span
                          className={cx(
                            'shrink-0 text-[12px] whitespace-nowrap',
                            latest.fresh(f.path) ? 'font-medium text-acc' : 'text-ink3',
                          )}
                          title={new Date(latest.at(f.path)!).toLocaleString()}
                          data-tip-info
                        >
                          {sinceText(latest.now - latest.at(f.path)!)}
                        </span>
                      )}
                      {f.changedSinceReview && (
                        <span className="shrink-0 rounded bg-warn-soft px-1.5 py-0.5 text-[11px] text-warn">
                          Changed since viewed
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <FileTools
                        file={f}
                        source={source}
                        whole={!!whole[f.path]}
                        onWhole={(v) => setWhole((w) => ({ ...w, [f.path]: v }))}
                        preview={!!preview[f.path]}
                        onPreview={(v) => setPreview((w) => ({ ...w, [f.path]: v }))}
                      />
                      {fileActions?.(f)}
                      {onViewed && <ReviewCheck checked={f.reviewed} onToggle={() => toggleViewed(f)} />}
                    </span>
                  </header>
                  <Deps file={f} />
                  {expanded && (
                    <div className="overflow-hidden rounded-b-xl">
                      <DiffView
                        file={f}
                        split={split}
                        annotations={notes}
                        source={source}
                        whole={!!whole[f.path]}
                        preview={!!preview[f.path]}
                      />
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </FindContext.Provider>
  )
}

function Totals({ files, added, removed }: { files: number; added: number; removed: number }) {
  return (
    <div className="mb-2 flex items-baseline gap-2 text-[13px] whitespace-nowrap text-ink2">
      <span>
        {files} changed {files === 1 ? 'file' : 'files'}
      </span>
      <span className="font-mono text-[12px] tabular-nums">
        <span className="text-add">+{added}</span> <span className="text-del">−{removed}</span>
      </span>
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line2 px-1 font-mono text-[10px] leading-4 text-ink3">{children}</kbd>
}

function Shortcuts({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose)
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        className="absolute top-9 right-0 z-40 w-80 rounded-xl border border-line bg-surface p-3 shadow-xl outline-none"
      >
        <div className="mb-2 text-[13px] font-semibold">Keyboard shortcuts</div>
        <ul className="space-y-1.5">
          {SHORTCUTS.map(([key, what]) => (
            <li key={key} className="flex items-center justify-between gap-3 text-[12px] text-ink2">
              <span>{what}</span>
              <Kbd>{keys(key)}</Kbd>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function ModeButton({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cx('rounded px-1.5 py-1', active ? 'bg-sunken text-ink' : 'text-ink3 hover:text-ink2')}
    >
      {children}
    </button>
  )
}
