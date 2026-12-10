// PROTOTYPE — three layouts for Git Desk, switchable with ?variant=A|B|C|D, the bottom bar or ← →.
// Question: which layout makes repos, history and agent changes most obvious?
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useGitStore } from './useGitStore'
import { Toasts } from './ui'
import { VariantA, nameA } from './VariantA'
import { VariantB, nameB } from './VariantB'
import { VariantC, nameC } from './VariantC'
import { VariantD, nameD } from './VariantD'

const VARIANTS = [
  { key: 'A', name: nameA, View: VariantA },
  { key: 'B', name: nameB, View: VariantB },
  { key: 'C', name: nameC, View: VariantC },
  { key: 'D', name: nameD, View: VariantD },
]

function readVariant(): number {
  const key = new URLSearchParams(location.search).get('variant')
  return Math.max(0, VARIANTS.findIndex((v) => v.key === key))
}

export function PrototypeApp() {
  const store = useGitStore()
  const [index, setIndex] = useState(readVariant)
  const { View } = VARIANTS[index]

  const go = (step: number) => {
    setIndex((i) => {
      const next = (i + step + VARIANTS.length) % VARIANTS.length
      history.replaceState(null, '', `?variant=${VARIANTS[next].key}`)
      return next
    })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <View store={store} />
      <Toasts toasts={store.toasts} />
      {import.meta.env.DEV && (
        <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black px-1.5 py-1.5 text-[13px] text-white shadow-2xl ring-1 ring-white/20">
          <button onClick={() => go(-1)} className="grid size-7 place-items-center rounded-full hover:bg-white/15">
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-40 px-2 text-center">
            <b>{VARIANTS[index].key}</b> · {VARIANTS[index].name}
          </span>
          <button onClick={() => go(1)} className="grid size-7 place-items-center rounded-full hover:bg-white/15">
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </>
  )
}
