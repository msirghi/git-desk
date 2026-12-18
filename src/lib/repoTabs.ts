// A project's tabs, their names and icons; which one a project opens on (Settings → Repositories).
import {
  Archive,
  Bot,
  FileDiff,
  FolderTree,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  Play,
  Rocket,
} from 'lucide-react'
import { oneOf, readStored, writeStored } from './storage'

export type RepoTab =
  'changes' | 'files' | 'commits' | 'branches' | 'compare' | 'stash' | 'scripts' | 'copilot' | 'deployments'
export const REPO_TABS: RepoTab[] = [
  'files',
  'changes',
  'commits',
  'branches',
  'compare',
  'stash',
  'scripts',
  'copilot',
  'deployments',
]
/** Work on the code, then things about the project. */
export const REPO_TAB_GROUPS: RepoTab[][] = [
  ['files', 'changes', 'commits', 'branches', 'compare', 'stash'],
  ['scripts', 'copilot', 'deployments'],
]
export const REPO_TAB_ICON: Record<RepoTab, typeof FileDiff> = {
  changes: FileDiff,
  commits: GitCommitHorizontal,
  branches: GitBranch,
  compare: GitCompare,
  stash: Archive,
  files: FolderTree,
  scripts: Play,
  copilot: Bot,
  deployments: Rocket,
}
export const REPO_TAB_LABEL: Record<RepoTab, string> = {
  changes: 'Changes',
  commits: 'Commits',
  branches: 'Branches',
  compare: 'Compare',
  stash: 'Stash',
  files: 'Files',
  scripts: 'Scripts',
  copilot: 'Copilot',
  deployments: 'Deployments',
}

/** What a project opens on: a tab, or "auto": Changes when there are any, else Files. */
export type StartTab = 'auto' | 'files' | 'changes' | 'commits'
export const START_TABS: StartTab[] = ['files', 'changes', 'auto', 'commits']
const KEY = 'git-desk:start-tab'

export function startTabSetting(): StartTab {
  return readStored<StartTab>(KEY, 'files', { parse: oneOf(START_TABS) })
}
export function setStartTab(v: StartTab) {
  writeStored(KEY, v)
}
/** The tab a project opens on when the address names none. */
export function startTab(changed: number): RepoTab {
  const s = startTabSetting()
  return s === 'auto' ? (changed > 0 ? 'changes' : 'files') : s
}
