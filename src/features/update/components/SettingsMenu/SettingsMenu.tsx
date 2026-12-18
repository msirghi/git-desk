// Right-click Settings (in the sidebar, wide or narrow) to see whether a newer Reef is out and
// install it on the spot, without opening Settings.
import { Download, Loader2, RefreshCw, Settings } from 'lucide-react'
import { MENU_ITEM, MenuLine } from '../../../../components/MenuButton'
import { cx } from '../../../../lib/format'
import { placeMenu, useContextMenu } from '../../../../lib/useContextMenu'
import { useUpdate } from '../../hooks/useUpdate'
import { UpdateStatus } from './UpdateStatus'

const W = 240
const H = 170

const pickSettings = (target: HTMLElement) => (target.closest('a[href="#/settings"]') ? true : null)

export function SettingsMenu() {
  const { at, box, close } = useContextMenu(pickSettings)
  if (!at) return null
  return (
    <div
      ref={box}
      role="menu"
      aria-label="Settings and updates"
      style={{ ...placeMenu(at, W, H), width: W }}
      className="fixed z-[60] rounded-lg border border-line bg-surface p-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* mounted on each opening, so every right-click asks GitHub afresh */}
      <MenuItems onClose={close} />
    </div>
  )
}

function MenuItems({ onClose }: { onClose: () => void }) {
  const u = useUpdate({ fresh: true })
  const item = cx(MENU_ITEM, 'focus:bg-sunken disabled:opacity-50')
  const canInstall = !!u.info?.updateAvailable && u.info.canUpdate
  return (
    <>
      <UpdateStatus update={u} />
      {canInstall && (
        <button role="menuitem" className={cx(item, 'font-medium')} disabled={u.updating} onClick={u.update}>
          {u.updating ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} className="!text-acc" />}
          {u.updating ? 'Updating…' : `Update to ${u.info?.latest}`}
        </button>
      )}
      <button role="menuitem" className={item} disabled={u.checking || u.updating} onClick={() => void u.check()}>
        <RefreshCw size={14} /> Check for updates
      </button>
      <MenuLine />
      <button
        role="menuitem"
        className={item}
        onClick={() => {
          onClose()
          location.hash = '/settings'
        }}
      >
        <Settings size={14} /> Open Settings
      </button>
    </>
  )
}
