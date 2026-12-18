import { type ReactNode } from 'react'

interface KbdProps {
  children: ReactNode
}

export function Kbd({ children }: KbdProps) {
  return <kbd className="rounded border border-line2 px-1 font-mono text-[10px] leading-4 text-ink3">{children}</kbd>
}
