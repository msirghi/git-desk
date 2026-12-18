// Compare: everything that changed between two points — say, since the commit before the
// agent started. Leave "To" empty to compare with the files as they are now.
import { useState } from 'react'
import { ArrowRight, Download, FolderGit2, GitCompare, Loader2 } from 'lucide-react'
import type { FileChange, RepoSummary, Worktree } from '../../../../../shared/types/index.ts'
import { Button, Confirm, Empty } from '../../../../ui'
import { Review } from '../../../review'
import { MergePreviewCard } from './MergePreviewCard'
import { api, useApi } from '../../../../lib/api'
import { useDeskContext } from '../../../../app/DeskContext'

const field =
  'h-8 w-full rounded-md border border-line2 bg-surface px-2.5 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function Compare({
  repo,
  onBack,
  backLabel = 'Your work',
}: {
  repo: RepoSummary
  onBack: () => void
  backLabel?: string
}) {
  const desk = useDeskContext()
  // "?from=v1.3&to=v1.4" in the address (Tags → since…) fills both and compares at once
  const [asked] = useState(() => new URLSearchParams(location.hash.split('?')[1] ?? ''))
  const [from, setFrom] = useState(asked.get('from') ?? (repo.base ? `origin/${repo.base}` : 'HEAD~1'))
  const [to, setTo] = useState(asked.get('to') ?? '')
  const [files, setFiles] = useState<FileChange[] | null>(null)
  const [rev, setRev] = useState('')
  const [base, setBase] = useState('')
  const [busy, setBusy] = useState(false)
  const otherFolders = useApi(
    () => api.worktrees(repo.id).then((l) => l.filter((w) => w.path !== repo.path)),
    [repo.id, repo.path],
  )
  const folders: Worktree[] = otherFolders.data ?? []
  /** Comparing with another folder: its name, and the commit its files are in. */
  const [other, setOther] = useState<{ name: string; commit: string } | null>(null)

  const withFolder = async (w: Worktree) => {
    setBusy(true)
    try {
      const r = await api.compareFolders(repo.id, w.path)
      setFiles(r.files)
      setRev(r.to)
      setBase(r.from)
      setOther({ name: w.path.split('/').pop() ?? w.path, commit: r.to })
    } catch (err) {
      desk.toast(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const run = async (e?: React.FormEvent, a = from, b = to) => {
    e?.preventDefault()
    setBusy(true)
    try {
      setFiles(await api.compare(repo.id, a, b))
      setRev(b.trim())
      setBase(a.trim())
      setOther(null)
    } catch (err) {
      desk.toast(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MergePreviewCard
        repo={repo}
        version={desk.repoVersion(repo.id)}
        onCompare={(a, b) => {
          setFrom(a)
          setTo(b)
          void run(undefined, a, b)
        }}
      />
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
      {folders.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-ink2">Or compare this folder with</span>
          {folders.map((w) => (
            <Button
              key={w.path}
              kind="secondary"
              className="h-7 px-2.5 text-[12px]"
              disabled={busy}
              onClick={() => void withFolder(w)}
              title={`Your files here next to the files in ${w.path}, uncommitted changes included: two agents' work side by side`}
            >
              <FolderGit2 size={13} /> {w.path.split('/').pop()}
            </Button>
          ))}
        </div>
      )}
      {other && (
        <p className="mt-3 rounded-lg bg-acc-soft px-3 py-2 text-[13px] text-ink">
          {`Left: this folder. Right: ${other.name}. Take a file from it with`}{' '}
          <Download size={12} className="inline" /> {'on the file.'}
        </p>
      )}
      <p className="mt-2 text-[12px] text-ink3">
        Tip: paste the hash of the last commit before the agent started to see everything it changed since. New files
        that are not added to git yet show up in Changes, not here.
      </p>

      <div className="mt-6">
        {files &&
          (files.length ? (
            <Review
              files={files}
              back={{ label: backLabel, onClick: onBack }}
              source={{ kind: 'local', repoId: repo.id, rev: rev || undefined, baseRev: base || undefined }}
              fileActions={
                other
                  ? (f) =>
                      !f.directory && (
                        <Confirm
                          question={`Take ${f.path.split('/').pop()} from ${other.name}?`}
                          confirm="Take it"
                          label={`Take this file as it is in ${other.name}`}
                          onConfirm={() =>
                            void api.takeFile(repo.id, other.commit, f.path).then(
                              () => {
                                desk.toast(`Took ${f.path.split('/').pop()} from ${other.name}`)
                                desk.bumpRepo(repo.id)
                              },
                              (e: Error) => desk.toast(e.message, 'error'),
                            )
                          }
                        >
                          <Download size={14} />
                        </Confirm>
                      )
                  : undefined
              }
            />
          ) : (
            <Empty icon={<GitCompare size={18} />} title="No differences" text="Both points have the same files." />
          ))}
      </div>
    </>
  )
}
