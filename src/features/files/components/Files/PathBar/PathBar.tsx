// The open file's path as a navigation bar, as in WebStorm: click a folder (or the file) to
// see what is in that folder; step into a subfolder there, or open a file. ↑ ↓ ← → and Enter work.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, Folder } from 'lucide-react'
import { cx } from '../../../../../lib/format'

export interface Dir {
  name: string
  path: string
  dirs: Dir[]
  files: string[]
}

function find(root: Dir, path: string): Dir | null {
  if (!path) return root
  let node: Dir | undefined = root
  for (const part of path.split('/')) {
    node = node?.dirs.find((d) => d.name === part)
    if (!node) return null
  }
  return node
}

export function PathBar({
  tree,
  repoName,
  path,
  onOpen,
}: {
  tree: Dir | null
  repoName: string
  path: string
  onOpen: (path: string) => void
}) {
  const parts = path.split('/')
  const [menu, setMenu] = useState<{ at: number; folder: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [menu])

  /** A crumb lists `folder`: the root for the repository, a folder itself, the file's own folder. */
  const crumb = (label: string, at: number, folder: string, file: boolean) => (
    <button
      onClick={() => setMenu(menu?.at === at ? null : { at, folder })}
      aria-haspopup="menu"
      aria-expanded={menu?.at === at}
      title={file ? 'Other files in this folder' : `What is in ${folder || 'the repository'}`}
      className={cx(
        'min-w-0 truncate rounded px-1 py-0.5 hover:bg-sunken',
        file ? 'shrink-0 font-medium text-ink' : 'text-ink2 hover:text-ink',
        menu?.at === at && 'bg-sunken text-ink',
      )}
    >
      {label}
    </button>
  )

  return (
    <div ref={box} className="relative flex min-w-0 items-center text-[13px]">
      <nav aria-label="Path" className="flex min-w-0 items-center">
        {crumb(repoName, 0, '', false)}
        {parts.map((name, i) => {
          const file = i === parts.length - 1
          const folder = file ? parts.slice(0, i).join('/') : parts.slice(0, i + 1).join('/')
          return (
            <span key={i} className={cx('flex min-w-0 items-center', file && 'shrink-0')}>
              <ChevronRight size={12} className="shrink-0 text-ink3" />
              {crumb(name, i + 1, folder, file)}
            </span>
          )
        })}
      </nav>
      {menu && tree && (
        <FolderMenu
          key={menu.at}
          tree={tree}
          start={menu.folder}
          current={path}
          onOpen={(p) => {
            setMenu(null)
            onOpen(p)
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  )
}

function FolderMenu({
  tree,
  start,
  current,
  onOpen,
  onClose,
}: {
  tree: Dir
  start: string
  current: string
  onOpen: (path: string) => void
  onClose: () => void
}) {
  const [folder, setFolder] = useState(start)
  const dir = useMemo(() => find(tree, folder) ?? tree, [tree, folder])
  const rows = useMemo(
    () => [
      ...dir.dirs.map((d) => ({ kind: 'dir' as const, path: d.path, name: d.name })),
      ...dir.files.map((f) => ({ kind: 'file' as const, path: f, name: f.slice(f.lastIndexOf('/') + 1) })),
    ],
    [dir],
  )
  // start on the open file, or the folder on the way to it
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      rows.findIndex((r) => current === r.path || current.startsWith(`${r.path}/`)),
    ),
  )
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current?.focus()
  }, [])
  const into = (path: string) => {
    setFolder(path)
    setAt(0)
  }
  const up = () => {
    if (!folder) return
    const parent = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : ''
    const i = (find(tree, parent)?.dirs ?? []).findIndex((d) => d.path === folder)
    setFolder(parent)
    setAt(Math.max(0, i))
  }
  const choose = (i: number) => {
    const r = rows[i]
    if (!r) return
    if (r.kind === 'dir') into(r.path)
    else onOpen(r.path)
  }

  return (
    <div
      role="menu"
      className="absolute top-full left-0 z-30 mt-1 w-80 rounded-lg border border-line bg-surface shadow-lg"
    >
      <div className="flex h-8 items-center gap-1 border-b border-line px-1.5 text-[12px] text-ink3">
        <button
          onClick={up}
          disabled={!folder}
          aria-label="Up one folder"
          className="grid h-6 w-6 place-items-center rounded hover:bg-sunken hover:text-ink disabled:opacity-30"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="min-w-0 truncate font-mono">{folder || '/'}</span>
      </div>
      <ul
        ref={list}
        tabIndex={-1}
        aria-label={folder || 'Root'}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setAt((i) => Math.min(i + 1, rows.length - 1))
          else if (e.key === 'ArrowUp') setAt((i) => Math.max(i - 1, 0))
          else if (e.key === 'Enter') choose(at)
          else if (e.key === 'ArrowRight' && rows[at]?.kind === 'dir') choose(at)
          else if (e.key === 'ArrowLeft' || e.key === 'Backspace') up()
          else if (e.key === 'Escape') onClose()
          else return
          e.preventDefault()
          e.stopPropagation()
        }}
        className="thin-scroll max-h-[min(20rem,45vh)] overflow-y-auto p-1 outline-none"
      >
        {rows.map((r, i) => (
          <li
            key={r.path}
            role="menuitem"
            ref={(el) => {
              if (i === at) el?.scrollIntoView({ block: 'nearest' })
            }}
            onMouseMove={() => setAt(i)}
            onClick={() => choose(i)}
            className={cx(
              'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[13px]',
              i === at && 'bg-sunken',
              r.path === current && 'font-medium text-acc',
            )}
          >
            {r.kind === 'dir' ? (
              <Folder size={14} className="shrink-0 text-ink3" />
            ) : (
              <FileText size={14} className="shrink-0 text-ink3" />
            )}
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            {r.kind === 'dir' && <ChevronRight size={13} className="shrink-0 text-ink3" />}
          </li>
        ))}
        {!rows.length && <li className="px-2 py-1.5 text-[13px] text-ink3">An empty folder</li>}
      </ul>
    </div>
  )
}
