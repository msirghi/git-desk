import { useState } from 'react'
import type { RepoSummary } from '../../../../../shared/types.ts'
import { useDeskContext } from '../../../../app/DeskContext'
import { useAllDeployments } from '../../../../lib/deployments'
import { favoritesFirst, moveFavorite, useFavorites } from '../../../../lib/favorites'
import { useHiddenRepos } from '../../../../lib/hiddenRepos'
import { useHomeLayout } from '../../../../lib/homeLayout'
import { useReorder } from '../../../../lib/useReorder'
import { readList, stale, type Filter } from './utils'

const OPEN_TREES = 'git-desk:home-open-worktrees'
const SHOW_QUIET = 'git-desk:home-show-quiet'

/**
 * The start page's repository list: favorites first, the filter, worktrees folded under
 * their repository, and the quiet ones (nothing to do) folded away.
 */
export function useRepoList() {
  const desk = useDeskContext()
  const compact = useHomeLayout().compact
  const favs = useFavorites()
  const hidden = useHiddenRepos()
  const [filter, setFilter] = useState<Filter>('all')
  const [openTrees, setOpenTrees] = useState<string[]>(() => readList(OPEN_TREES))
  const toggleTree = (id: string) => {
    const next = openTrees.includes(id) ? openTrees.filter((x) => x !== id) : [...openTrees, id]
    setOpenTrees(next)
    localStorage.setItem(OPEN_TREES, JSON.stringify(next))
  }
  const [showQuiet, setShowQuiet] = useState(() => localStorage.getItem(SHOW_QUIET) === 'true')
  const keepQuiet = (v: boolean) => {
    setShowQuiet(v)
    localStorage.setItem(SHOW_QUIET, String(v))
  }
  const deploys = useAllDeployments()
  const repos = favoritesFirst(desk.repos ?? [], favs)
  // favorites keep the order you drag them into (or ⌥↑ / ⌥↓ on one)
  const shownFavs = repos.filter((r) => favs.includes(r.id)).map((r) => r.id)
  const order = useReorder(shownFavs, moveFavorite)
  const movable = (id: string) => shownFavs.length > 1 && shownFavs.includes(id)
  const prsOf = (id: string) =>
    new Set(
      [...(desk.pulls?.reviewRequested ?? []), ...(desk.pulls?.reviewed ?? []), ...(desk.pulls?.mine ?? [])]
        .filter((p) => p.localRepoId === id)
        .map((p) => p.number),
    ).size

  const visible = repos.filter((r) => !hidden.includes(r.id))
  const hiddenRepos = repos.filter((r) => hidden.includes(r.id))
  const forgotten = visible.filter(stale).length
  const toReview = visible.reduce((n, r) => n + r.toReview, 0)
  const show = filter === 'hidden' && !hiddenRepos.length ? 'all' : filter
  const shown =
    show === 'hidden'
      ? hiddenRepos
      : visible.filter((r) =>
          show === 'changed'
            ? r.changed > 0
            : show === 'behind'
              ? r.behind > 0 || !!r.baseBehind
              : show === 'favorites'
                ? favs.includes(r.id)
                : true,
        )

  // eslint-disable-next-line react-hooks/purity -- ages only need to be right to the hour
  const now = Date.now()
  // worktrees fold under their repository, when it is in the list too (not in Changed, Behind, Hidden)
  const shownIds = new Set(shown.map((r) => r.id))
  const folding = show === 'all' || show === 'favorites'
  const treeParent = (r: RepoSummary) => (folding && r.worktreeOf && shownIds.has(r.worktreeOf) ? r.worktreeOf : null)
  const worktreesOf = (id: string) => shown.filter((r) => treeParent(r) === id)
  const tops = shown.filter((r) => !treeParent(r))
  // with nothing to do: no changes, nothing to pull or push, no pull request, not a favorite
  const busyWith = (r: RepoSummary) =>
    r.changed > 0 ||
    r.behind > 0 ||
    r.ahead > 0 ||
    !!r.error ||
    stale(r) ||
    prsOf(r.id) > 0 ||
    favs.includes(r.id) ||
    !!desk.busy[r.id]
  const quiet = (r: RepoSummary) => !busyWith(r) && !worktreesOf(r.id).some(busyWith)
  const lead = show === 'all' && !showQuiet ? tops.filter((r) => !quiet(r)) : tops
  const quietCount = show === 'all' ? tops.filter(quiet).length : 0

  return {
    repos,
    favs,
    hidden,
    deploys,
    order,
    compact,
    now,
    filter,
    setFilter,
    show,
    shown,
    visible,
    hiddenRepos,
    forgotten,
    toReview,
    lead,
    quietCount,
    showQuiet,
    keepQuiet,
    openTrees,
    toggleTree,
    movable,
    prsOf,
    treeParent,
    worktreesOf,
  }
}

export type RepoList = ReturnType<typeof useRepoList>
