import { AppWindow, ArrowLeft, BellRing, Code2, Folder, FolderGit2, Palette, ShieldCheck, Ticket } from 'lucide-react'

import { cx } from '../../../../lib/format'
import { useTabNavigation } from '../../../../lib/useTabNavigation'

import { AutoSnapshots, BackgroundFetch } from '../../../../pages/settings/BackgroundFetch'
import { Info } from '../../../../pages/settings/Info'
import { JiraSection } from '../../../../pages/settings/Jira'
import { Look } from '../../../../pages/settings/Look'

import { About } from './About'
import { Editor } from './Editor'
import { Folders } from './Folders'
import { InstallApp } from './InstallApp'
import { Notifications } from './Notifications'
import { StartTabSetting } from './StartTabSetting'
import { TextSize } from './TextSize'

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

interface SettingsProps {
  onBack: () => void
  backLabel?: string
}

export function Settings({ onBack, backLabel = 'Your work' }: SettingsProps) {
  const { tab, setTab, onKeyDown } = useTabNavigation(TABS, onBack)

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
        onKeyDown={onKeyDown}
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
            <Folders />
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
