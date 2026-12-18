import type { Job, RepoSummary } from '../../../../../shared/types/index.ts'

export interface TestBranchDialogProps {
  repo: RepoSummary
  model: string
  onStarted: (job: Job) => void
  onClose: () => void
}
