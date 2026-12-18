import { useState } from 'react'

import type { CodeTodo, Todo } from '../../../../../shared/types/index.ts'

import { jiraOn, useJiraSettings } from '../../../../lib/jira'
import { useListNav } from '../../../../lib/useListNav'
import { useReorder } from '../../../../lib/useReorder'

import { addTodo, sameSource, useTodos } from '../../hooks/useTodos'

import { where } from './source'

type Making = {
  summary: string
  description: string
  todoId?: string
  created: (key: string) => Promise<void> | void
}

export function useTodoList(version: number) {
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

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    void t.run({ op: 'add', text })
    setText('')
  }
  const codeSource = (c: CodeTodo) => ({ repoId: c.repoId, repoName: c.repoName, path: c.path, line: c.line })
  const addCode = (c: CodeTodo) => void addTodo(c.text, codeSource(c))
  const codeTicket = (c: CodeTodo) =>
    setMaking({
      summary: c.text,
      description: `Found in ${where(c)} (branch ${c.branch})`,
      created: (key) => addTodo(c.text, codeSource(c), key),
    })

  // Nothing at all yet: one line, the title and the field side by side.
  const bare = !!t.list && !open.length && !code.length && !done.length

  return {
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
  }
}
