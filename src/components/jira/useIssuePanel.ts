// What the issue panel needs: the issue, where its work is, and the start form.
import { useCallback, useEffect, useState } from 'react'
import DOMPurify from 'dompurify'
import type { JiraIssueDetail, JiraLinks, RepoSummary } from '../../../shared/types.ts'
import { jiraApi, rememberIssues } from '../../lib/jira'
import { errorText, notify } from '../../lib/notify'

const LAST_REPO = 'git-desk:jira-repo'
const WORKTREE = 'git-desk:jira-worktree'

/** Jira's HTML, safe here: links point at the site, pictures (they need a login) become links. */
const KEY = /\b[A-Z][A-Z0-9_]+-\d+\b/g

/** The file name at the end of an attachment address, if it has one. */
function fileName(src: string): string | null {
  try {
    const last = decodeURIComponent(new URL(src, 'https://x').pathname.split('/').pop() ?? '')
    return /\.[a-z0-9]{2,5}$/i.test(last) ? last : null
  } catch {
    return null
  }
}

/**
 * Jira's rendered description, made safe to show here: links point at the Jira site, issue
 * keys become links to their issue, and pictures (which need a Jira sign-in to load) become
 * a link with the file name, or go away when they are only icons.
 */
function cleanHtml(html: string, site: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const abs = (u: string) => (u.startsWith('/') ? site + u : u)
  for (const a of doc.querySelectorAll('a[href]')) a.setAttribute('href', abs(a.getAttribute('href') ?? ''))
  for (const img of doc.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? ''
    const alt = (img.getAttribute('alt') ?? '').trim()
    const icon =
      img.closest('a') ||
      /\b(icon|emoticon|emoji)\b/i.test(img.className) ||
      /\/(images\/icons|viewavatar|universal_avatar|emoticons)\b/i.test(src) ||
      Number(img.getAttribute('width') ?? 99) <= 24
    const name = alt && !/^(picture|image)$/i.test(alt) ? alt : fileName(src)
    if (icon || !src || !name) {
      img.remove()
      continue
    }
    const link = doc.createElement('a')
    link.textContent = name
    link.setAttribute('href', abs(src))
    img.replaceWith(link)
  }
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text
    if (!t.parentElement?.closest('a, code, pre') && KEY.test(t.data)) texts.push(t)
    KEY.lastIndex = 0
  }
  for (const t of texts) {
    const parts = document.createDocumentFragment()
    let at = 0
    for (const m of t.data.matchAll(KEY)) {
      parts.append(t.data.slice(at, m.index))
      const a = doc.createElement('a')
      a.textContent = m[0]
      a.setAttribute('href', `${site}/browse/${m[0]}`)
      parts.append(a)
      at = m.index + m[0].length
    }
    parts.append(t.data.slice(at))
    t.replaceWith(parts)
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
