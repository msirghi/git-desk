import { ArrowLeft } from 'lucide-react'

interface BackProps {
  onBack: () => void
  label: string
}

export function Back({ onBack, label }: BackProps) {
  return (
    <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
      <ArrowLeft size={14} /> {label}
    </button>
  )
}
