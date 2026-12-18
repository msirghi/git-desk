// What a change can break: for the changed files (or one file), the files that import them
// and the tests to run, with a button that runs just those tests.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, FlaskConical, Loader2, Network, Play } from 'lucide-react'
import type { Impact } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { openFile } from '../../lib/editor'
import { cx } from '../../lib/format'
import { errorText, notify } from '../../lib/notify'
import { Button } from '../../ui'
import { Dialog } from '../Dialog'
import { MENU_ITEM } from '../MenuButton'

function useImpact(repoId: string, paths: string[] | null) {
  const [impact, setImpact] = useState<Impact | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const key = paths?.join('\n') ?? ''
  useEffect(() => {
    let live = true
    const list = key ? key.split('\n') : null
    const load = list
      ? Promise.resolve(list)
      : api.changes(repoId).then((c) => c.filter((f) => f.status !== 'deleted').map((f) => f.path))
    load
      .then((p) => api.impact(repoId, p))
      .then(
        (r) => {
          if (!live) return
          setImpact(r)
          setPicked(new Set(r.tests))
        },
        (e) => live && setError(errorText(e)),
      )
    return () => {
      live = false
    }
  }, [repoId, key])
  const toggle = (t: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(t)) n.delete(t)
      else n.add(t)
      return n
    })
  return { impact, error, picked, toggle, setPicked }
}

/** `item`: drawn as a row of a menu, with its name. */
export function ImpactButton({ repoId, path, item }: { repoId: string; path?: string; item?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title={
          path
            ? 'What uses this file, and the tests to run for it'
            : 'What these changes can break: the files that use them, and the tests to run'
        }
        aria-label={item ? undefined : 'What these changes affect'}
        role={item ? 'menuitem' : undefined}
        className={
          item
            ? MENU_ITEM
            : path
              ? 'flex h-7 w-7 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'
              : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink'
        }
      >
        <Network size={15} />
        {item && 'What these changes affect'}
      </button>
      {open &&
        createPortal(
          <ImpactDialog repoId={repoId} paths={path ? [path] : null} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  )
}

function ImpactDialog({ repoId, paths, onClose }: { repoId: string; paths: string[] | null; onClose: () => void }) {
  const { impact, error, picked, toggle, setPicked } = useImpact(repoId, paths)
  const [running, setRunning] = useState(false)
  const run = async () => {
    setRunning(true)
    try {
      const jobs = await api.runTests(repoId, [...picked])
      notify(jobs.length > 1 ? `Started ${jobs.length} test runs: see Scripts` : 'Tests started: see Scripts')
      location.hash = `#/repo/${repoId}?tab=scripts`
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setRunning(false)
    }
  }
  return (
    <Dialog
      label="What it affects"
      onClose={onClose}
      className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-line bg-surface shadow-xl"
    >
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[17px] font-semibold">What it affects</h2>
        <p className="mt-0.5 text-[13px] text-ink3">
          Files that import {paths ? 'this file' : 'the changed files'}, and the tests to run. Found from the imports
          (JavaScript and TypeScript, with tsconfig paths).
        </p>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {error && <p className="text-del">{error}</p>}
        {!impact && !error && (
          <div className="flex items-center gap-2 text-ink2">
            <Loader2 size={16} className="animate-spin" /> Looking for imports…
          </div>
        )}
        {impact && <Body impact={impact} repoId={repoId} picked={picked} toggle={toggle} setPicked={setPicked} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] whitespace-pre-line text-ink3">
          {impact?.command ?? (impact ? 'No package.json with a "test" script holds these tests' : '')}
        </span>
        <Button onClick={onClose}>Close</Button>
        <Button kind="primary" disabled={!picked.size || running || !impact?.command} onClick={() => void run()}>
          {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Run {picked.size}{' '}
          {picked.size === 1 ? 'test file' : 'test files'}
        </Button>
      </div>
    </Dialog>
  )
}

function Body({
  impact,
  repoId,
  picked,
  toggle,
  setPicked,
}: {
  impact: Impact
  repoId: string
  picked: Set<string>
  toggle: (t: string) => void
  setPicked: (s: Set<string>) => void
}) {
  const open = (path: string, line: number) => openFile(repoId, path, line).catch((e) => notify(errorText(e), 'error'))
  if (!impact.files.length)
    return (
      <p className="text-[13px] text-ink2">
        Nothing to look into: only JavaScript and TypeScript files are followed
        {impact.skipped.length ? ` (${impact.skipped.length} other files changed)` : ''}.
      </p>
    )
  const testRow = (t: string) => (
    <li key={t}>
      <label className="flex items-center gap-2 py-0.5 font-mono text-[12px]">
        <input type="checkbox" checked={picked.has(t)} onChange={() => toggle(t)} />
        <span className="truncate">{t}</span>
      </label>
    </li>
  )
  return (
    <div className="space-y-5">
      <section>
        <h3 className="flex items-center gap-1.5 text-[13px] font-medium">
          <FlaskConical size={14} /> Tests to run
        </h3>
        {impact.tests.length ? (
          <ul className="mt-1">{impact.tests.map(testRow)}</ul>
        ) : (
          <p className="mt-1 text-[12px] text-ink3">No test imports these files or is named after them.</p>
        )}
        {impact.indirect.length > 0 && (
          <details className="mt-2">
            <summary className="cursor-pointer text-[12px] text-ink2">
              {impact.indirect.length} more, one step further (they test a file that uses a changed one)
            </summary>
            <button
              className="mt-1 text-[12px] text-acc hover:underline"
              onClick={() => setPicked(new Set([...picked, ...impact.indirect]))}
            >
              Pick them all
            </button>
            <ul className="mt-1">{impact.indirect.map(testRow)}</ul>
          </details>
        )}
      </section>
      <section>
        <h3 className="text-[13px] font-medium">Used by</h3>
        <ul className="mt-1 divide-y divide-line border-y border-line">
          {impact.files.map((f) => (
            <li key={f.path}>
              <details open={impact.files.length === 1}>
                <summary className="flex cursor-pointer items-center gap-2 py-2 text-[13px]">
                  <ChevronRight size={13} className="shrink-0 text-ink3" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{f.path}</span>
                  <span className={cx('shrink-0 text-[12px]', f.importers.length ? 'text-ink2' : 'text-ink3')}>
                    {f.importers.length ? `${f.importers.length} files` : 'nothing imports it'}
                  </span>
                </summary>
                <ul className="pb-2 pl-6">
                  {f.importers.map((i) => (
                    <li key={i.path}>
                      <button
                        onClick={() => void open(i.path, i.line)}
                        title={
                          i.sure ? 'Open at the import' : 'Imported by a name that ends like this file: probably it'
                        }
                        className="flex w-full items-center gap-2 py-0.5 text-left font-mono text-[12px] text-ink2 hover:text-acc"
                      >
                        <span className="truncate">{i.path}</span>
                        <span className="shrink-0 text-ink3">:{i.line}</span>
                        {!i.sure && <span className="shrink-0 font-sans text-ink3">by name</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
        {impact.skipped.length > 0 && (
          <p className="mt-2 text-[12px] text-ink3">
            Not followed (not JavaScript or TypeScript): {impact.skipped.length} files.
          </p>
        )}
      </section>
    </div>
  )
}
