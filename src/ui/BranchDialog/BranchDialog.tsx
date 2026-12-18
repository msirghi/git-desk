import { useEffect, useRef, useState } from 'react'
import { GitBranch, Loader2 } from 'lucide-react'
import type { Commit } from '../../../shared/types/index.ts'
import { isBranchName, short } from '../../lib/format'
import { ago } from '../../lib/time'
import { Button } from '../Button'
import { Dialog } from '../Dialog'

/** The one action you do most: new branch from a commit. Enter to confirm, Esc to close. */
export function BranchDialog({
  repoName,
  commit,
  onCreate,
  onClose,
}: {
  repoName: string
  commit: Commit
  onCreate: (name: string) => Promise<boolean>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const valid = isBranchName(name)
  const submit = async () => {
    if (!valid || saving) return
    setSaving(true)
    const ok = await onCreate(name)
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Dialog
      label="New branch from commit"
      onClose={onClose}
      className="w-full max-w-md rounded-xl border border-line bg-surface shadow-2xl"
    >
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[15px] font-semibold">New branch from commit</h2>
        <p className="mt-0.5 text-[13px] text-ink2">{repoName}</p>
      </div>
      <div className="space-y-4 px-5 py-4">
        <div className="rounded-lg bg-sunken px-3 py-2.5">
          <div className="font-mono text-[12px] text-acc">{short(commit.hash)}</div>
          <div className="mt-0.5 truncate text-[13px]">{commit.message}</div>
          <div className="mt-0.5 text-[12px] text-ink3">
            {commit.author} · {ago(commit.date)}
          </div>
        </div>
        <label className="block">
          <span className="text-[13px] font-medium">Branch name</span>
          <input
            ref={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
            placeholder="hotfix/payment-timeout"
            className="mt-1.5 h-9 w-full rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
          />
        </label>
        <p className="text-[12px] text-ink3">
          Runs{' '}
          <code className="font-mono text-ink2">
            git switch -c {name || '<name>'} {short(commit.hash)}
          </code>
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!valid || saving} onClick={() => void submit()}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />} Create and switch
        </Button>
      </div>
    </Dialog>
  )
}
