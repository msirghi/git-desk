import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import type { CommitHit } from '../shared/types.ts'
import { Home } from './pages/Home'
import { RepoPage } from './pages/RepoPage'
import { Settings } from './pages/Settings'
import { BranchDialog, Empty, Toasts } from './ui'
import { useDesk } from './useDesk'

type Route = { page: 'home' } | { page: 'repo'; id: string } | { page: 'settings' }

/** The page lives in the URL hash (#/repo/<id>, #/settings), so reload and Back work. */
function useRoute(): [Route, (to: Route) => void] {
  const read = (): Route => {
    const repo = /^#\/repo\/(\w+)/.exec(location.hash)?.[1]
    if (repo) return { page: 'repo', id: repo }
    if (location.hash === '#/settings') return { page: 'settings' }
    return { page: 'home' }
  }
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onHash = () => setRoute(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (to: Route) => {
    location.hash = to.page === 'repo' ? `/repo/${to.id}` : to.page === 'settings' ? '/settings' : ''
    window.scrollTo(0, 0)
  }
  return [route, go]
}

export function App() {
  const desk = useDesk()
  const [route, go] = useRoute()
  const [target, setTarget] = useState<CommitHit | null>(null)
  const open = route.page === 'repo' ? desk.repos?.find((r) => r.id === route.id) : undefined
  const home = () => go({ page: 'home' })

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
      <div className={`mx-auto ${open ? 'max-w-[120rem]' : 'max-w-4xl'} px-5 py-8 sm:px-8 sm:py-10`}>
        {open ? (
          <RepoPage key={open.id} repo={open} desk={desk} onBack={home} />
        ) : route.page === 'settings' ? (
          <Settings desk={desk} onBack={home} />
        ) : (
          <Home
            desk={desk}
            onOpen={(id) => go({ page: 'repo', id })}
            onSettings={() => go({ page: 'settings' })}
            onPick={setTarget}
          />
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
