import { useState } from 'react'

import type { DiffLine, DraftComment, PullComment, ReviewDraft } from '../../../../../shared/types.ts'

import { useDeskContext } from '../../../../app/DeskContext'
import { api, type PullKey, useApi } from '../../../../lib/api'
import { ask } from '../../../../lib/commands'
import { usePageKeys } from '../../../../lib/usePageKeys'

import { usePullView } from '../../../../components/pull/usePullView'

import { useDrafts, sideOf, lineOf, keyOf } from './drafts'

export function usePullPage(pr: PullKey, onBack: () => void) {
  const desk = useDeskContext()
  usePageKeys({ u: onBack })
  const [drafts, setDrafts] = useDrafts(`git-desk:review:${pr.host}/${pr.repo}#${pr.number}`)
  const [editing, setEditing] = useState<{ path: string; side: DraftComment['side']; line: number } | null>(null)
  const [lineText, setLineText] = useState('')
  const [text, setText] = useState('')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const { toast, version, bump, loadPulls } = desk
  const pull = useApi(() => api.pull(pr), [pr, version])
  const { data: detail, error, setData: setDetail, reload: load } = pull
  const pv = usePullView(pr, detail)

  const listed = [...(desk.pulls?.reviewRequested ?? []), ...(desk.pulls?.reviewed ?? []), ...(desk.pulls?.mine ?? [])]
  const summary = listed.find((p) => p.repo === pr.repo && p.number === pr.number && p.host === pr.host)
  const mine = !!detail && detail.author === desk.pulls?.login

  if (error || !detail) return { ready: false as const, error, detail, load }
  const threads = new Map<string, PullComment[]>()
  for (const c of detail.comments) {
    const k = keyOf(c.path, c.side, c.line)
    threads.set(k, [...(threads.get(k) ?? []), c])
  }

  const viewed = (path: string, key: string, value: boolean) => {
    setDetail(
      (d) =>
        d && {
          ...d,
          files: d.files.map((f) => (f.path === path ? { ...f, reviewed: value, changedSinceReview: false } : f)),
        },
    )
    api.pullViewed(pr, path, key, value).catch((e: Error) => toast(e.message, 'error'))
  }

  const startComment = (path: string, l: DiffLine) => {
    const line = lineOf(l)
    if (!line) return
    setEditing({ path, side: sideOf(l), line })
    setLineText(l.text)
    setText('')
  }
  const addDraft = () => {
    if (!editing || !text.trim()) return
    setDrafts({ ...drafts, comments: [...drafts.comments, { ...editing, body: text.trim() }] })
    setEditing(null)
    setText('')
  }
  const removeDraft = (c: DraftComment) => setDrafts({ ...drafts, comments: drafts.comments.filter((x) => x !== c) })

  const local = desk.repos?.find((r) => r.id === detail.localRepoId)
  const applyHere = detail.state === 'open' && !!local && local.branch === detail.headRef
  const applySuggestion = (c: PullComment, suggestion: string) =>
    void desk.rewrite(
      local!.id,
      () =>
        api.applySuggestion(local!.id, {
          path: c.path,
          startLine: c.startLine ?? c.line,
          line: c.line,
          text: suggestion,
          branch: detail.headRef,
        }),
      `Applied to ${c.path.split('/').pop()}: commit it in ${local!.name}`,
    )

  const checkout = async () => {
    setBusy('checkout')
    try {
      const { repoId } = await api.checkout(pr)
      toast(`Checked out ${detail.headRef}`)
      bump()
      location.hash = `/repo/${repoId}`
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  /** The pull request in a folder of its own (test/pr-N), then its branch test. */
  const testPull = async () => {
    setBusy('test')
    try {
      const { path, note } = await api.pullTestFolder(pr)
      const folder = (await api.repos()).find((r) => r.path === path)
      if (!folder) throw new Error(`Made ${path}, but it is outside the folders Reef shows`)
      toast(note)
      bump()
      location.hash = `/repo/${folder.id}?tab=copilot`
      ask('test-branch')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const submit = async (event: ReviewDraft['event']) => {
    setBusy(event)
    try {
      await api.submitReview(pr, {
        event,
        body: drafts.body,
        commitId: detail.headSha,
        comments: drafts.comments,
      })
      setDrafts({ body: '', comments: [] })
      setSubmitOpen(false)
      toast(event === 'APPROVE' ? 'Approved' : event === 'REQUEST_CHANGES' ? 'Changes requested' : 'Review posted')
      load()
      void loadPulls(true)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  return {
    ready: true as const,
    detail,
    drafts,
    setDrafts,
    editing,
    setEditing,
    lineText,
    text,
    setText,
    submitOpen,
    setSubmitOpen,
    busy,
    loadPulls,
    load,
    pv,
    summary,
    mine,
    threads,
    viewed,
    startComment,
    addDraft,
    removeDraft,
    applyHere,
    applySuggestion,
    checkout,
    testPull,
    submit,
  }
}
export type LoadedPullPage = Extract<ReturnType<typeof usePullPage>, { ready: true }>
