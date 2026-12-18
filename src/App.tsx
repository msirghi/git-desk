import { useEffect, useState } from 'react'
import { useAgentQuiet } from './lib/agentQuiet'
import { useTooltips } from './lib/tooltips'
import { useGlobalKeys } from './lib/globalKeys'
import { useCloseKey } from './lib/closeKey'
import { TabBar } from './components/TabBar'
import { Sidebar } from './features/navigation'
import { backFrom } from './lib/back'
import { TabSwitcher } from './components/TabSwitcher'
import { RecentFiles } from './components/RecentFiles'
import { IssueHost } from './components/jira/IssuePanel'
import { Lock } from 'lucide-react'
import type { CommitHit } from '../shared/types.ts'
import { BranchDialog, Empty, Toasts } from './ui'
import { DeskProvider, useDeskContext } from './app/DeskContext'
import { PAGES, renderPage, useRoute, type Route } from './app/routes'
import { CommandPalette } from './components/CommandPalette'
import { ShortcutSheet } from './components/ShortcutSheet'
import { Dialog } from './ui/Dialog'
import { GlobalSearch } from './features/search'
import { commandsFor } from './lib/commands'
import { RepoContextMenu } from './components/RepoContextMenu'
import { SettingsMenu } from './features/update'
import { PullContextMenu } from './features/pulls'

export function App() {
  return (
    <DeskProvider>
      <Shell />
    </DeskProvider>
  )
}

function Shell() {
  const desk = useDeskContext()
  useAgentQuiet(desk.repos)
  useTooltips()
  const [at, go] = useRoute()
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
  const open = at.page === 'repo' ? desk.repos?.find((r) => r.id === at.id) : undefined
  // a repository that is gone (or not read yet) shows the start page
  const route: Route = at.page === 'repo' && !open ? { page: 'home' } : at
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
      <Sidebar onSearch={() => setSearching(true)} />
      <div className="md:hidden">
        <TabBar />
      </div>
      <TabSwitcher />
      <RepoContextMenu repos={desk.repos} />
      <PullContextMenu pulls={desk.pulls} />
      <SettingsMenu />
      <main className={`mx-auto ${PAGES[route.page].width} px-5 py-8 sm:px-8 sm:py-10`}>
        {renderPage(route, { go, back, repo: open })}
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
      {recent && <RecentFiles onClose={() => setRecent(false)} />}
      {keys && <ShortcutSheet onClose={() => setKeys(false)} />}
      <IssueHost />
      <CommandPalette repo={open ?? null} enabled={route.page !== 'home' || !!open} />
      <Toasts toasts={desk.toasts} onDismiss={desk.dismissToast} />
    </div>
  )
}
