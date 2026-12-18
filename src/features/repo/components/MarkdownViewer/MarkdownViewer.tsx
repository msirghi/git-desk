// The Markdown viewer: every .md file of the repository, rendered, next to a list sorted by
// when it last changed. Shows the files agents work from and write (TASK.md, REVIEW_NOTES.md,
// plans, docs) even when git ignores them, and follows edits as they happen.
import { useState } from 'react'
import { BookOpen, ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { openFile } from '../../../../lib/editor'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { ago } from '../../../../lib/time'
import { useListNav } from '../../../../lib/useListNav'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'
import { useMarkdownViewer } from './useMarkdownViewer'
import { MENU_ITEM } from '../../../../ui/MenuButton'

/** `item`: drawn as a row of a menu, with its name. */
export function MarkdownButton({ repo, item }: { repo: RepoSummary; item?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Markdown: read the repository's .md files rendered, TASK.md and agents' notes included"
        aria-label={item ? undefined : 'Markdown files'}
        role={item ? 'menuitem' : undefined}
        className={
          item
            ? MENU_ITEM
            : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'
        }
      >
        <BookOpen size={15} />
        {item && 'Markdown files'}
      </button>
      {open && <MarkdownViewer repo={repo} onClose={() => setOpen(false)} />}
    </>
  )
}

function MarkdownViewer({ repo, onClose }: { repo: RepoSummary; onClose: () => void }) {
  const v = useMarkdownViewer(repo)
  const nav = useListNav()
  const openInEditor = () => v.picked && openFile(repo.id, v.picked, 1).catch((e) => notify(errorText(e), 'error'))

  return (
    <Dialog
      label="Markdown"
      onClose={onClose}
      className="flex h-[90vh] w-full max-w-7xl flex-col rounded-2xl border border-line bg-surface p-4 shadow-2xl sm:p-5"
    >
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{`Markdown in ${repo.name}`}</h2>
        <Button kind="ghost" onClick={() => void v.reload()} title="Look for new files">
          <RefreshCw size={14} />
        </Button>
        <Button kind="secondary" disabled={!v.picked} onClick={() => void openInEditor()}>
          <ExternalLink size={14} /> <span className="hidden sm:inline">Open in your editor</span>
        </Button>
        <Button kind="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="mt-4 grid min-h-0 flex-1 grid-rows-[auto_1fr] gap-4 md:grid-cols-[17rem_1fr] md:grid-rows-1">
        <div className="flex max-h-48 min-h-0 flex-col md:max-h-none">
          <label className="relative">
            <Search size={13} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink3" />
            <input
              value={v.query}
              onChange={(e) => v.setQuery(e.target.value)}
              placeholder="Filter files"
              aria-label="Filter files"
              className="h-8 w-full rounded-md border border-line2 bg-surface pr-2 pl-8 text-[13px] outline-none focus:border-acc"
            />
          </label>
          <ul
            ref={nav}
            aria-label="Markdown files"
            className="thin-scroll mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-line py-1"
          >
            {!v.files && (
              <li className="p-3 text-ink2">
                <Loader2 size={14} className="animate-spin" />
              </li>
            )}
            {v.files?.length === 0 && <li className="p-3 text-[13px] text-ink2">No Markdown files here.</li>}
            {v.shown.map((f) => {
              const slash = f.path.lastIndexOf('/')
              return (
                <li key={f.path}>
                  <button
                    data-nav
                    onClick={() => v.pick(f.path)}
                    aria-current={v.picked === f.path}
                    title={f.path}
                    className={cx(
                      'block w-full px-3 py-1.5 text-left hover:bg-sunken',
                      v.picked === f.path && 'bg-acc-soft',
                    )}
                  >
                    <span className={cx('block truncate text-[13px]', v.picked === f.path && 'text-acc')}>
                      {f.path.slice(slash + 1)}
                    </span>
                    <span className="flex gap-2 text-[11px] text-ink3">
                      <span className="min-w-0 truncate font-mono">{slash > 0 ? f.path.slice(0, slash) : '/'}</span>
                      <span className="ml-auto shrink-0">{ago(f.mtime)}</span>
                      {f.ignored && <span className="shrink-0">not in git</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="thin-scroll min-h-0 overflow-y-auto rounded-lg border border-line">
          {v.picked && (
            <div className="sticky top-0 z-10 border-b border-line bg-surface/95 px-6 py-2 font-mono text-[12px] text-ink3 backdrop-blur">
              {v.picked}
            </div>
          )}
          {v.error ? (
            <p className="px-6 py-5 text-[13px] text-del">{v.error}</p>
          ) : v.html === null ? (
            v.picked && <Loader2 size={14} className="m-6 animate-spin text-ink3" />
          ) : (
            <div
              className="md-preview px-6 py-5"
              onClick={(e) => {
                const a = (e.target as HTMLElement).closest<HTMLElement>('[data-md]')
                if (!a) return
                e.preventDefault()
                const path = a.dataset.md!
                if (v.files?.some((f) => f.path === path)) v.pick(path)
                else notify(`${path} is not a Markdown file here`, 'error')
              }}
              dangerouslySetInnerHTML={{ __html: v.html }}
            />
          )}
        </div>
      </div>
    </Dialog>
  )
}
