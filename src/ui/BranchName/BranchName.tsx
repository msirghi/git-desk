import { GitBranch } from 'lucide-react'
import { cx } from '../../lib/format'

export function BranchName({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-1 font-mono text-[12px]', className)}>
      <GitBranch size={13} className="shrink-0" />
      <span className="truncate" title={name}>
        {name}
      </span>
    </span>
  )
}
