import { useState, type ReactNode } from 'react'

/** A destructive button that asks inline first: "Discard changes? Discard · Cancel". */
export function Confirm({
  question,
  confirm,
  onConfirm,
  children,
  label,
}: {
  question: string
  confirm: string
  onConfirm: () => void
  children: ReactNode
  /** Name for screen readers when the button shows only an icon. */
  label?: string
}) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button
        data-confirm
        aria-label={label}
        title={label ?? question.replace(/\?$/, '')}
        onClick={() => setAsking(true)}
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink3 hover:bg-sunken hover:text-del"
      >
        {children}
      </button>
    )
  return (
    <span
      role="group"
      aria-label={question}
      className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          setAsking(false)
        }
      }}
    >
      <span className="text-ink2">{question}</span>
      <button
        autoFocus
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
        className="h-7 rounded-md bg-del-soft px-2 font-medium text-del hover:opacity-80"
      >
        {confirm}
      </button>
      <button onClick={() => setAsking(false)} className="h-7 rounded-md px-2 text-ink2 hover:bg-sunken">
        Cancel
      </button>
    </span>
  )
}
