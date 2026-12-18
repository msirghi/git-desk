import type { PullLists, PullRequest } from '../../../../../shared/types/index.ts'

import { pullHash } from '../../../../lib/format'
import { notify } from '../../../../lib/notify'
import { useContextMenu } from '../../../../lib/useContextMenu'

/** Every pull request the lists know, once each (one can be both "reviewed" and "to review"). */
const allPulls = (lists: PullLists | null): PullRequest[] =>
  lists ? [...lists.reviewRequested, ...lists.reviewed, ...lists.mine] : []

/** The pull request a right-click landed on: a row marked `data-pull-row` that links to it. */
export function pickPull(target: HTMLElement, lists: PullLists | null): PullRequest | null {
  const row = target.closest<HTMLAnchorElement>('a[data-pull-row]')
  const href = row?.getAttribute('href')
  return (href && allPulls(lists).find((p) => pullHash(p) === href)) || null
}

/** Go to a page of the app: "/pull/…", "/repo/…". */
const go = (hash: string) => {
  location.hash = hash
}

const copy = (text: string, what: string) =>
  void navigator.clipboard.writeText(text).then(
    () => notify(`Copied ${what}`),
    () => notify(`Could not copy ${what}`, 'error'),
  )

export function usePullContextMenu(lists: PullLists | null) {
  const { at, box, close } = useContextMenu((target) => pickPull(target, lists))
  const pull = at?.value ?? null

  // every item closes the menu first, then does its one thing
  const run = (fn: (p: PullRequest) => void) => () => {
    if (!pull) return
    close()
    fn(pull)
  }

  return {
    pull,
    box,
    openInReef: run((p) => go(pullHash(p).slice(1))),
    openOnGitHub: run((p) => window.open(p.url, '_blank', 'noopener,noreferrer')),
    openLocal: run((p) => p.localRepoId && go(`/repo/${p.localRepoId}?tab=branches`)),
    copyLink: run((p) => copy(p.url, 'the link')),
    copyBranch: run((p) => copy(p.headRef, p.headRef)),
    copyRef: run((p) => copy(`${p.repo}#${p.number}`, `${p.repo}#${p.number}`)),
    copyTitle: run((p) => copy(p.title, 'the title')),
  }
}
