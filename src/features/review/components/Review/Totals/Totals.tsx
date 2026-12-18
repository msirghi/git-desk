interface TotalsProps {
  files: number
  added: number
  removed: number
}

export function Totals({ files, added, removed }: TotalsProps) {
  return (
    <div className="mb-2 flex items-baseline gap-2 text-[13px] whitespace-nowrap text-ink2">
      <span>
        {files} changed {files === 1 ? 'file' : 'files'}
      </span>
      <span className="font-mono text-[12px] tabular-nums">
        <span className="text-add">+{added}</span> <span className="text-del">−{removed}</span>
      </span>
    </div>
  )
}
