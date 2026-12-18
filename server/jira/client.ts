// The only place Reef talks to Jira: the token goes to your site, or to Atlassian's address
// for it when it is a token with scopes, and never after a redirect.
import { CERT_CODES, CERT_HINT } from '../platform/index.ts'
import { JiraError, checkSite, read, tokenOf, write } from './settings.ts'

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

export async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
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
