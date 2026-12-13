import { useCallback, useEffect, useRef, useState } from 'react'
import type { CopilotInfo, CopilotMode, Job, RepoSummary } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { notesText, type Note } from '../../lib/notes'
import { errorText, notify } from '../../lib/notify'
import { isBranchName } from '../../lib/format'
import { useJob } from '../scripts/useJob'

const MODE_KEY = 'git-desk:copilot-mode'
const MODEL_KEY = 'git-desk:copilot-model'

function storedNotes(repoId: string): Note[] {
  try {
    return (JSON.parse(localStorage.getItem(`git-desk:notes:${repoId}`) ?? '[]') as Note[]) ?? []
  } catch {
    return []
  }
}

/** Tells you when a run ends while the tab is in the background. */
function useFinishedNotice(repo: RepoSummary, job: Job | null, status: Job['status'] | null) {
  const was = useRef<Job['status'] | null>(null)
  useEffect(() => {
    const before = was.current
    was.current = status
    if (before !== 'running' || !status || status === 'running' || !job) return
    if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const n = new Notification(`${repo.name}: Copilot ${status === 'ok' ? 'finished' : 'stopped'}`, {
        body: job.prompt?.slice(0, 120) ?? '',
        icon: '/icon-192.png',
      })
      n.onclick = () => window.focus()
    }
  }, [repo.name, job, status])
}

export function useCopilot(repo: RepoSummary) {
  const [info, setInfo] = useState<CopilotInfo | null>(null)
  const [runs, setRuns] = useState<Job[]>([])
  const [job, setJob] = useState<Job | null>(null)
  const [prompt, setPrompt] = useState('')
  const [mode, setModeState] = useState<CopilotMode>(
    () => (localStorage.getItem(MODE_KEY) as CopilotMode | null) ?? 'safe',
  )
  const [model, setModelState] = useState(() => localStorage.getItem(MODEL_KEY) ?? '')
  const [resume, setResume] = useState(false)
  const [folder, setFolder] = useState('')
  const [inFolder, setInFolder] = useState(false)
  const [busy, setBusy] = useState(false)
  const { out, status, next } = useJob(job)
  const notes = storedNotes(repo.id)

  const load = useCallback(() => {
    api.copilot(repo.id).then(setInfo, (e) => notify(errorText(e), 'error'))
    api.jobs(repo.id).then(
      (list) => {
        const mine = list.filter((j) => j.kind === 'copilot').reverse()
        setRuns(mine)
        setJob((j) => j ?? mine[0] ?? null)
      },
      () => {},
    )
  }, [repo.id])
  useEffect(load, [load])
  // the list's status follows the run being watched
  useEffect(() => {
    if (status && status !== 'running') load()
  }, [status, load])
  useFinishedNotice(repo, job, status)
  // fix and test again: follow the loop into its next run
  useEffect(() => {
    if (!next || status === 'running') return
    api.jobs(repo.id).then(
      (list) => {
        const n = list.find((j) => j.id === next)
        if (!n) return
        setRuns(list.filter((j) => j.kind === 'copilot').reverse())
        setJob(n)
      },
      () => {},
    )
  }, [next, status, repo.id])

  const setMode = (m: CopilotMode) => {
    setModeState(m)
    localStorage.setItem(MODE_KEY, m)
  }
  const setModel = (m: string) => {
    setModelState(m)
    if (m.trim()) localStorage.setItem(MODEL_KEY, m.trim())
    else localStorage.removeItem(MODEL_KEY)
  }

  const takeNotes = () => {
    setPrompt(`Address every review note below.\n\n${notesText(repo, notes)}`)
    setResume(true)
  }

  /** Where the run goes: this folder, or a new task folder made for it. */
  const target = async (): Promise<string | null> => {
    if (!inFolder) return repo.id
    if (!isBranchName(folder)) {
      notify('Name the branch for the new folder', 'error')
      return null
    }
    const { path } = await api.addTask(repo.id, folder)
    const made = (await api.repos()).find((r) => r.path === path)
    if (!made) throw new Error(`Made ${path}, but it is outside the folders Git Desk shows`)
    return made.id
  }

  const run = async () => {
    if (!prompt.trim() || busy) return
    setBusy(true)
    try {
      const id = await target()
      if (!id) return
      const started = await api.runCopilot(id, { prompt, mode, resume, model })
      if (id === repo.id) {
        setJob(started)
        setRuns((r) => [started, ...r])
      } else {
        notify(`Copilot started in ../${repo.name}--${folder}: open it from the start page`)
        setFolder('')
        setInFolder(false)
      }
      setPrompt('')
      setResume(false)
      if (typeof Notification !== 'undefined' && Notification.permission === 'default')
        void Notification.requestPermission()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  /** A run started elsewhere (the branch test): watch it here. */
  const started = (j: Job) => {
    setJob(j)
    setRuns((r) => [j, ...r.filter((x) => x.id !== j.id)])
    if (typeof Notification !== 'undefined' && Notification.permission === 'default')
      void Notification.requestPermission()
  }

  /** The problems a test found, as the next task. */
  const fix = (report: string) => {
    setPrompt(
      `Fix the problems this test of the branch found. Change only what they need; then say what you changed.\n\n${report}\n`,
    )
    setResume(false)
    requestAnimationFrame(() => document.getElementById('copilot-task')?.focus())
  }

  /** What a test checked and saw pass, as end-to-end tests to keep. */
  const e2e = (report: string) => {
    setPrompt(
      [
        'Turn the checks that passed in this test report into Playwright end-to-end tests.',
        'Use the test setup the project has (or add @playwright/test with a playwright.config if it has none), put the tests next to its other end-to-end tests (or in tests/e2e), and do not change the app’s own code.',
        'Run them once to see them pass, then say how to run them.',
        '',
        report,
        '',
      ].join('\n'),
    )
    setResume(false)
    requestAnimationFrame(() => document.getElementById('copilot-task')?.focus())
  }

  const stop = () => job && api.stopJob(job.id).catch((e) => notify(errorText(e), 'error'))
  const terminal = () =>
    api.copilotTerminal(repo.id).then(
      () => notify('Opened Copilot in a terminal window'),
      (e) => notify(errorText(e), 'error'),
    )

  return {
    info,
    runs,
    job,
    setJob,
    out,
    status,
    prompt,
    setPrompt,
    mode,
    setMode,
    model,
    setModel,
    resume,
    setResume,
    folder,
    setFolder,
    inFolder,
    setInFolder,
    busy,
    notes: notes.length,
    takeNotes,
    started,
    fix,
    e2e,
    run,
    stop,
    terminal,
  }
}
