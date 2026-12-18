// What is deployed where: GitHub deployments of every local repository, by environment.
// One GraphQL call per host (the repositories as aliases), through the signed-in `gh`.
import type { DeployState, Deployment, EnvDeploys, RepoDeploys } from '../../shared/types/index.ts'
import { GhError, gh, withHost } from './client.ts'
import { gitMaybe } from '../git/index.ts'
import { baseBranch, findRepo, listRepos, remoteOf } from '../repos/index.ts'
import type { RepoRef } from '../git/index.ts'

const SLUG = /^[\w.-]+\/[\w.-]+$/
/** Repositories in one query: keeps each call well under GitHub's time limit. */
const CHUNK = 25

const FIELDS = `nameWithOwner url
  deployments(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
    nodes {
      environment state createdAt commitOid
      ref { name }
      creator { login }
      commit { messageHeadline }
      latestStatus { state environmentUrl logUrl }
    }
  }`

interface RawDeployment {
  environment: string | null
  state: string
  createdAt: string
  commitOid: string
  ref: { name: string } | null
  creator: { login: string } | null
  commit: { messageHeadline: string } | null
  latestStatus: { state: string; environmentUrl: string | null; logUrl: string | null } | null
}

interface RawRepo {
  nameWithOwner: string
  url: string
  deployments: { nodes: RawDeployment[] }
}

/** The deployment's own state wins only when it has no status yet. */
function stateOf(d: RawDeployment): DeployState {
  const s = d.latestStatus?.state ?? d.state
  if (s === 'SUCCESS' || s === 'ACTIVE') return 'success'
  if (s === 'FAILURE' || s === 'ERROR') return 'failure'
  if (s === 'INACTIVE' || s === 'DESTROYED' || s === 'ABANDONED') return 'inactive'
  return 'pending'
}

function toDeployment(d: RawDeployment): Deployment {
  return {
    sha: d.commitOid,
    ref: d.ref?.name ?? null,
    title: d.commit?.messageHeadline ?? null,
    at: d.createdAt,
    by: d.creator?.login ?? null,
    state: stateOf(d),
    url: d.latestStatus?.environmentUrl || null,
    logUrl: d.latestStatus?.logUrl || null,
  }
}

/** Production first, then staging-like names, then the rest by the newest deployment. */
function rank(name: string): number {
  const n = name.toLowerCase()
  if (/^prod|production|^live$|^main$/.test(n)) return 0
  if (/stag|^pre-?prod|^uat/.test(n)) return 1
  if (/^dev|develop|^test|^qa/.test(n)) return 2
  return 3
}

/** Deployments kept per environment for its history. */
const HISTORY = 15

/** Newest first in, one entry per environment out. */
export function byEnvironment(
  nodes: RawDeployment[],
): { name: string; current: Deployment | null; latest: Deployment | null; history: Deployment[] }[] {
  const envs = new Map<
    string,
    { current: Deployment | null; latest: Deployment | null; newest: string; history: Deployment[] }
  >()
  for (const raw of nodes) {
    const name = raw.environment || 'default'
    const d = toDeployment(raw)
    let e = envs.get(name)
    if (!e) {
      e = { current: null, latest: null, newest: d.at, history: [] }
      envs.set(name, e)
      // a newer attempt that has not (yet) succeeded is worth showing next to what runs
      if (d.state === 'pending' || d.state === 'failure') e.latest = d
    }
    if (!e.current && d.state === 'success') e.current = d
    if (e.history.length < HISTORY) e.history.push(d)
  }
  return [...envs]
    .filter(([, e]) => e.current || e.latest)
    .sort(([a, x], [b, y]) => rank(a) - rank(b) || y.newest.localeCompare(x.newest))
    .map(([name, e]) => ({ name, current: e.current, latest: e.latest, history: e.history }))
}

/** Commits on origin's copy of the branch it was deployed from (else the base) that it lacks. */
async function behindOf(
  repo: RepoRef,
  base: string,
  d: Deployment,
): Promise<{ behind: number | null; against: string }> {
  const fromBranch =
    d.ref && !/^[0-9a-f]{40}$/.test(d.ref)
      ? await gitMaybe(repo.path, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${d.ref}`])
      : null
  const against = fromBranch ? d.ref! : base
  const out = await gitMaybe(repo.path, ['rev-list', '--count', `${d.sha}..refs/remotes/origin/${against}`])
  return { behind: out === null ? null : Number(out.trim()), against }
}

async function forRepo(repo: RepoRef, host: string, raw: RawRepo): Promise<RepoDeploys> {
  const base = await baseBranch(repo.path).catch(() => 'main')
  const envs: EnvDeploys[] = await Promise.all(
    byEnvironment(raw.deployments.nodes).map(async (e) => ({
      ...e,
      ...(e.current ? await behindOf(repo, base, e.current) : { behind: null, against: base }),
    })),
  )
  return { repoId: repo.id, name: repo.name, host, repo: raw.nameWithOwner, url: raw.url, base, envs }
}

async function askHost(host: string, list: { repo: RepoRef; slug: string }[]): Promise<RepoDeploys[]> {
  const parts = list.map(({ slug }, i) => {
    const [owner, name] = slug.split('/')
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${FIELDS} }`
  })
  let data: Record<string, RawRepo | null> = {}
  let errors: { path?: string[]; message: string }[] = []
  try {
    const out = await gh(withHost(host, ['api', 'graphql', '-f', `query=query { ${parts.join('\n')} }`]), {
      timeoutMs: 60_000,
      partial: true,
    })
    ;({ data, errors = [] } = JSON.parse(out) as { data: typeof data; errors?: typeof errors })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return list.map(({ repo, slug }) => ({
      repoId: repo.id,
      name: repo.name,
      host,
      repo: slug,
      url: `https://${host}/${slug}`,
      base: '',
      envs: [],
      error: message,
    }))
  }
  return Promise.all(
    list.map(async ({ repo, slug }, i) => {
      const raw = data?.[`r${i}`]
      if (raw) return forRepo(repo, host, raw)
      const why = errors.find((x) => x.path?.[0] === `r${i}`)?.message ?? 'Not found on GitHub'
      return {
        repoId: repo.id,
        name: repo.name,
        host,
        repo: slug,
        url: `https://${host}/${slug}`,
        base: '',
        envs: [],
        error: why,
      }
    }),
  )
}

let cache: { at: number; data: RepoDeploys[] } | null = null
const FRESH_MS = 60_000

/** Every local repository with a GitHub remote, with what each of its environments runs. */
export async function deployments(refresh = false): Promise<RepoDeploys[]> {
  if (!refresh && cache && Date.now() - cache.at < FRESH_MS) return cache.data
  const byHost = new Map<string, { repo: RepoRef; slug: string }[]>()
  const seen = new Set<string>()
  for (const repo of await listRepos()) {
    const r = await remoteOf(repo)
    if (!r || !SLUG.test(r.slug) || seen.has(`${r.host}/${r.slug}`)) continue
    seen.add(`${r.host}/${r.slug}`)
    byHost.set(r.host, [...(byHost.get(r.host) ?? []), { repo, slug: r.slug }])
  }
  const jobs: Promise<RepoDeploys[]>[] = []
  for (const [host, list] of byHost)
    for (let i = 0; i < list.length; i += CHUNK) jobs.push(askHost(host, list.slice(i, i + CHUNK)))
  const data = (await Promise.all(jobs)).flat().sort((a, b) => a.name.localeCompare(b.name))
  cache = { at: Date.now(), data }
  return data
}

/** One repository's deployments: from the list when it is fresh, else asked for on its own. */
export async function deploymentsOf(repoId: string, refresh = false): Promise<RepoDeploys> {
  const hit = cache?.data.find((r) => r.repoId === repoId)
  if (!refresh && hit && cache && Date.now() - cache.at < FRESH_MS) return hit
  const repo = await findRepo(repoId)
  const r = await remoteOf(repo)
  if (!r || !SLUG.test(r.slug)) throw new GhError('This repository has no GitHub remote')
  const [one] = await askHost(r.host, [{ repo, slug: r.slug }])
  if (cache) cache.data = cache.data.map((x) => (x.repoId === repoId ? one : x))
  return one
}
