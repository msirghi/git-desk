import { useMemo, useState } from 'react'

import type { FileChange } from '../../../../../shared/types.ts'

import { localRepo, openFile } from '../../../../lib/editor'
import { isGenerated } from '../../../../lib/generated'
import { errorText, notify } from '../../../../lib/notify'
import { matchesFilter, treeOrder } from '../../../../lib/paths'
import { recordFile } from '../../../../lib/recentFiles'
import { asBool, useStored } from '../../../../lib/storage'
import { hideWhitespace } from '../../../../lib/whitespace'
import { type Annotations } from '../../../../ui'

import { useBarHeight } from '../../../../components/review/useBarHeight'
import { useFind } from '../../../../components/review/useFind'
import { useLatest } from '../../../../components/review/useLatest'
import { fileId, useReviewNav } from '../../../../components/review/useReviewNav'

import type { ReviewProps } from './types'
import { useTreeWidth } from './useTreeWidth'

export function useReview({ files, onViewed, annotations, keys = true, source, live = false }: ReviewProps) {
  const [whole, setWhole] = useState<Record<string, boolean>>({})
  const [preview, setPreview] = useState<Record<string, boolean>>({})
  const repoId = localRepo(source)
  const notes = useMemo<Annotations | undefined>(
    () =>
      repoId
        ? {
            ...annotations,
            onOpen: (path, line) => openFile(repoId, path, line).catch((e) => notify(errorText(e), 'error')),
          }
        : annotations,
    [annotations, repoId],
  )
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [split, setMode] = useStored('git-desk:split', false, { parse: asBool })
  const [filter, setFilter] = useState('')
  const [treeOpen, setTreeOpen] = useState(false)
  const [ws, setWhitespace] = useStored('git-desk:ws', false, { parse: asBool })
  const [help, setHelp] = useState(false)
  const tree = useTreeWidth()

  const done = files.filter((f) => f.reviewed).length
  const all = done === files.length
  const changedAgain = files.filter((f) => f.changedSinceReview).length
  const added = files.reduce((n, f) => n + f.additions, 0)
  const removed = files.reduce((n, f) => n + f.deletions, 0)
  const isOpen = (f: FileChange) => open[f.path] ?? (!(onViewed && f.reviewed) && !isGenerated(f.path))
  const latest = useLatest(files, live, (path) => setOpen((o) => ({ ...o, [path]: true })))
  const byPath = useMemo(() => {
    const list = (filter ? files.filter((f) => matchesFilter(f.path, filter)) : files).toSorted((a, b) =>
      treeOrder(a.path, b.path),
    )
    return ws ? list.map(hideWhitespace) : list
  }, [files, filter, ws])
  const shown = latest.latest ? latest.order(byPath) : byPath
  const allOpen = shown.length > 0 && shown.every(isOpen)

  const jumpTo = (path: string) => {
    if (repoId) recordFile(repoId, path)
    setOpen((o) => ({ ...o, [path]: true }))
    setTreeOpen(false)
    // after React has opened (or collapsed) files, so the position is final
    setTimeout(() => document.getElementById(fileId(path))?.scrollIntoView({ block: 'start' }), 0)
  }
  const toggleFile = (f: FileChange) => setOpen((o) => ({ ...o, [f.path]: !isOpen(f) }))
  const showWhole = (path: string, value: boolean) => setWhole((current) => ({ ...current, [path]: value }))
  const showPreview = (path: string, value: boolean) => setPreview((current) => ({ ...current, [path]: value }))
  const toggleAll = () => setOpen(Object.fromEntries(shown.map((f) => [f.path, !allOpen])))
  const toggleViewed = (f: FileChange) => {
    const value = !f.reviewed
    setOpen((o) => ({ ...o, [f.path]: !value }))
    onViewed?.(f, value)
  }

  const find = useFind(shown, setOpen)
  const barRef = useBarHeight()
  const nav = useReviewNav(
    shown,
    {
      jump: jumpTo,
      toggleViewed: onViewed ? (f) => toggleViewed(f) : undefined,
      toggleSplit: () => setMode(!split),
      toggleWhitespace: () => setWhitespace(!ws),
      toggleAll,
      toggleHelp: () => setHelp((h) => !h),
      openFind: find.open,
      toggleLatest: live ? () => latest.setLatest(!latest.latest) : undefined,
    },
    keys,
  )

  return {
    whole,
    preview,
    notes,
    toggleFile,
    showWhole,
    showPreview,
    split,
    setMode,
    filter,
    setFilter,
    treeOpen,
    setTreeOpen,
    ws,
    setWhitespace,
    help,
    setHelp,
    tree,
    done,
    all,
    changedAgain,
    added,
    removed,
    isOpen,
    latest,
    shown,
    allOpen,
    jumpTo,
    toggleAll,
    toggleViewed,
    find,
    barRef,
    nav,
  }
}
export type ReviewState = ReturnType<typeof useReview>
