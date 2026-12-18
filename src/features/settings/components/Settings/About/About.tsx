import { Loader2, RefreshCw } from 'lucide-react'

import { Button } from '../../../../../ui'

import { Changelog } from '../../../../../pages/settings/Changelog'
import { useUpdate } from '../../../../update'

export function About() {
  const { info, checking, error, updating, checks, check, update } = useUpdate()

  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">About</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink2">
        <span>Reef {info?.current ?? '…'}</span>
        {info &&
          (info.updateAvailable ? (
            <span className="flex flex-wrap items-center gap-2 text-acc">
              {info.latest} is available
              {info.canUpdate ? (
                <Button kind="primary" className="h-7" disabled={updating} onClick={update}>
                  {updating && <Loader2 size={13} className="animate-spin" />}
                  {updating ? 'Updating…' : `Update to ${info.latest}`}
                </Button>
              ) : (
                <span className="text-ink2">
                  — run <code className="font-mono">reef update</code>
                </span>
              )}
            </span>
          ) : (
            info.latest && <span>Up to date</span>
          ))}
        {error && !checking && <span className="text-del">Can't check for updates: {error}</span>}
        <Button kind="ghost" className="h-7 px-2 text-[12px]" disabled={checking} onClick={() => void check()}>
          {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Check for updates
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-ink3">
        Settings, “Viewed” marks and sign-in live in <code className="font-mono">~/.git-desk</code>.
      </p>
      <Changelog current={info?.current} refresh={checks} />
    </section>
  )
}
