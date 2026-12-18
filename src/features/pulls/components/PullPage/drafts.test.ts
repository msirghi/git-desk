import { expect, it } from 'vitest'

import type { DraftComment, PullComment } from '../../../../../shared/types/index.ts'

import { commentsOnLine, keyOf, threadsOf } from './drafts'

it('only creates a comment row for the exact file, side and line', () => {
  const draft: DraftComment = { path: 'app.ts', side: 'RIGHT', line: 3, body: 'draft' }
  const existing: PullComment = {
    id: 1,
    path: 'app.ts',
    side: 'LEFT',
    line: 3,
    body: 'old line',
    author: 'test',
    createdAt: '2026-01-01',
  }
  const threads = new Map([[keyOf(existing.path, existing.side, existing.line), [existing]]])
  expect(commentsOnLine(threads, [draft], null, 'app.ts', { type: 'add', newNo: 2, text: '' })).toBeNull()
  expect(commentsOnLine(threads, [draft], null, 'app.ts', { type: 'add', newNo: 3, text: '' })?.mineHere).toEqual([
    draft,
  ])
  expect(commentsOnLine(threads, [draft], null, 'app.ts', { type: 'del', oldNo: 3, text: '' })?.existing).toEqual([
    existing,
  ])
  expect(threadsOf([{ ...existing, id: 2, replyTo: 1 }, existing])[0].map((c) => c.id)).toEqual([1, 2])
})
