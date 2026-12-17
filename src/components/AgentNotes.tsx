// Notes for the agent: comment on lines of your local changes as you review them, then
// copy all of them as one message to paste back to the agent that wrote the code.
import { useCallback, useState, type ReactNode } from 'react'
import { MessageSquareText } from 'lucide-react'
import type { DiffLine, RepoSummary } from '../../shared/types.ts'
import { notesText, type Note } from '../lib/notes'
import { NotesPanel } from './NotesPanel'
import { Button, type Annotations } from '../ui'
import { errorText, notify } from '../lib/notify'
import { api } from '../lib/api'
import { keys } from '../lib/keyLabel'

const keyOf = (path: string, side: Note['side'], line: number) => `${side}:${line}:${path}`
const where = (l: DiffLine) =>
  l.newNo !== undefined ? { side: 'new' as const, line: l.newNo } : { side: 'old' as const, line: l.oldNo ?? 0 }

function useStored(key: string) {
  const [notes, setNotes] = useState<Note[]>(() => {
    try {
      return (JSON.parse(localStorage.getItem(key) ?? '[]') as Note[]) ?? []
    } catch {
      return []
    }
  })
  const save = useCallback(
    (next: Note[]) => {
      setNotes(next)
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    },
    [key],
  )
  return [notes, save] as const
}

export function useAgentNotes(repo: RepoSummary) {
  const [notes, setNotes] = useStored(`git-desk:notes:${repo.id}`)
  const [editing, setEditing] = useState<{ path: string; side: Note['side']; line: number; code: string } | null>(null)
  const [text, setText] = useState('')
  const [panel, setPanel] = useState(false)

  const add = () => {
    if (!editing || !text.trim()) return
    setNotes([...notes, { ...editing, text: text.trim() }])
    setEditing(null)
    setText('')
  }
  const remove = (n: Note) => setNotes(notes.filter((x) => x !== n))
  const copy = async () => {
    await navigator.clipboard.writeText(notesText(repo, notes))
    notify(`Copied ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}: paste them to the agent`)
  }

  const save = async () => {
    try {
      const { file } = await api.notesFile(repo.id, notesText(repo, notes))
      await navigator.clipboard.writeText(`Read ${file} in the repository root and address every note in it.`)
      notify(`Saved ${file}. A prompt pointing the agent to it is copied`)
    } catch (e) {
      notify(errorText(e), 'error')
    }
  }

  const annotations: Annotations = {
    onComment: (path, l) => {
      const w = where(l)
      if (!w.line) return
      setEditing({ path, ...w, code: l.text })
      setText('')
    },
    below: (path, l) => {
      const w = where(l)
      const k = keyOf(path, w.side, w.line)
      const here = notes.filter((n) => keyOf(n.path, n.side, n.line) === k)
      const isEditing = editing && keyOf(editing.path, editing.side, editing.line) === k
      if (!here.length && !isEditing) return null
      return (
        <div className="space-y-2">
          {here.map((n, i) => (
            <div key={i} className="rounded-lg border border-acc/40 bg-acc-soft px-3 py-2">
              <div className="flex items-center justify-between text-[12px] text-acc">
                <span>Note for the agent</span>
                <button onClick={() => remove(n)} className="text-ink3 hover:text-del">
                  Remove
                </button>
              </div>
              <div className="mt-1 whitespace-pre-wrap">{n.text}</div>
            </div>
          ))}
          {isEditing && (
            <div>
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add()
                  if (e.key === 'Escape') setEditing(null)
                }}
                rows={3}
                placeholder="What should the agent change here?"
                className="w-full rounded-md border border-line2 bg-surface px-2.5 py-2 outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
              />
              <div className="mt-1.5 flex items-center gap-2">
                <Button kind="primary" className="h-7 px-2.5 text-[12px]" onClick={add} disabled={!text.trim()}>
                  Add note
                </Button>
                <Button kind="ghost" className="h-7 px-2.5 text-[12px]" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <span className="text-[11px] text-ink3">{keys('⌘↵ to add · copy them all with Notes in the bar')}</span>
              </div>
            </div>
          )}
        </div>
      )
    },
  }

  const button: ReactNode = (
    <Button
      kind="ghost"
      className="h-7 gap-1 px-1.5 text-[12px] text-ink3 hover:text-ink"
      onClick={() => setPanel(true)}
      aria-label="Notes for the agent"
      title="Notes for the agent: comment on lines as you review, then copy them all for the agent in one go"
    >
      <MessageSquareText size={15} />
      {notes.length > 0 && <span className="rounded-full bg-acc px-1.5 text-[11px] text-white">{notes.length}</span>}
    </Button>
  )

  const dialog: ReactNode = panel && (
    <NotesPanel
      repo={repo}
      notes={notes}
      onRemove={remove}
      onClear={() => setNotes([])}
      onCopy={() => void copy()}
      onSave={() => void save()}
      onClose={() => setPanel(false)}
    />
  )

  return { annotations, button, dialog }
}
