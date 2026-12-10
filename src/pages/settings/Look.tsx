// Light, dark, or as the system is.
import { api } from '../../lib/api'
import { applyLanguage, lang } from '../../lib/i18n'
import { useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { THEMES, setTheme, theme, type Theme } from '../../lib/appearance'
import { cx } from '../../lib/format'

const LABEL: Record<Theme, string> = { system: 'As the system', light: 'Light', dark: 'Dark' }
const ICON = { system: Monitor, light: Sun, dark: Moon }

export function Look() {
  const [t, setT] = useState(theme)
  const [language, setLanguage] = useState(lang)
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
      <h2 className="mt-8 text-[15px] font-semibold">Language</h2>
      <div role="group" aria-label="Language" className="mt-4 flex w-fit rounded-md border border-line2 p-0.5">
        {(['en', 'ru'] as const).map((l) => (
          <button
            key={l}
            aria-pressed={l === language}
            onClick={() => {
              applyLanguage(l)
              void api.setLanguage(l).catch(() => {})
              // English back: the page has Russian text in it, so start over
              if (l === 'en' && language === 'ru') location.reload()
              setLanguage(l)
            }}
            className={cx(
              'flex h-7 items-center rounded px-2.5 text-[12px]',
              l === language ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
            )}
            data-no-translate
          >
            {l === 'en' ? 'English' : 'Русский'}
          </button>
        ))}
      </div>
    </section>
  )
}
