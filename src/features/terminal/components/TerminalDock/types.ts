import type { RepoSummary } from '../../../../../shared/types/index.ts'

export interface TerminalDockProps {
  repo: RepoSummary
  onError: (message: string) => void
}
