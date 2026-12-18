import { FolderGit2, History, Loader2, MessageSquareText, Play } from 'lucide-react'

import type { CopilotMode, RepoSummary } from '../../../../../../shared/types/index.ts'

import { cx } from '../../../../../lib/format'
import { keys } from '../../../../../lib/keyLabel'
import { Button } from '../../../../../ui'

import { Chip } from '../Chip'
import type { State } from '../types'

const MODES: { id: CopilotMode; label: string; hint: string }[] = [
  {
    id: 'edit',
    label: 'Only edits',
    hint: 'Changes files; every command is refused. The one to use for tasks from tickets or reviews.',
  },
  {
    id: 'safe',
    label: 'Edits + commands (no sandbox)',
    hint:
      'Changes files and runs commands as you. Network tools (curl, ssh, gh…), shells, interpreters and rm are ' +
      'refused by name: that stops a slip, not a task meant to do harm (a package script still runs anything). ' +
      'Give it only tasks whose text you wrote or read through.',
  },
  {
    id: 'all',
    label: 'Everything',
    hint: 'Anything you could do in a terminal, push included. Only for tasks whose text you wrote or read through.',
  },
]

interface TaskFormProps {
  c: State
  repo: RepoSummary
}

export function TaskForm({ c, repo }: TaskFormProps) {
  const folder = `../${repo.name}--${c.folder.replace(/[^\w.-]+/g, '-') || '<branch>'}`
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void c.run()
      }}
    >
      <div className="rounded-lg border border-line2 bg-surface focus-within:border-acc">
        <label htmlFor="copilot-task" className="sr-only">
          Task for Copilot
        </label>
        <textarea
          id="copilot-task"
          value={c.prompt}
          onChange={(e) => c.setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void c.run()
            }
          }}
          rows={5}
          placeholder="What should Copilot do? e.g. Add tests for the date helpers"
          className="block w-full resize-y bg-transparent p-3 text-[13px] outline-none placeholder:text-ink3"
        />
        {c.notes > 0 && (
          <button
            type="button"
            onClick={c.takeNotes}
            className="mx-3 mb-2 inline-flex items-center gap-1 text-[12px] text-acc hover:underline"
          >
            <MessageSquareText size={12} /> Use my {c.notes} review {c.notes === 1 ? 'note' : 'notes'}
          </button>
        )}
        {c.inFolder && (
          <div className="mx-3 mb-2">
            <input
              aria-label="Branch for the new folder"
              value={c.folder}
              onChange={(e) => c.setFolder(e.target.value)}
              placeholder="branch, e.g. copilot/date-tests"
              className="h-7 w-full rounded-md border border-line2 bg-bg px-2 font-mono text-[12px] outline-none focus:border-acc"
            />
            <p className="mt-1 truncate text-[11px] text-ink3" title={folder} data-tip-info>
              From {repo.branch} in <span className="font-mono">{folder}</span>; your files here stay as they are
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t border-line px-2 py-2">
          <div role="group" aria-label="It may, without asking" className="flex w-fit rounded-md bg-sunken p-0.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                data-tip-info
                aria-pressed={c.mode === m.id}
                onClick={() => c.setMode(m.id)}
                className={cx(
                  'h-6 rounded px-2 text-[12px] whitespace-nowrap',
                  c.mode === m.id ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Chip
              on={c.resume}
              onChange={c.setResume}
              icon={<History size={12} />}
              label="Continue"
              tip="Continue the last conversation here"
            />
            <Chip
              on={c.inFolder}
              onChange={c.setInFolder}
              icon={<FolderGit2 size={12} />}
              label="New folder"
              tip="Work in a new task folder on its own branch; your files here stay as they are"
            />
            <input
              aria-label="Model (optional)"
              value={c.model}
              onChange={(e) => c.setModel(e.target.value)}
              placeholder="model"
              title="Model (optional), e.g. claude-sonnet-4.5"
              className="h-6 w-20 min-w-0 rounded-md bg-transparent px-2 font-mono text-[11px] outline-none placeholder:text-ink3 hover:bg-sunken focus:bg-sunken"
            />
            <Button
              kind="primary"
              type="submit"
              className="ml-auto h-7 px-2.5 text-[12px]"
              disabled={!c.prompt.trim() || c.busy}
            >
              {c.busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Start
              <kbd className="text-[10px] opacity-70">{keys('⌘↵')}</kbd>
            </Button>
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-ink3">
        It can't ask you anything while it runs: what the mode doesn't allow is refused.
      </p>
    </form>
  )
}
