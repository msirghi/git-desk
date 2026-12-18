import { useMemo } from 'react'
import { contextLines } from '../../../lib/gaps'
import { Hunk } from '../Hunk'
import type { Annotations } from '../types'
import { STEP, type GapCtx } from '../useGaps'

export function GapView({
  ctx,
  i,
  header,
  path,
  split,
  annotations,
}: {
  ctx: GapCtx
  i: number
  header?: string
  path: string
  split: boolean
  annotations?: Annotations
}) {
  const g = ctx.gaps?.[i]
  const r = ctx.reveal[i] ?? { top: 0, bottom: 0 }
  const len = ctx.length(i)
  const top = useMemo(
    () => (g && ctx.text && r.top ? contextLines(ctx.text, g.start, g.start + r.top - 1, g.delta) : null),
    [g, ctx.text, r.top],
  )
  const bottom = useMemo(() => {
    if (!g || !ctx.text || !r.bottom) return null
    const end = g.end ?? ctx.text.length
    return contextLines(ctx.text, end - r.bottom + 1, end, g.delta)
  }, [g, ctx.text, r.bottom])

  // No whole file to load from: only the hunk header, as git prints it.
  if (!g) return header ? <div className="bg-sunken px-3 text-ink3">{header}</div> : null
  if (len === 0) return header ? <div className="bg-sunken px-3 text-ink3">{header}</div> : null
  const hidden = len === null ? null : len - r.top - r.bottom
  const last = header === undefined
  const btn = 'rounded px-1.5 font-sans text-[11px] text-acc hover:bg-acc-soft disabled:opacity-50'
  return (
    <>
      {top && <Hunk path={path} lines={top} split={split} annotations={annotations} />}
      {hidden !== 0 && (
        <div className="flex items-center gap-1 bg-sunken px-2 text-ink3">
          {i > 0 && (
            <button
              className={btn}
              disabled={ctx.loading}
              onClick={() => void ctx.expand(i, 'down')}
              title="Show more lines below the change above"
            >
              ↓ {STEP}
            </button>
          )}
          {!last && (
            <button
              className={btn}
              disabled={ctx.loading}
              onClick={() => void ctx.expand(i, 'up')}
              title="Show more lines above this change"
            >
              ↑ {STEP}
            </button>
          )}
          <button className={btn} disabled={ctx.loading} onClick={() => void ctx.expand(i, 'all')}>
            {hidden === null ? 'Show the rest of the file' : `All ${hidden} lines`}
          </button>
          <span className="ml-1 truncate">{ctx.error ?? header}</span>
        </div>
      )}
      {bottom && <Hunk path={path} lines={bottom} split={split} annotations={annotations} />}
    </>
  )
}
