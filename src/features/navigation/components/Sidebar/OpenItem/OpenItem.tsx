import { FolderGit2, GitPullRequest, X } from 'lucide-react'

import type { PullRequest } from '../../../../../../shared/types/index.ts'

import { useDeskContext } from '../../../../../app/DeskContext'
import { cx } from '../../../../../lib/format'
import { keys } from '../../../../../lib/keyLabel'
import { closeTab, currentTab, tabLabel, type Tab } from '../../../../../lib/tabs'

import type { Desk } from '../../../../../lib/types'
import { item, here } from '../styles'

/** A repository tab says which part of it is open, when that is not the first one. */
function partOf(hash: string): string | null {
  const t = new URLSearchParams(hash.split('?')[1] ?? '').get('tab')
  return t ? t[0].toUpperCase() + t.slice(1) : null
}

function pullOf(t: Tab, desk: Desk): PullRequest | undefined {
  const [host, owner, name, n] = t.key.slice(5).split('/')
  const p = desk.pulls
  if (!p) return undefined
  return [...p.mine, ...p.reviewRequested, ...p.reviewed].find(
    (x) => x.host === host && x.repo === `${owner}/${name}` && x.number === Number(n),
  )
}

interface OpenItemProps {
  t: Tab
  i: number
}

export function OpenItem({ t, i }: OpenItemProps) {
  const desk = useDeskContext()
  const active = t.key === currentTab()
  const repo = t.key.startsWith('repo:')
  const name = tabLabel(t, desk.repos)
  const detail = repo ? partOf(t.hash) : pullOf(t, desk)?.title
  const Icon = repo ? FolderGit2 : GitPullRequest
  return (
    <li
      className={cx('group relative', item, 'pr-1', active && here)}
      onAuxClick={(e) => {
        if (e.button === 1) closeTab(t.key)
      }}
    >
      <a
        href={t.hash}
        aria-current={active ? 'page' : undefined}
        title={`${name}${detail ? ` · ${detail}` : ''}${i < 9 ? ` (⇧${i + 1})` : ''}`}
        className="flex min-w-0 flex-1 items-center gap-2 after:absolute after:inset-0 after:rounded-md"
      >
        <Icon size={14} className="shrink-0 text-ink3" />
        <span className="truncate" data-no-translate>
          {name}
          {detail && <span className="text-ink3"> · {detail}</span>}
        </span>
      </a>
      {i < 9 && (
        <span
          aria-hidden
          className={cx('shrink-0 font-mono text-[10px] text-ink3 group-hover:hidden', active && 'hidden')}
        >
          {keys(`⇧${i + 1}`)}
        </span>
      )}
      <button
        onClick={() => closeTab(t.key)}
        title="Close (⇧W)"
        aria-label={`Close ${name}`}
        className={cx(
          'relative z-10 shrink-0 rounded p-0.5 text-ink3 hover:bg-line hover:text-ink',
          !active && 'hidden group-hover:block focus-visible:block',
        )}
      >
        <X size={12} />
      </button>
    </li>
  )
}
