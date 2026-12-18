// What Reef keeps about your Jira: the site, the email, where the token is, and how issues
// move. The token lives in the system's keychain where there is one, else in jira.json.
import { join } from 'node:path'
import type { JiraMoves, JiraSettings } from '../../shared/types/index.ts'
import { HOME_DIR, readJson, writeJson, secretPlace, secretStore, type SecretPlace } from '../storage/index.ts'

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

export function read(): Stored {
  const raw = readJson<Partial<Stored> | null>(FILE, null) ?? {}
  return { ...DEFAULTS, ...raw, moves: { ...DEFAULTS.moves, ...raw.moves } }
}

export const write = (s: Stored) => writeJson(FILE, s)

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
export async function tokenOf(s: Stored): Promise<string> {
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
export function checkSite(site: string): string {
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
