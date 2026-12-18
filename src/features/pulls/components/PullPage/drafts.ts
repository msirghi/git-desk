import type { DiffLine, DraftComment, PullComment } from '../../../../../shared/types/index.ts'

import { asObject, useStored, writeStored } from '../../../../lib/storage'

export const sideOf = (l: DiffLine): DraftComment['side'] => (l.type === 'del' ? 'LEFT' : 'RIGHT')
export const lineOf = (l: DiffLine) => (l.type === 'del' ? l.oldNo : l.newNo) ?? 0
export const keyOf = (path: string, side: string, line: number) => `${path}:${side}:${line}`

export interface Drafts {
  body: string
  comments: DraftComment[]
}

const NO_DRAFTS: Drafts = { body: '', comments: [] }
const asDrafts = (v: unknown): Drafts | undefined => {
  const d = asObject<Partial<Drafts>>(v)
  return d && typeof d.body === 'string' && Array.isArray(d.comments) ? (d as Drafts) : undefined
}

export function useDrafts(storageKey: string) {
  const [drafts] = useStored<Drafts>(storageKey, NO_DRAFTS, { parse: asDrafts })
  // nothing written is not kept
  const save = (next: Drafts) => writeStored(storageKey, next.body || next.comments.length ? next : null)
  return [drafts, save] as const
}

/** Comments on one line, grouped into threads (first comment, then its replies). */
export function threadsOf(comments: PullComment[]): PullComment[][] {
  const groups = new Map<number, PullComment[]>()
  for (const c of comments.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const root = c.replyTo ?? c.id
    groups.set(root, [...(groups.get(root) ?? []), c])
  }
  return [...groups.values()].map((g) => g.toSorted((a, b) => Number(!!a.replyTo) - Number(!!b.replyTo)))
}

/** A line without comments must not create an empty row in the diff. */
export function commentsOnLine(
  threads: Map<string, PullComment[]>,
  drafts: DraftComment[],
  editing: Pick<DraftComment, 'path' | 'side' | 'line'> | null,
  path: string,
  diff: DiffLine,
) {
  const line = lineOf(diff)
  if (!line) return null
  const key = keyOf(path, sideOf(diff), line)
  const existing = threads.get(key) ?? []
  const mineHere = drafts.filter((comment) => keyOf(comment.path, comment.side, comment.line) === key)
  const isEditing = editing !== null && keyOf(editing.path, editing.side, editing.line) === key
  return existing.length || mineHere.length || isEditing ? { existing, mineHere, isEditing } : null
}
