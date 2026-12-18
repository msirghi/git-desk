// ⌘E (Ctrl+E): the files you worked with lately, in every repository, as in JetBrains IDEs.
// Type to filter, ↑ ↓ to move, Enter opens it in your editor, ⌥Enter its repository here.
import { useState } from 'react'
import { FileCode2, FolderGit2 } from 'lucide-react'
import { openFile } from '../../../../lib/editor'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { useRecentFiles, type RecentFile } from '../../../../lib/recentFiles'
import { ago } from '../../../../lib/time'
import { Dialog } from '../../../../ui/Dialog'
import { keys } from '../../../../lib/keyLabel'
import { useDeskContext } from '../../../../app/DeskContext'

export function RecentFiles({ onClose }: { onClose: () => void }) {
  const desk = useDeskContext()
  const all = useRecentFiles()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const name = (id: string) => desk.repos?.find((r) => r.id === id)?.name
  const shown = all
    .filter((f) => name(f.repoId))
    .filter((f) => !q.trim() || `${name(f.repoId)} ${f.path}`.toLowerCase().includes(q.trim().toLowerCase()))
  const cur = Math.min(at, Math.max(shown.length - 1, 0))

  const open = (f: RecentFile, inApp: boolean) => {
    onClose()
    if (inApp) location.hash = `/repo/${f.repoId}`
    else openFile(f.repoId, f.path, f.line).catch((e) => notify(errorText(e), 'error'))
  }

  return (
    <Dialog
      label="Recent files"
      place="top"
      onClose={onClose}
      className="mx-auto flex max-h-[70vh] w-full max-w-2xl flex-col rounded-xl border border-line bg-surface shadow-2xl"
    >
      <input
        autoFocus
        // no list of past entries from the browser: its Esc would only close that list
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setAt(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || (e.key === 'e' && (e.metaKey || e.ctrlKey))) {
            e.preventDefault()
            setAt((cur + 1) % Math.max(shown.length, 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAt((cur - 1 + shown.length) % Math.max(shown.length, 1))
          } else if (e.key === 'Enter' && shown[cur]) {
            e.preventDefault()
            open(shown[cur], e.altKey)
          }
        }}
        placeholder="Recent files: type to filter"
        aria-label="Filter recent files"
        className="h-12 w-full rounded-t-xl border-b border-line bg-transparent px-4 text-[15px] outline-none"
      />
      <ul role="listbox" aria-label="Recent files" className="thin-scroll min-h-0 flex-1 overflow-y-auto py-1">
        {!shown.length && (
          <li className="px-4 py-3 text-[13px] text-ink2">
            {all.length
              ? 'No recent file matches.'
              : 'Files you open, pick in a review or find in the code show up here.'}
          </li>
        )}
        {shown.map((f, i) => {
          const slash = f.path.lastIndexOf('/')
          return (
            <li
              key={`${f.repoId}:${f.path}`}
              role="option"
              aria-selected={i === cur}
              onMouseEnter={() => setAt(i)}
              onClick={(e) => open(f, e.altKey)}
              className={cx('flex cursor-pointer items-center gap-3 px-4 py-2', i === cur && 'bg-acc-soft')}
            >
              <FileCode2 size={15} className="shrink-0 text-ink3" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{f.path.slice(slash + 1)}</span>
                <span className="block truncate font-mono text-[11px] text-ink3">
                  {slash > 0 ? f.path.slice(0, slash) : '/'}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-ink2">
                <FolderGit2 size={12} /> {name(f.repoId)}
              </span>
              <span className="w-24 shrink-0 text-right text-[11px] text-ink3">{ago(f.at)}</span>
            </li>
          )
        })}
      </ul>
      <p className="border-t border-line px-4 py-2 text-[11px] text-ink3">
        Enter opens it in your editor · {keys('⌥')}Enter its repository here
      </p>
    </Dialog>
  )
}
