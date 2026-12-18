// An issue's key and status, wherever its key shows up (a branch, a pull request).
// Clicking it opens the issue.
import type { JiraIssue, JiraStatus } from '../../../../../shared/types/index.ts'
import { cx } from '../../../../lib/format'
import { ExternalLink } from 'lucide-react'
import { jiraOn, keyIn, openIssue, useIssue, useIssueKey, useJiraSettings } from '../../../../lib/jira'

const TONE: Record<JiraStatus['category'], string> = {
  new: 'bg-sunken text-ink2',
  indeterminate: 'bg-acc-soft text-acc',
  done: 'bg-add-soft text-add',
}

export function StatusPill({ status, className }: { status: JiraStatus; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        TONE[status.category],
        className,
      )}
    >
      {status.name}
    </span>
  )
}

/** "PROJ-123 · In Progress" for the key in this text, or nothing. */
export function IssueChip({
  text,
  withSummary = false,
  statusOnly = false,
}: {
  text: string | null | undefined
  withSummary?: boolean
  /** Only the status, where the key already shows (a branch named after it). */
  statusOnly?: boolean
}) {
  const key = useIssueKey(text)
  const issue = useIssue(key)
  if (!key) return null
  if (statusOnly && issue)
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          openIssue(key)
        }}
        title={`${key}: ${issue.summary}`}
        data-tip-info
        aria-label={`${key}: ${issue.status.name}`}
        className="relative z-10 shrink-0 rounded hover:ring-1 hover:ring-acc"
      >
        <StatusPill status={issue.status} />
      </button>
    )
  return <ChipFor issueKey={key} issue={issue} withSummary={withSummary} />
}

function ChipFor({
  issueKey,
  issue,
  withSummary,
}: {
  issueKey: string
  issue: JiraIssue | null
  withSummary: boolean
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        openIssue(issueKey)
      }}
      title={issue ? `${issueKey}: ${issue.summary}` : `Open ${issueKey}`}
      data-tip-info
      className={cx(
        'relative z-10 inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-md border border-line2 px-1.5 py-0.5 text-[12px] hover:border-acc',
        withSummary && issue ? 'min-w-0 shrink' : 'shrink-0',
      )}
    >
      <span className="shrink-0 font-mono text-[11px] text-ink2" data-no-translate>
        {issueKey}
      </span>
      {withSummary && issue && <span className="min-w-0 truncate text-ink">{issue.summary}</span>}
      {issue && <StatusPill status={issue.status} />}
    </button>
  )
}

/** A search result's text for an issue: its summary and status, read from Jira if need be. */
export function IssueLine({ issueKey }: { issueKey: string }) {
  const issue = useIssue(issueKey)
  return (
    <>
      <span className="min-w-0 flex-1 truncate" data-no-translate>
        {issue?.summary ?? ''}
      </span>
      {issue && <StatusPill status={issue.status} />}
    </>
  )
}

/**
 * The issue key found in a text (a commit message), opening the issue in Jira in the browser.
 * Not an <a>: it often sits inside a row that is itself a button or a link.
 */
export function JiraLink({ text }: { text: string | null | undefined }) {
  const s = useJiraSettings()
  const site = s?.site.replace(/\/+$/, '')
  // the link needs only the site; the status needs Jira connected (a token)
  const key = site ? keyIn(text, s!.projects) : null
  const issue = useIssue(jiraOn(s) ? key : null)
  if (!key || !site) return null
  const url = issue?.url ?? `${site}/browse/${key}`
  const go = (e: React.SyntheticEvent) => {
    e.preventDefault()
    e.stopPropagation()
    window.open(url, '_blank', 'noopener,noreferrer')
  }
  return (
    <span
      role="link"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && go(e)}
      title={issue ? `Open ${key} in Jira: ${issue.summary}` : `Open ${key} in Jira`}
      data-tip-info
      className="relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-line2 px-1.5 py-px text-[11px] hover:border-acc hover:text-acc"
    >
      <span className="font-mono text-ink2" data-no-translate>
        {key}
      </span>
      {issue && <StatusPill status={issue.status} />}
      <ExternalLink size={11} className="text-ink3" />
    </span>
  )
}
