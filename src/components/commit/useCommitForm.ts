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

  const [style, setStyle] = useState<CommitStyle | null>(null)
  // The ticket of this branch goes in the message: from Jira (Settings → Jira), or else a key
  // like those in the repository's recent messages ("feature/teq-123-x" → TEQ-123).
  const jira = useJiraSettings()
  const keyFor = (st: CommitStyle | null) => {
    if (repo.detached || (jiraOn(jira) && !jira!.commitKey)) return null
    return (
      (jiraOn(jira) ? keyIn(repo.branch, jira!.projects) : null) ??
      (st?.keyProjects.length ? keyIn(repo.branch, st.keyProjects) : null)
    )
  }
  const key = keyFor(style)
  /** "feat(PROJ-123): …": the ticket is the scope. */
  const scopeKey = style?.conventional && style.keyInScope ? key : null
  const startGuess = style?.conventional ? guessType(committable.filter((f) => picked.has(f.path))) : null

  useEffect(() => {
    api.lastCommit(repo.id).then(setLast, () => setLast(null))
    api.commitStyle(repo.id).then(
      (st) => {
        setStyle(st)
        // Something to start from: "PROJ-123: ", or "fix(PROJ-123): " with the type the files suggest
        const k = keyFor(st)
        if (!k) return
        const guessed = guessType(committable.filter((f) => picked.has(f.path)))
        if (!st.conventional) setMessage((m) => m || `${k}: `)
        else if (st.keyInScope) setMessage((m) => m || `${guessed ?? 'feat'}(${k}): `)
      },
      () => setStyle(null),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per repository and branch
  }, [repo.id, repo.branch, !!jira])
  const keyMissing = !!key && !!message.trim() && !message.toUpperCase().includes(key)
  const addKey = () => {
    if (!key) return
    const m = /^(\w+)(\([^)]*\))?(!?): /.exec(message)
    if (scopeKey && m && !m[2]) setMessage(`${m[1]}(${key})${m[3]}: ${message.slice(m[0].length)}`)
    else if (scopeKey && !m) setMessage(`${startGuess ?? 'feat'}(${key}): ${message}`)
    else setMessage(m ? `${m[0]}${key} ${message.slice(m[0].length)}` : `${key}: ${message}`)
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
    scopeKey,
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
