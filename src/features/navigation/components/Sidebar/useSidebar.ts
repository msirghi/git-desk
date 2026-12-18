import { useState } from 'react'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { useDeskContext } from '../../../../app/DeskContext'
import { useAllDeployments } from '../../../../lib/deployments'
import { favoritesFirst, useFavorites } from '../../../../lib/favorites'
import { cx } from '../../../../lib/format'
import { useHiddenRepos } from '../../../../lib/hiddenRepos'
import { useSidebarNarrow } from '../../../../lib/sidebarNarrow'
import { asBool, asStrings, useStored } from '../../../../lib/storage'
import { useTabs } from '../../../../lib/tabs'

import { item, here } from './styles'

const FOLDED = 'git-desk:sidebar-open-groups'
const REPOS_OPEN = 'git-desk:sidebar-repos-open'
export function useSidebar() {
  const desk = useDeskContext()
  const tabs = useTabs()
  const favs = useFavorites()
  const deploys = useAllDeployments()
  const [shown, setShown] = useStored<string[]>(FOLDED, [], { parse: asStrings })
  const toggle = (id: string) => setShown(shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id])

  const [reposOpen, setReposOpen] = useStored(REPOS_OPEN, true, { parse: asBool })
  const toggleRepos = () => setReposOpen(!reposOpen)
  const hidden = useHiddenRepos()
  const [showHidden, setShowHidden] = useState(false)

  const hash = location.hash
  const repoHere = /^#\/repo\/(\w+)/.exec(hash)?.[1]
  // repositories you hid stay out, unless you open one or ask to see them
  const all = (desk.repos ?? []).filter((r) => showHidden || !hidden.includes(r.id) || r.id === repoHere)
  const hiddenCount = (desk.repos ?? []).filter((r) => hidden.includes(r.id)).length
  const ids = new Set(all.map((r) => r.id))
  // a worktree folds under its repository when that one is listed too
  const under = (r: RepoSummary) => (r.worktreeOf && ids.has(r.worktreeOf) ? r.worktreeOf : null)
  const top = favoritesFirst(
    all.filter((r) => !under(r)),
    favs,
  )
  const worktrees = (id: string) => all.filter((r) => under(r) === id)
  const waiting = desk.pulls?.reviewRequested.length ?? 0
  const failed = deploys?.some((r) => r.envs.some((e) => e.latest?.state === 'failure')) ?? false
  const section = (test: (h: string) => boolean) => cx(item, test(hash) && here)
  const narrow = useSidebarNarrow()

  const hasRepos = !!desk.repos

  return {
    tabs,
    shown,
    toggle,
    reposOpen,
    toggleRepos,
    showHidden,
    setShowHidden,
    hash,
    repoHere,
    all,
    hiddenCount,
    top,
    worktrees,
    waiting,
    failed,
    section,
    narrow,
    hasRepos,
  }
}
