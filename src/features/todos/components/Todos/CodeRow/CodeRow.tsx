import { ListPlus, Ticket } from 'lucide-react'

import type { CodeTodo } from '../../../../../../shared/types.ts'

import { openCode, where } from '../source'

interface CodeRowProps {
  todo: CodeTodo
  onAdd: () => void
  onTicket?: () => void
}

export function CodeRow({ todo, onAdd, onTicket }: CodeRowProps) {
  return (
    <li className="group flex items-start gap-3 py-2">
      <button
        data-nav
        onClick={() => void openCode(todo)}
        title="Open in your editor"
        className="min-w-0 flex-1 text-left"
      >
        <span className="block truncate text-[13px]" data-no-translate>
          {todo.text}
        </span>
        <span className="mt-0.5 block truncate font-mono text-[11px] text-ink3">{where(todo)}</span>
      </button>
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
        <button
          onClick={onAdd}
          title="Add to your to-dos"
          className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
        >
          <ListPlus size={14} />
        </button>
        {onTicket && (
          <button
            onClick={onTicket}
            title="Make it a Jira issue"
            className="rounded p-1 text-ink3 hover:bg-sunken hover:text-ink"
          >
            <Ticket size={14} />
          </button>
        )}
      </div>
    </li>
  )
}
