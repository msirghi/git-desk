// What the issue panel needs: the issue, where its work is, and the start form.
import { useCallback, useEffect, useState } from 'react'
import DOMPurify from 'dompurify'
import type { JiraIssueDetail, JiraLinks, RepoSummary } from '../../../shared/types.ts'
import { jiraApi, rememberIssues } from '../../lib/jira'
import { errorText, notify } from '../../lib/notify'

const LAST_REPO = 'git-desk:jira-repo'
const WORKTREE = 'git-desk:jira-worktree'

/** Jira's HTML, safe here: links point at the site, pictures (they need a login) become links. */
function cleanHtml(html: string, site: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const a of doc.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href') ?? ''
    if (href.startsWith('/')) a.setAttribute('href', site + href)
  }
  for (const img of doc.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? ''
    const link = doc.createElement('a')
    link.textContent = img.getAttribute('alt') || '(picture)'
    if (src) link.setAttribute('href', src.startsWith('/') ? site + src : src)
    img.replaceWith(link)
  }
  return DOMPurify.sanitize(doc.body.innerHTML, { FORBID_TAGS: ['style', 'form', 'input', 'img'] })
}

export function useIssuePanel(key: string, repos: RepoSummary[], site: string) {
  const [issue, setIssue] = useState<JiraIssueDetail | null>(null)
  const [links, setLinks] = useState<JiraLinks | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)

  const load = useCallback(() => {
    let live = true
    jiraApi.issue(key).then(
      (i) => {
        if (!live) return
        setIssue(i)
        rememberIssues([i])
      },
      (e) => live && setError(errorText(e)),
    )
    jiraApi.links([key]).then(
      (l) => live && setLinks(l[key] ?? { branches: [], pulls: [] }),
      () => live && setLinks({ branches: [], pulls: [] }),
    )
    return () => {
      live = false
    }
  }, [key])
  useEffect(load, [load])

  const move = async (id: string) => {
    setMoving(true)
    try {
      const next = await jiraApi.transition(key, id)
      setIssue(next)
      rememberIssues([next])
      notify(`${key} is now ${next.status.name}`)
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setMoving(false)
    }
  }

  // ---- start form
  const [repoId, setRepoIdState] = useState(() => {
    const last = localStorage.getItem(LAST_REPO)
    return repos.find((r) => r.id === last)?.id ?? repos[0]?.id ?? ''
  })
  const setRepoId = (id: string) => {
    setRepoIdState(id)
    localStorage.setItem(LAST_REPO, id)
  }
  const [worktree, setWorktreeState] = useState(() => localStorage.getItem(WORKTREE) === '1')
  const setWorktree = (v: boolean) => {
    setWorktreeState(v)
    localStorage.setItem(WORKTREE, v ? '1' : '0')
  }
  const [taskFile, setTaskFile] = useState(true)
  const [branch, setBranch] = useState('')
  const [starting, setStarting] = useState(false)
  useEffect(() => {
    if (!issue) return
    let live = true
    jiraApi.branchName(issue.key, issue.summary).then(
      (b) => live && setBranch((cur) => cur || b.branch),
      () => {},
    )
    return () => {
      live = false
    }
  }, [issue])

  const start = async (onStarted: (repoId: string) => void) => {
    if (!repoId || !branch.trim()) return
    setStarting(true)
    try {
      const r = await jiraApi.start(repoId, { key, worktree, taskFile, branch: branch.trim() })
      notify(r.folder ? `Created ${r.branch} in its own folder` : `Switched to ${r.branch}`)
      if (r.jira) notify(r.jira)
      onStarted(r.repoId)
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setStarting(false)
    }
  }

  const copyForAgent = async () => {
    if (!issue) return
    await navigator.clipboard.writeText(issue.text).then(
      () => notify('Copied the issue for the agent'),
      () => notify('Copying was blocked by the browser', 'error'),
    )
  }
  const saveTaskFile = async (where: string) => {
    try {
      const r = await jiraApi.taskFile(where, key)
      notify(`Saved ${r.file}: the agent can read it, git ignores it`)
    } catch (e) {
      notify(errorText(e), 'error')
    }
  }

  return {
    issue,
    html: issue ? cleanHtml(issue.html, site) : '',
    links,
    error,
    moving,
    move,
    reload: load,
    form: { repoId, setRepoId, worktree, setWorktree, taskFile, setTaskFile, branch, setBranch, starting, start },
    copyForAgent,
    saveTaskFile,
  }
}
