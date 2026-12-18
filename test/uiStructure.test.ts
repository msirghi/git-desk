import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { it } from 'node:test'

it('keeps every production React component file within the 300-line cap', () => {
  const root = new URL('../src/', import.meta.url)
  const oversized = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx'))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => readFileSync(file, 'utf8').trimEnd().split('\n').length > 300)
  assert.deepEqual(oversized, [])
})
