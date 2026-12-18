// Find the commit that broke something: start on a broken commit with the last good one,
// then answer Good / Bad on each commit git checks out (or let a script answer).
import { useState } from 'react'
import { Bug, Check, Loader2, Play, SkipForward, X } from 'lucide-react'
import type { Commit, RepoSummary } from '../../../../../shared/types/index.ts'
import { api, useApi } from '../../../../lib/api'
import { short } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'
import { useDeskContext } from '../../../../app/DeskContext'

/** The bar over the tabs while a bisect runs. */
export function BisectBar({ repo }: { repo: RepoSummary }) {
  const desk = useDeskContext()
  const { data: st, setData: setSt } = useApi(
    () => api.bisect(repo.id).catch(() => null),
    [repo.id, desk.repoVersion(repo.id)],
  )
  const [script, setScript] = useState('')
  const [busy, setBusy] = useState(false)
  const bump = () => desk.bumpRepo(repo.id)
  const { data: scripts } = useApi(st?.active ? () => api.scripts(repo.id) : null, [repo.id, !!st?.active])
  if (!st?.active) return null

  const step = async (op: 'good' | 'bad' | 'skip' | 'reset' | 'run') => {
    setBusy(true)
    try {
      const next = await api.bisectStep(repo.id, { op, script: op === 'run' ? script : undefined })
      setSt(op === 'reset' ? null : next)
      if (op === 'reset') notify('Back where you were')
      bump()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      role="region"
      aria-label="Finding the commit that broke it"
      className="mt-4 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-[13px]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Bug size={15} className="shrink-0 text-warn" />
        {st.found ? (
          <span className="min-w-0 flex-1">
            Found it. The first broken commit is <span className="font-mono text-acc">{short(st.found.hash)}</span>{' '}
            {st.found.message} · {st.found.author}
          </span>
        ) : (
          <span className="min-w-0 flex-1" aria-live="polite">
            Is it broken at <span className="font-mono">{short(st.current?.hash ?? '')}</span>{' '}
            <span className="text-ink2">{st.current?.message}</span>?{' '}
            <span className="text-ink3">
              {st.bad ? `About ${st.steps + 1} more ${st.steps ? 'steps' : 'step'}` : 'Mark this one'}
            </span>
          </span>
        )}
        {busy && <Loader2 size={14} className="animate-spin text-ink3" />}
        {!st.found && (
          <>
            <Button className="h-7 px-2.5 text-[12px]" disabled={busy} onClick={() => void step('good')}>
              <Check size={13} /> Works
            </Button>
            <Button className="h-7 px-2.5 text-[12px]" disabled={busy} onClick={() => void step('bad')}>
              <X size={13} /> Broken
            </Button>
            <Button kind="ghost" className="h-7 px-2.5 text-[12px]" disabled={busy} onClick={() => void step('skip')}>
              <SkipForward size={13} /> Can’t tell
            </Button>
          </>
        )}
        <Button kind="ghost" className="h-7 px-2.5 text-[12px]" disabled={busy} onClick={() => void step('reset')}>
          {st.found ? 'Done' : 'Stop'}
        </Button>
      </div>
      {!st.found && !!scripts?.scripts.length && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-7 text-[12px] text-ink2">
          Or let a script decide on every commit (passes = works):
          <select
            aria-label="Script"
            value={script}
            onChange={(e) => setScript(e.target.value)}
            className="h-7 rounded-md border border-line2 bg-surface px-2 text-[12px]"
          >
            <option value="">Pick a script</option>
            {scripts.scripts.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          <Button className="h-7 px-2.5 text-[12px]" disabled={!script || busy} onClick={() => void step('run')}>
            <Play size={13} /> Run to the end
          </Button>
        </div>
      )}
    </div>
  )
}

/** Start: this commit is broken; which one still worked? */
export function StartBisect({ repo, commit, onClose }: { repo: RepoSummary; commit: Commit; onClose: () => void }) {
  const desk = useDeskContext()
  const [good, setGood] = useState('')
  const [busy, setBusy] = useState(false)
  // the newest other tag is the usual guess for "it still worked there"
  useApi(
    () =>
      api.tags(repo.id).then((t) => {
        setGood((g) => g || (t.find((x) => x.hash !== commit.hash)?.name ?? ''))
        return t
      }),
    [repo.id, commit.hash],
  )
  const start = async () => {
    if (!good.trim() || busy) return
    setBusy(true)
    try {
      await api.bisectStep(repo.id, { op: 'start', bad: commit.hash, good: good.trim() })
      desk.bumpRepo(repo.id)
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      label="Find the commit that broke it"
      onClose={onClose}
      className="w-full max-w-md rounded-xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="text-[15px] font-semibold">Find the commit that broke it</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Broken at <span className="font-mono">{short(commit.hash)}</span> {commit.message}. Git checks out commits in
        between; you say if each works. Commit or stash your changes first.
      </p>
      <label className="mt-4 block">
        <span className="text-[13px] font-medium">Last commit that worked (hash, tag or branch)</span>
        <input
          autoFocus
          value={good}
          onChange={(e) => setGood(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void start()}
          placeholder="v1.2.0"
          className="mt-1.5 h-9 w-full rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!good.trim() || busy} onClick={() => void start()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Bug size={14} />} Start
        </Button>
      </div>
    </Dialog>
  )
}
