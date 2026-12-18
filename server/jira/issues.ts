// Your issues: reading them, creating them, commenting on them and moving them along.
import type { JiraIssue, JiraIssueDetail, JiraRef, JiraStatus } from '../../shared/types/index.ts'
import { adf, adfToMarkdown } from './adf.ts'
import { call } from './client.ts'
import { JiraError, checkSite, read, write } from './settings.ts'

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

export async function transitionIssue(key: string, id: string): Promise<void> {
  if (!/^\d+$/.test(id)) throw new JiraError('Unknown transition')
  await call(`issue/${key.toUpperCase()}/transitions`, { method: 'POST', body: { transition: { id } } })
}

/** Moves an issue to the status named in Settings, if it isn't there already. */
export async function moveTo(key: string, target: string): Promise<string> {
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
