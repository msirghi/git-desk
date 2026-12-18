import type { ReactNode } from 'react'

export function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="grid h-full place-items-center p-10 text-center">
      <div>
        <div className="mx-auto grid size-10 place-items-center rounded-full bg-sunken text-ink3">{icon}</div>
        <div className="mt-3 font-medium">{title}</div>
        <div className="mt-1 text-[13px] text-ink2">{text}</div>
      </div>
    </div>
  )
}
