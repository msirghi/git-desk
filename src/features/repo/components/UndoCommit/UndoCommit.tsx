// "Undo last commit": the commit goes, its changes stay in the files.
import { Undo2 } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'
import { Confirm } from '../../../../ui'

export function UndoCommit({ repo, pushed, onDone }: { repo: RepoSummary; pushed?: boolean; onDone: () => void }) {
  return (
    <Confirm
      question={
        pushed
          ? 'It is already pushed: undoing it means a force push later. Undo?'
          : 'Undo the last commit? Its changes stay in the files.'
      }
      confirm="Undo"
      onConfirm={() =>
        api
          .undoCommit(repo.id)
          .then(() => {
            notify('Undid the last commit: its changes are back in Changes')
            onDone()
          })
          .catch((e) => notify(errorText(e), 'error'))
      }
    >
      <Undo2 size={13} /> Undo last commit
    </Confirm>
  )
}
