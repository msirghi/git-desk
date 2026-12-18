// Jira: settings, your issues, one issue, moving it, and starting work on it in a repository.
import {
  branchFor,
  commentText,
  createIssue,
  jiraIssue,
  jiraIssues,
  jiraLinks,
  jiraMe,
  jiraSettings,
  myJiraIssues,
  saveJiraSettings,
  startIssue,
  transitionIssue,
  updateDraft,
  writeTaskFile,
} from '../jira.ts'
import { summarize } from '../repos.ts'
import { get, obj, optText, post, repoPost, str, text, type Route } from '../router.ts'
import { ticketLookup } from '../ticket.ts'
import { updateTodo } from '../todos.ts'

/** "A-1, B-2" → ["A-1", "B-2"] */
const list = (v: string | null) =>
  (v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

export const jiraRoutes: Route[] = [
  get('/api/jira/settings', () => jiraSettings()),
  get('/api/jira/mine', (c) => myJiraIssues(c.q.get('view') === 'open' ? 'open' : 'sprint')),
  get('/api/jira/issues', (c) => jiraIssues(list(c.q.get('keys')))),
  get('/api/jira/issue', (c) => jiraIssue(c.q.get('key') ?? '')),
  get('/api/jira/links', (c) => jiraLinks(list(c.q.get('keys')))),
  get('/api/jira/update-draft', async (c) => ({ text: await updateDraft(c.q.get('key') ?? '') })),
  get('/api/jira/branch-name', (c) => ({ branch: branchFor(c.q.get('key') ?? '', c.q.get('summary') ?? '') })),

  post('/api/jira/settings', (c) => {
    const b = c.body
    const moves = obj(b.moves)
    return saveJiraSettings({
      site: optText(b.site),
      email: optText(b.email),
      token: optText(b.token),
      branchFormat: optText(b.branchFormat),
      commitKey: typeof b.commitKey === 'boolean' ? b.commitKey : undefined,
      moves: moves
        ? { start: optText(moves.start), pull: optText(moves.pull), merge: optText(moves.merge) }
        : undefined,
      clear: b.clear === true,
    })
  }),
  post('/api/jira/test', () => jiraMe()),
  post('/api/jira/create', async (c) => {
    const b = c.body
    const key = await createIssue({
      project: str(b.project, 'project'),
      summary: str(b.summary, 'summary'),
      description: text(b.description),
      parent: text(b.parent) || undefined,
    })
    const todo = text(b.todoId) ? updateTodo(text(b.todoId), { issueKey: key }) : null
    return { key, todo }
  }),
  post('/api/jira/comment', async (c) => {
    await commentText(str(c.body.key, 'key'), str(c.body.text, 'text'))
    return { ok: true }
  }),
  post('/api/jira/transition', async (c) => {
    await transitionIssue(str(c.body.key, 'key'), str(c.body.id, 'id'))
    return jiraIssue(str(c.body.key, 'key'))
  }),

  get('/api/ticket', (c) => ticketLookup(c.q.get('key') ?? '')),

  repoPost('jira-start', async (repo, c) => {
    const b = c.body
    return startIssue(repo, {
      key: str(b.key, 'key'),
      base: text(b.base) || (await summarize(repo)).base,
      worktree: b.worktree === true,
      taskFile: b.taskFile === true,
      branch: optText(b.branch),
    })
  }),
  repoPost('task-file', async (repo, c) => ({ file: await writeTaskFile(repo, str(c.body.key, 'key')) })),
]
