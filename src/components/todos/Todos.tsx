// The start page's to-do list: what you wrote down, plus the TODO / FIXME comments added
// in your repositories (on the current branch or not yet committed). Any of them can become
// a Jira issue; a code comment opens in your editor.
import { useState } from 'react'
import { Code2, FileCode2, ListPlus, Plus, Ticket, X } from 'lucide-react'
import type { CodeTodo, Todo } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { editor } from '../../lib/editor'
import { cx } from '../../lib/format'
import { jiraOn, useJiraSettings } from '../../lib/jira'
import { errorText, notify } from '../../lib/notify'
import { useListNav } from '../../lib/useListNav'
import { useReorder } from '../../lib/useReorder'
import { IssueChip } from '../jira/IssueChip'
import { TicketDialog } from './TicketDialog'
import { addTodo, sameSource, useTodos } from './useTodos'

type Making = {
  summary: string
  description: string
  todoId?: string
  created: (key: string) => Promise<void> | void
}

const openCode = (s: { repoId: string; path: string; line: number }) =>
  api.open(s.repoId, s.path, s.line, editor()).catch((e) => notify(errorText(e), 'error'))

const where = (s: { repoName: string; path: string; line: number }) => `${s.repoName} · ${s.path}:${s.line}`

export function Todos({ version }: { version: number }) {
  const t = useTodos(version)
  const jira = jiraOn(useJiraSettings())
  const [text, setText] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [making, setMaking] = useState<Making | null>(null)
  const nav = useListNav<HTMLDivElement>()
  const order = useReorder(
    (t.list ?? []).filter((x) => !x.done).map((x) => x.id),
    (id, before) => void t.run({ op: 'move', id, before }),
  )

  const open = (t.list ?? []).filter((x) => !x.done)
  const done = (t.list ?? []).filter((x) => x.done)
  const code = (t.code ?? []).filter((c) => !(t.list ?? []).some((x) => sameSource(x, c)))

  const ticketFor = (todo: Todo) =>
    setMaking({
      summary: todo.text,
      description: todo.source ? `Found in ${where(todo.source)}` : '',
      todoId: todo.id,
      created: () => t.reload(),
    })

  // Nothing at all yet: one line, the title and the field side by side.
  const bare = !!t.list && !open.length && !code.length && !done.length
  return (
    <section aria-label="To do" className={cx(bare && 'flex items-center gap-4')}>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">To do</h2>
        {done.length > 0 && (
          <button onClick={() => setShowDone(!showDone)} className="text-[12px] text-ink3 hover:text-ink2">
            {showDone ? 'Hide done' : `Done · ${done.length}`}
          </button>
        )}
      </div>
      <form
        className={cx('flex items-center gap-2', bare ? 'flex-1' : 'mt-3')}
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          void t.run({ op: 'add', text })
          setText('')
        }}
      >
        <div className="relative flex-1">
          <Plus size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink3" />
          <input
            id="todo-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a to-do and press Enter"
            title="To-do comments you add in code show up here too"
            aria-label="New to-do"
            className="h-8 w-full rounded-md border border-line2 bg-surface pr-2.5 pl-8 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
          />
        </div>
      </form>

      <div ref={nav}>
        {open.length > 0 && (
          <ul aria-label="To-dos" className="mt-3 divide-y divide-line border-y border-line">
            {open.map((x) => (
              <TodoRow
                key={x.id}
                todo={x}
                run={t.run}
                order={order}
                onTicket={jira && !x.issueKey ? () => ticketFor(x) : undefined}
              />
            ))}
          </ul>
        )}
        {t.list && !open.length && !code.length && !bare && (
          <p className="mt-3 text-[13px] text-ink3">Nothing to do. TODO comments you add in code show up here too.</p>
        )}

        {showDone && done.length > 0 && (
          <>
            <div className="mt-4 flex items-center justify-between text-[12px] text-ink3">
              <span>Done</span>
              <button onClick={() => void t.run({ op: 'clear-done' })} className="hover:text-del">
                Clear done
              </button>
            </div>
            <ul aria-label="Done" className="mt-1 divide-y divide-line border-y border-line">
              {done.map((x) => (
                <TodoRow key={x.id} todo={x} run={t.run} />
              ))}
            </ul>
          </>
        )}

        {code.length > 0 && (
          <>
            <h3 className="mt-5 flex items-center gap-1.5 text-[12px] font-medium text-ink2">
              <Code2 size={13} /> In your code <span className="text-ink3 tabular-nums">{code.length}</span>
            </h3>
            <ul aria-label="TODO comments in your code" className="mt-1 divide-y divide-line border-y border-line">
              {code.map((c) => (
                <CodeRow
                  key={`${c.repoId}:${c.path}:${c.line}`}
                  todo={c}
                  onAdd={() =>
                    void addTodo(c.text, { repoId: c.repoId, repoName: c.repoName, path: c.path, line: c.line })
                  }
                  onTicket={
                    jira
                      ? () =>
                          setMaking({
                            summary: c.text,
                            description: `Found in ${where(c)} (branch ${c.branch})`,
                            created: (key) =>
                              addTodo(
                                c.text,
                                { repoId: c.repoId, repoName: c.repoName, path: c.path, line: c.line },
                                key,
                              ),
                          })
                      : undefined
                  }
                />
              ))}
            </ul>
          </>
        )}
      </div>

      {making && (
        <TicketDialog
          summary={making.summary}
          description={making.description}
          todoId={making.todoId}
          onCreated={making.created}
          onClose={() => setMaking(null)}
        />
      )}
    </section>
  )
}

function TodoRow({
  todo,
  run,
  order,
  onTicket,
}: {
  todo: Todo
  run: ReturnType<typeof useTodos>['run']
  /** Open to-dos can be dragged into a new order (or ⌥↑ / ⌥↓). */
  order?: ReturnType<typeof useReorder>
  onTicket?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(todo.text)
  return (
    <li
      {...(order && !editing ? order.props(todo.id) : {})}
      onKeyDown={(e) => {
        if (order && !editing) order.onKey(todo.id, e)
      }}
      title={order ? 'Drag to reorder, or ⌥↑ ⌥↓' : undefined}
      className={cx('group flex items-start gap-3 py-2.5', order && 'cursor-grab', order?.line(todo.id))}
    >
      <input
        type="checkbox"
        checked={todo.done}
        onChange={(e) => void run({ op: 'update', id: todo.id, done: e.target.checked })}
        aria-label={todo.done ? 'Mark as not done' : 'Mark as done'}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-acc)]"
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              setEditing(false)
              if (text.trim() && text !== todo.text) void run({ op: 'update', id: todo.id, text })
              else setText(todo.text)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setText(todo.text)
                setEditing(false)
              }
            }}
            aria-label="To-do"
            className="h-7 w-full rounded border border-line2 bg-surface px-2 text-[14px] outline-none focus:border-acc"
          />
        ) : (
          <button
            data-nav
            onClick={() => setEditing(true)}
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
          onClick={() => void run({ op: 'remove', id: todo.id })}
          title="Delete this to-do"
          className="rounded p-1 text-ink3 hover:bg-sunken hover:text-del"
        >
          <X size={14} />
        </button>
      </div>
    </li>
  )
}

function CodeRow({ todo, onAdd, onTicket }: { todo: CodeTodo; onAdd: () => void; onTicket?: () => void }) {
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
