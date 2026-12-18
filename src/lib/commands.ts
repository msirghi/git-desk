// Actions for ⌘K: what you can do from anywhere, plus what you can do in the repository
// you are looking at. A few open a dialog inside the repository page: they are asked for
// with an event the page listens to.
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { RepoSummary } from '../../shared/types/index.ts'
import type { Desk } from './types'

export interface Command {
  id: string
  label: string
  hint?: string
  run: () => void
}

export type Ask =
  'commit' | 'new-pull' | 'new-branch' | 'undo' | 'test-branch' | 'terminal' | 'new-terminal' | 'copilot-terminal'
const EVENT = 'git-desk:ask'
let pending: Ask | null = null

/** Asks the repository page for a dialog (after switching to the right tab if needed). */
export function ask(what: Ask) {
  pending = what
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** In a page that can answer: runs fn when its dialog is asked for, now or later. */
export function useAsk(what: Ask, fn: () => void) {
  const latest = useRef(fn)
  useLayoutEffect(() => {
    latest.current = fn
  })
  useEffect(() => {
    const check = () => {
      if (pending !== what) return
      pending = null
      latest.current()
    }
    check()
    window.addEventListener(EVENT, check)
    return () => window.removeEventListener(EVENT, check)
  }, [what])
}

const tab = (repo: RepoSummary, t: string) => () => {
  location.hash = `/repo/${repo.id}?tab=${t}`
}

export function commandsFor(desk: Desk, repo: RepoSummary | null): Command[] {
  const list: Command[] = []
  if (repo) {
    const r = repo.name
    list.push(
      { id: 'fetch', label: `Fetch ${r}`, run: () => void desk.sync(repo.id, 'fetch') },
      {
        id: 'pull',
        label: `Pull ${r}`,
        hint: repo.behind ? `${repo.behind} behind` : undefined,
        run: () => void desk.sync(repo.id, 'pull'),
      },
      {
        id: 'push',
        label: `Push ${r}`,
        hint: repo.ahead ? `${repo.ahead} ahead` : undefined,
        run: () => void desk.sync(repo.id, 'push'),
      },
      {
        id: 'commit',
        label: 'Commit changes…',
        hint: repo.changed ? `${repo.changed} changed` : 'nothing to commit',
        run: () => {
          tab(repo, 'changes')()
          ask('commit')
        },
      },
      { id: 'new-branch', label: 'New branch…', hint: `from ${repo.branch}`, run: () => ask('new-branch') },
      { id: 'new-pull', label: 'Open a pull request…', hint: repo.branch, run: () => ask('new-pull') },
      { id: 'undo', label: 'Undo a commit, rebase, reset or pull…', run: () => ask('undo') },
      { id: 'terminal', label: 'Show or hide the terminal', hint: 'Ctrl+`', run: () => ask('terminal') },
      { id: 'new-terminal', label: 'New terminal', hint: r, run: () => ask('new-terminal') },
      { id: 'copilot-terminal', label: 'Copilot in a terminal', hint: r, run: () => ask('copilot-terminal') },
      { id: 'tab-changes', label: 'Go to Changes', run: tab(repo, 'changes') },
      { id: 'tab-commits', label: 'Go to Commits', run: tab(repo, 'commits') },
      { id: 'tab-branches', label: 'Go to Branches', run: tab(repo, 'branches') },
      { id: 'tab-compare', label: 'Go to Compare', run: tab(repo, 'compare') },
      { id: 'tab-stash', label: 'Go to Stash and worktrees', run: tab(repo, 'stash') },
      { id: 'tab-scripts', label: 'Run a script…', run: tab(repo, 'scripts') },
      { id: 'tab-copilot', label: 'Give Copilot a task…', run: tab(repo, 'copilot') },
      { id: 'tab-deployments', label: 'Go to Deployments: what is deployed where', run: tab(repo, 'deployments') },
      {
        id: 'test-branch',
        label: 'Test this branch with Copilot…',
        hint: repo.branch,
        run: () => {
          tab(repo, 'copilot')()
          ask('test-branch')
        },
      },
    )
  }
  list.push(
    { id: 'fetch-all', label: 'Fetch all repositories', run: () => void desk.syncAll('fetch') },
    { id: 'pull-all', label: 'Pull all repositories', run: () => void desk.syncAll('pull') },
    {
      id: 'pulls',
      label: 'Pull requests',
      run: () => {
        location.hash = '/pulls'
      },
    },
    {
      id: 'deployments',
      label: 'Deployments: what is deployed where',
      run: () => {
        location.hash = '/deployments'
      },
    },
    {
      id: 'settings',
      label: 'Settings',
      run: () => {
        location.hash = '/settings'
      },
    },
    {
      id: 'home',
      label: 'All repositories',
      run: () => {
        location.hash = ''
      },
    },
  )
  return list
}

export function matchCommands(list: Command[], q: string): Command[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return list
  return list.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)))
}
