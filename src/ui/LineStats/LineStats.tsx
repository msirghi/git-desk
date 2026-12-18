import type { FileChange } from '../../../shared/types/index.ts'

export function LineStats({ file }: { file: FileChange }) {
  return (
    <span className="shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums">
      <span className="text-add">+{file.additions}</span> <span className="text-del">−{file.deletions}</span>
    </span>
  )
}
