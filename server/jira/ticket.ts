// Everything about one ticket in every repository: branches named after it, commits that
// mention it and pull requests about it, for "PROJ-123" in the search.
import type { TicketRepo, TicketResult } from '../../shared/types/index.ts'
import { git, GitError } from '../git/index.ts'
import { gh } from '../github/index.ts'
import { listRepos, remoteOf } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'

export const TICKET = /^[A-Za-z][A-Za-z0-9]+-\d+$/

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function inRepo(repo: RepoRef, key: string, mentions: RegExp): Promise<TicketRepo | null> {
  const [refs, log, head] = await Promise.all([
    git(repo.path, [
      'for-each-ref',
      '--format=%(refname)%09%(committerdate:iso-strict)',
      'refs/heads',
      'refs/remotes',
    ]).catch(() => ''),
    git(repo.path, [
      'log',
      '--all',
      '-i',
      '-F',
      `--grep=${key}`,
      '-n',
      '40',
      '--format=%H%x1f%s%x1f%an%x1f%aI%x1f%b%x1e',
    ]).catch(() => ''),
    git(repo.path, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
  ])
  const branches: TicketRepo['branches'] = []
  const local = new Set<string>()
  for (const l of refs.split('\n')) {
    const [ref, date] = l.split('\t')
    if (!ref || ref.endsWith('/HEAD')) continue
    const remote = ref.startsWith('refs/remotes/')
    const name = ref.replace(/^refs\/(heads|remotes)\//, '')
    if (!mentions.test(name)) continue
    // a remote branch that is also here locally is the same work
    if (!remote) local.add(name)
    else if (local.has(name.replace(/^[^/]+\//, ''))) continue
    branches.push({ name, remote, date })
  }
  const commits: TicketRepo['commits'] = []
  for (const rec of log.split('\x1e')) {
    const [hash, subject, author, date, body] = rec.trim().split('\x1f')
    if (hash && mentions.test(`${subject}\n${body ?? ''}`)) commits.push({ hash, subject, author, date })
  }

  let pulls: TicketRepo['pulls'] = []
  let pullsError: string | undefined
  const remote = await remoteOf(repo)
  if (remote && remote.host === 'github.com') {
    try {
      const out = await gh(
        [
          'pr',
          'list',
          '--repo',
          remote.slug,
          '--state',
          'all',
          '--limit',
          '10',
          '--search',
          key,
          '--json',
          'number,title,state,isDraft,headRefName,url',
        ],
        { timeoutMs: 15_000 },
      )
      const list = JSON.parse(out) as {
        number: number
        title: string
        state: string
        isDraft: boolean
        headRefName: string
        url: string
      }[]
      // GitHub's search found it in the title, the description or a comment
      pulls = list.map((p) => ({
        host: remote.host,
        repo: remote.slug,
        number: p.number,
        title: p.title,
        state: p.state.toLowerCase(),
        draft: p.isDraft,
        headRef: p.headRefName,
        url: p.url,
      }))
    } catch (e) {
      pullsError = e instanceof Error ? e.message : String(e)
    }
  }
  if (!branches.length && !commits.length && !pulls.length) return null
  return { repoId: repo.id, repoName: repo.name, current: head.trim(), branches, commits, pulls, pullsError }
}

export async function ticketLookup(raw: string): Promise<TicketResult> {
  const key = raw.trim().toUpperCase()
  if (!TICKET.test(key)) throw new GitError('A ticket looks like PROJ-123')
  // PROJ-12 must not match PROJ-123
  const mentions = new RegExp(`(^|[^A-Za-z0-9])${escape(key)}(?![0-9])`, 'i')
  const found = await Promise.all((await listRepos()).map((r) => inRepo(r, key, mentions)))
  return { key, repos: found.filter((r): r is TicketRepo => r !== null) }
}
