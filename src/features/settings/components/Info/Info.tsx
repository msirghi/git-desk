// Info: how Reef works and what it does with your data, for people who want to know
// what runs on their laptop before they trust it. Keep it in step with the server: every
// claim here is checked in server/http.ts, server/git.ts, server/store.ts and server/update.ts.
import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'

const code = (s: string) => <code className="font-mono text-[12px]">{s}</code>

function Section({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {lead && <p className="mt-1 text-[13px] text-ink2">{lead}</p>}
      {children}
    </section>
  )
}

/** Points with a short bold lead, as in a README. */
function Points({ items }: { items: [string, ReactNode][] }) {
  return (
    <ul className="mt-3 space-y-2 text-[13px] text-ink2">
      {items.map(([lead, text]) => (
        <li key={lead} className="flex gap-2">
          <span aria-hidden="true" className="mt-[7px] size-1 shrink-0 rounded-full bg-ink3" />
          <span>
            <span className="font-medium text-ink">{lead}.</span> {text}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-line">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-sunken text-[12px] text-ink3">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-ink2">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={j === 0 ? 'px-3 py-2 align-top text-ink' : 'px-3 py-2 align-top'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Info() {
  const port = location.port || '4321'
  return (
    <>
      <Section
        title="How Reef works"
        lead="Everything runs on this computer. There is no Reef cloud, no account and no database somewhere else."
      >
        <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[12px] text-ink2">
          <span className="rounded-md border border-line2 px-2 py-1">this page</span>
          <span aria-hidden="true">⇄</span>
          <span className="rounded-md border border-line2 px-2 py-1">Reef server on 127.0.0.1:{port}</span>
          <span aria-hidden="true">⇄</span>
          <span className="rounded-md border border-line2 px-2 py-1">your git, gh, copilot</span>
          <span aria-hidden="true">⇄</span>
          <span className="rounded-md border border-line2 px-2 py-1">your remotes</span>
        </div>
        <Points
          items={[
            [
              'A small server',
              <>
                {code('reef')} starts a Node.js server on your computer. For your repositories it runs the same{' '}
                {code('git')} you use in a terminal: it does not talk to your Git host by itself.
              </>,
            ],
            [
              'This page',
              'only shows what the server answers and sends it what you click. Closing the tab changes nothing; the server keeps running until you stop it.',
            ],
            [
              'Your own tools',
              <>
                Pull requests come from the GitHub CLI ({code('gh')}), tasks for an agent go to the Copilot CLI. Both
                are already signed in as you; Reef only starts them.
              </>,
            ],
          ]}
        />
      </Section>

      <Section title="Who can reach it" lead="Only you, in a browser you signed in on this computer.">
        <Points
          items={[
            [
              'Only this computer',
              <>
                The server listens on {code('127.0.0.1')}, which other machines cannot reach, not even on the same
                network. It answers only requests addressed to {code('localhost')} or {code('127.0.0.1')}, so a web page
                cannot trick the browser into reaching it under another name (DNS rebinding).
              </>,
            ],
            [
              'Only signed-in browsers',
              <>
                The link {code('reef')} prints holds a random token. Opening it stores the token in a cookie that
                scripts cannot read ({code('HttpOnly')}) and that other sites never send ({code('SameSite=Strict')}).
                Every request without it is refused.
              </>,
            ],
            [
              'Other sites cannot act for you',
              <>
                Every change also needs an {code('X-Reef')} header and a JSON body. A page on another site cannot send
                those without asking the browser first, and Reef never says yes.
              </>,
            ],
            [
              'Terminals are locked tighter',
              'A terminal opens only from this page’s own address, with the cookie, and with a one-time ticket that expires in 30 seconds.',
            ],
            [
              'Sign everyone out',
              <>Delete {code('~/.reef/token')} and restart Reef: every browser has to open a new link again.</>,
            ],
          ]}
        />
      </Section>

      <Section title="Your code and your credentials">
        <Points
          items={[
            [
              'Your keys stay with git',
              'Fetch, pull and push use your SSH keys, credential helper and Git config, exactly as in a terminal. Reef never sees or stores your Git passwords or keys.',
            ],
            [
              'No password prompts',
              'Git runs with prompts turned off: when a remote needs a password, the action fails with a message instead of waiting.',
            ],
            [
              'No shell in between',
              'Commands are started directly with their arguments, never pasted into a shell, so a branch or file name cannot turn into a command.',
            ],
            [
              'Inside the repository',
              'A file path from the page is checked to stay inside its repository before the file is read, saved or opened.',
            ],
          ]}
        />
      </Section>

      <Section title="What leaves your computer" lead="Nothing else: no telemetry, no analytics, no crash reports.">
        <Table
          head={['What', 'Goes to', 'When']}
          rows={[
            [
              'git fetch, pull, push',
              'Your repository’s remotes',
              'When you press them, or every few minutes if Background fetch is on',
            ],
            ['GitHub CLI (gh)', 'GitHub, as you', 'When you open pull requests, issues, checks or deployments'],
            ['Copilot CLI', 'GitHub Copilot, as you', 'Only when you give Copilot a task'],
            ['Jira', 'Only the *.atlassian.net site you entered', 'Only if you set Jira up'],
            [
              'Update check',
              'Your npm registry for the version, GitHub releases of Reef for What’s new',
              'Once a day, and when you press Check for updates',
            ],
            ['Test in a browser', 'The npm registry, for the Playwright MCP package', 'Only when you test a branch'],
          ]}
        />
      </Section>

      <Section
        title="What it keeps"
        lead={
          <>
            Everything Reef saves is in {code('~/.reef')}. Settings files are readable only by you ({code('0600')}).
          </>
        }
      >
        <Table
          head={['File', 'Holds']}
          rows={[
            [code('config.json'), 'Your repository folders and settings'],
            [code('reviewed.json'), '“Viewed” marks on files'],
            [code('todos.json'), 'Your to-dos'],
            [code('jira.json'), 'Jira site, email and API token, if you set Jira up'],
            [code('token'), 'The sign-in token for your browsers'],
            [code('app/'), 'Reef itself'],
            [code('test-browser/, test-runs/'), 'The test browser’s profile and test results, if you use them'],
          ]}
        />
        <p className="mt-2 text-[12px] text-ink3">
          Snapshots of your work are kept by Git itself, in each repository’s {code('.git')} folder.
        </p>
      </Section>

      <Section
        title="What runs with your rights"
        lead="A few features start programs as you. They do only what you ask, but they can do anything you can."
      >
        <Points
          items={[
            [
              'Terminal',
              'is your own login shell in the repository’s folder, shown in the page. It ends when Reef stops.',
            ],
            ['Scripts and tests', 'run the commands from the repository’s package.json, as you would in a terminal.'],
            [
              'Copilot',
              'cannot ask you for permission while it works, so its mode decides what it may do. “Only edits” (the default) writes files and runs no command; a fix after a test runs this way too, since its report comes from a web page. “Edits + commands” and “Everything” run commands as you; the first refuses network tools (curl, ssh, gh…), shells, interpreters, npx, rm and sudo by name, which stops a slip but not a task meant to do harm (a package script still runs anything). A test run refuses writing files and the git commands that change the branch, by name in the same way. These are guard rails, not a sandbox: on a work laptop, prefer “Only edits”, and give Copilot only tasks whose text you trust.',
            ],
            [
              'Start with the computer',
              <>
                adds one file: a LaunchAgent in {code('~/Library/LaunchAgents')} on macOS (started again if it crashes),
                an entry in {code('~/.config/autostart')} on Linux, or {code('Reef.vbs')} in the Startup folder on
                Windows. It is off until you turn it on here (or start Reef once with {code('--autostart')}); turning it
                off removes it.
              </>,
            ],
            [
              'The reef:// link',
              <>
                comes and goes with start at login, and lets the “not running” page start Reef. On macOS it is a small{' '}
                {code('Reef.app')} in {code('~/.reef')} (opening it from Spotlight starts Reef too), on Linux a{' '}
                {code('.desktop')} file, on Windows a key under {code('HKCU\\Software\\Classes\\reef')}. It only starts
                Reef: the link carries nothing it acts on, and your browser asks before opening it.
              </>,
            ],
          ]}
        />
      </Section>

      <Section title="Updates">
        <Points
          items={[
            ['Only when you say so', 'Reef checks for a new version once a day but never installs one by itself.'],
            [
              'Through npm',
              <>
                An update is {code('npm install -g @msirghi/reef')}, from the registry in your {code('.npmrc')}: a
                company mirror decides which versions you can get. npm checks every package against its hash.
              </>,
            ],
            [
              'Built where you can see it',
              <>
                Each version is built by GitHub Actions from a tagged commit and carries provenance:{' '}
                {code('npm audit signatures')} shows which commit and which run it came from. It goes out only once the
                maintainer approves it with two-factor authentication.
              </>,
            ],
          ]}
        />
        <a
          href="https://github.com/msirghi/reef#safety"
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1 text-[13px] text-acc hover:underline"
        >
          Safety in the README <ExternalLink size={12} />
        </a>
      </Section>
    </>
  )
}
