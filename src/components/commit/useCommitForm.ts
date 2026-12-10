import { useEffect, useState } from 'react'
import type { CommitStyle, FileChange, LastCommit, RepoSummary } from '../../../shared/types.ts'
import { guessType, titleProblem } from './commitStyle'
import { api } from '../../lib/api'
import { errorText } from '../../lib/notify'
import { jiraOn, keyIn, useJiraSettings } from '../../lib/jira'

/** Files that can be committed in part: changed (not new or renamed), with more than one hunk. */
export const splittable = (f: FileChange) => f.status === 'modified' && f.hunks.length > 1 && !f.truncated

export function useCommitForm(
  repo: RepoSummary,
  files: FileChange[],
  onDone: (hash: string, pushed: boolean) => void,
  onError: (m: string) => void,
) {
  const committable = files.filter((f) => !f.directory)
  const viewed = committable.filter((f) => f.reviewed)
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set((viewed.length ? viewed : committable).map((f) => f.path)),
  )
  /** Per file, the hunks left out (by header). Empty: the whole file. */
  const [skipped, setSkipped] = useState<Record<string, string[]>>({})
  const [message, setMessage] = useState('')
  const [push, setPush] = useState(false)
  const [amend, setAmend] = useState(false)
  const [last, setLast] = useState<LastCommit | null>(null)
  const [busy, setBusy] = useState(false)

  // The Jira issue of this branch: its key goes in the message (Settings → Jira).
  const jira = useJiraSettings()
  const key = jiraOn(jira) && jira!.commitKey && !repo.detached ? keyIn(repo.branch, jira!.projects) : null

  const [style, setStyle] = useState<CommitStyle | null>(null)
  useEffect(() => {
    api.lastCommit(repo.id).then(setLast, () => setLast(null))
    api.commitStyle(repo.id).then(
      (st) => {
        setStyle(st)
        // "PROJ-123: " to start from; Conventional Commits get it after the type instead
        if (key && !st.conventional) setMessage((m) => m || `${key}: `)
      },
      () => setStyle(null),
    )
  }, [repo.id, key])
  const keyMissing = !!key && !!message.trim() && !message.toUpperCase().includes(key)
  const addKey = () => {
    if (!key) return
    const m = /^(\w+(\([^)]*\))?!?: )/.exec(message)
    setMessage(m ? `${m[1]}${key} ${message.slice(m[1].length)}` : `${key}: ${message}`)
  }

  const togglePath = (path: string) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  const toggleHunk = (f: FileChange, header: string) => {
    const cur = skipped[f.path] ?? []
    const next = cur.includes(header) ? cur.filter((h) => h !== header) : [...cur, header]
    setSkipped({ ...skipped, [f.path]: next })
    // leaving out every hunk = leaving out the file
    if (next.length === f.hunks.length) setPicked((s) => new Set([...s].filter((p) => p !== f.path)))
    else if (!picked.has(f.path)) setPicked((s) => new Set([...s, f.path]))
  }
  const setAmendOn = (v: boolean) => {
    setAmend(v)
    if (v && !message.trim() && last) setMessage(last.message)
  }

  const canSubmit = !!message.trim() && (picked.size > 0 || amend) && !busy
  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    const hunks: Record<string, string[]> = {}
    for (const f of committable) {
      const skip = skipped[f.path] ?? []
      if (picked.has(f.path) && skip.length)
        hunks[f.path] = f.hunks.map((h) => h.header).filter((h) => !skip.includes(h))
    }
    try {
      const { hash } = await api.commitFiles(repo.id, { message, paths: [...picked], hunks, amend, push })
      onDone(hash, push)
    } catch (e) {
      onError(errorText(e))
      setBusy(false)
    }
  }

  const guess = style?.conventional ? guessType(committable.filter((f) => picked.has(f.path))) : null
  const problem = titleProblem(message, !!style?.conventional)

  return {
    issueKey: key,
    keyMissing,
    addKey,
    style,
    guess,
    problem,
    committable,
    viewed,
    picked,
    setPicked,
    skipped,
    togglePath,
    toggleHunk,
    message,
    setMessage,
    push,
    setPush,
    amend,
    setAmend: setAmendOn,
    last,
    busy,
    canSubmit,
    submit,
  }
}
