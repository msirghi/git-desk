// Signing a browser in without the token in a URL. The link the terminal prints carries a
// time, a random nonce and an HMAC of both made with the token: it works once, for a few
// minutes, so the copy left in the browser's history (or a synced profile) is worthless.
// The token itself never leaves this machine's files: the cookie holds a session value (below).
//
// The same HMAC, under another label, lets `reef` check that what answers on the port is
// this Reef before it opens a link there: a program that took the port gets nothing.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/** How long a printed link works. */
export const LINK_MS = 10 * 60_000

const sign = (token: string, label: string, data: string) =>
  createHmac('sha256', token).update(`${label}:${data}`).digest('hex')

export function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** The query of a one-time sign-in link: /auth?<this>. */
export function loginQuery(token: string, now = Date.now()): string {
  const n = randomBytes(16).toString('hex')
  const t = String(now)
  return new URLSearchParams({ t, n, s: sign(token, 'login', `${t}:${n}`) }).toString()
}

/** Checks sign-in links; each one is taken once. */
export function loginChecker(token: string) {
  const used = new Map<string, number>()
  return (q: URLSearchParams, now = Date.now()): boolean => {
    const t = q.get('t') ?? ''
    const n = q.get('n') ?? ''
    const s = q.get('s') ?? ''
    if (!/^\d{1,15}$/.test(t) || !/^[0-9a-f]{32}$/.test(n)) return false
    const at = Number(t)
    // a little room for a clock that moved back; never a link from the future beyond that
    if (now - at > LINK_MS || at - now > 60_000) return false
    if (!same(s, sign(token, 'login', `${t}:${n}`))) return false
    for (const [k, until] of used) if (until < now) used.delete(k)
    if (used.has(n)) return false
    used.set(n, at + LINK_MS)
    return true
  }
}

// The session cookie. A browser sends localhost's cookies to every port on localhost, so
// any local server you open in it (another project's dev server, a container) can read
// this one. It therefore never holds the token: only a time and an HMAC of it, under its
// own label. Whoever reads it cannot make sign-in links or port proofs, and it stops
// working once it is SESSION_MS old; each visit to the page gives a fresh one.

/** How long a session cookie stays valid without opening Reef. */
export const SESSION_MS = 30 * 24 * 3600 * 1000

/** A new session cookie's value: `<time>.<hmac>`. */
export function sessionValue(token: string, now = Date.now()): string {
  const t = String(now)
  return `${t}.${sign(token, 'session', t)}`
}

/** True for a session cookie made with this token that has not expired. */
export function validSession(token: string, value: string, now = Date.now()): boolean {
  const m = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(value)
  if (!m) return false
  const at = Number(m[1])
  if (now - at > SESSION_MS || at - now > 60_000) return false
  return same(m[2], sign(token, 'session', m[1]))
}

/** Path that proves which Reef answers on a port, to whoever knows its token. */
export const PROOF_PATH = '/reef-proof'

export const proofOf = (token: string, nonce: string) => sign(token, 'proof', nonce)

/** True when the server on the port is the Reef that holds this token. */
export async function isOurServer(port: number, token: string): Promise<boolean> {
  const nonce = randomBytes(16).toString('hex')
  try {
    const res = await fetch(`http://localhost:${port}${PROOF_PATH}?n=${nonce}`, {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    })
    if (!res.ok) return false
    const body = (await res.json()) as { proof?: unknown }
    return typeof body.proof === 'string' && same(body.proof, proofOf(token, nonce))
  } catch {
    return false
  }
}
