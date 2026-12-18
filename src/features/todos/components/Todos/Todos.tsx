import { ChevronDown, ChevronRight, Code2, Plus } from 'lucide-react'

import { cx } from '../../../../lib/format'
import { asBool, useStored } from '../../../../lib/storage'
import { CARD } from '../../../../ui'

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
  // comments left in code for later: folded to one line until you open them
  const [codeOpen, setCodeOpen] = useStored('git-desk:home-code-todos-open', false, { parse: asBool })
  const form = (
    <form className={cx('flex items-center gap-2', bare && 'flex-1')} onSubmit={submit}>
      <div className="relative flex-1">
        <Plus size={14} className="absolute top-1/2 left-0.5 -translate-y-1/2 text-ink3" />
        <input
          id="todo-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a to-do"
          title="To-do comments you add in code show up here too"
          aria-label="New to-do"
          className="-mx-2 h-[34px] w-[calc(100%+1rem)] rounded-md bg-transparent pr-2 pl-[1.9rem] text-[13px] outline-none placeholder:text-ink3 hover:bg-sunken focus:bg-sunken"
        />
      </div>
    </form>
  )
  return (
    <>
      <section aria-label="To do" className={cx(CARD, bare && 'flex items-center gap-4')}>
        <div className="flex shrink-0 items-center justify-between gap-3">
          <h2 className="text-[14px] font-semibold">
            To do {open.length > 0 && <span className="font-normal text-ink3 tabular-nums">{open.length}</span>}
          </h2>
          {done.length > 0 && (
            <button onClick={() => setShowDone(!showDone)} className="text-[12px] text-ink3 hover:text-ink2">
              {showDone ? 'Hide done' : `Done · ${done.length}`}
            </button>
          )}
        </div>
        {bare && form}

        <div ref={nav} className={cx(!bare && 'mt-1.5')}>
          {open.length > 0 && (
            <ul aria-label="To-dos">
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
          {!bare && form}
          {t.list && !open.length && !code.length && !bare && (
            <p className="mt-1 text-[12px] text-ink3">Nothing to do. TODO comments you add in code show up here too.</p>
          )}

          {showDone && done.length > 0 && (
            <>
              <div className="mt-3 flex items-center justify-between text-[12px] text-ink3">
                <span>Done</span>
                <button onClick={() => void t.run({ op: 'clear-done' })} className="hover:text-del">
                  Clear done
                </button>
              </div>
              <ul aria-label="Done">
                {done.map((x) => (
                  <TodoRow key={x.id} todo={x} run={t.run} />
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {code.length > 0 && (
        <section
          aria-label="TODO comments in your code"
          className="rounded-xl border border-dashed border-line px-[18px] py-2.5"
        >
          <button
            onClick={() => setCodeOpen(!codeOpen)}
            aria-expanded={codeOpen}
            className="flex w-full items-center gap-2 text-left text-[12px] text-ink2 hover:text-ink"
          >
            <Code2 size={13} className="text-ink3" />
            <span className="flex-1">
              {code.length} TODO {code.length === 1 ? 'comment' : 'comments'} in your code
            </span>
            <span className="text-ink3">{codeOpen ? 'Hide' : 'Show'}</span>
            {codeOpen ? (
              <ChevronDown size={13} className="text-ink3" />
            ) : (
              <ChevronRight size={13} className="text-ink3" />
            )}
          </button>
          {codeOpen && (
            <ul className="mt-1.5">
              {code.map((c) => (
                <CodeRow
                  key={`${c.repoId}:${c.path}:${c.line}`}
                  todo={c}
                  onAdd={() => addCode(c)}
                  onTicket={jira ? () => codeTicket(c) : undefined}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {making && (
        <TicketDialog
          summary={making.summary}
          description={making.description}
          todoId={making.todoId}
          onCreated={making.created}
          onClose={() => setMaking(null)}
        />
      )}
    </>
  )
}
