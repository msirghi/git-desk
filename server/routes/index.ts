// Every API route, by area. Paths are unique per method (test/routes.test.ts checks it).
import type { Route } from './router.ts'
import { appRoutes } from './app.ts'
import { fileRoutes } from './files.ts'
import { jiraRoutes } from './jira.ts'
import { pullRoutes } from './pulls.ts'
import { repoRoutes } from './repo.ts'
import { terminalRoutes } from './terminals.ts'
import { todoRoutes } from './todos.ts'
import { undoRoutes } from './undo.ts'
import { workRoutes } from './work.ts'

export const ROUTES: Route[] = [
  ...appRoutes,
  ...terminalRoutes,
  ...todoRoutes,
  ...jiraRoutes,
  ...pullRoutes,
  ...repoRoutes,
  ...fileRoutes,
  ...undoRoutes,
  ...workRoutes,
]
export { HttpError, dispatch, send } from './router.ts'
