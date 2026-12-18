import assert from 'node:assert/strict'
import { test } from 'node:test'

// @ts-expect-error -- a plain .mjs script, no types
import { changesOf, parseLog, releaseNotes } from '../scripts/releaseNotes.mjs'

const log = (...commits: [string, string?][]) => commits.map(([s, b = '']) => `${s}\x1f${b}\x1e`).join('\n')

test('only feat and fix make the notes, without their prefix', () => {
  const commits = parseLog(
    log(
      ['feat: right-click Settings to update'],
      ['fix(pulls): the list keeps its filter'],
      ['refactor: one storage layer'],
      ['docs: Reef and git-desk'],
      ['test: cover the parsers'],
      ['chore: release v0.48.2'],
      ['Merge pull request #1 from msirghi/refactor/architecture', 'Architecture clean-up'],
    ),
  )
  assert.equal(changesOf(commits), '- Right-click Settings to update\n- The list keeps its filter')
})

test('a change keeps the first paragraph of its description, not the technical rest', () => {
  const commits = parseLog(
    log([
      'feat: right-click Settings to update',
      'The menu checks GitHub as it opens\nand installs on the spot.\n\nThe logic lives in lib/useContextMenu.\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
    ]),
  )
  assert.equal(
    changesOf(commits),
    '- **Right-click Settings to update**\n\n  The menu checks GitHub as it opens\n  and installs on the spot.\n',
  )
})

test('the trailer alone is no description', () => {
  const commits = parseLog(log(['fix: toasts share one', 'Co-Authored-By: Claude <noreply@anthropic.com>']))
  assert.equal(changesOf(commits), '- Toasts share one')
})

test('a release with nothing a user sees says so, and always how to update', () => {
  const notes = releaseNotes(parseLog(log(['refactor: split ui.tsx'])))
  assert.match(notes, /^- Improvements under the hood\n/)
  assert.match(notes, /^Update: `reef update`/m)
})
