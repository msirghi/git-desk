import type { CodeHit, CommitHit, PullLists, PullRequest, RepoSummary } from '../../../../../shared/types/index.ts'
import type { JiraIssue } from '../../../../../shared/types/index.ts'

import { type Command } from '../../../../lib/commands'

export type Item =
  | { kind: 'repo'; repo: RepoSummary }
  | { kind: 'pull'; pull: PullRequest }
  | { kind: 'action'; command: Command }
  | { kind: 'commit'; hit: CommitHit }
  | { kind: 'issue'; key: string; issue: JiraIssue | null }
  | { kind: 'code'; hit: CodeHit }

export interface GlobalSearchProps {
  /** Shown in the ⌘U window: focused at once, closes after a choice. */
  popup?: boolean
  onDone?: () => void
  repos: RepoSummary[]
  pulls: PullLists | null
  /** Actions to offer when the query names one (“push git-desk”, “fetch all”). */
  commands?: Command[]
  onOpenRepo: (id: string) => void
  onPick: (hit: CommitHit) => void
}
