// Compare: everything that changed between two points — say, since the commit before the
// agent started. Leave "To" empty to compare with the files as they are now.
import { useState } from 'react'
import { ArrowRight, GitCompare, Loader2 } from 'lucide-react'
import type { FileChange, RepoSummary } from '../../shared/types.ts'
import { Review } from '../components/Review'
import { api } from '../lib/api'
import type { Desk } from '../useDesk'
import { Button, Empty } from '../ui'

const field =
  'h-8 w-full rounded-md border border-line2 bg-surface px-2.5 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function Compare({ repo, desk, onBack }: { repo: RepoSummary; desk: Desk; onBack: () => void }) {
  // "?from=v1.3&to=v1.4" in the address (Tags → since…) fills both and compares at once
  const [asked] = useState(() => new URLSearchParams(location.hash.split('?')[1] ?? ''))
  const [from, setFrom] = useState(asked.get('from') ?? (repo.base ? `origin/${repo.base}` : 'HEAD~1'))
  const [to, setTo] = useState(asked.get('to') ?? '')
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [rev, setRev] = useState('')
  const [base, setBase] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (e?: React.FormEvent, a = from, b = to) => {
    e?.preventDefault()
    setBusy(true)
    try {
      setFiles(await api.compare(repo.id, a, b))
      setRev(b.trim())
      setBase(a.trim())
    } catch (err) {
      desk.toast(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form
        onSubmit={(e) => void run(e)}
        ref={(el) => {
          // opened with ?from=…: compare once, right away
          if (!el || el.dataset.ran || !asked.get('from')) return
          el.dataset.ran = '1'
          void run(undefined, asked.get('from')!, asked.get('to') ?? '')
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="min-w-[10rem] flex-1">
          <span className="text-[12px] text-ink3">From (commit, branch or tag)</span>
          <input
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={field}
            placeholder="a1b2c3d"
            spellCheck={false}
          />
        </label>
        <ArrowRight size={15} className="mb-2 text-ink3" />
        <label className="min-w-[10rem] flex-1">
          <span className="text-[12px] text-ink3">To — empty for the files as they are now</span>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={field}
            placeholder="now"
            spellCheck={false}
          />
        </label>
        <Button kind="primary" type="submit" disabled={busy || !from.trim()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <GitCompare size={14} />} Compare
        </Button>
      </form>
      <p className="mt-2 text-[12px] text-ink3">
        Tip: paste the hash of the last commit before the agent started to see everything it changed since. New files
        that are not added to git yet show up in Changes, not here.
      </p>

      <div className="mt-6">
        {files &&
          (files.length ? (
            <Review
              files={files}
              back={{ label: 'All repositories', onClick: onBack }}
              source={{ kind: 'local', repoId: repo.id, rev: rev || undefined, baseRev: base || undefined }}
            />
          ) : (
            <Empty icon={<GitCompare size={18} />} title="No differences" text="Both points have the same files." />
          ))}
      </div>
    </>
  )
}
