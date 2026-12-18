import { api } from '../../../../lib/api'
import { editor } from '../../../../lib/editor'
import { errorText, notify } from '../../../../lib/notify'

export const openCode = (s: { repoId: string; path: string; line: number }) =>
  api.open(s.repoId, s.path, s.line, editor()).catch((e) => notify(errorText(e), 'error'))

export const where = (s: { repoName: string; path: string; line: number }) => `${s.repoName} · ${s.path}:${s.line}`
