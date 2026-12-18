import { useState } from 'react'
import { ArrowDown, ArrowUp, Brush, ChevronDown, RefreshCw } from 'lucide-react'
import type { SyncOp } from '../../../../../../../shared/types.ts'
import { useDeskContext } from '../../../../../../app/DeskContext'
import { CleanupDialog } from '../../../../../../components/Cleanup'
import { useMenu } from '../../../../../../lib/useMenu'
import { Button } from '../../../../../../ui'

/** Fetch, pull or push every repository, or clean them up: one button, a short menu. */
export function SyncAllMenu({ disabled }: { disabled: boolean }) {
  const desk = useDeskContext()
  const { open, setOpen, box } = useMenu()
  const [cleaning, setCleaning] = useState(false)
  const item =
    'flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-sunken disabled:opacity-50'
  const run = (op: SyncOp) => {
    setOpen(false)
    void desk.syncAll(op)
  }
  return (
    <div ref={box} className="relative">
      <Button kind="ghost" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
        <RefreshCw size={14} /> Sync all <ChevronDown size={13} className="text-ink3" />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-line2 bg-surface p-1 shadow-lg"
        >
          <button role="menuitem" autoFocus disabled={disabled} className={item} onClick={() => run('fetch')}>
            <RefreshCw size={14} className="text-ink3" /> Fetch all
          </button>
          <button role="menuitem" disabled={disabled} className={item} onClick={() => run('pull')}>
            <ArrowDown size={14} className="text-ink3" /> Pull all
          </button>
          <button role="menuitem" disabled={disabled} className={item} onClick={() => run('push')}>
            <ArrowUp size={14} className="text-ink3" /> Push all
          </button>
          <div className="my-1 h-px bg-line" />
          <button
            role="menuitem"
            className={item}
            title="Delete merged branches and finished task folders in every repository"
            onClick={() => {
              setOpen(false)
              setCleaning(true)
            }}
          >
            <Brush size={14} className="text-ink3" /> Clean up…
          </button>
        </div>
      )}
      {cleaning && <CleanupDialog onClose={() => setCleaning(false)} />}
    </div>
  )
}
