import { useCallback, useEffect, useRef, useState } from 'react'
import type { MarkdownFile, RepoSummary } from '../../../shared/types.ts'
import { api } from '../../lib/api'
import { renderMarkdown } from '../../lib/markdown'
import { recordFile } from '../../lib/recentFiles'
import { errorText, notify } from '../../lib/notify'

const PICK = (repoId: string) => `git-desk:md:${repoId}`

/** The files, the one picked (remembered per repository) and it rendered, kept current. */
export function useMarkdownViewer(repo: RepoSummary) {
  const [files, setFiles] = useState<MarkdownFile[] | null>(null)
  const [picked, setPicked] = useState<string | null>(() => localStorage.getItem(PICK(repo.id)))
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const last = useRef<string | null>(null)

  const loadList = useCallback(
    () =>
      api.markdown(repo.id).then(
        (l) => {
          setFiles(l)
          setPicked((p) => (p && l.some((f) => f.path === p) ? p : (l[0]?.path ?? null)))
        },
        (e) => notify(errorText(e), 'error'),
      ),
    [repo.id],
  )
  useEffect(() => void loadList(), [loadList])

  // the file as it is now; again every 2 seconds, so an agent's edits show as they land
  useEffect(() => {
    if (!picked) return
    localStorage.setItem(PICK(repo.id), picked)
    last.current = null
    let live = true
    let timer: number | undefined
    const read = async () => {
      try {
        const text = await api.fileText({ kind: 'local', repoId: repo.id }, picked)
        if (!live) return
        if (text !== last.current) {
          last.current = text
          const out = await renderMarkdown(text, { repoId: repo.id, path: picked })
          if (live) {
            setHtml(out)
            setError(null)
          }
        }
      } catch (e) {
        if (live) setError(errorText(e))
      }
      if (live) timer = window.setTimeout(() => void read(), 2000)
    }
    void read()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [repo.id, picked])

  const pick = (path: string) => {
    recordFile(repo.id, path)
    if (path === picked) return
    setHtml(null)
    setError(null)
    setPicked(path)
  }

  const q = query.trim().toLowerCase()
  const shown = (files ?? []).filter((f) => !q || f.path.toLowerCase().includes(q))
  return { files, shown, picked, pick, html, error, query, setQuery, reload: loadList }
}
