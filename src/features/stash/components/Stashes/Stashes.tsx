// Stashes (look inside, apply, pop, drop) and the repository's worktrees.
import { NewTask } from './NewTask'
import { useEffect, useState } from 'react'
import { Archive, ChevronDown, ChevronRight, FolderGit2, Loader2, Trash2 } from 'lucide-react'
import { NewStash } from './NewStash'
import { useListNav } from '../../../../lib/useListNav'
import type { FileChange, RepoSummary, Stash, Worktree } from '../../../../../shared/types/index.ts'
import { Review } from '../../../review'
import { api } from '../../../../lib/api'
import { ago } from '../../../../lib/time'
import { BranchName, Button, Confirm } from '../../../../ui'
import { useDeskContext } from '../../../../app/DeskContext'

const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')

export function Stashes({ repo }: { repo: RepoSummary }) {
  const desk = useDeskContext()
  const [list, setList] = useState<Stash[] | null>(null)
  const [trees, setTrees] = useState<Worktree[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const nav = useListNav<HTMLUListElement>({ primary: true })
  const { toast, bump } = desk
  const version = desk.repoVersion(repo.id)

  useEffect(() => {
    let stale = false
    api
      .stashes(repo.id)
      .then((s) => !stale && setList(s))
      .catch((e: Error) => !stale && (setList([]), toast(e.message, 'error')))
    api
      .worktrees(repo.id)
      .then((w) => !stale && setTrees(w))
      .catch(() => !stale && setTrees([]))
    return () => {
      stale = true
    }
  }, [repo.id, version, toast])

  const act = async (s: Stash, action: 'apply' | 'pop' | 'drop') => {
    try {
      await api.stash(repo.id, s.index, action)
      toast(action === 'drop' ? 'Stash deleted' : action === 'pop' ? 'Stash applied and removed' : 'Stash applied')
      setOpen(null)
      desk.bumpRepo(repo.id)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <h2 className="text-[15px] font-semibold">Stashes</h2>
        <span className="flex-1" />
        {!creating && repo.changed > 0 && (
          <Button className="h-7 px-2.5 text-[12px]" onClick={() => setCreating(true)}>
            <Archive size={13} /> Stash changes
          </Button>
        )}
      </div>
      {creating && <NewStash repo={repo} onDone={() => setCreating(false)} />}
      {!list ? (
        <Loading />
      ) : !list.length ? (
        <p className="mt-2 text-[13px] text-ink2">No stashes. Changes you stash with “git stash” show up here.</p>
      ) : (
        <ul ref={nav} aria-label="Stashes" className="mt-3 space-y-2">
          {list.map((s) => (
            <li key={`${s.index}:${s.message}`} className="rounded-xl border border-line2 bg-surface">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <button
                  data-nav
                  aria-expanded={open === s.index}
                  onClick={() => setOpen(open === s.index ? null : s.index)}
                  className="flex min-w-[min(100%,14rem)] flex-1 items-center gap-2 text-left"
                >
                  {open === s.index ? (
                    <ChevronDown size={15} className="shrink-0 text-ink3" />
                  ) : (
                    <ChevronRight size={15} className="shrink-0 text-ink3" />
                  )}
                  <span className="truncate text-[13px] font-medium">{s.message}</span>
                  <span className="shrink-0 text-[12px] text-ink3">{ago(s.date)}</span>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <Button className="h-7 px-2.5 text-[12px]" onClick={() => void act(s, 'apply')}>
                    Apply
                  </Button>
                  <Button className="h-7 px-2.5 text-[12px]" onClick={() => void act(s, 'pop')}>
                    Apply &amp; remove
                  </Button>
                  <Confirm
                    question="Delete this stash?"
                    confirm="Delete"
                    label="Delete this stash"
                    onConfirm={() => void act(s, 'drop')}
                  >
                    Delete
                  </Confirm>
                </div>
              </div>
              {open === s.index && (
                <div className="border-t border-line p-4">
                  <StashFiles repoId={repo.id} index={s.index} onError={(m) => toast(m, 'error')} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-[15px] font-semibold">Worktrees</h2>
      <NewTask repo={repo} onDone={bump} />
      {!trees ? (
        <Loading />
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {trees.map((w) => (
            <li key={w.path} className="flex items-center gap-3 py-3">
              <FolderGit2 size={16} className="shrink-0 text-ink3" />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2 text-[13px]">
                  {w.branch ? (
                    <BranchName name={w.branch} className="min-w-0" />
                  ) : (
                    <span className="font-mono">{w.head}</span>
                  )}
                  {w.current && <span className="text-[12px] text-ink3">(this one)</span>}
                </div>
                <div className="truncate font-mono text-[12px] text-ink3" title={w.path}>
                  {tilde(w.path)}
                </div>
              </div>
              {!w.current && w.repoId && (
                <a href={`#/repo/${w.repoId}`} className="text-[13px] text-acc hover:underline">
                  Open
                </a>
              )}
              {!w.current && (
                <Confirm
                  question="Remove this folder? The branch stays."
                  confirm="Remove"
                  label={`Remove the worktree ${tilde(w.path)}`}
                  onConfirm={() =>
                    void api.removeTask(repo.id, w.path).then(
                      () => {
                        toast('Removed the worktree; its branch is still there')
                        bump()
                      },
                      (e: Error) =>
                        toast(
                          /modified or untracked/.test(e.message)
                            ? 'It has uncommitted changes: commit them there first'
                            : e.message,
                          'error',
                        ),
                    )
                  }
                >
                  <Trash2 size={13} />
                </Confirm>
              )}
            </li>
          ))}
        </ul>
      )}
      {trees && trees.length === 1 && (
        <p className="mt-2 text-[12px] text-ink3">Only the main folder — no extra worktrees.</p>
      )}
    </>
  )
}

function StashFiles({ repoId, index, onError }: { repoId: string; index: number; onError: (m: string) => void }) {
  const [files, setFiles] = useState<FileChange[] | null>(null)
  useEffect(() => {
    api
      .stashDiff(repoId, index)
      .then(setFiles)
      .catch((e: Error) => (setFiles([]), onError(e.message)))
  }, [repoId, index, onError])
  if (!files) return <Loading />
  return (
    <Review
      files={files}
      keys={false}
      source={{ kind: 'local', repoId, rev: `stash@{${index}}`, baseRev: `stash@{${index}}^1` }}
    />
  )
}

function Loading() {
  return (
    <div className="mt-3 flex items-center gap-2 text-[13px] text-ink2">
      <Loader2 size={14} className="animate-spin" /> Reading…
    </div>
  )
}
