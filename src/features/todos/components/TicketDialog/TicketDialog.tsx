// Turns a to-do or a TODO comment into a Jira issue, assigned to you: pick the project,
// check the summary and the description, create.
import { useState } from 'react'

import { Loader2 } from 'lucide-react'

import { jiraApi, openIssue, useJiraSettings } from '../../../../lib/jira'
import { errorText, notify } from '../../../../lib/notify'
import { asString, readStored, writeStored } from '../../../../lib/storage'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'

const PROJECT_KEY = 'git-desk:jira-project'
const field =
  'w-full rounded-md border border-line2 bg-surface px-2.5 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

interface TicketDialogProps {
  summary: string
  description: string
  /** The to-do the issue is made from: it gets the issue's key. */
  todoId?: string
  /** Called with the new key; it may link the issue to a to-do. */
  onCreated: (key: string) => Promise<void> | void
  onClose: () => void
}

export function TicketDialog({ summary, description, todoId, onCreated, onClose }: TicketDialogProps) {
  const projects = useJiraSettings()?.projects ?? []
  const [project, setProject] = useState(() => {
    const last = readStored(PROJECT_KEY, '', { parse: asString })
    return projects.includes(last) ? last : (projects[0] ?? last)
  })
  const [title, setTitle] = useState(summary.replace(/^(TODO|FIXME|HACK):?\s*/i, ''))
  const [text, setText] = useState(description)
  const [busy, setBusy] = useState(false)

  const create = async () => {
    setBusy(true)
    try {
      const { key } = await jiraApi.create({ project, summary: title, description: text, todoId })
      writeStored(PROJECT_KEY, project.toUpperCase())
      await onCreated(key)
      notify(`Created ${key}`)
      onClose()
      openIssue(key)
    } catch (e) {
      notify(errorText(e), 'error')
      setBusy(false)
    }
  }

  return (
    <Dialog
      label="New Jira issue"
      onClose={onClose}
      className="w-[min(32rem,92vw)] rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <h2 className="text-[16px] font-semibold">New Jira issue</h2>
        <p className="mt-1 text-[13px] text-ink2">Assigned to you, as a Task.</p>
        <label className="mt-4 block text-[12px] font-medium text-ink2">
          Project
          {projects.length ? (
            <select value={project} onChange={(e) => setProject(e.target.value)} className={`mt-1 h-8 ${field}`}>
              {projects.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          ) : (
            <input
              value={project}
              onChange={(e) => setProject(e.target.value.toUpperCase())}
              placeholder="PROJ"
              className={`mt-1 h-8 font-mono ${field}`}
            />
          )}
        </label>
        <label className="mt-3 block text-[12px] font-medium text-ink2">
          Summary
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className={`mt-1 h-8 ${field}`} />
        </label>
        <label className="mt-3 block text-[12px] font-medium text-ink2">
          Description
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            className={`mt-1 resize-y py-2 font-mono text-[12px] ${field}`}
          />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" kind="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" kind="primary" disabled={busy || !project || !title.trim()}>
            {busy && <Loader2 size={14} className="animate-spin" />} Create issue
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
