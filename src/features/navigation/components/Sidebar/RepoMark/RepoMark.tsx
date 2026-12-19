// A repository's letters in a small tinted square: "reef-api" → "RA", "odysseus" → "OD".
// The tint comes from the name, so a repository keeps its colour wherever it shows.
import { cx } from '../../../../../lib/format'

import { hueOf, initials } from './letters'

interface RepoMarkProps {
  name: string
  /** A worktree under its repository: one letter, the last word of its name. */
  sub?: boolean
  className?: string
}

export function RepoMark({ name, sub, className }: RepoMarkProps) {
  const words = name.split(/[^a-zA-Z0-9]+/).filter(Boolean)
  const text = sub ? (words.at(-1)?.[0] ?? name[0] ?? '').toUpperCase() : initials(name)
  return (
    <span
      aria-hidden
      className={cx('repo-mark', sub && 'repo-mark-sub', className)}
      style={{ '--h': hueOf(name) } as React.CSSProperties}
    >
      {text}
    </span>
  )
}
