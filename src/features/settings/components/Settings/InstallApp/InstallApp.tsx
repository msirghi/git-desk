import { Download } from 'lucide-react'

import { useInstall } from '../../../../../lib/install'
import { Button } from '../../../../../ui'

import { Autostart } from '../../../../../pages/settings/Autostart'

export function InstallApp() {
  const [state, install] = useInstall()
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">App</h2>
      {state === 'installed' ? (
        <p className="mt-1 text-[13px] text-ink2">Running as an installed app.</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-ink2">
            Install Reef as an app: its own window and Dock / taskbar icon, no browser tabs. It needs Reef running: it
            starts when you log in, or with <code className="font-mono">reef</code>.
          </p>
          {state === 'available' ? (
            <Button kind="primary" className="mt-3" onClick={() => void install()}>
              <Download size={14} /> Install Reef
            </Button>
          ) : (
            <p className="mt-2 text-[13px] text-ink3">
              In Chrome or Edge: the install icon at the right of the address bar, or menu → Cast, save and share →
              Install page as app. In Safari: File → Add to Dock.
            </p>
          )}
        </>
      )}
      <Autostart />
    </section>
  )
}
