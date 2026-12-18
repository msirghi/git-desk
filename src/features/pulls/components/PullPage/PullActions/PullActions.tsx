// What you do with a pull request besides merging and reviewing it, in one "⋯" menu so the
// header keeps two buttons: GitHub, the agent's review text, Test, Check out, draft and close.
// A draft shows "Ready for review" as a button, since that is the next thing to do with it.
import { useState } from 'react'
import {
  Bot,
  CircleSlash,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Loader2,
  MoreHorizontal,
  RotateCcw,
  Send,
  Undo2,
} from 'lucide-react'

import type { PullDetail } from '../../../../../../shared/types.ts'

import { type PullKey } from '../../../../../lib/api'
import { Button } from '../../../../../ui'
import { Dialog } from '../../../../../ui/Dialog'
import { MENU_ITEM, MenuButton, MenuLine } from '../../../../../components/MenuButton'
import { usePullState } from '../../../../../components/pull/usePullState'
import { ForAgentDialog } from '../../../../../components/pull/ForAgent'

interface PullActionsProps {
  pr: PullKey
  detail: PullDetail
  /** Which local action runs, if any. */
  busy: string | null | false | undefined
  onTest: () => void
  onCheckout: () => void
  onChange: () => void
}

export function PullActions({ pr, detail, busy, onTest, onCheckout, onChange }: PullActionsProps) {
  const state = usePullState(pr, onChange)
  const [agent, setAgent] = useState(false)
  const [closing, setClosing] = useState(false)
  const open = detail.state === 'open'
  const local = !!detail.localRepoId

  return (
    <>
      {open && detail.draft && (
        <Button disabled={state.busy} onClick={() => void state.go('ready')}>
          <Send size={14} /> Ready for review
        </Button>
      )}
      {(state.busy || busy) && <Loader2 size={14} className="animate-spin text-ink3" aria-label="Working…" />}
      <MenuButton
        title="More actions"
        icon={<MoreHorizontal size={16} />}
        buttonClassName="h-8 w-8 border border-line2 bg-surface"
      >
        <a role="menuitem" href={detail.url} target="_blank" rel="noreferrer" className={MENU_ITEM}>
          <ExternalLink size={14} /> Open on GitHub
        </a>
        {open && (
          <button role="menuitem" className={MENU_ITEM} onClick={() => setAgent(true)}>
            <Bot size={14} /> Review for the agent
          </button>
        )}
        {local && open && (
          <button
            role="menuitem"
            className={MENU_ITEM}
            disabled={!!busy}
            onClick={onTest}
            title="Test it with Copilot in a folder of its own (test/pr-N): your own work stays as it is"
          >
            <FlaskConical size={14} /> Test in its own folder
          </button>
        )}
        {local && (
          <button role="menuitem" className={MENU_ITEM} disabled={!!busy} onClick={onCheckout}>
            <GitBranch size={14} /> Check out
          </button>
        )}
        {detail.state !== 'merged' && <MenuLine />}
        {open && !detail.draft && (
          <button role="menuitem" className={MENU_ITEM} disabled={state.busy} onClick={() => void state.go('draft')}>
            <Undo2 size={14} /> Back to draft
          </button>
        )}
        {open && (
          <button
            role="menuitem"
            className={`${MENU_ITEM} !text-del`}
            disabled={state.busy}
            onClick={() => setClosing(true)}
          >
            <CircleSlash size={14} /> Close without merging…
          </button>
        )}
        {detail.state === 'closed' && (
          <button role="menuitem" className={MENU_ITEM} disabled={state.busy} onClick={() => void state.go('reopen')}>
            <RotateCcw size={14} /> Reopen
          </button>
        )}
      </MenuButton>

      {agent && <ForAgentDialog pr={pr} detail={detail} onClose={() => setAgent(false)} />}
      {closing && (
        <Dialog
          label={`Close #${pr.number}`}
          onClose={() => setClosing(false)}
          className="w-[min(26rem,94vw)] rounded-2xl border border-line bg-surface p-5 shadow-2xl"
        >
          <h2 className="text-[16px] font-semibold">Close #{pr.number} without merging?</h2>
          <p className="mt-1 text-[13px] text-ink2">You can reopen it later.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button kind="ghost" onClick={() => setClosing(false)}>
              Cancel
            </Button>
            <Button
              autoFocus
              kind="ghost"
              className="bg-del-soft !text-del hover:opacity-80"
              onClick={() => {
                setClosing(false)
                void state.go('close')
              }}
            >
              <CircleSlash size={14} /> Close
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
