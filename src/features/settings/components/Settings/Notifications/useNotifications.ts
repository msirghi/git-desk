import { useState } from 'react'

import { quietOn, setQuiet } from '../../../../../lib/agentQuiet'
import { notifyOn, setNotify } from '../../../../../lib/desktopNotify'

export function useNotifications() {
  const [on, setOn] = useState(notifyOn)
  const [denied, setDenied] = useState(false)
  const [quiet, setQuietState] = useState(quietOn)
  const changeNotifications = async (checked: boolean) => {
    const enabled = await setNotify(checked)
    setOn(enabled)
    setDenied(checked && !enabled)
  }
  const changeQuiet = (checked: boolean) => {
    setQuiet(checked)
    setQuietState(checked)
  }
  return { on, denied, quiet, changeNotifications, changeQuiet }
}
