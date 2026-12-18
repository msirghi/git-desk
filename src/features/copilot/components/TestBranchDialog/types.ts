import type { Job, RepoSummary } from '../../../../../shared/types.ts'

export interface TestBranchDialogProps {
  repo: RepoSummary
  model: string
  onStarted: (job: Job) => void
  onClose: () => void
}
