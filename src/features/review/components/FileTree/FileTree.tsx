// GitHub-style tree of changed files with a filter. Folders fold; a chain of folders
// with nothing else in them shows as one line (src/features/payment). Clicking a file
// jumps to its diff.
import { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, Search, X } from 'lucide-react'
import type { FileChange } from '../../../../../shared/types/index.ts'
import { cx } from '../../../../lib/format'
import { FileIcon, LineStats } from '../../../../ui'
import { useListNav } from '../../../../lib/useListNav'

interface Node {
  name: string
  path: string
  folders: Node[]
  files: FileChange[]
}

function buildTree(files: FileChange[]): Node {
  const root: Node = { name: '', path: '', folders: [], files: [] }
  for (const f of files) {
    const parts = f.path.split('/')
    let node = root
    for (const part of parts.slice(0, -1)) {
      let next = node.folders.find((n) => n.name === part)
      if (!next) {
        next = { name: part, path: node.path ? `${node.path}/${part}` : part, folders: [], files: [] }
        node.folders.push(next)
      }
      node = next
    }
    node.files.push(f)
  }
  const compact = (n: Node): Node => {
    n.folders = n.folders.map(compact).sort((a, b) => a.name.localeCompare(b.name))
    n.files.sort((a, b) => a.path.localeCompare(b.path))
    if (n.name && n.files.length === 0 && n.folders.length === 1) {
      const only = n.folders[0]
      return { ...only, name: `${n.name}/${only.name}` }
    }
    return n
  }
  return compact(root)
}

export function FileFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink3" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
        placeholder="Filter files…"
        aria-label="Filter files"
        data-review-filter
        className="h-8 w-full rounded-md border border-line2 bg-surface pr-8 pl-8 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
      />
      {value && (
        <button
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 -translate-y-1/2 text-ink3 hover:text-ink"
          title="Clear"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}

export function FileTree({ files, onSelect }: { files: FileChange[]; onSelect: (path: string) => void }) {
  const tree = useMemo(() => buildTree(files), [files])
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const nav = useListNav()
  if (!files.length) return <div className="px-2 py-2 text-[13px] text-ink3">No files match.</div>

  const render = (node: Node, depth: number): React.ReactNode => (
    <>
      {node.folders.map((folder) => {
        const isClosed = closed[folder.path]
        return (
          <div key={folder.path}>
            <button
              data-nav
              aria-expanded={!isClosed}
              onKeyDown={(e) => {
                // ← folds the folder, → unfolds it
                if ((e.key === 'ArrowLeft' && !isClosed) || (e.key === 'ArrowRight' && isClosed)) {
                  e.preventDefault()
                  setClosed((c) => ({ ...c, [folder.path]: !isClosed }))
                }
              }}
              onClick={() => setClosed((c) => ({ ...c, [folder.path]: !isClosed }))}
              className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[13px] hover:bg-sunken"
              style={{ paddingLeft: depth * 14 + 4 }}
            >
              {isClosed ? (
                <ChevronRight size={13} className="shrink-0 text-ink3" />
              ) : (
                <ChevronDown size={13} className="shrink-0 text-ink3" />
              )}
              {isClosed ? (
                <Folder size={14} className="shrink-0 text-ink3" />
              ) : (
                <FolderOpen size={14} className="shrink-0 text-ink3" />
              )}
              <span className="truncate">{folder.name}</span>
            </button>
            {!isClosed && render(folder, depth + 1)}
          </div>
        )
      })}
      {node.files.map((f) => (
        <button
          key={f.path}
          data-nav
          aria-label={`${f.path}${f.reviewed ? ', viewed' : ''}`}
          onClick={() => onSelect(f.path)}
          title={f.path}
          className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[13px] hover:bg-sunken"
          style={{ paddingLeft: depth * 14 + 4 + 17 }}
        >
          {f.reviewed ? <Check size={14} className="shrink-0 text-add" /> : <FileIcon status={f.status} />}
          <span className={cx('min-w-0 flex-1 truncate', f.reviewed && 'text-ink3')}>{f.path.split('/').pop()}</span>
          {f.hunks.length > 0 && <LineStats file={f} />}
        </button>
      ))}
    </>
  )

  return (
    <nav ref={nav} aria-label="Changed files" className="py-1">
      {render(tree, 0)}
    </nav>
  )
}
