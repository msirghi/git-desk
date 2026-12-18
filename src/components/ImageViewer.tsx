// A screenshot at full size over the page: × or Esc closes it (only it, not the dialog
// under it), a click beside the picture too; ← → go through the others.
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import { Dialog } from '../ui/Dialog'

export interface Shot {
  src: string
  name: string
}

export function ImageViewer({ shots, start, onClose }: { shots: Shot[]; start: number; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const shot = shots[at]
  const many = shots.length > 1
  const go = (d: -1 | 1) => setAt((i) => (i + d + shots.length) % shots.length)

  useEffect(() => {
    if (!many) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      e.stopPropagation()
      setAt((i) => (i + (e.key === 'ArrowLeft' ? -1 : 1) + shots.length) % shots.length)
    }
    // before the page's own keys (tabs switch on ← →)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [many, shots.length])

  if (!shot) return null
  const btn =
    'grid size-9 shrink-0 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none'
  return (
    <Dialog label={`Screenshot: ${shot.name}`} onClose={onClose} className="flex max-h-[94vh] max-w-[96vw] flex-col">
      <div className="mb-2 flex items-center gap-2 text-[13px] text-white">
        <span className="min-w-0 flex-1 truncate font-mono" data-no-translate>
          {shot.name}
        </span>
        {many && (
          <span className="shrink-0 tabular-nums opacity-80">
            {at + 1} / {shots.length}
          </span>
        )}
        <a href={shot.src} target="_blank" rel="noreferrer" title="Open the original in a new tab" className={btn}>
          <ExternalLink size={16} />
        </a>
        <button autoFocus onClick={onClose} title="Close (Esc)" aria-label="Close" className={btn}>
          <X size={18} />
        </button>
      </div>
      <div className="relative flex min-h-0 items-center justify-center">
        <img
          src={shot.src}
          alt={shot.name}
          onClick={onClose}
          className="max-h-[calc(94vh-3rem)] max-w-full cursor-zoom-out rounded-lg bg-surface object-contain shadow-2xl"
        />
        {many && (
          <>
            <button
              onClick={() => go(-1)}
              title="Previous (←)"
              aria-label="Previous"
              className={`${btn} absolute left-2`}
            >
              <ChevronLeft size={20} />
            </button>
            <button onClick={() => go(1)} title="Next (→)" aria-label="Next" className={`${btn} absolute right-2`}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
