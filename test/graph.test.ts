// Lanes of the commit graph (src/lib/graph.ts).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { graphRows } from '../src/lib/graph.ts'

const c = (hash: string, ...parents: string[]) => ({ hash, parents })

describe('graphRows', () => {
  it('keeps a straight history in one lane', () => {
    assert.deepEqual(graphRows([c('A', 'B'), c('B', 'C'), c('C')]), [
      { col: 0, through: [], into: [], out: [0], width: 1 },
      { col: 0, through: [], into: [0], out: [0], width: 1 },
      { col: 0, through: [], into: [0], out: [], width: 1 },
    ])
  })

  it('opens a second lane for a merge and joins it back at the shared parent', () => {
    assert.deepEqual(graphRows([c('M', 'A', 'F'), c('F', 'A'), c('A')]), [
      { col: 0, through: [], into: [], out: [0, 1], width: 2 },
      { col: 1, through: [[0, 0]], into: [1], out: [0], width: 2 },
      { col: 0, through: [], into: [0], out: [], width: 1 },
    ])
  })

  it('puts a second branch tip beside the first and joins their common parent', () => {
    assert.deepEqual(graphRows([c('X', 'Y'), c('Z', 'Y'), c('Y')]), [
      { col: 0, through: [], into: [], out: [0], width: 1 },
      { col: 1, through: [[0, 0]], into: [], out: [0], width: 2 },
      { col: 0, through: [], into: [0], out: [], width: 1 },
    ])
  })

  it('returns no rows for no commits', () => {
    assert.deepEqual(graphRows([]), [])
  })
})
