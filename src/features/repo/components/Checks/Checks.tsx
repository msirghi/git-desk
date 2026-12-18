// The Checks button next to Commit: runs the scripts you pick (lint, test, typecheck…)
// before you commit, and shows which failed and why.
import { useEffect, useState } from 'react'
import { CheckCircle2, ChevronRight, Loader2, Play, ShieldCheck, XCircle } from 'lucide-react'
import type { ProjectScripts, RepoSummary } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { checksFailed, chosen, runRepoChecks, useChecks, type ChecksState } from '../../../../lib/checks'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { ago } from '../../../../lib/time'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'

export function ChecksButton({ repo }: { repo: RepoSummary }) {
  const [open, setOpen] = useState(false)
  const s = useChecks(repo.id)
  const failed = checksFailed(s)
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Checks: run lint, tests or type checks before you commit, and see what failed"
        aria-label="Checks"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
      >
        {s?.running ? (
          <Loader2 size={15} className="animate-spin" />
        ) : s && failed.length ? (
          <XCircle size={15} className="text-del" />
        ) : s ? (
          <CheckCircle2 size={15} className="text-add" />
        ) : (
          <ShieldCheck size={15} />
        )}
      </button>
      {open && <ChecksDialog repo={repo} state={s} onClose={() => setOpen(false)} />}
    </>
  )
}

function ChecksDialog({ repo, state, onClose }: { repo: RepoSummary; state: ChecksState | null; onClose: () => void }) {
  const [info, setInfo] = useState<ProjectScripts | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    chosen(repo.id).then(
      (c) => {
        setInfo(c.info)
        setPicked(c.picked)
      },
      (e) => notify(errorText(e), 'error'),
    )
  }, [repo.id])

  const toggle = (name: string) => {
    const next = picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name]
    setPicked(next)
    api.setRepoSettings(repo.id, { checks: next }).catch((e) => notify(errorText(e), 'error'))
  }
  const run = () => {
    setShown(null)
    void runRepoChecks(repo.id)
  }

  return (
    <Dialog
      label="Checks"
      onClose={onClose}
      className="flex max-h-[85vh] w-[min(40rem,94vw)] flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="text-[16px] font-semibold">Checks before you commit</h2>
      <p className="mt-1 text-[13px] text-ink2">
        The project’s own scripts, all at once, on the files as they are now.{' '}
        {`Ticked ones are remembered for ${repo.name}.`}
      </p>
      {!info ? (
        <div className="mt-4 flex items-center gap-2 text-ink2">
          <Loader2 size={15} className="animate-spin" /> Reading package.json…
        </div>
      ) : !info.scripts.length ? (
        <p className="mt-4 text-[13px]">This repository has no scripts in package.json to run.</p>
      ) : (
        <ul className="thin-scroll mt-4 min-h-0 flex-1 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {info.scripts.map((sc) => {
            const r = state?.runs.find((x) => x.script === sc.name)
            const bad = r && (r.status === 'failed' || r.status === 'stopped')
            return (
              <li key={sc.name} className="px-3 py-2">
                <div className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="accent-acc"
                    checked={picked.includes(sc.name)}
                    onChange={() => toggle(sc.name)}
                    aria-label={`Run ${sc.name}`}
                  />
                  <span className="font-mono">{sc.name}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink3">{sc.command}</span>
                  {r &&
                    (r.status === 'running' ? (
                      <Loader2 size={14} className="animate-spin text-ink3" />
                    ) : bad ? (
                      <XCircle size={14} className="text-del" />
                    ) : (
                      <CheckCircle2 size={14} className="text-add" />
                    ))}
                  {r?.out && (
                    <button
                      onClick={() => setShown(shown === sc.name ? null : sc.name)}
                      title="Show the output"
                      className="rounded p-0.5 text-ink3 hover:bg-sunken hover:text-ink"
                    >
                      <ChevronRight
                        size={14}
                        className={cx('transition-transform', shown === sc.name && 'rotate-90')}
                      />
                    </button>
                  )}
                </div>
                {shown === sc.name && r && (
                  <pre className="thin-scroll mt-2 max-h-72 overflow-auto rounded-md bg-sunken p-2 text-[11px] leading-snug whitespace-pre-wrap">
                    {r.out.slice(-8000)}
                  </pre>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-[12px] text-ink3">{state && !state.running && `Last run ${ago(state.at)}`}</span>
        <div className="flex gap-2">
          <Button kind="ghost" onClick={onClose}>
            Close
          </Button>
          <Button kind="primary" disabled={!picked.length || state?.running} onClick={run}>
            {state?.running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}{' '}
            {`Run ${picked.length || ''} ${picked.length === 1 ? 'check' : 'checks'}`.replace('  ', ' ')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

/** One line for the commit dialog: how the last checks went, and a way to run them. */
export function ChecksLine({ repoId }: { repoId: string }) {
  const s = useChecks(repoId)
  const failed = checksFailed(s)
  return (
    <div className="flex items-center gap-2 text-[12px] text-ink2">
      {s?.running ? (
        <>
          <Loader2 size={13} className="animate-spin" />{' '}
          {`Checks running: ${s.runs
            .filter((r) => r.status === 'running')
            .map((r) => r.script)
            .join(', ')}`}
        </>
      ) : s ? (
        failed.length ? (
          <>
            <XCircle size={13} className="text-del" />
            <span className="text-del">{`Failed: ${failed.map((r) => r.script).join(', ')}`}</span>
            <span>{`· ${ago(s.at)}`}</span>
          </>
        ) : (
          <>
            <CheckCircle2 size={13} className="text-add" /> {`Checks passed ${ago(s.at)}`}
          </>
        )
      ) : (
        <>
          <ShieldCheck size={13} className="text-ink3" /> Checks not run
        </>
      )}
      {!s?.running && (
        <button type="button" onClick={() => void runRepoChecks(repoId)} className="text-acc hover:underline">
          {s ? 'Run again' : 'Run them'}
        </button>
      )}
    </div>
  )
}
