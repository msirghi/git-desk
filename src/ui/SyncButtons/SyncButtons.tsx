import { ArrowDown, ArrowUp, Loader2, RefreshCw } from 'lucide-react'
import type { RepoSummary, SyncOp } from '../../../shared/types/index.ts'
import { Button } from '../Button'
import { Count } from '../Count'

/** Fetch / Pull / Push with the numbers that matter right on the button. */
export function SyncButtons({
  repo,
  busy,
  onSync,
  compact = false,
}: {
  repo: RepoSummary
  busy: SyncOp | undefined
  onSync: (op: SyncOp) => void
  compact?: boolean
}) {
  const spin = (op: SyncOp) => busy === op
  const icon = (op: SyncOp, Icon: typeof ArrowDown) =>
    spin(op) ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />
  return (
    <div className="flex items-center gap-1.5">
      <Button
        kind="ghost"
        disabled={!!busy}
        onClick={() => onSync('fetch')}
        title="Fetch: check the remote for new commits, without changing your files"
      >
        {icon('fetch', RefreshCw)}
        {!compact && 'Fetch'}
      </Button>
      <Button
        kind={repo.behind ? 'secondary' : 'ghost'}
        disabled={!!busy}
        onClick={() => onSync('pull')}
        title="Pull: bring the new commits from the remote into your branch"
      >
        {icon('pull', ArrowDown)}
        {!compact && 'Pull'}
        {repo.behind > 0 && <Count tone="warn">{repo.behind}</Count>}
      </Button>
      <Button
        kind={repo.ahead ? 'secondary' : 'ghost'}
        disabled={!!busy}
        onClick={() => onSync('push')}
        title="Push: send your commits to the remote"
      >
        {icon('push', ArrowUp)}
        {!compact && 'Push'}
        {repo.ahead > 0 && <Count tone="acc">{repo.ahead}</Count>}
      </Button>
    </div>
  )
}
