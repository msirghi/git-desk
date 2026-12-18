// Notes for the agent, and the message they become when copied.
import type { RepoSummary } from '../../shared/types/index.ts'

export interface Note {
  path: string
  line: number
  side: 'old' | 'new'
  code: string
  text: string
}

/** The message the agent gets: every note with its file, line and the code it is about. */
export function notesText(repo: RepoSummary, notes: Note[]): string {
  const sorted = notes.toSorted((a, b) => a.path.localeCompare(b.path) || a.line - b.line)
  const items = sorted.map((n, i) => {
    const at = `${n.path}:${n.line}${n.side === 'old' ? ' (removed line)' : ''}`
    const code = n.code.trim() ? `\n   Code: \`${n.code.trim()}\`` : ''
    return `${i + 1}. ${at}${code}\n   ${n.text.replace(/\n/g, '\n   ')}`
  })
  return `Review notes on the uncommitted changes in ${repo.name} (branch ${repo.branch}). Please address each one:\n\n${items.join('\n\n')}\n`
}
