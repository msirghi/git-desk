// Right-click a ticket on the start page for what you do with one besides opening it: Jira,
// the branch or pull request its work is on, its key or link. ↑ ↓, Enter and Esc work too.
import { Copy, ExternalLink, FolderGit2, GitPullRequest, Hash, Link, PanelRight } from 'lucide-react'

import type { JiraIssue, JiraLinks } from '../../../../../../shared/types/index.ts'

import { cx, pullHash } from '../../../../../lib/format'
import { openIssue } from '../../../../../lib/jira'
import { notify } from '../../../../../lib/notify'
import { useContextMenu } from '../../../../../lib/useContextMenu'
import { MENU_ITEM, MenuLine } from '../../../../../ui/MenuButton'

const ITEM = cx(MENU_ITEM, 'focus:bg-sunken focus:outline-none')

/** Go to a page of the app: "/pull/…", "/repo/…". */
const go = (hash: string) => {
  location.hash = hash
}

const copy = (text: string, what: string) =>
  void navigator.clipboard.writeText(text).then(
    () => notify(`Copied ${what}`),
    () => notify(`Could not copy ${what}`, 'error'),
  )

/** The ticket a right-click landed on: a row marked `data-ticket` with its key. */
function pickTicket(target: HTMLElement, issues: JiraIssue[] | null): JiraIssue | null {
  const key = target.closest<HTMLElement>('[data-ticket]')?.dataset.ticket
  return (key && issues?.find((i) => i.key === key)) || null
}

interface TicketMenuProps {
  issues: JiraIssue[] | null
  links: Record<string, JiraLinks>
}

export function TicketMenu({ issues, links }: TicketMenuProps) {
  const { at, box, close } = useContextMenu((target) => pickTicket(target, issues))
  const issue = at?.value
  if (!issue) return null
  const l = links[issue.key]
  const branch = l?.branches.find((b) => b.current) ?? l?.branches[0]
  const pull = l?.pulls[0]
  // every item closes the menu first, then does its one thing
  const run = (fn: () => void) => () => {
    close()
    fn()
  }
  return (
    <div
      ref={box}
      role="menu"
      aria-label={issue.key}
      className="fixed top-0 left-0 z-[60] w-60 rounded-lg border border-line bg-surface p-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-2.5 pt-1 pb-1.5 text-[11px] text-ink3" data-no-translate>
        <span className="font-mono">{issue.key}</span> · {issue.status.name}
      </p>
      <button role="menuitem" onClick={run(() => openIssue(issue.key))} className={ITEM}>
        <PanelRight size={14} /> Open in Reef
      </button>
      <button
        role="menuitem"
        onClick={run(() => window.open(issue.url, '_blank', 'noopener,noreferrer'))}
        className={ITEM}
      >
        <ExternalLink size={14} /> Open in Jira
      </button>
      {branch && (
        <button role="menuitem" onClick={run(() => go(`/repo/${branch.repoId}`))} className={ITEM}>
          <FolderGit2 size={14} />
          <span className="flex-1 whitespace-nowrap">Open {branch.repoName}</span>
        </button>
      )}
      {pull && (
        <button role="menuitem" onClick={run(() => go(pullHash(pull).slice(1)))} className={ITEM}>
          <GitPullRequest size={14} /> Open pull request #{pull.number}
        </button>
      )}
      <MenuLine />
      <button role="menuitem" onClick={run(() => copy(issue.key, issue.key))} className={ITEM}>
        <Hash size={14} /> Copy {issue.key}
      </button>
      <button role="menuitem" onClick={run(() => copy(issue.url, 'the link'))} className={ITEM}>
        <Link size={14} /> Copy link
      </button>
      <button
        role="menuitem"
        onClick={run(() => copy(`${issue.key} ${issue.summary}`, 'the key and title'))}
        className={ITEM}
      >
        <Copy size={14} /> Copy key and title
      </button>
    </div>
  )
}
