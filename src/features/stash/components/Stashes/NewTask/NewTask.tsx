// A task in its own folder: a new branch checked out next to the repository (a worktree),
// so a second agent can work there without touching this folder's files.
import { useState } from 'react'
import { FolderPlus, Loader2 } from 'lucide-react'
import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { api } from '../../../../../lib/api'
import { isBranchName } from '../../../../../lib/format'
import { errorText, notify } from '../../../../../lib/notify'
import { Button } from '../../../../../ui'

export function NewTask({ repo, onDone }: { repo: RepoSummary; onDone: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const folder = `${repo.name}--${name.replace(/[^\w.-]+/g, '-') || '<branch>'}`
  const start = async () => {
    if (!isBranchName(name) || busy) return
    setBusy(true)
    try {
      await api.addTask(repo.id, name)
      notify(`Started ${name} in ../${folder}`)
      setName('')
      onDone()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-3 rounded-lg border border-line p-3">
      <label className="block text-[13px] font-medium" htmlFor="task-branch">
        New task in its own folder
      </label>
      <p className="mt-0.5 text-[12px] text-ink3">
        A new branch from {repo.branch}, checked out in <span className="font-mono">../{folder}</span>. Point a second
        agent there: the two never touch the same files.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="task-branch"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void start()}
          placeholder="feature/search-filters"
          className="h-8 w-72 rounded-md border border-line2 bg-surface px-2.5 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
        />
        <Button kind="secondary" disabled={!isBranchName(name) || busy} onClick={() => void start()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <FolderPlus size={14} />} Start the task
        </Button>
      </div>
    </div>
  )
}
