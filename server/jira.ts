// Jira Cloud (your-team.atlassian.net): your issues next to your repositories. An issue's key
// in a branch name, a commit or a pull request links them; starting an issue makes its branch;
// opening the pull request and merging it move the issue along. The API token is kept in the
// system's keychain where there is one (secrets.ts), else in ~/.git-desk/jira.json, readable by
// you only; it is only ever sent to your Jira site, or to Atlassian's API address for that site
// when it is a token with scopes, and never after a redirect.
import { join } from 'node:path'
import { CERT_CODES, CERT_HINT } from './systemCa.ts'
import type {
  JiraIssue,
  JiraIssueDetail,
  JiraRef,
  JiraLinks,
  JiraMoves,
  JiraSettings,
  JiraStarted,
  JiraStatus,
} from '../shared/types.ts'
import { GitError, git, gitMaybe, gitOptional } from './git.ts'
import { pullLists } from './github.ts'
import { HOME_DIR, readJson, writeJson } from './storage.ts'
import { secretPlace, secretStore, type SecretPlace } from './secrets.ts'
import { baseBranch, listRepos, repoId } from './repos.ts'
import { verifyRef, type RepoRef } from './repository.ts'
import { addTask } from './tasks.ts'
import { writeLocalFile } from './notesFile.ts'

export class JiraError extends Error {}

const FILE = join(HOME_DIR, 'jira.json')
export const TASK_FILE = 'TASK.md'

interface Stored {
  site: string
  email: string
  /** The token, when it is kept here: empty when `tokenIn` holds it. */
  token: string
  /** The keychain that holds the token. */
  tokenIn: SecretPlace | ''
  /** Set when the token has scopes: it is used through Atlassian's API address for this site. */
  cloudId: string
  moves: JiraMoves
  branchFormat: string
  commitKey: boolean
  projects: string[]
}

const DEFAULTS: Stored = {
  site: '',
  email: '',
  token: '',
  tokenIn: '',
  cloudId: '',
  moves: { start: 'In Progress', pull: 'In Review', merge: 'Done' },
  branchFormat: '{key}-{slug}',
  commitKey: true,
  projects: [],
}

function read(): Stored {
  const raw = readJson<Partial<Stored> | null>(FILE, null) ?? {}
  return { ...DEFAULTS, ...raw, moves: { ...DEFAULTS.moves, ...raw.moves } }
}

const write = (s: Stored) => writeJson(FILE, s)

const view = (s: Stored): JiraSettings => ({
  site: s.site,
  email: s.email,
  hasToken: !!(s.token || s.tokenIn),
  tokenIn: s.token ? 'file' : s.tokenIn || null,
  scoped: !!s.cloudId,
  moves: s.moves,
  branchFormat: s.branchFormat,
  commitKey: s.commitKey,
  projects: s.projects,
})

export const jiraSettings = () => view(read())
export const jiraReady = () => {
  const s = read()
  return !!(s.site && s.email && (s.token || s.tokenIn))
}

// ---- the token ----------------------------------------------------------------------------

const SECRET = 'jira'
const store = () => secretStore(secretPlace())
/** The token as read from the keychain: asked for once per run. */
let remembered: string | null = null

/** Keeps the token in the keychain if there is one, else in the file. */
async function keepToken(s: Stored, token: string): Promise<void> {
  remembered = null
  const keychain = store()
  if (keychain && (await keychain.set(SECRET, token).catch(() => false))) {
    s.token = ''
    s.tokenIn = keychain.place
  } else {
    if (s.tokenIn) await forgetToken(s)
    s.token = token
    s.tokenIn = ''
  }
}

async function forgetToken(s: Stored): Promise<void> {
  remembered = null
  const keychain = store()
  if (s.tokenIn && keychain) await keychain.delete(SECRET).catch(() => {})
}

/** The token, from wherever it is kept; one still in the file moves to the keychain. */
async function tokenOf(s: Stored): Promise<string> {
  if (s.token) {
    if (store()) {
      const token = s.token
      await keepToken(s, token)
      if (!s.token) write(s)
      return token
    }
    return s.token
  }
  if (!s.tokenIn) return ''
  remembered ??=
    (await store()
      ?.get(SECRET)
      .catch(() => null)) ?? null
  if (!remembered) throw new JiraError('The Jira token is not in the keychain any more: paste it again in Settings')
  return remembered
}

/** Only Jira Cloud addresses: the token must never go anywhere else. */
function checkSite(site: string): string {
  const s = site.trim().replace(/\/+$/, '')
  // Tests point Reef at a fake Jira on this machine.
  const test = process.env.GIT_DESK_JIRA_TEST_SITE
  if (test && s === test) return s
  const host = /^https:\/\/([a-z0-9][a-z0-9-]*)\.atlassian\.net$/i.exec(s.startsWith('http') ? s : `https://${s}`)
  if (!host) throw new JiraError('Use your Jira Cloud address, like https://your-team.atlassian.net')
  return `https://${host[1].toLowerCase()}.atlassian.net`
}

export async function saveJiraSettings(o: {
  site?: string
  email?: string
  token?: string
  moves?: Partial<JiraMoves>
  branchFormat?: string
  commitKey?: boolean
  clear?: boolean
}): Promise<JiraSettings> {
  if (o.clear) {
    const s = read()
    await forgetToken(s)
    write({ ...DEFAULTS, moves: s.moves, branchFormat: s.branchFormat, commitKey: s.commitKey })
    return jiraSettings()
  }
  const s = read()
  if (o.site !== undefined) {
    const site = o.site.trim() ? checkSite(o.site) : ''
    if (site !== s.site) s.cloudId = '' // another site: found again on the next call
    s.site = site
  }
  if (o.email !== undefined) s.email = o.email.trim()
  if (o.token !== undefined && o.token.trim()) {
    s.cloudId = '' // a new token may be one with scopes, or not
    await keepToken(s, o.token.trim())
  }
  if (o.moves) s.moves = { ...s.moves, ...o.moves }
  if (o.branchFormat !== undefined) {
    if (!o.branchFormat.includes('{key}')) throw new JiraError('The branch name needs {key} in it')
    s.branchFormat = o.branchFormat.trim()
  }
  if (o.commitKey !== undefined) s.commitKey = o.commitKey
  write(s)
  return view(s)
}

// ---- the API ------------------------------------------------------------------------------

/** Atlassian's address for a site, which tokens with scopes have to use. */
const GATEWAY = 'https://api.atlassian.com/ex/jira/'
const CLOUD_ID = /^[a-z0-9][a-z0-9-]{7,80}$/i

/** The site's cloud id, asked of the site itself without the token (null when it does not say). */
export async function cloudIdOf(site: string): Promise<string | null> {
  try {
    const res = await fetch(`${site}/_edge/tenant_info`, { redirect: 'manual', signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return null
    const id = ((await res.json()) as { cloudId?: unknown }).cloudId
    return typeof id === 'string' && CLOUD_ID.test(id) ? id : null
  } catch {
    return null
  }
}

/** Where the REST API is: the site, or Atlassian's address for it with a token with scopes. */
const apiBase = (site: string, cloudId: string) => (cloudId && CLOUD_ID.test(cloudId) ? `${GATEWAY}${cloudId}` : site)

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const s = read()
  if (!s.site || !s.email || !(s.token || s.tokenIn)) throw new JiraError('Connect Jira in Settings first')
  const site = checkSite(s.site)
  const auth = `Basic ${Buffer.from(`${s.email}:${await tokenOf(s)}`).toString('base64')}`
  let res = await send(apiBase(site, s.cloudId), path, auth, init)
  if (res.status === 401 && !s.cloudId) {
    // A token with scopes is refused by the site's own address: try Atlassian's, once, and
    // remember it when it works.
    const cloudId = await cloudIdOf(site)
    if (cloudId) {
      const scoped = await send(apiBase(site, cloudId), path, auth, init)
      if (scoped.status !== 401) {
        write({ ...read(), cloudId })
        res = scoped
      }
    }
  }
  if (res.status >= 300 && res.status < 400)
    throw new JiraError(`Jira answered with a redirect (${res.status}), which Reef does not follow with your token`)
  if (res.status === 401)
    throw new JiraError(
      s.cloudId
        ? `Jira refused the token: check it in Settings, and that it has the scopes ${SCOPES.join(', ')}`
        : 'Jira refused the email or API token: check them in Settings',
    )
  if (res.status === 403) throw new JiraError('Jira refused: your account, or the token, may not do this')
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let msg = text.slice(0, 300)
    try {
      const j = JSON.parse(text) as { errorMessages?: string[]; errors?: Record<string, string> }
      msg = [...(j.errorMessages ?? []), ...Object.values(j.errors ?? {})].join(' ') || msg
    } catch {
      /* not JSON */
    }
    throw new JiraError(`Jira: ${msg || res.statusText}`)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** What a token with scopes needs for all Reef does with Jira. */
export const SCOPES = ['read:jira-work', 'write:jira-work', 'read:jira-user']

function send(base: string, path: string, auth: string, init: { method?: string; body?: unknown }) {
  return fetch(`${base}/rest/api/3/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      authorization: auth,
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(30_000),
    // The token goes to this address and no other: a redirect, even one Jira asks for, is refused.
    redirect: 'manual',
  }).catch((e: Error) => {
    const cause = e.cause
    const errors = cause instanceof AggregateError ? cause.errors : [cause]
    const codes = [
      ...new Set(errors.map((error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code).filter(Boolean)),
    ]
    const detail = codes.length ? ` (${codes.join(', ')})` : ''
    const hint = codes.some((c) => CERT_CODES.has(c as string)) ? ` ${CERT_HINT}` : ''
    throw new JiraError(`Can't reach ${base}: ${e.message}${detail}.${hint}`)
  })
}

interface RawIssue {
  key: string
  fields: {
    summary?: string
    status?: { name: string; statusCategory?: { key: string } }
    issuetype?: { name: string }
    priority?: { name: string } | null
    assignee?: { displayName: string } | null
    updated?: string
    description?: unknown
    labels?: string[]
    parent?: { key: string; fields?: { summary?: string } }
    subtasks?: RawIssue[]
    issuelinks?: {
      type?: { inward?: string; outward?: string }
      inwardIssue?: RawIssue
      outwardIssue?: RawIssue
    }[]
  }
  renderedFields?: { description?: string | null }
}

const FIELDS = 'summary,status,issuetype,priority,assignee,updated'

function status(raw: RawIssue['fields']['status']): JiraStatus {
  const c = raw?.statusCategory?.key
  return { name: raw?.name ?? '?', category: c === 'done' ? 'done' : c === 'new' ? 'new' : 'indeterminate' }
}

function toRef(r: RawIssue): JiraRef {
  return {
    key: r.key,
    summary: r.fields.summary ?? '',
    status: status(r.fields.status),
    type: r.fields.issuetype?.name ?? '',
  }
}

function toIssue(r: RawIssue): JiraIssue {
  return {
    key: r.key,
    summary: r.fields.summary ?? '',
    status: status(r.fields.status),
    type: r.fields.issuetype?.name ?? '',
    priority: r.fields.priority?.name ?? null,
    assignee: r.fields.assignee?.displayName ?? null,
    updated: r.fields.updated ?? '',
    url: `${checkSite(read().site)}/browse/${r.key}`,
  }
}

async function search(jql: string, max = 100): Promise<JiraIssue[]> {
  const q = new URLSearchParams({ jql, fields: FIELDS, maxResults: String(max) })
  const out = await call<{ issues: RawIssue[] }>(`search/jql?${q}`)
  const issues = out.issues.map(toIssue)
  remember(issues.map((i) => i.key))
  return issues
}

/** Project keys seen in your issues: only those count as keys in branch names. */
function remember(keys: string[]) {
  const s = read()
  const known = new Set(s.projects)
  const before = known.size
  for (const k of keys) known.add(k.split('-')[0])
  if (known.size !== before) write({ ...s, projects: [...known].sort() })
}

export async function jiraMe(): Promise<{ name: string }> {
  const me = await call<{ displayName: string }>('myself')
  return { name: me.displayName }
}

/** Your open issues: in the current sprint, or all of them. */
export async function myJiraIssues(view: 'sprint' | 'open'): Promise<{ issues: JiraIssue[]; sprints: boolean }> {
  const open = 'assignee = currentUser() AND statusCategory != Done'
  if (view === 'sprint') {
    try {
      return { issues: await search(`${open} AND sprint in openSprints() ORDER BY rank`), sprints: true }
    } catch (e) {
      // A site without Jira Software (no sprints): show every open issue instead.
      if (!(e instanceof JiraError) || !/sprint/i.test(e.message)) throw e
    }
  }
  return { issues: await search(`${open} ORDER BY updated DESC`), sprints: view !== 'sprint' }
}

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/

export async function jiraIssues(keys: string[]): Promise<JiraIssue[]> {
  const ok = [...new Set(keys.map((k) => k.toUpperCase()))].filter((k) => KEY.test(k)).slice(0, 100)
  if (!ok.length) return []
  try {
    return await search(`key in (${ok.join(',')})`)
  } catch (e) {
    // One unknown key fails the whole query: ask one by one.
    if (!(e instanceof JiraError) || ok.length === 1) throw e
    const each = await Promise.all(ok.map((k) => search(`key = ${k}`).catch(() => [])))
    return each.flat()
  }
}

export async function jiraIssue(key: string): Promise<JiraIssueDetail> {
  const k = key.toUpperCase()
  if (!KEY.test(k)) throw new JiraError(`“${key}” is not an issue key`)
  const [raw, tr] = await Promise.all([
    call<RawIssue>(`issue/${k}?fields=${FIELDS},description,labels,parent,subtasks,issuelinks&expand=renderedFields`),
    call<{ transitions: { id: string; name: string; to: { name: string } }[] }>(`issue/${k}/transitions`),
  ])
  const base = toIssue(raw)
  const description = adfToMarkdown(raw.fields.description).trim()
  return {
    ...base,
    html: raw.renderedFields?.description ?? '',
    text: taskText(base, description),
    labels: raw.fields.labels ?? [],
    parent: raw.fields.parent ? { key: raw.fields.parent.key, summary: raw.fields.parent.fields?.summary ?? '' } : null,
    transitions: tr.transitions.map((t) => ({ id: t.id, name: t.name, to: t.to.name })),
    subtasks: (raw.fields.subtasks ?? []).map(toRef),
    related: (raw.fields.issuelinks ?? []).flatMap((l) =>
      l.outwardIssue
        ? [{ relation: l.type?.outward ?? 'relates to', issue: toRef(l.outwardIssue) }]
        : l.inwardIssue
          ? [{ relation: l.type?.inward ?? 'relates to', issue: toRef(l.inwardIssue) }]
          : [],
    ),
  }
}

/** A Jira document from plain text: blank lines split paragraphs, "- " lines make a list. */
function adf(text: string) {
  const content: unknown[] = []
  for (const block of text.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n')
    if (lines.every((l) => /^\s*[-*] /.test(l)))
      content.push({
        type: 'bulletList',
        content: lines.map((l) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: l.replace(/^\s*[-*] /, '') }] }],
        })),
      })
    else
      content.push({
        type: 'paragraph',
        content: lines.flatMap((l, i) => [
          ...(i ? [{ type: 'hardBreak' }] : []),
          ...(l ? [{ type: 'text', text: l }] : []),
        ]),
      })
  }
  return { type: 'doc', version: 1, content }
}

/** Creates an issue assigned to you, as a Task when the project has that type. */
export async function createIssue(o: { project: string; summary: string; description?: string; parent?: string }) {
  const project = o.project.toUpperCase()
  if (!/^[A-Z][A-Z0-9_]+$/.test(project)) throw new JiraError('Choose a project')
  if (!o.summary.trim()) throw new JiraError('Write what the issue is about')
  const [meta, me] = await Promise.all([
    call<{ issueTypes?: { id: string; name: string; subtask?: boolean }[] }>(`project/${project}`),
    call<{ accountId: string }>('myself'),
  ])
  const types = (meta.issueTypes ?? []).filter((t) => !!t.subtask === !!o.parent)
  const type = types.find((t) => /^(task|sub-?task)$/i.test(t.name)) ?? types[0]
  if (!type) throw new JiraError(`No issue type to use in ${project}`)
  const fields: Record<string, unknown> = {
    project: { key: project },
    summary: o.summary.trim().slice(0, 250),
    issuetype: { id: type.id },
    assignee: { accountId: me.accountId },
  }
  if (o.description?.trim()) fields.description = adf(o.description)
  if (o.parent) fields.parent = { key: o.parent.toUpperCase() }
  const out = await call<{ key: string }>('issue', { method: 'POST', body: { fields } })
  remember([out.key])
  return out.key
}

/** Adds a comment written as plain text (paragraphs and "- " lists). */
export async function commentText(key: string, text: string): Promise<void> {
  if (!KEY.test(key.toUpperCase())) throw new JiraError(`“${key}” is not an issue key`)
  if (!text.trim()) throw new JiraError('Write the comment first')
  await call(`issue/${key.toUpperCase()}/comment`, { method: 'POST', body: { body: adf(text) } })
}

/** A draft update for the issue: the commits on its branches, what they change, its pull requests. */
export async function updateDraft(key: string): Promise<string> {
  const k = key.toUpperCase()
  const links = (await jiraLinks([k]))[k] ?? { branches: [], pulls: [] }
  const parts: string[] = []
  // a task folder shares its branches with the repository it came from: list each once
  const seen = new Set<string>()
  for (const b of links.branches) {
    const repo = (await listRepos()).find((r) => r.id === b.repoId)
    if (!repo) continue
    const common = (await gitMaybe(repo.path, ['rev-parse', '--git-common-dir']))?.trim() ?? repo.path
    const id = `${common.startsWith('/') ? common : `${repo.path}/${common}`}:${b.branch}`
    if (seen.has(id)) continue
    seen.add(id)
    const base = await baseBranch(repo.path).catch(() => 'main')
    const from = (await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `origin/${base}`]))
      ? `origin/${base}`
      : base
    const log = await gitMaybe(repo.path, ['log', '--no-merges', '--format=%s', `${from}..${b.branch}`])
    const stat = await gitMaybe(repo.path, ['diff', '--shortstat', `${from}...${b.branch}`])
    const commits = (log ?? '').split('\n').filter(Boolean)
    if (!commits.length) continue
    parts.push(
      [`${repo.name}, branch ${b.branch}:`, ...commits.slice(0, 15).map((c) => `- ${c}`)].join('\n'),
      ...(stat?.trim() ? [stat.trim()] : []),
    )
  }
  const pulls = await pullLists().catch(() => null)
  for (const p of links.pulls) {
    const pr = [...(pulls?.mine ?? []), ...(pulls?.reviewed ?? []), ...(pulls?.reviewRequested ?? [])].find(
      (x) => x.repo === p.repo && x.number === p.number,
    )
    parts.push(`Pull request: ${pr?.url ?? `${p.repo}#${p.number}`}`)
  }
  return parts.length ? parts.join('\n\n') : 'No commits on a branch for this issue yet.'
}

function taskText(i: JiraIssue, description: string): string {
  return [
    `# ${i.key}: ${i.summary}`,
    '',
    `Jira: ${i.url}`,
    `Type: ${i.type}${i.priority ? ` · Priority: ${i.priority}` : ''} · Status: ${i.status.name}`,
    '',
    '## Description',
    '',
    description || '(no description)',
    '',
  ].join('\n')
}

export async function transitionIssue(key: string, id: string): Promise<void> {
  if (!/^\d+$/.test(id)) throw new JiraError('Unknown transition')
  await call(`issue/${key.toUpperCase()}/transitions`, { method: 'POST', body: { transition: { id } } })
}

/** Moves an issue to the status named in Settings, if it isn't there already. */
async function moveTo(key: string, target: string): Promise<string> {
  if (!target.trim()) return ''
  const t = target.trim().toLowerCase()
  const issue = await jiraIssue(key)
  if (issue.status.name.toLowerCase() === t) return `${key} is already ${issue.status.name}`
  const step = issue.transitions.find((x) => x.to.toLowerCase() === t || x.name.toLowerCase() === t)
  if (!step) return `${key} can't move to “${target}” from ${issue.status.name}`
  await transitionIssue(key, step.id)
  return `Moved ${key} to ${step.to}`
}

export async function commentOn(key: string, text: string, link?: string): Promise<void> {
  const content: unknown[] = [{ type: 'text', text }]
  if (link) content.push({ type: 'text', text: link, marks: [{ type: 'link', attrs: { href: link } }] })
  await call(`issue/${key.toUpperCase()}/comment`, {
    method: 'POST',
    body: { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content }] } },
  })
}

// ---- keys in branches, commits and pull requests ------------------------------------------

/** The first issue key in a text: PROJ-123 anywhere, proj-123 too for a known project. */
export function keyIn(text: string, projects = read().projects): string | null {
  for (const m of text.matchAll(/(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9_]+)-(\d+)(?![A-Za-z0-9])/g)) {
    const project = m[1].toUpperCase()
    // Known projects in any case; before any are known, PROJ-123 in capitals only.
    if (projects.length ? projects.includes(project) : m[1] === project) return `${project}-${m[2]}`
  }
  return null
}

/** Every local branch and open pull request that mentions one of these keys. */
export async function jiraLinks(keys: string[]): Promise<Record<string, JiraLinks>> {
  const want = new Set(keys.map((k) => k.toUpperCase()))
  const out: Record<string, JiraLinks> = {}
  const slot = (k: string) => (out[k] ??= { branches: [], pulls: [] })
  await Promise.all(
    (await listRepos()).map(async (r) => {
      const [refs, head] = await Promise.all([
        gitMaybe(r.path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']).catch(() => null),
        gitMaybe(r.path, ['symbolic-ref', '--short', 'HEAD']).catch(() => null),
      ])
      for (const b of (refs ?? '').split('\n').filter(Boolean)) {
        const k = keyIn(b)
        if (k && want.has(k))
          slot(k).branches.push({ repoId: r.id, repoName: r.name, branch: b, current: b === head?.trim() })
      }
    }),
  )
  const lists = await pullLists().catch(() => null)
  if (lists) {
    const seen = new Set<string>()
    const groups = { reviewRequested: lists.reviewRequested, reviewed: lists.reviewed, mine: lists.mine }
    for (const [group, list] of Object.entries(groups))
      for (const p of list) {
        const k = keyIn(`${p.headRef} ${p.title}`)
        const id = `${p.host}/${p.repo}#${p.number}`
        if (!k || !want.has(k) || seen.has(id)) continue
        seen.add(id)
        slot(k).pulls.push({
          host: p.host,
          repo: p.repo,
          number: p.number,
          title: p.title,
          draft: p.draft,
          mine: group === 'mine',
        })
      }
  }
  return out
}

// ---- starting an issue, and what pull requests and merges do --------------------------------

function slug(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'work'
  )
}

export function branchFor(key: string, summary: string): string {
  return read().branchFormat.replaceAll('{key}', key).replaceAll('{slug}', slug(summary))
}

/** Where new work starts: origin's copy of the base branch when there is one. */
async function startPoint(repo: RepoRef, base: string): Promise<string> {
  await git(repo.path, ['fetch', 'origin', '--quiet'], 120_000).catch(() => {})
  for (const ref of [`origin/${base}`, base])
    if (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], [1])) return ref
  return 'HEAD'
}

export async function startIssue(
  repo: RepoRef,
  o: { key: string; base: string; worktree: boolean; taskFile: boolean; branch?: string },
): Promise<JiraStarted> {
  const issue = await jiraIssue(o.key)
  const branch = o.branch?.trim() || branchFor(issue.key, issue.summary)
  if (await gitOptional(repo.path, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], [1]))
    throw new GitError(`${branch} already exists: switch to it on the Branches tab`)
  const from = await startPoint(repo, o.base)
  let folder: string | undefined
  if (o.worktree) {
    folder = await addTask(repo, branch, await verifyRef(repo, from))
  } else {
    await git(repo.path, ['switch', '--no-track', '-c', branch, from])
  }
  if (o.taskFile) await writeLocalFile(folder ?? repo.path, TASK_FILE, issue.text)
  const jira = await moveTo(issue.key, read().moves.start).catch((e: Error) => e.message)
  return { branch, repoId: folder ? repoId(folder) : repo.id, folder, jira }
}

export async function writeTaskFile(repo: RepoRef, key: string): Promise<string> {
  const issue = await jiraIssue(key)
  return writeLocalFile(repo.path, TASK_FILE, issue.text)
}

/** After a pull request is opened: move the issue and leave the link in it. */
export async function afterPullOpened(branch: string, title: string, url: string): Promise<string> {
  if (!jiraReady()) return ''
  const key = keyIn(`${branch} ${title}`)
  if (!key) return ''
  const notes: string[] = []
  await commentOn(key, 'Pull request: ', url).then(
    () => notes.push(`Linked it in ${key}`),
    (e: Error) => notes.push(e.message),
  )
  notes.push(await moveTo(key, read().moves.pull).catch((e: Error) => e.message))
  return notes.filter(Boolean).join(' · ')
}

export async function afterPullMerged(branch: string, title: string): Promise<string> {
  if (!jiraReady()) return ''
  const key = keyIn(`${branch} ${title}`)
  if (!key) return ''
  return moveTo(key, read().moves.merge).catch((e: Error) => e.message)
}

/** Title and description for a new pull request on an issue's branch. */
export async function pullTextFor(
  branch: string,
  title: string,
  body: string,
): Promise<{ title: string; body: string }> {
  if (!jiraReady()) return { title, body }
  const key = keyIn(branch)
  if (!key) return { title, body }
  const issue = await jiraIssues([key])
    .then((l) => l[0])
    .catch(() => undefined)
  const head = keyIn(title) ? title : issue ? `${key}: ${issue.summary}` : `${key}: ${title}`
  const link = issue?.url ?? `${checkSite(read().site)}/browse/${key}`
  return { title: head, body: body.includes(link) ? body : `${body ? `${body}\n\n` : ''}Jira: ${link}` }
}

// ---- Atlassian Document Format → Markdown (for TASK.md and the agent) ---------------------

interface Node {
  type: string
  text?: string
  content?: Node[]
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

export function adfToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return typeof doc === 'string' ? doc : ''
  return block(doc as Node, '').replace(/\n{3,}/g, '\n\n')
}

function inline(nodes: Node[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let t = n.text ?? ''
        for (const m of n.marks ?? []) {
          if (m.type === 'code') t = `\`${t}\``
          else if (m.type === 'strong') t = `**${t}**`
          else if (m.type === 'em') t = `*${t}*`
          else if (m.type === 'strike') t = `~~${t}~~`
          else if (m.type === 'link') t = `[${t}](${String(m.attrs?.href ?? '')})`
        }
        return t
      }
      if (n.type === 'hardBreak') return '\n'
      if (n.type === 'mention') return String(n.attrs?.text ?? '@someone')
      if (n.type === 'emoji') return String(n.attrs?.text ?? n.attrs?.shortName ?? '')
      if (n.type === 'inlineCard') return String(n.attrs?.url ?? '')
      if (n.type === 'status') return `[${String(n.attrs?.text ?? '')}]`
      if (n.type === 'date') return new Date(Number(n.attrs?.timestamp)).toISOString().slice(0, 10)
      return inline(n.content)
    })
    .join('')
}

function block(n: Node, indent: string): string {
  const kids = (sep = '\n\n') => (n.content ?? []).map((c) => block(c, indent)).join(sep)
  switch (n.type) {
    case 'doc':
      return kids()
    case 'paragraph':
      return indent + inline(n.content).replace(/\n/g, `\n${indent}`)
    case 'heading':
      return `${'#'.repeat(Math.min(6, Number(n.attrs?.level ?? 2)))} ${inline(n.content)}`
    case 'bulletList':
    case 'orderedList':
      return (n.content ?? [])
        .map((item, i) => {
          const mark = n.type === 'orderedList' ? `${i + 1}.` : '-'
          const inner = (item.content ?? []).map((c) => block(c, `${indent}  `).trimStart()).join(`\n`)
          return `${indent}${mark} ${inner}`
        })
        .join('\n')
    case 'taskList':
      return (n.content ?? [])
        .map((item) => `${indent}- [${item.attrs?.state === 'DONE' ? 'x' : ' '}] ${inline(item.content)}`)
        .join('\n')
    case 'codeBlock':
      return `\`\`\`${String(n.attrs?.language ?? '')}\n${inline(n.content)}\n\`\`\``
    case 'blockquote':
      return kids()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    case 'rule':
      return '---'
    case 'panel':
      return kids()
    case 'table':
      return (n.content ?? [])
        .map(
          (row) =>
            `| ${(row.content ?? []).map((cell) => inline(cell.content?.flatMap((c) => c.content ?? []))).join(' | ')} |`,
        )
        .join('\n')
    case 'mediaSingle':
    case 'mediaGroup':
      return '(attachment)'
    default:
      return n.content ? kids() : inline([n])
  }
}
