import { useEffect, useState } from 'react'
import { useAgentQuiet } from './lib/agentQuiet'
import { useTooltips } from './lib/tooltips'
import { useGlobalKeys } from './lib/globalKeys'
import { useCloseKey } from './lib/closeKey'
import { TabBar } from './components/TabBar'
import { Sidebar } from './components/Sidebar'
import { backFrom } from './lib/back'
import { TabSwitcher } from './components/TabSwitcher'
import { RecentFiles } from './components/RecentFiles'
import { IssueHost } from './components/jira/IssuePanel'
import { Lock } from 'lucide-react'
import type { CommitHit } from '../shared/types.ts'
import { Home } from './pages/Home'
import { RepoPage } from './pages/RepoPage'
import { Settings } from './pages/Settings'
import { PullPage } from './pages/PullPage'
import { Pulls } from './pages/Pulls'
import { Issues } from './pages/Issues'
import { Deployments } from './pages/Deployments'
import { TicketPage } from './pages/Ticket'
import { BranchDialog, Empty, Toasts } from './ui'
import { useDesk } from './useDesk'
import { CommandPalette } from './components/CommandPalette'
import { ShortcutSheet } from './components/ShortcutSheet'
import { Dialog } from './components/Dialog'
import { GlobalSearch } from './pages/Search'
import { commandsFor } from './lib/commands'
import { RepoContextMenu } from './components/RepoContextMenu'

type Route =
  | { page: 'home' }
  | { page: 'repo'; id: string }
  | { page: 'settings' }
  | { page: 'pulls'; repo?: string }
  | { page: 'issues' }
  | { page: 'deployments'; repo?: string }
  | { page: 'ticket'; key: string }
  | { page: 'pull'; host: string; repo: string; number: number }

/** The page lives in the URL hash (#/repo/<id>, #/settings), so reload and Back work. */
function useRoute(): [Route, (to: Route) => void] {
  const read = (): Route => {
    const repo = /^#\/repo\/(\w+)/.exec(location.hash)?.[1]
    if (repo) return { page: 'repo', id: repo }
    if (location.hash === '#/settings') return { page: 'settings' }
    if (location.hash === '#/issues') return { page: 'issues' }
    if (location.hash.startsWith('#/deployments'))
      return {
        page: 'deployments',
        repo: new URLSearchParams(location.hash.split('?')[1] ?? '').get('repo') ?? undefined,
      }
    const ticket = /^#\/ticket\/([A-Za-z][\w]*-\d+)$/.exec(location.hash)?.[1]
    if (ticket) return { page: 'ticket', key: ticket.toUpperCase() }
    const pull = /^#\/pull\/([\w.-]+)\/([\w.-]+\/[\w.-]+)\/(\d+)$/.exec(location.hash)
    if (pull) return { page: 'pull', host: pull[1], repo: pull[2], number: Number(pull[3]) }
    if (location.hash.startsWith('#/pulls'))
      return { page: 'pulls', repo: new URLSearchParams(location.hash.split('?')[1] ?? '').get('repo') ?? undefined }
    return { page: 'home' }
  }
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onHash = () => setRoute(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (to: Route) => {
    location.hash =
      to.page === 'repo'
        ? `/repo/${to.id}`
        : to.page === 'settings'
          ? '/settings'
          : to.page === 'pulls'
            ? '/pulls'
            : to.page === 'issues'
              ? '/issues'
              : to.page === 'deployments'
                ? '/deployments'
                : to.page === 'pull'
                  ? `/pull/${to.host}/${to.repo}/${to.number}`
                  : ''
    window.scrollTo(0, 0)
  }
  return [route, go]
}

export function App() {
  const desk = useDesk()
  useAgentQuiet(desk.repos)
  useTooltips()
  const [route, go] = useRoute()
  const [target, setTarget] = useState<CommitHit | null>(null)
  const [searching, setSearching] = useState(false)
  const [recent, setRecent] = useState(false)
  const [keys, setKeys] = useState(false)
  useEffect(() => {
    // ⌘E / Ctrl+E: recent files, from anywhere (in a field too, as in an IDE)
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyE') {
        if (document.querySelector('[role="dialog"]') && !document.querySelector('[aria-label="Recent files"]')) return
        e.preventDefault()
        setRecent(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const open = route.page === 'repo' ? desk.repos?.find((r) => r.id === route.id) : undefined
  const back = backFrom(desk.repos, route.page === 'pull' ? '#/pulls' : '#/')
  useCloseKey()
  useGlobalKeys((place) => {
    if (place === 'todo') {
      go({ page: 'home' })
      // the start page may still be drawing
      setTimeout(() => document.getElementById('todo-input')?.focus(), 50)
    } else if (place === 'search') setSearching(true)
    else if (place === 'keys') setKeys(true)
    else go({ page: place })
  })

  if (desk.locked)
    return (
      <Empty
        icon={<Lock size={18} />}
        title="Reef is locked"
        text="Open the link that git-desk printed in the terminal."
      />
    )

  return (
    <div className="min-h-full md:pl-[var(--side-w)]">
      <Sidebar desk={desk} onSearch={() => setSearching(true)} />
      <div className="md:hidden">
        <TabBar desk={desk} />
      </div>
      <TabSwitcher desk={desk} />
      <RepoContextMenu repos={desk.repos} />
      <main
        className={`mx-auto ${open || route.page === 'pull' ? 'max-w-[120rem]' : route.page === 'home' ? 'max-w-[96rem]' : 'max-w-4xl'} px-5 py-8 sm:px-8 sm:py-10`}
      >
        {open ? (
          <RepoPage key={open.id} repo={open} desk={desk} onBack={back.go} backLabel={back.label} />
        ) : route.page === 'pull' ? (
          <PullPage
            key={`${route.host}/${route.repo}#${route.number}`}
            pr={route}
            desk={desk}
            onBack={back.go}
            backLabel={back.label}
          />
        ) : route.page === 'pulls' ? (
          <Pulls desk={desk} repoFilter={route.repo} onBack={back.go} backLabel={back.label} />
        ) : route.page === 'issues' ? (
          <Issues desk={desk} onBack={back.go} backLabel={back.label} />
        ) : route.page === 'deployments' ? (
          <Deployments repoFilter={route.repo} onBack={back.go} backLabel={back.label} />
        ) : route.page === 'ticket' ? (
          <TicketPage key={route.key} ticketKey={route.key} desk={desk} onBack={back.go} backLabel={back.label} />
        ) : route.page === 'settings' ? (
          <Settings desk={desk} onBack={back.go} backLabel={back.label} />
        ) : (
          <Home
            desk={desk}
            onOpen={(id) => go({ page: 'repo', id })}
            onSettings={() => go({ page: 'settings' })}
            onPulls={() => go({ page: 'pulls' })}
          />
        )}
      </main>
      {target && (
        <BranchDialog
          repoName={target.repoName}
          commit={target.commit}
          onClose={() => setTarget(null)}
          onCreate={(name) => desk.createBranch(target.repoId, name, target.commit.hash)}
        />
      )}
      {searching && (
        <Dialog label="Search" place="top" onClose={() => setSearching(false)} className="mx-auto w-full max-w-2xl">
          <GlobalSearch
            popup
            onDone={() => setSearching(false)}
            repos={desk.repos ?? []}
            pulls={desk.pulls}
            onOpenRepo={(id) => go({ page: 'repo', id })}
            onPick={setTarget}
            commands={[
              ...(desk.repos ?? []).flatMap((r) =>
                commandsFor(desk, r).filter((c) => ['fetch', 'pull', 'push'].includes(c.id)),
              ),
              ...commandsFor(desk, null),
            ].map((c, i) => ({ ...c, id: `${i}:${c.id}` }))}
          />
        </Dialog>
      )}
      {recent && <RecentFiles desk={desk} onClose={() => setRecent(false)} />}
      {keys && <ShortcutSheet onClose={() => setKeys(false)} />}
      <IssueHost desk={desk} />
      <CommandPalette desk={desk} repo={open ?? null} enabled={route.page !== 'home' || !!open} />
      <Toasts toasts={desk.toasts} onDismiss={desk.dismissToast} />
    </div>
  )
}
