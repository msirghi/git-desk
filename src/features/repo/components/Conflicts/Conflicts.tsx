// A merge or rebase stopped on conflicts: each conflict side by side with a choice
// (ours, theirs or both), then Continue or Abort.
import { useMemo, useState } from 'react'
import { AlertTriangle, Check, ExternalLink } from 'lucide-react'
import type { ConflictState, RepoSummary } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { parseConflicts, resolved, type Choice } from '../../../../lib/conflicts'
import { editorName, openFile } from '../../../../lib/editor'
import { cx } from '../../../../lib/format'
import { errorText, notify } from '../../../../lib/notify'
import { Button, Confirm } from '../../../../ui'

const OP: Record<NonNullable<ConflictState['op']>, string> = {
  merge: 'Merge',
  rebase: 'Rebase',
  'cherry-pick': 'Cherry-pick',
  revert: 'Revert',
}

export function Conflicts({
  repo,
  state,
  onChange,
}: {
  repo: RepoSummary
  state: ConflictState
  onChange: () => void
}) {
  const run = (p: Promise<unknown>, done: string) =>
    p.then(() => (notify(done), onChange())).catch((e) => (notify(errorText(e), 'error'), onChange()))
  const name = state.op ? OP[state.op] : 'Merge'
  return (
    <section className="mb-8 rounded-xl border border-warn/50 bg-warn-soft/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <AlertTriangle size={16} className="text-warn" />
        <h2 className="flex-1 text-[14px] font-semibold">
          {name} in progress
          {state.files.length > 0
            ? ` · ${state.files.length} ${state.files.length === 1 ? 'file has' : 'files have'} conflicts`
            : ' · no conflicts left'}
        </h2>
        {state.op && (
          <Confirm
            question={`Abort the ${name.toLowerCase()}? Everything goes back to how it was before.`}
            confirm="Abort"
            onConfirm={() => void run(api.mergeOp(repo.id, 'abort'), `${name} aborted`)}
          >
            Abort
          </Confirm>
        )}
        {state.op && (
          <Button
            kind="primary"
            className="h-7 px-2.5 text-[12px]"
            disabled={state.files.length > 0}
            onClick={() => void run(api.mergeOp(repo.id, 'continue'), `${name} continued`)}
          >
            Continue {name.toLowerCase()}
          </Button>
        )}
      </div>
      <div className="mt-4 space-y-4">
        {state.files.map((f) => (
          <ConflictFile key={f.path} repo={repo} path={f.path} text={f.text} onDone={onChange} />
        ))}
      </div>
    </section>
  )
}

function ConflictFile({
  repo,
  path,
  text,
  onDone,
}: {
  repo: RepoSummary
  path: string
  text: string | null
  onDone: () => void
}) {
  const segments = useMemo(() => (text === null ? [] : parseConflicts(text)), [text])
  const count = segments.filter((s) => s.kind === 'conflict').length
  // n-th conflict for each segment
  const order = useMemo(() => {
    let n = 0
    return segments.map((s) => (s.kind === 'conflict' ? n++ : -1))
  }, [segments])
  const [choices, setChoices] = useState<(Choice | undefined)[]>([])
  const ready = count > 0 && choices.filter(Boolean).length === count
  const save = () =>
    api
      .resolve(repo.id, path, resolved(segments, choices as Choice[]))
      .then(() => (notify(`Resolved ${path.split('/').pop()}`), onDone()))
      .catch((e) => notify(errorText(e), 'error'))
  const markAsIs = () =>
    api
      .resolve(repo.id, path)
      .then(() => (notify(`Marked ${path.split('/').pop()} resolved`), onDone()))
      .catch((e) => notify(errorText(e), 'error'))

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{path}</span>
        <span className="text-[12px] text-ink3">
          {choices.filter(Boolean).length} of {count} chosen
        </span>
        <button
          onClick={() => openFile(repo.id, path, 1).catch((e) => notify(errorText(e), 'error'))}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink2 hover:bg-sunken hover:text-ink"
        >
          <ExternalLink size={12} /> {editorName()}
        </button>
        <Button
          kind="secondary"
          className="h-7 px-2.5 text-[12px]"
          onClick={() => void markAsIs()}
          title="After fixing it in the editor"
        >
          Mark resolved as is
        </Button>
        <Button kind="primary" className="h-7 px-2.5 text-[12px]" disabled={!ready} onClick={() => void save()}>
          <Check size={13} /> Resolve
        </Button>
      </div>
      {text === null && (
        <p className="px-3 py-2 text-[13px] text-ink2">Can’t show this file: resolve it in the editor.</p>
      )}
      {count === 0 && text !== null && (
        <p className="px-3 py-2 text-[13px] text-ink2">
          No conflict markers left (deleted on one side, or already fixed): mark it resolved.
        </p>
      )}
      {segments.map((s, i) => {
        if (s.kind === 'text') return null
        const n = order[i]
        const pick = (c: Choice) => setChoices((cs) => Object.assign([...cs], { [n]: c }))
        const c = choices[n]
        return (
          <div key={i} className="border-b border-line last:border-b-0">
            <div className="grid grid-cols-2 font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)]">
              <Side
                title={`Ours · ${s.oursLabel}`}
                lines={s.ours}
                on={c === 'ours' || c === 'both' || c === 'both-theirs-first'}
                tone="del"
              />
              <Side
                title={`Theirs · ${s.theirsLabel}`}
                lines={s.theirs}
                on={c === 'theirs' || c === 'both' || c === 'both-theirs-first'}
                tone="add"
              />
            </div>
            <div className="flex flex-wrap gap-1 bg-sunken px-2 py-1.5 text-[12px]">
              {(
                [
                  ['ours', 'Use ours'],
                  ['theirs', 'Use theirs'],
                  ['both', 'Both, ours first'],
                  ['both-theirs-first', 'Both, theirs first'],
                ] as [Choice, string][]
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => pick(v)}
                  className={cx(
                    'rounded-md px-2 py-0.5',
                    c === v ? 'bg-acc text-white' : 'text-ink2 hover:bg-surface hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Side({ title, lines, on, tone }: { title: string; lines: string[]; on: boolean; tone: 'add' | 'del' }) {
  return (
    <div className={cx('min-w-0 border-r border-line last:border-r-0', !on && 'opacity-60')}>
      <div className="truncate bg-sunken px-3 font-sans text-[11px] text-ink3">{title}</div>
      <pre className={cx('overflow-x-auto px-3 whitespace-pre', tone === 'add' ? 'bg-add-soft' : 'bg-del-soft')}>
        {lines.length ? lines.join('\n') : ' '}
      </pre>
    </div>
  )
}
