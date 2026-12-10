// Fetch every repository in the background, so "behind" is current without pressing Fetch.
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { cx } from '../../lib/format'
import { errorText, notify } from '../../lib/notify'

const OPTIONS = [0, 5, 15, 30, 60]

export function BackgroundFetch() {
  const [every, setEvery] = useState<number | null>(null)
  useEffect(() => {
    api.config().then(
      (c) => setEvery(c.fetchEvery ?? 0),
      () => setEvery(0),
    )
  }, [])
  const pick = (n: number) =>
    api.setFetchEvery(n).then(
      (c) => setEvery(c.fetchEvery),
      (e) => notify(errorText(e), 'error'),
    )
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Background fetch</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Fetch every repository on a schedule while Git Desk runs. It only downloads: your branches and files don’t
        change.
      </p>
      <div
        role="group"
        aria-label="Fetch every"
        className="mt-4 flex w-fit flex-wrap rounded-md border border-line2 p-0.5"
      >
        {OPTIONS.map((n) => (
          <button
            key={n}
            aria-pressed={n === every}
            disabled={every === null}
            onClick={() => void pick(n)}
            className={cx(
              'h-7 rounded px-2.5 text-[12px] tabular-nums',
              n === every ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
            )}
          >
            {n ? `Every ${n} min` : 'Off'}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Snapshots of changed files on a schedule (Changes → Snapshots). */
export function AutoSnapshots() {
  const [every, setEvery] = useState<number | null>(null)
  useEffect(() => {
    api.config().then(
      (c) => setEvery(c.snapshotEvery ?? 0),
      () => setEvery(0),
    )
  }, [])
  const pick = (n: number) =>
    api.setSnapshotEvery(n).then(
      (c) => setEvery(c.snapshotEvery),
      (e) => notify(errorText(e), 'error'),
    )
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Snapshots</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Keep a copy of your uncommitted files on a schedule, while an agent works. Any file can go back to how it was
        (Changes → Snapshots). Only taken when something changed.
      </p>
      <div
        role="group"
        aria-label="Snapshot every"
        className="mt-4 flex w-fit flex-wrap rounded-md border border-line2 p-0.5"
      >
        {[0, 2, 5, 10, 30].map((n) => (
          <button
            key={n}
            aria-pressed={n === every}
            disabled={every === null}
            onClick={() => void pick(n)}
            className={cx(
              'h-7 rounded px-2.5 text-[12px] tabular-nums',
              n === every ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
            )}
          >
            {n ? `Every ${n} min` : 'Off'}
          </button>
        ))}
      </div>
    </section>
  )
}
