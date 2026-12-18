// "?" anywhere: every keyboard shortcut of the app on one sheet, grouped by where it works.
import { Keyboard } from 'lucide-react'
import { SHORTCUTS } from '../../../review'
import { Dialog } from '../../../../ui/Dialog'
import { IS_MAC, keys } from '../../../../lib/keyLabel'

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Anywhere',
    keys: [
      [`⌘K`, 'Command palette: actions, repositories, issues'],
      ['⌘U', 'Search repositories, pull requests and commits'],
      [`⌘E`, 'Recent files, in every repository'],
      ['?', 'This sheet'],
      ['Esc', 'Close a dialog or a panel'],
    ],
  },
  {
    title: 'Go to',
    keys: [
      ['g h', 'Start page'],
      ['g t', 'Your to-dos: write a new one'],
      ['g p', 'Pull requests'],
      ['g i', 'Issues'],
      ['g d', 'Deployments'],
      ['g s', 'Settings'],
      ['⇧⌫', 'Back to the start page'],
    ],
  },
  {
    title: 'Tabs at the top',
    keys: [
      ['⇧1 … ⇧9', 'A tab by its place'],
      ['⇧← / ⇧→', 'Previous / next tab'],
      ['⇧W', 'Close this tab'],
      ['⌃Tab', 'Last used tab first: hold ⌃, press Tab'],
    ],
  },
  {
    title: 'Lists',
    keys: [
      ['↑ ↓ or j k', 'Previous / next row'],
      ['↵', 'Open the row'],
      ['f / p / ⇧P', 'Fetch, pull, push the repository (start page)'],
      ['s', 'Star a repository: it stays at the top'],
      ['⌥↑ / ⌥↓', 'Move a starred repository'],
    ],
  },
  {
    title: 'A repository',
    keys: [
      [`⌘P`, 'Go to a file by name'],
      ['1 … 9', 'Files, Changes, Commits, Branches, Compare, Stash, Scripts, Copilot, Deployments'],
      ['t / ⇧F', 'In Files: find a file by name / search the text of every file'],
      ['← / →', 'Previous / next tab, when the tabs have the focus'],
      ['u', 'Back to all repositories'],
      ['⌃`', 'Show or hide the terminal'],
      [IS_MAC ? '⌘\\' : 'Ctrl+Shift+\\', 'Another terminal beside this one'],
    ],
  },
  {
    title: 'Reviewing changes',
    // the review's own list, without what the groups above already say
    keys: SHORTCUTS.filter(([k]) => /^[a-z/?]( \/ [a-z])?$/.test(k) && k !== '?'),
  },
]

export function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label="Keyboard shortcuts" onClose={onClose} className="w-full max-w-3xl">
      <div className="max-h-[85vh] overflow-auto rounded-xl border border-line bg-surface p-6 shadow-xl">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Keyboard size={18} /> Keyboard shortcuts
        </h2>
        <p className="mt-1 text-[13px] text-ink3">
          Single keys don't fire while you type in a field. Hover a button to see its key.
        </p>
        <div className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="text-[12px] font-medium tracking-wide text-ink3 uppercase">{g.title}</h3>
              <dl className="mt-2 space-y-1.5">
                {g.keys.map(([k, what]) => (
                  <div key={k} className="flex items-baseline gap-3 text-[13px]">
                    <dt className={IS_MAC ? 'w-24 shrink-0' : 'w-32 shrink-0'}>
                      <kbd className="rounded border border-line2 bg-sunken px-1.5 py-px font-mono text-[11px] whitespace-nowrap">
                        {keys(k)}
                      </kbd>
                    </dt>
                    <dd className="text-ink2">{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </Dialog>
  )
}
