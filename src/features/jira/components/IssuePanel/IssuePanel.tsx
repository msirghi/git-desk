// One Jira issue at the side of the page: its status (and moving it), where its work is
// (branches, pull requests), starting it, and handing it to an agent.
import { useEffect, useState } from 'react'
import { Bot, Copy, ExternalLink, FileText, GitBranch, GitPullRequest, Loader2, Play, X } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { OPEN_ISSUE, jiraOn, useJiraSettings } from '../../../../lib/jira'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'
import { StatusPill } from '../IssueChip'
import { useIssuePanel } from './useIssuePanel'
import { PostUpdate, Related } from './IssueExtras'
import { useDeskContext } from '../../../../app/DeskContext'

/** Listens for openIssue(key) anywhere and shows that issue. */
export function IssueHost() {
  const [key, setKey] = useState<string | null>(null)
  const s = useJiraSettings()
  useEffect(() => {
    const on = (e: Event) => setKey((e as CustomEvent<string>).detail)
    window.addEventListener(OPEN_ISSUE, on)
    return () => window.removeEventListener(OPEN_ISSUE, on)
  }, [])
  if (!key || !jiraOn(s)) return null
  return <IssuePanel key={key} issueKey={key} site={s!.site} onClose={() => setKey(null)} />
}

const field =
  'h-8 w-full rounded-md border border-line2 bg-surface px-2.5 text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20'

function IssuePanel({ issueKey, site, onClose }: { issueKey: string; site: string; onClose: () => void }) {
  const desk = useDeskContext()
  const repos = desk.repos ?? []
  const p = useIssuePanel(issueKey, repos, site)
  const go = (hash: string) => {
    onClose()
    location.hash = hash
  }
  return (
    <Dialog
      label={`Jira issue ${issueKey}`}
      onClose={onClose}
      place="side"
      className="flex h-full w-full max-w-2xl flex-col border-l border-line bg-surface shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <span className="font-mono text-[13px] text-ink2" data-no-translate>
          {issueKey}
        </span>
        {p.issue && <span className="text-[12px] text-ink3">{p.issue.type}</span>}
        <span className="flex-1" />
        <a
          href={`${site}/browse/${issueKey}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[13px] text-acc hover:underline"
        >
          Open in Jira <ExternalLink size={13} />
        </a>
        <button onClick={onClose} className="rounded-md p-1 text-ink3 hover:bg-sunken hover:text-ink" title="Close">
          <X size={16} />
        </button>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {p.error && <p className="rounded-lg bg-del-soft px-3 py-2 text-[13px] text-del">{p.error}</p>}
        {!p.issue && !p.error && (
          <div className="flex items-center gap-2 text-ink2">
            <Loader2 size={16} className="animate-spin" /> Reading the issue…
          </div>
        )}
        {p.issue && (
          <>
            <h2 className="text-[18px] leading-snug font-semibold" data-no-translate>
              {p.issue.summary}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink2">
              <StatusPill status={p.issue.status} />
              {p.issue.transitions.length > 0 && (
                <select
                  aria-label="Move the issue to"
                  value=""
                  disabled={p.moving}
                  onChange={(e) => e.target.value && void p.move(e.target.value)}
                  className="h-7 rounded-md border border-line2 bg-surface px-1.5 text-[12px] outline-none focus:border-acc"
                >
                  <option value="">Move to…</option>
                  {p.issue.transitions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name === t.to ? t.to : `${t.name} → ${t.to}`}
                    </option>
                  ))}
                </select>
              )}
              {p.moving && <Loader2 size={14} className="animate-spin" />}
              {p.issue.priority && <span>· {p.issue.priority}</span>}
              {p.issue.assignee && <span>· {p.issue.assignee}</span>}
              {p.issue.parent && (
                <span className="truncate" data-no-translate>
                  · {p.issue.parent.key} {p.issue.parent.summary}
                </span>
              )}
            </div>

            <Work links={p.links} onGo={go} />
            <Related issue={p.issue} />

            {p.links && p.links.branches.length === 0 && (
              <StartForm repos={repos} form={p.form} onStarted={(id) => (desk.bump(), go(`/repo/${id}?tab=changes`))} />
            )}

            <section className="mt-6">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Bot size={14} /> For the agent
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button kind="secondary" className="h-8 text-[13px]" onClick={() => void p.copyForAgent()}>
                  <Copy size={14} /> Copy the issue
                </Button>
                {p.links?.branches
                  .filter((b) => b.current)
                  .map((b) => (
                    <Button
                      key={b.repoId}
                      kind="secondary"
                      className="h-8 text-[13px]"
                      onClick={() => void p.saveTaskFile(b.repoId)}
                    >
                      <FileText size={14} /> {`Save TASK.md in ${b.repoName}`}
                    </Button>
                  ))}
              </div>
              <p className="mt-1.5 text-[12px] text-ink3">
                The summary, link and description as Markdown. TASK.md is kept out of git.
              </p>
            </section>

            <section className="mt-6">
              <h3 className="text-[13px] font-semibold">Tell the team</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <PostUpdate key={p.issue.key} issueKey={p.issue.key} />
              </div>
            </section>

            <section className="mt-6 border-t border-line pt-4">
              {p.html ? (
                <div className="md-preview text-[14px]" dangerouslySetInnerHTML={{ __html: p.html }} />
              ) : (
                <p className="text-[13px] text-ink3">No description.</p>
              )}
            </section>
          </>
        )}
      </div>
    </Dialog>
  )
}

function Work({ links, onGo }: { links: ReturnType<typeof useIssuePanel>['links']; onGo: (hash: string) => void }) {
  if (!links) return null
  if (!links.branches.length && !links.pulls.length) return null
  return (
    <section className="mt-5">
      <h3 className="text-[13px] font-semibold">Work</h3>
      <ul className="mt-2 space-y-1">
        {links.branches.map((b) => (
          <li key={`${b.repoId}:${b.branch}`}>
            <button
              onClick={() => onGo(`/repo/${b.repoId}`)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken"
            >
              <GitBranch size={14} className="shrink-0 text-ink3" />
              <span className="shrink-0 font-medium">{b.repoName}</span>
              <span className="min-w-0 truncate font-mono text-[12px] text-ink2">{b.branch}</span>
              {b.current && <span className="shrink-0 text-[12px] text-acc">checked out</span>}
            </button>
          </li>
        ))}
        {links.pulls.map((pr) => (
          <li key={`${pr.repo}#${pr.number}`}>
            <button
              onClick={() => onGo(`/pull/${pr.host}/${pr.repo}/${pr.number}`)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken"
            >
              <GitPullRequest size={14} className="shrink-0 text-ink3" />
              <span className="shrink-0 text-ink2">#{pr.number}</span>
              <span className="min-w-0 truncate" data-no-translate>
                {pr.title}
              </span>
              {pr.draft && <span className="shrink-0 text-[12px] text-ink3">draft</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function StartForm({
  repos,
  form,
  onStarted,
}: {
  repos: RepoSummary[]
  form: ReturnType<typeof useIssuePanel>['form']
  onStarted: (repoId: string) => void
}) {
  return (
    <section className="mt-5 rounded-xl border border-line2 p-4">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold">
        <Play size={14} /> Start this issue
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-ink2">
          Repository
          <select value={form.repoId} onChange={(e) => form.setRepoId(e.target.value)} className={`mt-1 ${field}`}>
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[12px] text-ink2">
          Branch
          <input
            value={form.branch}
            onChange={(e) => form.setBranch(e.target.value)}
            className={`mt-1 font-mono ${field}`}
          />
        </label>
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2 text-[13px]">
        <input
          type="checkbox"
          className="mt-0.5 accent-acc"
          checked={form.worktree}
          onChange={(e) => form.setWorktree(e.target.checked)}
        />
        <span>
          In its own folder (a worktree)
          <span className="block text-[12px] text-ink3">
            For an agent: your current branch and files stay as they are.
          </span>
        </span>
      </label>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          className="accent-acc"
          checked={form.taskFile}
          onChange={(e) => form.setTaskFile(e.target.checked)}
        />
        Write the issue to TASK.md for the agent
      </label>
      <div className="mt-4 flex items-center gap-3">
        <Button
          kind="primary"
          disabled={!form.repoId || !form.branch.trim() || form.starting}
          onClick={() => void form.start(onStarted)}
        >
          {form.starting ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start
        </Button>
        <span className="text-[12px] text-ink3">From the latest base branch; moves the issue as set in Settings.</span>
      </div>
    </section>
  )
}
