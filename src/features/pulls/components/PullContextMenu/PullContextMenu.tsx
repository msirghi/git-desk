// Right-click a pull request's row (the Pull requests page, the start page) for what you do with
// one besides opening it: GitHub, its link, its branch, its number. ↑ ↓, Enter and Esc work too.
import { Copy, ExternalLink, FolderGit2, GitBranch, GitPullRequest, Hash, Link } from 'lucide-react'

import type { PullLists } from '../../../../../shared/types.ts'

import { MENU_ITEM, MenuLine } from '../../../../components/MenuButton'
import { cx } from '../../../../lib/format'

import { usePullContextMenu } from './usePullContextMenu'

interface PullContextMenuProps {
  pulls: PullLists | null
}

const ITEM = cx(MENU_ITEM, 'focus:bg-sunken focus:outline-none')

export function PullContextMenu({ pulls }: PullContextMenuProps) {
  const m = usePullContextMenu(pulls)
  const p = m.pull
  if (!p) return null
  return (
    <div
      ref={m.box}
      role="menu"
      aria-label={`${p.repo}#${p.number}`}
      className="fixed top-0 left-0 z-[60] w-60 rounded-lg border border-line bg-surface p-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2.5 pt-1 pb-1.5 font-mono text-[11px] text-ink3" data-no-translate>
        {p.repo}#{p.number}
      </p>
      <button role="menuitem" onClick={m.openInReef} className={ITEM}>
        <GitPullRequest size={14} /> Open in Reef
      </button>
      <button role="menuitem" onClick={m.openOnGitHub} className={ITEM}>
        <ExternalLink size={14} /> Open on GitHub
      </button>
      {p.localRepoId && (
        <button role="menuitem" onClick={m.openLocal} className={ITEM}>
          <FolderGit2 size={14} /> Open the local repository
        </button>
      )}
      <MenuLine />
      <button role="menuitem" onClick={m.copyLink} className={ITEM}>
        <Link size={14} /> Copy link
      </button>
      <button role="menuitem" onClick={m.copyBranch} className={ITEM}>
        <GitBranch size={14} />
        <span className="flex-1 whitespace-nowrap">Copy branch name</span>
        <span className="max-w-24 truncate font-mono text-[11px] text-ink3" data-no-translate>
          {p.headRef}
        </span>
      </button>
      <button role="menuitem" onClick={m.copyRef} className={ITEM}>
        <Hash size={14} /> Copy #{p.number}
      </button>
      <button role="menuitem" onClick={m.copyTitle} className={ITEM}>
        <Copy size={14} /> Copy title
      </button>
    </div>
  )
}
