import { Code2, Plus } from 'lucide-react'

import { cx } from '../../../../lib/format'

import { TicketDialog } from '../TicketDialog'

import { CodeRow } from './CodeRow'
import { TodoRow } from './TodoRow'
import { useTodoList } from './useTodoList'

interface TodosProps {
  version: number
}

export function Todos({ version }: TodosProps) {
  const {
    t,
    jira,
    text,
    setText,
    showDone,
    setShowDone,
    making,
    setMaking,
    nav,
    order,
    open,
    done,
    code,
    ticketFor,
    bare,
    submit,
    addCode,
    codeTicket,
  } = useTodoList(version)
  return (
    <section aria-label="To do" className={cx(bare && 'flex items-center gap-4')}>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">To do</h2>
        {done.length > 0 && (
          <button onClick={() => setShowDone(!showDone)} className="text-[12px] text-ink3 hover:text-ink2">
            {showDone ? 'Hide done' : `Done · ${done.length}`}
          </button>
        )}
      </div>
      <form className={cx('flex items-center gap-2', bare ? 'flex-1' : 'mt-3')} onSubmit={submit}>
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
                  onAdd={() => addCode(c)}
                  onTicket={jira ? () => codeTicket(c) : undefined}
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
