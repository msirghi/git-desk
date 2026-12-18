import { FileCode2, Ticket, X } from 'lucide-react'

import { cx } from '../../../../../lib/format'

import { IssueChip } from '../../../../../components/jira/IssueChip'
import { openCode, where } from '../source'

import type { TodoRowProps } from './types'
import { useTodoRow } from './useTodoRow'

export function TodoRow({ todo, run, order, onTicket }: TodoRowProps) {
  const { editing, text, setText, begin, finish, onEditKey, onOrderKey, setDone, remove } = useTodoRow(todo, run, order)
  return (
    <li
      {...(order && !editing ? order.props(todo.id) : {})}
      onKeyDown={onOrderKey}
      title={order ? 'Drag to reorder, or ⌥↑ ⌥↓' : undefined}
      className={cx('group flex items-start gap-3 py-2.5', order && 'cursor-grab', order?.line(todo.id))}
    >
      <input
        type="checkbox"
        checked={todo.done}
        onChange={(e) => setDone(e.target.checked)}
        aria-label={todo.done ? 'Mark as not done' : 'Mark as done'}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-acc)]"
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={finish}
            onKeyDown={onEditKey}
            aria-label="To-do"
            className="h-7 w-full rounded border border-line2 bg-surface px-2 text-[14px] outline-none focus:border-acc"
          />
        ) : (
          <button
            data-nav
            onClick={begin}
            title="Click to edit"
            className={cx('block w-full text-left text-[14px] break-words', todo.done && 'text-ink3 line-through')}
          >
            {todo.text}
          </button>
        )}
        {(todo.source || todo.issueKey) && (
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-ink3">
            {todo.issueKey && <IssueChip text={todo.issueKey} />}
            {todo.source && (
              <button
                onClick={() => void openCode(todo.source!)}
                title="Open in your editor"
                className="inline-flex min-w-0 items-center gap-1 font-mono hover:text-acc"
              >
                <FileCode2 size={12} className="shrink-0" />
                <span className="truncate">{where(todo.source)}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
        {onTicket && (
          <button
            onClick={onTicket}
            title="Make it a Jira issue"
            className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
          >
            <Ticket size={14} />
          </button>
        )}
        <button
          onClick={remove}
          title="Delete this to-do"
          className="rounded p-1 text-ink3 hover:bg-sunken hover:text-del"
        >
          <X size={14} />
        </button>
      </div>
    </li>
  )
}
