// A script that must pass before Git Desk pushes this repository (Push, Commit and push,
// a new pull request). When it fails, nothing is pushed and its output is here.
import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import type { ProjectScripts, RepoSummary } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'

export function BeforePush({ repo, info }: { repo: RepoSummary; info: ProjectScripts }) {
  const [check, setCheck] = useState<string | null>(null)
  useEffect(() => {
    api.repoSettings(repo.id).then(
      (s) => setCheck(s.prePush ?? ''),
      () => setCheck(''),
    )
  }, [repo.id])
  const pick = (name: string) =>
    api.setRepoSettings(repo.id, { prePush: name }).then(
      (s) => {
        setCheck(s.prePush ?? '')
        notify(name ? `${name} now runs before every push` : 'Pushes no longer wait for a check')
      },
      (e) => notify(errorText(e), 'error'),
    )
  return (
    <div className="mb-4 rounded-lg border border-line px-3 py-2.5">
      <label className="flex items-center gap-2 text-[13px] font-medium" htmlFor="before-push">
        <ShieldCheck size={14} className="text-ink3" /> Before every push, run
      </label>
      <select
        id="before-push"
        disabled={check === null}
        value={check ?? ''}
        onChange={(e) => void pick(e.target.value)}
        className="mt-1.5 h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
      >
        <option value="">nothing</option>
        {info.scripts.map((s) => (
          <option key={s.name} value={s.name}>
            {s.name}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[11px] text-ink3">If it fails, nothing is pushed.</p>
    </div>
  )
}
