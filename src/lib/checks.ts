// Checks before a commit: the project's own scripts (lint, test, typecheck…) run side by
// side, and their result stays here per repository, so the commit dialog can say whether
// they passed.
import { useSyncExternalStore } from 'react'
import type { Job, ProjectScripts } from '../../shared/types/index.ts'
import { api } from './api'
import { notify } from './notify'

export interface CheckRun {
  script: string
  status: Job['status']
  out: string
}

export interface ChecksState {
  running: boolean
  at: string
  runs: CheckRun[]
}

const state = new Map<string, ChecksState>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Scripts worth running before a commit, when you haven't picked any. */
export const GUESS = /^(lint|test|tests|typecheck|type-check|types|tsc|check|format:check|test:unit)$/

export function useChecks(repoId: string): ChecksState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state.get(repoId) ?? null,
  )
}

function update(repoId: string, script: string, change: Partial<CheckRun>) {
  const s = state.get(repoId)
  if (!s) return
  const runs = s.runs.map((r) => (r.script === script ? { ...r, ...change } : r))
  state.set(repoId, { ...s, runs, running: runs.some((r) => r.status === 'running') })
  emit()
}

async function follow(repoId: string, script: string, jobId: string) {
  let from = 0
  let out = ''
  for (;;) {
    const j = await api.job(jobId, from).catch(() => null)
    if (!j) return update(repoId, script, { status: 'failed', out: out || 'Lost the run' })
    out = from === 0 ? j.out : out + j.out
    from = j.offset
    update(repoId, script, { status: j.status, out: out.slice(-20_000) })
    if (j.status !== 'running') return
    await new Promise((r) => setTimeout(r, 700))
  }
}

/** Runs the scripts all at once; resolves when every one has finished. */
export async function runChecks(repoId: string, scripts: string[]): Promise<ChecksState> {
  state.set(repoId, {
    running: true,
    at: new Date().toISOString(),
    runs: scripts.map((script) => ({ script, status: 'running', out: '' })),
  })
  emit()
  await Promise.all(
    scripts.map(async (script) => {
      try {
        const job = await api.run(repoId, script)
        await follow(repoId, script, job.id)
      } catch (e) {
        update(repoId, script, { status: 'failed', out: e instanceof Error ? e.message : String(e) })
      }
    }),
  )
  return state.get(repoId)!
}

export const checksFailed = (s: ChecksState | null) =>
  s?.runs.filter((r) => r.status === 'failed' || r.status === 'stopped') ?? []

/** The scripts to run here: the ones picked in the dialog, or a guess from their names. */
export async function chosen(repoId: string): Promise<{ info: ProjectScripts; picked: string[] }> {
  const [info, settings] = await Promise.all([api.scripts(repoId), api.repoSettings(repoId)])
  const names = info.scripts.map((s) => s.name)
  const picked = (settings.checks ?? []).filter((n) => names.includes(n))
  return { info, picked: picked.length ? picked : names.filter((n) => GUESS.test(n)) }
}

/** Runs the chosen checks; tells you how it went. */
export async function runRepoChecks(repoId: string) {
  const { picked } = await chosen(repoId)
  if (!picked.length) return notify('Pick the scripts to run first: open Checks', 'error')
  const s = await runChecks(repoId, picked)
  const failed = checksFailed(s)
  notify(
    failed.length ? `Checks failed: ${failed.map((r) => r.script).join(', ')}` : 'Checks passed',
    failed.length ? 'error' : 'ok',
  )
}
