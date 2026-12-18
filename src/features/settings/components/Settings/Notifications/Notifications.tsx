import { notifySupported } from '../../../../../lib/desktopNotify'

import { useNotifications } from './useNotifications'

export function Notifications() {
  const { on, denied, quiet, changeNotifications, changeQuiet } = useNotifications()
  if (!notifySupported()) return null
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Notifications</h2>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={on}
          className="accent-acc"
          onChange={(e) => void changeNotifications(e.target.checked)}
        />
        Desktop notifications: a review is requested from you, checks fail on your pull request, it is approved or
        changes are requested
      </label>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={quiet}
          disabled={!on}
          className="accent-acc"
          onChange={(e) => changeQuiet(e.target.checked)}
        />
        When an agent goes quiet: files in a repository changed for a while, then nothing for 2 minutes
      </label>
      <p className="mt-1 text-[12px] text-ink3">They come while Reef is open in a tab or as the installed app.</p>
      {denied && (
        <p className="mt-2 text-[12px] text-del">The browser blocked notifications: allow them in the site settings.</p>
      )}
    </section>
  )
}
