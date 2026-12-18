import { useRef, useState, type KeyboardEvent } from 'react'

import type { TodoRowProps } from './types'

export function useTodoRow(todo: TodoRowProps['todo'], run: TodoRowProps['run'], order: TodoRowProps['order']) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(todo.text)
  const cancelled = useRef(false)
  const begin = () => {
    cancelled.current = false
    setText(todo.text)
    setEditing(true)
  }
  const finish = () => {
    setEditing(false)
    if (!cancelled.current && text.trim() && text !== todo.text) void run({ op: 'update', id: todo.id, text })
    else setText(todo.text)
  }
  const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
    if (e.key === 'Escape') {
      cancelled.current = true
      setText(todo.text)
      setEditing(false)
    }
  }
  const onOrderKey = (e: KeyboardEvent<HTMLLIElement>) => {
    if (order && !editing) order.onKey(todo.id, e)
  }
  return {
    editing,
    text,
    setText,
    begin,
    finish,
    onEditKey,
    onOrderKey,
    setDone: (done: boolean) => void run({ op: 'update', id: todo.id, done }),
    remove: () => void run({ op: 'remove', id: todo.id }),
  }
}
