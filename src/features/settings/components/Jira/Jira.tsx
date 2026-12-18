// Settings → Jira: the site, your email and an API token; where issues move; branch names.
import { useState } from 'react'
import { CircleCheck, Loader2 } from 'lucide-react'
import type { JiraSettings } from '../../../../../shared/types/index.ts'
import { jiraApi, jiraOn, reloadJira, useJiraState } from '../../../../lib/jira'
import { errorText, notify } from '../../../../lib/notify'
import { Button } from '../../../../ui'

const TOKEN_PLACE = {
  keychain: 'The token is kept in the macOS keychain.',
  'secret-service': 'The token is kept in the system keyring.',
  file: 'The token is kept in ~/.git-desk/jira.json: there is no keychain to keep it in here.',
}

/** What Reef needs: the same list as SCOPES in server/jira.ts. */
const SCOPES = (
  <>
    <code>read:jira-work</code>, <code>write:jira-work</code> and <code>read:jira-user</code>
  </>
)

const field =
  'mt-1 h-8 w-full rounded-md border border-line2 bg-surface px-2.5 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

export function JiraSection() {
  const { settings: s, error } = useJiraState()
  if (error)
    return (
      <section>
        <p role="alert">{error}</p>
        <Button onClick={() => reloadJira()}>Retry</Button>
      </section>
    )
  if (!s) return <p>Loading Jira settings…</p>
  return <JiraForm key={`${s.site}|${s.email}|${s.hasToken}`} s={s} />
}

function JiraForm({ s }: { s: JiraSettings }) {
  const [site, setSite] = useState(s.site)
  const [email, setEmail] = useState(s.email)
  const [token, setToken] = useState('')
  const [moves, setMoves] = useState(s.moves)
  const [branchFormat, setBranchFormat] = useState(s.branchFormat)
  const [busy, setBusy] = useState(false)
  const [me, setMe] = useState<string | null>(null)
  const on = jiraOn(s)

  const save = async () => {
    setBusy(true)
    try {
      const next = await jiraApi.save({ site, email, token: token || undefined, moves, branchFormat })
      setToken('')
      reloadJira(next)
      if (jiraOn(next)) {
        const who = await jiraApi.test()
        setMe(who.name)
        reloadJira(await jiraApi.settings()) // the first call finds out whether the token has scopes
        notify(`Connected to Jira as ${who.name}`)
      } else notify('Saved')
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const disconnect = async () => {
    reloadJira(await jiraApi.save({ clear: true }))
    setMe(null)
    notify('Disconnected from Jira: the token is deleted')
  }
  const setCommitKey = async (v: boolean) => reloadJira(await jiraApi.save({ commitKey: v }))

  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        Jira {on && <CircleCheck size={15} className="text-add" />}
      </h2>
      <p className="mt-1 text-[13px] text-ink2">
        Your issues on the start page, next to your repositories. The token stays on this computer, in the system’s
        keychain where there is one (else in ~/.git-desk, readable by you only), and is sent only to your Jira site.
      </p>
      <div className="mt-4 grid max-w-2xl gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-ink2 sm:col-span-2">
          Site
          <input
            value={site}
            onChange={(e) => setSite(e.target.value)}
            placeholder="https://your-team.atlassian.net"
            className={field}
          />
        </label>
        <label className="block text-[12px] text-ink2">
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={field} />
        </label>
        <label className="block text-[12px] text-ink2">
          API token
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="new-password"
            placeholder={s.hasToken ? 'Saved — type to replace it' : 'Paste the token'}
            className={field}
          />
        </label>
      </div>
      {s.hasToken && (
        <p className="mt-2 text-[12px] text-ink2">
          {TOKEN_PLACE[s.tokenIn ?? 'file']}{' '}
          {s.scoped
            ? 'It is a token with scopes: it reaches Jira only.'
            : 'A token without scopes can also act as you in Confluence and the rest of Atlassian: one with scopes is safer.'}
        </p>
      )}
      <p className="mt-2 text-[12px] text-ink3">
        Make a token at{' '}
        <a
          href="https://id.atlassian.com/manage-profile/security/api-tokens"
          target="_blank"
          rel="noreferrer"
          className="text-acc hover:underline"
        >
          id.atlassian.com → Security → API tokens
        </a>
        . Safest: <b>Create API token with scopes</b>, for Jira, with {SCOPES} and an expiry date.
      </p>

      <h3 className="mt-6 text-[13px] font-semibold">Move the issue when you…</h3>
      <div className="mt-2 grid max-w-2xl gap-3 sm:grid-cols-3">
        {(
          [
            ['start', 'Start it'],
            ['pull', 'Open its pull request'],
            ['merge', 'Merge it'],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block text-[12px] text-ink2">
            {label}
            <input
              value={moves[k]}
              onChange={(e) => setMoves({ ...moves, [k]: e.target.value })}
              placeholder="Leave it where it is"
              className={field}
            />
          </label>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-ink3">
        Status names as your board spells them. Opening the pull request also links it in the issue.
      </p>

      <label className="mt-5 block max-w-sm text-[12px] text-ink2">
        New branch names
        <input
          value={branchFormat}
          onChange={(e) => setBranchFormat(e.target.value)}
          className={`${field} font-mono`}
        />
        <span className="mt-1 block text-ink3">
          {'{key}'} and {'{slug}'}: PROJ-123-fix-the-login-page from “{'{key}-{slug}'}”
        </span>
      </label>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button kind="primary" disabled={busy || !site.trim() || !email.trim()} onClick={() => void save()}>
          {busy && <Loader2 size={14} className="animate-spin" />} {on ? 'Save' : 'Connect'}
        </Button>
        {on && (
          <Button kind="ghost" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        )}
        {me && <span className="text-[13px] text-add">Signed in as {me}</span>}
      </div>

      {on && (
        <label className="mt-5 flex cursor-pointer items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            className="accent-acc"
            checked={s.commitKey}
            onChange={(e) => void setCommitKey(e.target.checked)}
          />
          Start commit messages with the issue key on its branch (PROJ-123: …)
        </label>
      )}
    </section>
  )
}
