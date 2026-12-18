import { useEffect, useState } from 'react'
import { SnapshotsButton } from '../../../../../components/snapshots/Snapshots'
import { ImpactButton } from '../../../../../components/impact/Impact'
import { Check, Ellipsis, FlaskConical, GitCommitHorizontal, Loader2, Undo2 } from 'lucide-react'
import type { ConflictState, FileChange, RepoSummary } from '../../../../../../shared/types.ts'
import { Review } from '../../../../../components/Review'
import { api, useApi } from '../../../../../lib/api'
import { Button, Confirm, Empty } from '../../../../../ui'
import { CommitDialog } from '../../../../../components/CommitDialog'
import { useAgentNotes } from '../../../../../components/AgentNotes'
import { useCheckpoint } from '../../../../../components/useCheckpoint'
import { ask, useAsk } from '../../../../../lib/commands'
import { Conflicts } from '../../../../../components/Conflicts'
import { UndoCommit } from '../../../../../components/commit/UndoCommit'
import { ChecksButton } from '../../../../../components/Checks'
import { MarkdownButton } from '../../../../../components/markdown/MarkdownViewer'
import { MENU_ITEM, MenuButton } from '../../../../../components/MenuButton'
import { useDeskContext } from '../../../../../app/DeskContext'

export function Changes({ repo, onBack, backLabel }: { repo: RepoSummary; onBack: () => void; backLabel: string }) {
  const desk = useDeskContext()
  const [committing, setCommitting] = useState(false)
  useAsk('commit', () => setCommitting(true))
  const [tick, setTick] = useState(0)
  const notes = useAgentNotes(repo)
  const cp = useCheckpoint(repo, tick)
  const { toast } = desk
  const version = desk.repoVersion(repo.id)
  const bump = () => desk.bumpRepo(repo.id)

  // Live: reread the changes whenever files change on disk (an agent at work).
  useEffect(() => {
    const events = new EventSource(`/api/repos/${repo.id}/watch`)
    events.onmessage = () => setTick((t) => t + 1)
    return () => events.close()
  }, [repo.id])

  // reread after any action, when the window regains focus, and when files change on disk
  const changes = useApi(() => api.changes(repo.id), [repo.id, version, tick], {
    onError: (m) => toast(m, 'error'),
  })
  const files = changes.data
  const setFiles = changes.setData
  const stopped = useApi(() => api.conflicts(repo.id).catch(() => null), [repo.id, version, tick])
  const conflicts: ConflictState | null =
    stopped.data && (stopped.data.op || stopped.data.files.length) ? stopped.data : null
  const conflictPanel = conflicts && <Conflicts repo={repo} state={conflicts} onChange={bump} />

  if (changes.error)
    return (
      <div role="alert" className="text-ink2">
        <p>{changes.error}</p>
        <button onClick={changes.reload} className="text-acc underline">
          Retry
        </button>
      </div>
    )
  if (!files)
    return (
      <div className="flex items-center gap-2 text-ink2">
        <Loader2 size={16} className="animate-spin" /> Reading changes…
      </div>
    )
  if (!files.length)
    return (
      <>
        {conflictPanel}
        <Empty icon={<Check size={18} />} title="Nothing to review" text="No uncommitted changes in this repository." />
        <div className="mt-2 flex justify-center">
          <UndoCommit repo={repo} onDone={bump} />
        </div>
      </>
    )

  const viewed = (f: FileChange, value: boolean) => {
    setFiles(
      (list) =>
        list?.map((x) => (x.path === f.path ? { ...x, reviewed: value, changedSinceReview: false } : x)) ?? list,
    )
    api
      .reviewed(repo.id, f.path, f.key, value)
      .then(() => bump())
      .catch((e: Error) => toast(e.message, 'error'))
  }

  const discard = (f: FileChange) => {
    setFiles((list) => list?.filter((x) => x.path !== f.path) ?? list)
    api
      .discard(repo.id, f.path)
      .then(() => {
        toast(`Discarded changes in ${f.path.split('/').pop()}`)
        bump()
      })
      .catch((e: Error) => {
        toast(e.message, 'error')
        bump()
      })
  }

  return (
    <>
      {conflictPanel}
      {notes.dialog}
      {committing && (
        <CommitDialog
          repo={repo}
          files={files}
          onClose={() => setCommitting(false)}
          onError={(m) => toast(m, 'error')}
          onDone={(hash, pushed) => {
            setCommitting(false)
            toast(`Committed ${hash}${pushed ? ' and pushed' : ''}`)
            bump()
          }}
        />
      )}
      {cp.active && (
        <p className="mb-3 text-[13px] text-ink2">
          Only what changed since the checkpoint
          {cp.files && ` · ${cp.files.length} ${cp.files.length === 1 ? 'file' : 'files'}`}. Viewed marks are kept for
          the full list (All).
        </p>
      )}
      <Review
        key={cp.active ? 'since' : 'all'}
        files={cp.active ? (cp.files ?? []) : files}
        onViewed={cp.active ? undefined : viewed}
        source={{ kind: 'local', repoId: repo.id, baseRev: cp.active ? cp.hash : 'HEAD' }}
        live
        annotations={
          cp.active
            ? notes.annotations
            : {
                ...notes.annotations,
                onDiscardHunk: (path, header) =>
                  void api.discardHunk(repo.id, path, header).then(
                    () => {
                      toast(`Discarded a part of ${path.split('/').pop()}`)
                      bump()
                    },
                    (e: Error) => toast(e.message, 'error'),
                  ),
              }
        }
        back={{ label: backLabel, onClick: onBack }}
        barActions={
          <>
            <div className="flex items-center gap-0.5">
              {cp.controls}
              <ChecksButton repo={repo} />
              <MenuButton title="More tools" icon={<Ellipsis size={15} />}>
                <SnapshotsButton repo={repo} item />
                <ImpactButton repoId={repo.id} item />
                <button
                  role="menuitem"
                  onClick={() => {
                    location.hash = `/repo/${repo.id}?tab=copilot`
                    ask('test-branch')
                  }}
                  className={MENU_ITEM}
                >
                  <FlaskConical size={15} /> Test this branch
                </button>
                <MarkdownButton repo={repo} item />
              </MenuButton>
            </div>
            {notes.button}
            <Button
              kind="primary"
              className="h-7 px-2.5 text-[12px]"
              onClick={() => setCommitting(true)}
              title="Choose the files and write the message, then save them as a commit"
            >
              <GitCommitHorizontal size={14} /> Commit…
            </Button>
          </>
        }
        fileActions={(f) =>
          !f.directory && (
            <Confirm
              question={f.status === 'added' ? 'Delete this new file?' : 'Discard changes?'}
              confirm={f.status === 'added' ? 'Delete' : 'Discard'}
              onConfirm={() => discard(f)}
              label={f.status === 'added' ? 'Delete this new file' : 'Discard the changes in this file'}
            >
              <Undo2 size={13} /> <span className="hidden sm:inline">Discard</span>
            </Confirm>
          )
        }
      />
    </>
  )
}
