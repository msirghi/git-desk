// The to-do list's state: your to-dos (on the server, ~/.git-desk/todos.json) and the
// TODO comments added in your repositories, read again when the repositories change.
import { useCallback, useEffect } from 'react'

import type { CodeTodo, Todo } from '../../../../../shared/types/index.ts'

import { api, type TodoOp, useApi } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'

const CHANGED = 'git-desk:todos-changed'

/** Adds a to-do from anywhere (a review note, a code comment); the list on the start page updates. */
export async function addTodo(text: string, source?: Todo['source'], issueKey?: string) {
  await api.todo({ op: 'add', text, source, issueKey })
  window.dispatchEvent(new Event(CHANGED))
}

export const sameSource = (t: Todo, c: CodeTodo) =>
  t.source?.repoId === c.repoId && t.source.path === c.path && t.text === c.text

export function useTodos(version: number) {
  const todos = useApi(() => api.todos(), [], { onError: (m) => notify(m, 'error') })
  const { data: list, setData: setList, reload } = todos
  // another part of the page added one
  useEffect(() => {
    window.addEventListener(CHANGED, reload)
    return () => window.removeEventListener(CHANGED, reload)
  }, [reload])

  const code: CodeTodo[] | null = useApi(() => api.codeTodos().catch(() => []), [version]).data

  const run = useCallback(
    async (op: TodoOp) => {
      // show the change at once; the server's list replaces it
      setList((l) => (l ? optimistic(l, op) : l))
      try {
        setList(await api.todo(op))
      } catch (e) {
        notify(errorText(e), 'error')
        reload()
      }
    },
    [reload, setList],
  )

  return { list, code, run, reload }
}

function optimistic(l: Todo[], op: TodoOp): Todo[] {
  if (op.op === 'update') return l.map((t) => (t.id === op.id ? { ...t, ...op, id: t.id } : t))
  if (op.op === 'remove') return l.filter((t) => t.id !== op.id)
  if (op.op === 'clear-done') return l.filter((t) => !t.done)
  if (op.op === 'move') {
    const t = l.find((x) => x.id === op.id)
    if (!t) return l
    const rest = l.filter((x) => x !== t)
    const at = op.before ? rest.findIndex((x) => x.id === op.before) : -1
    rest.splice(at < 0 ? rest.length : at, 0, t)
    return rest
  }
  return l
}
