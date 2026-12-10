// Your to-do list, shown on the start page: things you write down, TODO comments an agent
// (or you) added in the code, notes from a review. Kept in ~/.git-desk/todos.json.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { CodeTodo, Todo } from '../shared/types.ts'
import { GitError, gitMaybe } from './git.ts'
import { baseBranch, listRepos, type RepoRef } from './repos.ts'
import { HOME_DIR } from './store.ts'

const FILE = join(HOME_DIR, 'todos.json')
const MAX = 500

function read(): Todo[] {
  if (!existsSync(FILE)) return []
  try {
    const list: unknown = JSON.parse(readFileSync(FILE, 'utf8'))
    return Array.isArray(list) ? (list as Todo[]) : []
  } catch {
    return []
  }
}

function write(list: Todo[]) {
  writeFileSync(FILE, JSON.stringify(list.slice(0, MAX), null, 2), { mode: 0o600 })
}

export const todos = () => read()

function find(list: Todo[], id: string): Todo {
  const t = list.find((x) => x.id === id)
  if (!t) throw new GitError('That to-do is gone')
  return t
}

export function addTodo(text: string, source?: Todo['source'], issueKey?: string): Todo {
  const clean = text.trim().slice(0, 500)
  if (!clean) throw new GitError('Write what to do')
  const list = read()
  if (source) {
    const same = list.find(
      (t) => !t.done && t.source?.repoId === source.repoId && t.source.path === source.path && t.text === clean,
    )
    if (same) return same
  }
  const todo: Todo = {
    id: randomBytes(6).toString('hex'),
    text: clean,
    done: false,
    createdAt: new Date().toISOString(),
    ...(source ? { source } : {}),
    ...(issueKey ? { issueKey } : {}),
  }
  write([todo, ...list])
  return todo
}

export function updateTodo(id: string, change: { text?: string; done?: boolean; issueKey?: string }): Todo {
  const list = read()
  const t = find(list, id)
  if (typeof change.text === 'string') {
    if (!change.text.trim()) throw new GitError('Write what to do')
    t.text = change.text.trim().slice(0, 500)
  }
  if (typeof change.done === 'boolean') {
    t.done = change.done
    if (change.done) t.doneAt = new Date().toISOString()
    else delete t.doneAt
  }
  if (typeof change.issueKey === 'string') t.issueKey = change.issueKey
  write(list)
  return t
}

export function removeTodo(id: string) {
  write(read().filter((t) => t.id !== id))
}

export function clearDone() {
  write(read().filter((t) => !t.done))
}

/** Moves a to-do to a new place in the list. */
export function moveTodo(id: string, before: string | null) {
  const list = read()
  const t = find(list, id)
  const rest = list.filter((x) => x !== t)
  const at = before ? rest.findIndex((x) => x.id === before) : rest.length
  rest.splice(at < 0 ? rest.length : at, 0, t)
  write(rest)
}

// ---- TODO comments in the code ---------------------------------------------------------

const MARK = /\b(TODO|FIXME|HACK)\b(?:\([^)]*\))?(?::|\s|$)(.*)$/
const tidy = (m: RegExpExecArray) => {
  const rest = m[2].replace(/\s*(\*\/|-->|#\})\s*$/, '').trim()
  return (rest ? `${m[1]}: ${rest}` : m[1]).slice(0, 200)
}

async function codeTodosOf(repo: RepoRef): Promise<CodeTodo[]> {
  const branch = (await gitMaybe(repo.path, ['symbolic-ref', '--short', 'HEAD']))?.trim() ?? ''
  if (!(await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', 'HEAD']))) return []
  const base = await baseBranch(repo.path).catch(() => '')
  // Lines added on this branch (since it left the base) and not yet committed.
  let from = 'HEAD'
  if (base && branch && branch !== base) {
    const ref = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `origin/${base}`]))
      ? `origin/${base}`
      : base
    from = (await gitMaybe(repo.path, ['merge-base', 'HEAD', ref]))?.trim() || 'HEAD'
  }
  const out: CodeTodo[] = []
  const add = (path: string, line: number, text: string) => {
    const m = MARK.exec(text)
    if (m && out.length < 100) out.push({ repoId: repo.id, repoName: repo.name, branch, path, line, text: tidy(m) })
  }
  const diff = await gitMaybe(repo.path, ['diff', '-U0', '--no-color', '--no-ext-diff', '--no-renames', from, '--'])
  let path = ''
  let line = 0
  for (const l of (diff ?? '').split('\n')) {
    if (l.startsWith('+++ ')) path = l.startsWith('+++ b/') ? l.slice(6) : ''
    else if (l.startsWith('@@')) line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0)
    else if (l.startsWith('+') && path) add(path, line++, l.slice(1))
    else if (l.startsWith(' ')) line++
  }
  // New files git doesn't track yet.
  const untracked = await gitMaybe(repo.path, ['ls-files', '--others', '--exclude-standard', '-z'])
  for (const p of (untracked ?? '').split('\0').filter(Boolean).slice(0, 200)) {
    const full = join(repo.path, p)
    const s = await stat(full).catch(() => null)
    if (!s?.isFile() || s.size > 512 * 1024) continue
    const text = await readFile(full, 'utf8').catch(() => '')
    if (text.includes('\0')) continue
    text.split('\n').forEach((l, i) => add(p, i + 1, l))
  }
  return out
}

/** TODO / FIXME / HACK comments added on each repository's current branch or not yet committed. */
export async function codeTodos(): Promise<CodeTodo[]> {
  const lists = await Promise.all(listRepos().map((r) => codeTodosOf(r).catch(() => [])))
  return lists.flat()
}
