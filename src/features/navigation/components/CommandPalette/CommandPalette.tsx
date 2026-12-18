// ⌘K on every page but the start page (where ⌘K is the search box): run an action or
// jump to a repository. ↑ ↓ to move, ↵ to run, Esc to close.
import { useEffect, useRef, useState } from 'react'
import { Command as CommandIcon, FolderGit2, Ticket, Zap } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { commandsFor, matchCommands, type Command } from '../../../../lib/commands'
import { cx } from '../../../../lib/format'
import { Dialog } from '../../../../ui/Dialog'
import { IssueLine } from '../../../jira'
import { issueKeysFor, knownIssues, openIssue, useJiraSettings } from '../../../../lib/jira'
import { useDeskContext } from '../../../../app/DeskContext'

export function CommandPalette({ repo, enabled }: { repo: RepoSummary | null; enabled: boolean }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
  if (!open || !enabled) return null
  return <Palette repo={repo} onClose={() => setOpen(false)} />
}

function Palette({ repo, onClose }: { repo: RepoSummary | null; onClose: () => void }) {
  const desk = useDeskContext()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const repoItems: Command[] = (desk.repos ?? [])
    .filter((r) => r.id !== repo?.id && q.trim() && r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 6)
    .map((r) => ({
      id: `repo:${r.id}`,
      label: `Open ${r.name}`,
      hint: r.branch,
      run: () => {
        location.hash = `/repo/${r.id}`
      },
    }))
  const jira = useJiraSettings()
  const keys = issueKeysFor(q, jira)
  const w = q.trim().toLowerCase()
  if (w.length >= 3 && !/^#?\d+$/.test(w))
    for (const i of knownIssues())
      if (!keys.includes(i.key) && i.summary.toLowerCase().includes(w) && keys.length < 5) keys.push(i.key)
  const issueItems: Command[] = keys.map((key) => ({
    id: `issue:${key}`,
    label: key,
    run: () => openIssue(key),
  }))
  const items = [...issueItems, ...matchCommands(commandsFor(desk, repo), q), ...repoItems]
  const current = Math.min(active, Math.max(0, items.length - 1))
  const run = (c: Command) => {
    onClose()
    c.run()
  }

  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [current])

  return (
    <Dialog
      label="Commands"
      onClose={onClose}
      place="top"
      className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <CommandIcon size={16} className="text-ink3" />
        <input
          autoFocus
          // no list of past entries from the browser: its Esc would only close that list
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive(Math.min(current + 1, items.length - 1))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive(Math.max(current - 1, 0))
            }
            if (e.key === 'Enter' && items[current]) run(items[current])
          }}
          role="combobox"
          aria-label="Command or repository"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={items[current] ? `palette-${current}` : undefined}
          aria-autocomplete="list"
          placeholder={
            repo
              ? `Do something in ${repo.name}, open a repository or a ticket`
              : 'Do something, open a repository or a ticket'
          }
          className="h-12 flex-1 bg-transparent text-[15px] outline-none"
        />
      </div>
      <ul
        ref={list}
        id="palette-list"
        role="listbox"
        aria-label="Commands"
        className="thin-scroll max-h-[50vh] overflow-y-auto py-1"
      >
        {items.map((c, i) => (
          <li key={c.id} role="presentation">
            <button
              id={`palette-${i}`}
              role="option"
              aria-selected={i === current}
              tabIndex={-1}
              data-active={i === current}
              onMouseMove={() => setActive(i)}
              onClick={() => run(c)}
              className={cx(
                'flex w-full items-center gap-3 px-4 py-2 text-left text-[14px]',
                i === current && 'bg-acc-soft',
              )}
            >
              {c.id.startsWith('issue:') ? (
                <>
                  <Ticket size={15} className="shrink-0 text-ink3" />
                  <span className="shrink-0 font-mono text-[12px] text-ink2" data-no-translate>
                    {c.label}
                  </span>
                  <IssueLine issueKey={c.label} />
                </>
              ) : (
                <>
                  {c.id.startsWith('repo:') ? (
                    <FolderGit2 size={15} className="shrink-0 text-ink3" />
                  ) : (
                    <Zap size={15} className="shrink-0 text-ink3" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {c.hint && <span className="shrink-0 truncate text-[12px] text-ink3">{c.hint}</span>}
                </>
              )}
            </button>
          </li>
        ))}
        {!items.length && <li className="px-4 py-3 text-[13px] text-ink2">Nothing matches “{q}”.</li>}
      </ul>
    </Dialog>
  )
}
