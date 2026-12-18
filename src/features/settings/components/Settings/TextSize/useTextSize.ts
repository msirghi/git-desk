import { useEffect, useState } from 'react'

import {
  codeSize,
  termSize,
  TERM_SIZE_EVENT,
  uiScale,
  setCodeSize,
  setUiScale,
  setTermSize,
} from '../../../../../lib/appearance'

export function useTextSize() {
  const [code, setCode] = useState(codeSize)
  const [ui, setUi] = useState(uiScale)
  const [term, setTerm] = useState(termSize)
  // ⌘+ / ⌘− in a terminal change it too
  useEffect(() => {
    const sync = () => setTerm(termSize())
    window.addEventListener(TERM_SIZE_EVENT, sync)
    return () => window.removeEventListener(TERM_SIZE_EVENT, sync)
  }, [])
  return {
    code,
    ui,
    term,
    changeCode: (n: number) => {
      setCodeSize(n)
      setCode(n)
    },
    changeUi: (n: number) => {
      setUiScale(n)
      setUi(n)
    },
    changeTerm: setTermSize,
  }
}
