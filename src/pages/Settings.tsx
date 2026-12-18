// Settings: which folders are scanned (change them any time), the app's version, and how it all works.
import { usePageKeys } from '../lib/usePageKeys'
import { useEffect, useState } from 'react'
import {
  AppWindow,
  ArrowLeft,
  BellRing,
  Code2,
  Download,
  Folder,
  FolderGit2,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react'
import { useInstall } from '../lib/install'
import { Look } from './settings/Look'
import { Info } from './settings/Info'
import { JiraSection } from './settings/Jira'
import { quietOn, setQuiet } from '../lib/agentQuiet'
import { Autostart } from './settings/Autostart'
import { Changelog } from './settings/Changelog'
import { AutoSnapshots, BackgroundFetch } from './settings/BackgroundFetch'
import {
  CODE_SIZES,
  TERM_SIZES,
  UI_SCALES,
  codeSize,
  setCodeSize,
  setTermSize,
  setUiScale,
  termSize,
  TERM_SIZE_EVENT,
  uiScale,
} from '../lib/appearance'
import { cx } from '../lib/format'
import { EDITORS, editor, setEditor } from '../lib/editor'
import { notifyOn, notifySupported, setNotify } from '../lib/desktopNotify'
import { FolderPicker } from '../components/FolderPicker'
import { runUpdate } from '../lib/update'
import { notify } from '../lib/notify'
import { api, type ReleaseInfo } from '../lib/api'
import type { Desk } from '../useDesk'
import { Button } from '../ui'
import { keys } from '../lib/keyLabel'
import { START_TABS, setStartTab, startTabSetting, type StartTab } from '../lib/repoTabs'

const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')

type SettingsTab = 'repos' | 'jira' | 'editor' | 'look' | 'background' | 'app' | 'info'
const TABS: SettingsTab[] = ['repos', 'jira', 'editor', 'look', 'background', 'app', 'info']
/** What you work with, then how the app itself behaves. */
const GROUPS: SettingsTab[][] = [['repos', 'jira', 'editor'], ['look', 'background', 'app'], ['info']]
const TAB_LABEL: Record<SettingsTab, string> = {
  repos: 'Repositories',
  jira: 'Jira',
  editor: 'Editor',
  look: 'Appearance',
  background: 'Background',
  app: 'App',
  info: 'Info',
}
const TAB_HINT: Record<SettingsTab, string> = {
  repos: 'The folders Reef scans for repositories',
  jira: 'Links from branches and commits to Jira tickets',
  editor: 'Where “Open in editor” opens files',
  look: 'Theme and text size',
  background: 'Notifications, background fetch and snapshots',
  app: 'Install, start with the computer, version and updates',
  info: 'How Reef works, what leaves your computer and why it is safe',
}
const TAB_ICON: Record<SettingsTab, typeof Folder> = {
  repos: FolderGit2,
  jira: Ticket,
  editor: Code2,
  look: Palette,
  background: BellRing,
  app: AppWindow,
  info: ShieldCheck,
}

export function Settings({
  desk,
  onBack,
  backLabel = 'Your work',
}: {
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  // always opens on the first tab
  const [tab, setTab] = useState<SettingsTab>('repos')
  // 1–7 open a tab, u goes back
  usePageKeys({
    ...Object.fromEntries(TABS.map((t, i) => [String(i + 1), () => setTab(t)])),
    u: onBack,
  })

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <button
          onClick={onBack}
          className="-ml-1 flex shrink-0 items-center gap-1 text-[13px] text-ink2 hover:text-ink"
        >
          <ArrowLeft size={14} /> {backLabel}
        </button>
        <span aria-hidden="true" className="text-ink3">
          /
        </span>
        <h1 className="px-1 text-xl font-semibold tracking-tight">Settings</h1>
      </div>

      <div
        role="tablist"
        aria-label="Settings"
        onKeyDown={(e) => {
          // ← → move between tabs, Home / End to the first / last
          const i = TABS.indexOf(tab)
          const to =
            e.key === 'ArrowRight'
              ? (i + 1) % TABS.length
              : e.key === 'ArrowLeft'
                ? (i - 1 + TABS.length) % TABS.length
                : e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? TABS.length - 1
                    : -1
          if (to < 0) return
          e.preventDefault()
          setTab(TABS[to])
          e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus()
        }}
        className="mt-4 flex flex-wrap items-center gap-2"
      >
        {GROUPS.map((group, g) => (
          <div key={g} className="flex gap-0.5 rounded-lg bg-sunken p-[3px]">
            {group.map((t) => {
              const Icon = TAB_ICON[t]
              return (
                <button
                  key={t}
                  role="tab"
                  id={`settings-tab-${t}`}
                  aria-selected={tab === t}
                  aria-controls="settings-panel"
                  aria-keyshortcuts={String(TABS.indexOf(t) + 1)}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => setTab(t)}
                  title={`${TAB_HINT[t]} (${TABS.indexOf(t) + 1})`}
                  className={cx(
                    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap',
                    tab === t ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
                  )}
                >
                  <Icon size={14} className="shrink-0 opacity-80" />
                  {TAB_LABEL[t]}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 border-t border-line" />

      {/* Each tab is a column of sections; the first one needs no rule above it. */}
      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${tab}`}
        className="mt-6 max-w-3xl [&>section]:mt-8 [&>section]:border-t [&>section]:border-line [&>section]:pt-6 [&>section:first-child]:mt-0 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0"
      >
        {tab === 'repos' && (
          <>
            <Folders desk={desk} />
            <StartTabSetting />
          </>
        )}
        {tab === 'jira' && <JiraSection />}
        {tab === 'editor' && <Editor />}
        {tab === 'look' && (
          <>
            <Look />
            <TextSize />
          </>
        )}
        {tab === 'background' && (
          <>
            <Notifications />
            <BackgroundFetch />
            <AutoSnapshots />
          </>
        )}
        {tab === 'app' && (
          <>
            <InstallApp />
            <About />
          </>
        )}
        {tab === 'info' && <Info />}
      </div>
    </>
  )
}

function Folders({ desk }: { desk: Desk }) {
  const [folders, setFolders] = useState<{ path: string; repos: number }[] | null>(null)

  useEffect(() => {
    api
      .folders()
      .then(setFolders)
      .catch(() => setFolders([]))
  }, [desk.roots])

  return (
    <section>
      <h2 className="text-[15px] font-semibold">Repository folders</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Reef shows every repository in these folders, up to two levels deep. They are saved, so you set them once.
      </p>

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {!folders && (
          <li className="flex items-center gap-2 py-3 text-[13px] text-ink2">
            <Loader2 size={14} className="animate-spin" /> Reading…
          </li>
        )}
        {folders?.length === 0 && <li className="py-3 text-[13px] text-ink2">No folders yet.</li>}
        {folders?.map((f) => (
          <li key={f.path} className="flex items-center gap-3 py-3">
            <Folder size={16} className="shrink-0 text-ink3" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-[13px]" title={f.path}>
                {tilde(f.path)}
              </div>
              <div className={f.repos ? 'text-[12px] text-ink3' : 'text-[12px] text-del'}>
                {f.repos ? `${f.repos} ${f.repos === 1 ? 'repository' : 'repositories'}` : 'No repositories found here'}
              </div>
            </div>
            <Button
              kind="ghost"
              className="h-8 px-2.5 text-[12px]"
              title="Stop showing this folder"
              onClick={() => void desk.removeRoot(f.path)}
            >
              <X size={14} /> Remove
            </Button>
          </li>
        ))}
      </ul>

      <div className="mt-5">
        <FolderPicker desk={desk} />
      </div>
    </section>
  )
}

const START_LABEL: Record<StartTab, string> = {
  files: 'Files',
  changes: 'Changes',
  auto: 'Changes, if any',
  commits: 'Commits',
}

function StartTabSetting() {
  const [v, setV] = useState(startTabSetting)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Opening a project</h2>
      <p className="mt-1 text-[13px] text-ink2">
        The tab a project opens on. “Changes, if any” opens Changes when there are uncommitted files, and Files when
        there are none. Right-click a project anywhere to open it on another tab.
      </p>
      <div className="mt-4">
        <Segmented
          options={START_TABS.map((_, i) => i)}
          value={START_TABS.indexOf(v)}
          label={(i) => START_LABEL[START_TABS[i]]}
          onChange={(i) => {
            setStartTab(START_TABS[i])
            setV(START_TABS[i])
          }}
        />
      </div>
    </section>
  )
}

function Editor() {
  const [id, setId] = useState(editor)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Editor</h2>
      <p className="mt-1 text-[13px] text-ink2">
        “Open in editor” on a file, {keys('⌥')}-click on a line number, and line numbers in blame open the file here.
      </p>
      <div className="mt-4">
        <Segmented
          options={EDITORS.map((_, i) => i)}
          value={EDITORS.findIndex((e) => e.id === id)}
          label={(i) => EDITORS[i].name}
          onChange={(i) => {
            setEditor(EDITORS[i].id)
            setId(EDITORS[i].id)
          }}
        />
      </div>
    </section>
  )
}

function Notifications() {
  const [on, setOn] = useState(notifyOn)
  const [denied, setDenied] = useState(false)
  const [quiet, setQuietState] = useState(quietOn)
  if (!notifySupported()) return null
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Notifications</h2>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={on}
          className="accent-acc"
          onChange={(e) =>
            void setNotify(e.target.checked).then((v) => {
              setOn(v)
              setDenied(e.target.checked && !v)
            })
          }
        />
        Desktop notifications: a review is requested from you, checks fail on your pull request, it is approved or
        changes are requested
      </label>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={quiet}
          disabled={!on}
          className="accent-acc"
          onChange={(e) => {
            setQuiet(e.target.checked)
            setQuietState(e.target.checked)
          }}
        />
        When an agent goes quiet: files in a repository changed for a while, then nothing for 2 minutes
      </label>
      <p className="mt-1 text-[12px] text-ink3">They come while Reef is open in a tab or as the installed app.</p>
      {denied && (
        <p className="mt-2 text-[12px] text-del">The browser blocked notifications: allow them in the site settings.</p>
      )}
    </section>
  )
}

function TextSize() {
  const [code, setCode] = useState(codeSize)
  const [ui, setUi] = useState(uiScale)
  const [term, setTerm] = useState(termSize)
  // ⌘+ / ⌘− in a terminal change it too
  useEffect(() => {
    const sync = () => setTerm(termSize())
    window.addEventListener(TERM_SIZE_EVENT, sync)
    return () => window.removeEventListener(TERM_SIZE_EVENT, sync)
  }, [])
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Text size</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_1fr] sm:items-center">
        <span className="text-[13px] text-ink2">Code in diffs</span>
        <Segmented
          options={CODE_SIZES}
          value={code}
          label={(n) => `${n}`}
          onChange={(n) => {
            setCodeSize(n)
            setCode(n)
          }}
        />
        <span className="text-[13px] text-ink2">Whole interface</span>
        <Segmented
          options={UI_SCALES}
          value={ui}
          label={(n) => `${n}%`}
          onChange={(n) => {
            setUiScale(n)
            setUi(n)
          }}
        />
        <span className="text-[13px] text-ink2">Terminal</span>
        <div>
          <Segmented options={TERM_SIZES} value={term} label={(n) => `${n}`} onChange={setTermSize} />
          <p className="mt-1 text-[12px] text-ink3">
            Or {keys('⌘')}+ and {keys('⌘')}− in a terminal, {keys('⌘')}0 to go back to the code size.
          </p>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)] whitespace-pre">
        <div>
          <span className="hljs-keyword">const</span>
          {' total = files.'}
          <span className="hljs-title function_">reduce</span>
          {'((n, f) => n + f.additions, '}
          <span className="hljs-number">0</span>
          {')'}
        </div>
        <div className="hljs-comment">{'// code in diffs looks like this'}</div>
      </div>
    </section>
  )
}

function Segmented({
  options,
  value,
  label,
  onChange,
}: {
  options: number[]
  value: number
  label: (n: number) => string
  onChange: (n: number) => void
}) {
  return (
    <div className="flex w-fit flex-wrap rounded-md border border-line2 p-0.5">
      {options.map((n) => (
        <button
          key={n}
          aria-pressed={n === value}
          onClick={() => onChange(n)}
          className={cx(
            'h-7 min-w-9 rounded px-2 text-[12px] tabular-nums',
            n === value ? 'bg-acc text-white' : 'text-ink2 hover:bg-sunken hover:text-ink',
          )}
        >
          {label(n)}
        </button>
      ))}
    </div>
  )
}

function InstallApp() {
  const [state, install] = useInstall()
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">App</h2>
      {state === 'installed' ? (
        <p className="mt-1 text-[13px] text-ink2">Running as an installed app.</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-ink2">
            Install Reef as an app: its own window and Dock / taskbar icon, no browser tabs. It needs Reef running: it
            starts when you log in, or with <code className="font-mono">reef</code>.
          </p>
          {state === 'available' ? (
            <Button kind="primary" className="mt-3" onClick={() => void install()}>
              <Download size={14} /> Install Reef
            </Button>
          ) : (
            <p className="mt-2 text-[13px] text-ink3">
              In Chrome or Edge: the install icon at the right of the address bar, or menu → Cast, save and share →
              Install page as app. In Safari: File → Add to Dock.
            </p>
          )}
        </>
      )}
      <Autostart />
    </section>
  )
}

function About() {
  const [info, setInfo] = useState<ReleaseInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [checked, setChecked] = useState(0)

  useEffect(() => {
    api
      .release()
      .then(setInfo)
      .catch(() => {})
  }, [])

  const check = async () => {
    setChecking(true)
    setInfo(await api.release(true).catch(() => info))
    setChecked((n) => n + 1)
    setChecking(false)
  }

  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">About</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink2">
        <span>Reef {info?.current ?? '…'}</span>
        {info &&
          (info.updateAvailable ? (
            <span className="flex flex-wrap items-center gap-2 text-acc">
              {info.latest} is available
              {info.canUpdate ? (
                <Button
                  kind="primary"
                  className="h-7"
                  disabled={updating}
                  onClick={() => void runUpdate(setUpdating, (m) => notify(m, 'error'))}
                >
                  {updating && <Loader2 size={13} className="animate-spin" />}
                  {updating ? 'Updating…' : `Update to ${info.latest}`}
                </Button>
              ) : (
                <span className="text-ink2">
                  — run <code className="font-mono">reef update</code>
                </span>
              )}
            </span>
          ) : (
            info.latest && <span>Up to date</span>
          ))}
        <Button kind="ghost" className="h-7 px-2 text-[12px]" disabled={checking} onClick={() => void check()}>
          {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Check for updates
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-ink3">
        Settings, “Viewed” marks and sign-in live in <code className="font-mono">~/.git-desk</code>.
      </p>
      <Changelog current={info?.current} refresh={checked} />
    </section>
  )
}
