import { FlaskConical } from 'lucide-react'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { Button } from '../../../../ui'

interface TestBranchCardProps {
  repo: RepoSummary
  onOpen: () => void
}

export function TestBranchCard({ repo, onOpen }: TestBranchCardProps) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center gap-2 text-[13px] font-medium">
        <FlaskConical size={14} className="text-acc" /> Test this branch
      </div>
      <p className="mt-1 text-[12px] text-ink2">
        Copilot reads what <span className="font-mono">{repo.branch}</span> changed and its ticket, tries it in a
        browser, and reports what works and what does not, with screenshots. It changes no files.
      </p>
      <Button className="mt-2" onClick={onOpen}>
        <FlaskConical size={14} /> Test this branch…
      </Button>
    </div>
  )
}
