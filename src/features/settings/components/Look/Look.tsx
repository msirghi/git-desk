// Light, dark, or as the system is.
import { useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { THEMES, setTheme, theme, type Theme } from '../../../../lib/appearance'
import { cx } from '../../../../lib/format'

const LABEL: Record<Theme, string> = { system: 'As the system', light: 'Light', dark: 'Dark' }
const ICON = { system: Monitor, light: Sun, dark: Moon }

export function Look() {
  const [t, setT] = useState(theme)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Theme</h2>
      <div role="group" aria-label="Theme" className="mt-4 flex w-fit rounded-md border border-line2 p-0.5">
        {THEMES.map((id) => {
          const Icon = ICON[id]
          return (
            <button
              key={id}
              aria-pressed={id === t}
              onClick={() => {
                setTheme(id)
                setT(id)
              }}
              className={cx(
                'flex h-7 items-center gap-1.5 rounded px-2.5 text-[12px]',
                id === t ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
              )}
            >
              <Icon size={13} /> {LABEL[id]}
            </button>
          )
        })}
      </div>
    </section>
  )
}
