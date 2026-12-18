// Terminals: listing, opening and closing them. The stream itself is a WebSocket (http.ts).
import { findRepo } from '../repos.ts'
import { HttpError, get, post, str, type Route } from '../router.ts'
import { closeTerminal, listTerminals, openTerminal, terminalTicket, terminalsSupported } from '../terminal.ts'

export const terminalRoutes: Route[] = [
  get('/api/terminals', (c) => ({
    supported: terminalsSupported(),
    terminals: listTerminals(c.q.get('repo') ?? undefined),
  })),
  post('/api/terminals', async (c) => {
    const b = c.body
    if (b.op === 'open') return openTerminal(await findRepo(str(b.repoId, 'repoId')), b.cols, b.rows, b.run)
    if (b.op === 'ticket') return { ticket: terminalTicket(str(b.id, 'id')) }
    if (b.op === 'close') {
      closeTerminal(str(b.id, 'id'))
      return { ok: true }
    }
    throw new HttpError(400, 'Unknown operation')
  }),
]
