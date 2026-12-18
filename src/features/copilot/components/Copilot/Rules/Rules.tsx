import { FileText } from 'lucide-react'

import type { RepoSummary } from '../../../../../../shared/types/index.ts'

import { openFile } from '../../../../../lib/editor'
import { errorText, notify } from '../../../../../lib/notify'

interface RulesProps {
  repo: RepoSummary
  rules: string[]
}

export function Rules({ repo, rules }: RulesProps) {
  const open = (path: string) => openFile(repo.id, path, 1).catch((e) => notify(errorText(e), 'error'))
  if (!rules.length)
    return (
      <span
        className="text-[12px] text-ink3"
        title="Copilot reads AGENTS.md, .github/copilot-instructions.md and .github/instructions/*.instructions.md"
        data-tip-info
      >
        No rules file
      </span>
    )
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink3">
      Rules:
      {rules.map((r) => (
        <button
          key={r}
          onClick={() => void open(r)}
          title={`Open ${r} in your editor`}
          data-tip-info
          className="inline-flex items-center gap-1 font-mono text-[11px] text-ink2 hover:text-acc"
        >
          <FileText size={11} /> {r.split('/').pop()}
        </button>
      ))}
    </span>
  )
}
