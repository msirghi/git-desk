import { describe, expect, it } from 'vitest'

import { fitMenu } from './useContextMenu'

const screen = { width: 1000, height: 800 }
const size = { width: 240, height: 160 }

describe('fitMenu', () => {
  it('opens below and right of the pointer where there is room', () => {
    expect(fitMenu({ x: 100, y: 100 }, size, screen)).toEqual({ left: 100, top: 100 })
  })
  it('opens above the pointer near the bottom', () => {
    expect(fitMenu({ x: 100, y: 780 }, size, screen)).toEqual({ left: 100, top: 620 })
  })
  it('stays on screen when the pointer is past its edge', () => {
    expect(fitMenu({ x: 990, y: 1021 }, size, screen)).toEqual({ left: 752, top: 632 })
  })
})
