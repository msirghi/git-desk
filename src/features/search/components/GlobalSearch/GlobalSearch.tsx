import {
  ChevronRight,
  Command as CommandKey,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  Loader2,
  Search,
  Ticket,
  Zap,
} from 'lucide-react'

import { short } from '../../../../lib/format'
import { ago } from '../../../../lib/time'
import { BranchName, RepoStatus } from '../../../../ui'

import { IssueLine } from '../../../../components/jira/IssueChip'

import { Heading } from './Heading'
import { Hint } from './Hint'
import { Row } from './Row'
import type { GlobalSearchProps } from './types'
import { useGlobalSearch } from './useGlobalSearch'

export function GlobalSearch(props: GlobalSearchProps) {
  const { popup = false } = props
  const {
    query,
    q,
    input,
    loading,
    current,
    items,
    repoItems,
    pullItems,
    issueItems,
    actionItems,
    commitItems,
    codeItems,
    choose,
    setActive,
    change,
    onKeyDown,
    onBlur,
    error,
    retry,
    codeError,
    retryCode,
  } = useGlobalSearch(props)
  return (
    <div className={popup ? 'relative' : 'relative mt-6'}>
      <Search size={18} className="absolute top-[26px] left-4 -translate-y-1/2 text-ink3" />
      <input
        ref={input}
        autoFocus={popup}
        // no list of past entries from the browser: its Esc would only close that list
        autoComplete="off"
        value={query}
        onChange={change}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        placeholder="Search repositories, pull requests and commits, or paste a hash"
        aria-label="Search repositories, pull requests, commits and actions"
        role="combobox"
        aria-expanded={!!q}
        aria-controls="search-results"
        aria-activedescendant={q && items.length ? `search-option-${current}` : undefined}
        aria-autocomplete="list"
        className="h-[52px] w-full rounded-xl border border-line2 bg-surface pr-20 pl-12 text-[15px] outline-none focus:border-acc focus:ring-4 focus:ring-acc/15"
      />
      <span className="absolute top-[26px] right-4 flex -translate-y-1/2 items-center gap-0.5 rounded-md border border-line2 px-1.5 py-0.5 text-[11px] text-ink3">
        {popup ? (
          'Esc'
        ) : (
          <>
            <CommandKey size={11} />K
          </>
        )}
      </span>

      {q && (
        <div
          id="search-results"
          role="listbox"
          aria-label="Search results"
          className="absolute inset-x-0 top-[58px] z-20 max-h-[65vh] overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-xl"
        >
          {repoItems.length > 0 && <Heading>Repositories</Heading>}
          {repoItems.map((item, i) =>
            item.kind === 'repo' ? (
              <Row
                key={item.repo.id}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <FolderGit2 size={15} className="shrink-0 text-ink3" />
                <span className="shrink-0 font-medium">{item.repo.name}</span>
                <RepoStatus repo={item.repo} />
                <BranchName name={item.repo.branch} className="min-w-0 text-ink3" />
                <span className="flex-1" />
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            ) : null,
          )}

          {pullItems.length > 0 && <Heading>Pull requests</Heading>}
          {pullItems.map((item, k) => {
            if (item.kind !== 'pull') return null
            const i = repoItems.length + k
            const p = item.pull
            return (
              <Row
                key={`${p.repo}#${p.number}`}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <GitPullRequest size={15} className="shrink-0 text-add" />
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                <span className="shrink-0 font-mono text-[12px] text-ink3">
                  {p.repo.split('/')[1]}#{p.number}
                </span>
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          {actionItems.length > 0 && <Heading>Actions</Heading>}
          {actionItems.map((item, k) => {
            if (item.kind !== 'action') return null
            const i = repoItems.length + pullItems.length + k
            return (
              <Row
                key={item.command.id}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <Zap size={15} className="shrink-0 text-ink3" />
                <span className="min-w-0 flex-1 truncate">{item.command.label}</span>
                {item.command.hint && <span className="shrink-0 text-[12px] text-ink3">{item.command.hint}</span>}
                <Hint show={i === current}>
                  Run <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          {issueItems.length > 0 && <Heading>Tickets</Heading>}
          {issueItems.map((item, k) => {
            if (item.kind !== 'issue') return null
            const i = repoItems.length + pullItems.length + actionItems.length + k
            return (
              <Row
                key={item.key}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <Ticket size={15} className="shrink-0 text-acc" />
                <span className="shrink-0 font-mono text-[12px] text-ink2" data-no-translate>
                  {item.key}
                </span>
                <IssueLine issueKey={item.key} />
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}

          <Heading>
            Commits
            {loading && <Loader2 size={12} className="animate-spin" />}
          </Heading>
          {error && (
            <div role="alert" className="px-4 pb-3 text-[13px] text-del">
              {error}{' '}
              <button className="underline" onClick={retry}>
                Retry
              </button>
            </div>
          )}
          {!error && !loading && !commitItems.length && (
            <div className="px-4 pb-3 text-[13px] text-ink2">No commit matches “{q}”.</div>
          )}
          {commitItems.map((item, k) => {
            if (item.kind !== 'commit') return null
            const i = repoItems.length + pullItems.length + actionItems.length + issueItems.length + k
            const h = item.hit
            return (
              <Row
                key={h.repoId + h.commit.hash}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span className="w-16 shrink-0 font-mono text-[12px] text-acc">{short(h.commit.hash)}</span>
                <span className="min-w-0 flex-1 truncate">{h.commit.message}</span>
                <span className="hidden shrink-0 text-[12px] text-ink3 sm:inline">{ago(h.commit.date)}</span>
                <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repoName}</span>
                <Hint show={i === current}>
                  <GitBranch size={13} /> Branch
                </Hint>
              </Row>
            )
          })}

          {(codeItems.length > 0 || codeError) && <Heading>In the code</Heading>}
          {codeError && (
            <div role="alert" className="px-4 pb-3 text-[13px] text-del">
              {codeError}{' '}
              <button className="underline" onClick={retryCode}>
                Retry
              </button>
            </div>
          )}
          {codeItems.map((item, k) => {
            if (item.kind !== 'code') return null
            const i = items.length - codeItems.length + k
            const h = item.hit
            return (
              <Row
                key={`${h.repoId}:${h.path}:${h.line}`}
                active={i === current}
                i={i}
                onHover={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-mono text-[12px] text-ink2">{`${h.path}:${h.line}`}</span>
                  <span className="truncate font-mono text-[12px]">{h.text}</span>
                </span>
                <span className="shrink-0 rounded bg-sunken px-1.5 py-px text-[12px] text-ink2">{h.repoName}</span>
                <Hint show={i === current}>
                  Open <ChevronRight size={13} />
                </Hint>
              </Row>
            )
          })}
        </div>
      )}
    </div>
  )
}
