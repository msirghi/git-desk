import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import type { CommitHit } from '../shared/types.ts'
import { Home } from './pages/Home'
import { RepoPage } from './pages/RepoPage'
import { BranchDialog, Empty, Toasts } from './ui'
import { useDesk } from './useDesk'

/** The open repo lives in the URL hash (#/repo/<id>), so reload and Back work. */
function useRoute(): [string | null, (id: string | null) => void] {
  const read = () => /^#\/repo\/(\w+)/.exec(location.hash)?.[1] ?? null
  const [id, setId] = useState(read)
  useEffect(() => {
    const onHash = () => setId(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (next: string | null) => {
    location.hash = next ? `/repo/${next}` : ''
    window.scrollTo(0, 0)
  }
  return [id, go]
}

export function App() {
  const desk = useDesk()
  const [openId, go] = useRoute()
  const [target, setTarget] = useState<CommitHit | null>(null)
  const open = desk.repos?.find((r) => r.id === openId)

  if (desk.locked)
    return (
      <Empty
        icon={<Lock size={18} />}
        title="Git Desk is locked"
        text="Open the link that git-desk printed in the terminal."
      />
    )

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-4xl px-8 py-10">
        {open ? (
          <RepoPage key={open.id} repo={open} desk={desk} onBack={() => go(null)} />
        ) : (
          <Home desk={desk} onOpen={go} onPick={setTarget} />
        )}
      </div>
      {target && (
        <BranchDialog
          repoName={target.repoName}
          commit={target.commit}
          onClose={() => setTarget(null)}
          onCreate={(name) => desk.createBranch(target.repoId, name, target.commit.hash)}
        />
      )}
      <Toasts toasts={desk.toasts} />
    </div>
  )
}
