// A quiet line on the home page when a newer release is out. Updating swaps the app in
// ~/.git-desk/app, the server restarts itself, and the page reloads once it is back.
import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { api, type ReleaseInfo } from '../lib/api'
import { Button } from '../ui'

export function UpdateBanner({ onError }: { onError: (message: string) => void }) {
  const [info, setInfo] = useState<ReleaseInfo | null>(null)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    api
      .release()
      .then(setInfo)
      .catch(() => {})
  }, [])

  if (!info?.updateAvailable || !info.latest) return null

  const update = async () => {
    setUpdating(true)
    try {
      const { version } = await api.update()
      // The server restarts on the new version: wait for it, then reload.
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 1000))
        const now = await api.release().catch(() => null)
        if (now?.current === version) return location.reload()
      }
      onError('Updated, but the app did not come back. Run git-desk in the terminal.')
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    }
    setUpdating(false)
  }

  return (
    <div className="mb-8 flex items-center justify-between gap-4 rounded-xl bg-acc-soft px-4 py-3 text-[13px]">
      <span className="flex items-center gap-2 text-acc">
        <Sparkles size={15} />
        Git Desk {info.latest} is available
        <span className="text-ink3">· you have {info.current}</span>
      </span>
      {info.canUpdate ? (
        <Button kind="primary" className="h-7" disabled={updating} onClick={() => void update()}>
          {updating && <Loader2 size={14} className="animate-spin" />}
          {updating ? 'Updating…' : 'Update'}
        </Button>
      ) : (
        <code className="font-mono text-[12px] text-ink2">git-desk update</code>
      )}
    </div>
  )
}
