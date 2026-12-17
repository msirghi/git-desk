// Settings: which folders are scanned (change them any time), and the app's version.
import { usePageKeys } from '../lib/usePageKeys'
import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Folder, Loader2, RefreshCw, X } from 'lucide-react'
import { useInstall } from '../lib/install'
import { Look } from './settings/Look'
import { JiraSection } from './settings/Jira'
import { quietOn, setQuiet } from '../lib/agentQuiet'
import { Autostart } from './settings/Autostart'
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

const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')

export function Settings({
  desk,
  onBack,
  backLabel = 'Your work',
}: {
  desk: Desk
  onBack: () => void
  backLabel?: string
}) {
  usePageKeys({ u: onBack })
  const [folders, setFolders] = useState<{ path: string; repos: number }[] | null>(null)

  useEffect(() => {
    api
      .folders()
      .then(setFolders)
      .catch(() => setFolders([]))
  }, [desk.roots])

  return (
    <>
      <button onClick={onBack} className="-ml-1 flex items-center gap-1 text-[13px] text-ink2 hover:text-ink">
        <ArrowLeft size={14} /> {backLabel}
      </button>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Settings</h1>

      <section className="mt-8">
        <h2 className="text-[15px] font-semibold">Repository folders</h2>
        <p className="mt-1 text-[13px] text-ink2">
          Git Desk shows every repository in these folders, up to two levels deep. They are saved, so you set them once.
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
                  {f.repos
                    ? `${f.repos} ${f.repos === 1 ? 'repository' : 'repositories'}`
                    : 'No repositories found here'}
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

      <JiraSection />

      <Look />

      <TextSize />

      <Editor />

      <Notifications />

      <BackgroundFetch />
      <AutoSnapshots />

      <InstallApp />

      <About />
    </>
  )
}

function Editor() {
  const [id, setId] = useState(editor)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Editor</h2>
      <p className="mt-1 text-[13px] text-ink2">
        “Open in editor” on a file, ⌥-click on a line number, and line numbers in blame open the file here.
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
      <p className="mt-1 text-[12px] text-ink3">They come while Git Desk is open in a tab or as the installed app.</p>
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
          <p className="mt-1 text-[12px] text-ink3">Or ⌘+ and ⌘− in a terminal, ⌘0 to go back to the code size.</p>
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
            Install Git Desk as an app: its own window and Dock / taskbar icon, no browser tabs. It still needs{' '}
            <code className="font-mono">git-desk</code> running.
          </p>
          {state === 'available' ? (
            <Button kind="primary" className="mt-3" onClick={() => void install()}>
              <Download size={14} /> Install Git Desk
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

  useEffect(() => {
    api
      .release()
      .then(setInfo)
      .catch(() => {})
  }, [])

  const check = async () => {
    setChecking(true)
    setInfo(await api.release(true).catch(() => info))
    setChecking(false)
  }

  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">About</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink2">
        <span>Git Desk {info?.current ?? '…'}</span>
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
                  — run <code className="font-mono">git-desk update</code>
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
    </section>
  )
}
