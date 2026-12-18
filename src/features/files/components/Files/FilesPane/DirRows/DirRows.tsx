import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen } from 'lucide-react'
import { cx } from '../../../../../../lib/format'
import { type Dir } from '../../PathBar'

export function DirRows({
  dir,
  depth,
  expanded,
  toggle,
  open,
  onOpen,
}: {
  dir: Dir
  depth: number
  expanded: Set<string>
  toggle: (path: string) => void
  open: string | null
  onOpen: (path: string) => void
}) {
  const pad = { paddingLeft: 6 + depth * 14 }
  return (
    <>
      {dir.dirs.map((d) => {
        const on = expanded.has(d.path)
        return (
          <div key={d.path}>
            <button
              onClick={() => toggle(d.path)}
              aria-expanded={on}
              style={pad}
              className="flex w-full items-center gap-1 rounded py-[3px] pr-2 text-left text-ink2 hover:bg-sunken hover:text-ink"
            >
              {on ? (
                <ChevronDown size={13} className="shrink-0 text-ink3" />
              ) : (
                <ChevronRight size={13} className="shrink-0 text-ink3" />
              )}
              {on ? (
                <FolderOpen size={14} className="shrink-0 text-ink3" />
              ) : (
                <Folder size={14} className="shrink-0 text-ink3" />
              )}
              <span className="truncate">{d.name}</span>
            </button>
            {on && (
              <DirRows dir={d} depth={depth + 1} expanded={expanded} toggle={toggle} open={open} onOpen={onOpen} />
            )}
          </div>
        )
      })}
      {dir.files.map((f) => (
        <button
          key={f}
          onClick={() => onOpen(f)}
          title={f}
          style={{ paddingLeft: 6 + depth * 14 + 17 }}
          className={cx(
            'flex w-full items-center gap-1.5 rounded py-[3px] pr-2 text-left hover:bg-sunken',
            open === f ? 'bg-sunken text-ink' : 'text-ink2',
          )}
        >
          <FileText size={13} className="shrink-0 text-ink3" />
          <span className="truncate">{f.slice(f.lastIndexOf('/') + 1)}</span>
        </button>
      ))}
    </>
  )
}
