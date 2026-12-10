// Start Git Desk when you log in, in the background, so it is always there.
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'

export function Autostart() {
  const [state, setState] = useState<{ supported: boolean; on: boolean } | null>(null)
  useEffect(() => {
    api.autostart().then(setState, () => setState(null))
  }, [])
  if (!state?.supported) return null
  return (
    <label className="mt-4 flex cursor-pointer items-start gap-2 text-[13px]">
      <input
        type="checkbox"
        className="mt-0.5 accent-acc"
        checked={state.on}
        onChange={(e) =>
          api.setAutostart(e.target.checked).then(
            (s) => {
              setState(s)
              notify(s.on ? 'Git Desk will start when you log in' : 'Git Desk won’t start at login')
            },
            (err) => notify(errorText(err), 'error'),
          )
        }
      />
      <span>
        Start Git Desk when I log in
        <span className="block text-[12px] text-ink3">
          In the background, without opening a tab: the app or a bookmark finds it running.
        </span>
      </span>
    </label>
  )
}
