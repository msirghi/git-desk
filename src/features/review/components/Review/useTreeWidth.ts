import { useRef, useState } from 'react'

import { asBool, asNumber, readStored, useStored, writeStored } from '../../../../lib/storage'

const WIDTH_KEY = 'git-desk:tree-width'
const HIDDEN_KEY = 'git-desk:tree-hidden'
const MIN = 180
const MAX = 640

export function useTreeWidth() {
  // the width follows the pointer as state, and is kept when the drag ends
  const [width, setWidth] = useState(() => readStored(WIDTH_KEY, 300, { parse: asNumber }) || 300)
  const [hidden, setHidden] = useStored(HIDDEN_KEY, false, { parse: asBool })
  const drag = useRef<{ x: number; w: number } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    drag.current = { x: e.clientX, w: width }
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    const w = Math.min(MAX, Math.max(MIN, drag.current.w + e.clientX - drag.current.x))
    setWidth(w)
  }
  const onPointerUp = () => {
    if (!drag.current) return
    drag.current = null
    writeStored(WIDTH_KEY, width)
  }
  const toggle = () => setHidden(!hidden)
  return { width, hidden, toggle, handle: { onPointerDown, onPointerMove, onPointerUp } }
}
