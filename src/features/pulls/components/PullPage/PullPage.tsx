import { ExternalLink, FlaskConical, GitBranch, Loader2, MessageSquarePlus, Send } from 'lucide-react'

import type { DiffLine } from '../../../../../shared/types.ts'

import { type PullKey } from '../../../../lib/api'
import { Button } from '../../../../ui'

import { Checks } from '../../../../components/pull/Checks'
import { Conversation, Description, StateButtons } from '../../../../components/pull/Conversation'
import { ForAgentButton } from '../../../../components/pull/ForAgent'
import { MergeButton } from '../../../../components/pull/MergeButton'
import { People } from '../../../../components/pull/People'
import { PullMeta } from './PullMeta'
import { Review } from '../../../review'

import { Back } from './Back'
import { commentsOnLine } from './drafts'
import { LineComments } from './LineComments'
import { SubmitPanel } from './SubmitPanel'
import { usePullPage } from './usePullPage'

interface PullPageProps {
  pr: PullKey
  onBack: () => void
  backLabel?: string
}

export function PullPage({ pr, onBack, backLabel = 'Pull requests' }: PullPageProps) {
  const page = usePullPage(pr, onBack)
  if (!page.ready) {
    const { error } = page
    if (error)
      return (
        <>
          <Back onBack={onBack} label={backLabel} />
          <div role="alert" className="mt-6 rounded-lg bg-del-soft px-4 py-3 text-[13px] text-del">
            {error}{' '}
            <button className="underline" onClick={page.load}>
              Retry
            </button>
          </div>
        </>
      )
    return (
      <>
        <Back onBack={onBack} label={backLabel} />
        <div className="mt-6 flex items-center gap-2 text-ink2">
          <Loader2 size={16} className="animate-spin" /> Reading {pr.repo}#{pr.number}…
        </div>
      </>
    )
  }
  const {
    detail,
    drafts,
    setDrafts,
    submitOpen,
    setSubmitOpen,
    busy,
    loadPulls,
    load,
    pv,
    summary,
    mine,
    viewed,
    startComment,
    checkout,
    testPull,
    submit,
  } = page
  const below = (path: string, line: DiffLine) => {
    const content = commentsOnLine(page.threads, drafts.comments, page.editing, path, line)
    return content ? <LineComments pr={pr} content={content} page={page} /> : null
  }
  return (
    <>
      <Back onBack={onBack} label={backLabel} />
      <div className="mt-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-[min(100%,20rem)] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {detail.title} <span className="font-normal text-ink3">#{pr.number}</span>
          </h1>
          <PullMeta repo={pr.repo} detail={detail} summary={summary ?? undefined} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={detail.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] text-ink2 hover:bg-sunken hover:text-ink"
          >
            <ExternalLink size={14} /> GitHub
          </a>
          <StateButtons pr={pr} detail={detail} onChange={load} />
          {detail.state === 'open' && (
            <MergeButton
              pr={pr}
              blocked={
                detail.mergeable === false
                  ? 'GitHub says it can’t be merged yet (conflicts or required checks).'
                  : detail.checks.some((c) => c.state === 'failure')
                    ? 'Some checks failed.'
                    : null
              }
              onDone={() => {
                load()
                void loadPulls(true)
              }}
            />
          )}
          {detail.state === 'open' && <ForAgentButton pr={pr} detail={detail} />}
          {detail.localRepoId && detail.state === 'open' && (
            <Button
              onClick={() => void testPull()}
              disabled={!!busy}
              title="Test it with Copilot in a folder of its own (test/pr-N): your own work stays as it is"
            >
              {busy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />} Test
            </Button>
          )}
          {detail.localRepoId && (
            <Button onClick={() => void checkout()} disabled={!!busy}>
              {busy === 'checkout' ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />} Check out
            </Button>
          )}
          {detail.state === 'open' && (
            <Button kind="primary" onClick={() => setSubmitOpen(!submitOpen)}>
              <Send size={14} /> Review
              {drafts.comments.length > 0 && (
                <span className="rounded-full bg-white/25 px-1.5 text-[11px]">{drafts.comments.length}</span>
              )}
            </Button>
          )}
        </div>
      </div>

      <People pr={pr} detail={detail} onChange={load} />

      {submitOpen && (
        <SubmitPanel
          drafts={drafts}
          mine={mine}
          busy={busy}
          onBody={(body) => setDrafts({ ...drafts, body })}
          onSubmit={(e) => void submit(e)}
          onClose={() => setSubmitOpen(false)}
        />
      )}

      <Description pr={pr} detail={detail} onChange={load} />
      <Checks pr={pr} checks={detail.checks} onChange={load} />
      <Conversation pr={pr} open={detail.state === 'open'} />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {pv.picker}
        <p className="flex items-center gap-1.5 text-[12px] text-ink3">
          <MessageSquarePlus size={13} />{' '}
          {pv.key.startsWith('commit:')
            ? 'One commit: comment from “All changes”.'
            : 'Click a line number to comment on that line.'}
        </p>
        {!pv.all && !pv.files && (
          <span className="flex items-center gap-1.5 text-[12px] text-ink2">
            <Loader2 size={12} className="animate-spin" /> Loading…
          </span>
        )}
      </div>
      <div className="mt-3">
        <Review
          key={pv.key}
          files={pv.all ? detail.files : (pv.files ?? [])}
          source={{
            kind: 'pull',
            host: pr.host,
            repo: pr.repo,
            sha: pv.key.startsWith('commit:') ? pv.key.slice(7) : detail.headSha,
            baseSha: detail.baseSha,
            localRepoId: detail.localRepoId,
          }}
          back={{ label: backLabel, onClick: onBack }}
          barActions={
            detail.state === 'open' && (
              <Button
                kind="primary"
                className="h-7 px-2.5 text-[12px]"
                onClick={() => {
                  setSubmitOpen(true)
                  window.scrollTo({ top: 0 })
                }}
              >
                <Send size={13} /> Review
                {drafts.comments.length > 0 && (
                  <span className="rounded-full bg-white/25 px-1.5 text-[11px]">{drafts.comments.length}</span>
                )}
              </Button>
            )
          }
          onViewed={pv.all ? (f, value) => viewed(f.path, f.key, value) : undefined}
          annotations={
            pv.key.startsWith('commit:')
              ? undefined
              : { below, onComment: detail.state === 'open' ? startComment : undefined }
          }
        />
      </div>
    </>
  )
}
