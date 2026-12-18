import { useEffect, useRef, useState } from 'react'

import { api, useApi } from '../../../../lib/api'
import { matchCommands } from '../../../../lib/commands'
import { openFile } from '../../../../lib/editor'
import { pullHash } from '../../../../lib/format'
import { openIssue, useJiraSettings } from '../../../../lib/jira'
import { errorText, notify } from '../../../../lib/notify'

import type { GlobalSearchProps, Item } from './types'
import { TICKET, matchIssues, matchRepos, matchPulls } from './utils'

export function useGlobalSearch({
  repos,
  pulls,
  onOpenRepo,
  onPick,
  commands = [],
  popup = false,
  onDone,
}: GlobalSearchProps) {
  const [query, setQuery] = useState('')
  const jira = useJiraSettings()
  const [debounced, setDebounced] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (popup) return
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, [contenteditable]')
      if (((e.metaKey || e.ctrlKey) && e.key === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [popup])

  const q = query.trim()
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 180)
    return () => clearTimeout(timer)
  }, [q])

  const ready = !!q && debounced === q
  const commits = useApi(ready ? () => api.search(q).then((hits) => ({ q, hits })) : null, [q, ready])
  const codeSearch = useApi(ready && q.length >= 3 ? () => api.codeSearch(q).then((hits) => ({ q, hits })) : null, [
    q,
    ready,
  ])
  const hits = commits.data?.q === q ? commits.data.hits : []
  const code = codeSearch.data?.q === q ? codeSearch.data.hits : []
  const loading = !!q && (!ready || commits.loading)
  // Each list reports its own failure: a broken code search must not hide the commits.
  const error = ready ? commits.error : null
  const codeError = ready && q.length >= 3 ? codeSearch.error : null
  const repoItems: Item[] = q ? matchRepos(repos, q).map((repo) => ({ kind: 'repo', repo })) : []
  const commitItems: Item[] = hits.map((hit) => ({ kind: 'commit', hit }))
  const pullItems: Item[] = q ? matchPulls(pulls, q).map((pull) => ({ kind: 'pull', pull })) : []
  const ticket = TICKET.test(q) ? q.toUpperCase() : null
  const actionItems: Item[] = [
    ...(ticket
      ? [
          {
            kind: 'action' as const,
            command: {
              id: 'ticket',
              label: `Everything about ${ticket}: branches, commits and pull requests`,
              run: () => (location.hash = `#/ticket/${ticket}`),
            },
          },
        ]
      : []),
    ...(q
      ? matchCommands(commands, q)
          .slice(0, 5)
          .map((command) => ({ kind: 'action' as const, command }))
      : []),
  ]
  const issueItems: Item[] = q ? matchIssues(q, jira) : []
  const codeItems: Item[] = q.length >= 3 ? code.map((hit) => ({ kind: 'code', hit })) : []
  const items = [...repoItems, ...pullItems, ...actionItems, ...issueItems, ...commitItems, ...codeItems]
  const current = Math.min(active, Math.max(items.length - 1, 0))

  useEffect(() => {
    document.getElementById(`search-option-${current}`)?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const choose = (item: Item) => {
    if (item.kind === 'repo') onOpenRepo(item.repo.id)
    else if (item.kind === 'pull') location.hash = pullHash(item.pull).slice(1)
    else if (item.kind === 'action') item.command.run()
    else if (item.kind === 'issue') openIssue(item.key)
    else if (item.kind === 'code')
      openFile(item.hit.repoId, item.hit.path, item.hit.line).catch((e) => notify(errorText(e), 'error'))
    else onPick(item.hit)
    setQuery('')
    input.current?.blur()
    onDone?.()
  }

  const change = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value)
    setActive(0)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      // Empty search: ↓ goes on to the list below.
      if (!q) document.querySelector<HTMLElement>('[data-nav]')?.focus()
      else setActive(Math.max(0, Math.min(current + 1, items.length - 1)))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(Math.max(current - 1, 0))
    }
    if (e.key === 'Enter' && items[current]) choose(items[current])
    if (e.key === 'Escape') {
      // in the ⌘U window Esc closes it at once; the search box on a page empties and lets go
      if (onDone) return onDone()
      setQuery('')
      input.current?.blur()
    }
  }
  // Vimium and the like take Esc in a field for themselves: they only blur it, and Reef never
  // sees the key. So in the ⌘U window a field that loses its focus to nothing (not to a click,
  // not to another control, not to another window) counts as Esc.
  const pointed = useRef(0)
  useEffect(() => {
    if (!popup) return
    const down = () => (pointed.current = Date.now())
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [popup])
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (!popup || !onDone || e.relatedTarget || Date.now() - pointed.current < 500) return
    // a moment later: the window losing focus blurs the field first, then itself
    setTimeout(() => {
      if (document.hasFocus() && document.activeElement === document.body) onDone()
    })
  }
  return {
    onBlur,
    query,
    q,
    input,
    loading,
    current,
    items,
    repoItems,
    pullItems,
    issueItems,
    actionItems,
    commitItems,
    codeItems,
    choose,
    setActive,
    change,
    onKeyDown,
    error,
    retry: commits.reload,
    codeError,
    retryCode: codeSearch.reload,
  }
}
