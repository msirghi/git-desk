import { type ReactNode } from 'react'
import { Search, X } from 'lucide-react'

export function Field({
  input,
  value,
  onChange,
  placeholder,
  onEnter,
  children,
}: {
  input?: React.RefObject<HTMLInputElement | null>
  value: string
  onChange: (v: string) => void
  placeholder: string
  onEnter?: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex h-8 items-center gap-1.5 rounded-md border border-line2 bg-surface px-2 focus-within:border-acc">
      <Search size={13} className="shrink-0 text-ink3" />
      <input
        ref={input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter?.()
          if (e.key === 'Escape') onChange('')
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-ink3"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear" className="text-ink3 hover:text-ink">
          <X size={13} />
        </button>
      )}
      {children}
    </div>
  )
}
