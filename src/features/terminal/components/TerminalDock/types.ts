import type { RepoSummary } from '../../../../../shared/types.ts'

export interface TerminalDockProps {
  repo: RepoSummary
  onError: (message: string) => void
}
