import { Loader2 } from 'lucide-react'
import type { Update } from '../../../hooks/useUpdate'

/** The version running, and what the last check found. */
export function UpdateStatus({ update: u }: { update: Update }) {
  const status = u.checking ? (
    <span className="inline-flex items-center gap-1.5">
      <Loader2 size={12} className="animate-spin" /> Checking for updates…
    </span>
  ) : u.error ? (
    <span className="text-del" title={u.error}>
      Can't check for updates
    </span>
  ) : u.info?.updateAvailable ? (
    <span className="text-acc">
      {u.info.latest} is available
      {!u.info.canUpdate && (
        <>
          {' '}
          · run <code className="font-mono">reef update</code>
        </>
      )}
    </span>
  ) : u.info?.latest ? (
    'Up to date'
  ) : null
  return (
    <div className="px-2.5 pt-1 pb-1.5" aria-live="polite">
      <p className="text-[11px] font-semibold tracking-wide text-ink3 uppercase">Reef {u.info?.current ?? ''}</p>
      {status && <p className="mt-0.5 text-[12px] text-ink2">{status}</p>}
    </div>
  )
}
