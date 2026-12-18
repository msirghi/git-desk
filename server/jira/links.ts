// Issue keys in branches, commits and pull requests: what links an issue to your work.
import type { JiraLinks } from '../../shared/types/index.ts'
import { gitMaybe } from '../git/index.ts'
import { pullLists } from '../github/index.ts'
import { listRepos } from '../repos/index.ts'
import { read } from './settings.ts'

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
