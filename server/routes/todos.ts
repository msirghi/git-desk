// The to-do list, and TODO comments found in the code.
import { HttpError, get, obj, post, str, type Route } from './router.ts'
import { addTodo, clearDone, codeTodos, moveTodo, removeTodo, todos, updateTodo } from '../todos/index.ts'

export const todoRoutes: Route[] = [
  get('/api/code-todos', () => codeTodos()),
  get('/api/todos', () => todos()),
  post('/api/todos', (c) => {
    const b = c.body
    const id = () => str(b.id, 'id')
    if (b.op === 'add') {
      const src = obj(b.source)
      const source = src
        ? {
            repoId: str(src.repoId, 'repoId'),
            repoName: str(src.repoName, 'repoName'),
            path: str(src.path, 'path'),
            line: Number(src.line) || 1,
          }
        : undefined
      addTodo(str(b.text, 'text'), source, typeof b.issueKey === 'string' ? b.issueKey : undefined)
    } else if (b.op === 'update')
      updateTodo(id(), {
        text: typeof b.text === 'string' ? b.text : undefined,
        done: typeof b.done === 'boolean' ? b.done : undefined,
      })
    else if (b.op === 'remove') removeTodo(id())
    else if (b.op === 'clear-done') clearDone()
    else if (b.op === 'move') moveTodo(id(), typeof b.before === 'string' ? b.before : null)
    else throw new HttpError(400, 'Unknown operation')
    return todos()
  }),
]
