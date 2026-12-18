import { Fragment } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useDeskContext } from '../../../../../app/DeskContext'
import { cx } from '../../../../../lib/format'
import { setRepoHidden } from '../../../../../lib/hiddenRepos'
import { useListNav } from '../../../../../lib/useListNav'
import { Skeleton } from '../../../../../ui'
import type { RepoList } from '../useRepoList'
import type { Filter } from '../utils'
import { RepoRow } from './RepoRow'
import { SyncAllMenu } from './SyncAllMenu'

interface ReposSectionProps {
  list: RepoList
  onOpen: (id: string) => void
  onSettings: () => void
}

/** The repositories: filters, the list, and where they come from. */
export function ReposSection({ list, onOpen, onSettings }: ReposSectionProps) {
  const desk = useDeskContext()
  const nav = useListNav<HTMLUListElement>({ primary: true })
  const {
    repos,
    favs,
    show,
    shown,
    visible,
    hiddenRepos,
    lead,
    quietCount,
    showQuiet,
    keepQuiet,
    openTrees,
    setFilter,
    worktreesOf,
  } = list
  const anyBusy = Object.values(desk.busy).some(Boolean)

  const filterButton = (id: Filter, label: string, n?: number) => (
    <button
      key={id}
      onClick={() => setFilter(id)}
      aria-pressed={show === id}
      className={cx(
        'h-7 rounded-md px-2.5 text-[12px] font-medium',
        show === id ? 'bg-sunken text-ink' : 'text-ink2 hover:bg-sunken hover:text-ink',
      )}
    >
      {label}
      {n !== undefined && <span className="ml-1 font-normal text-ink3 tabular-nums">{n}</span>}
    </button>
  )

  return (
    <section aria-label="Repositories" className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-[15px] font-semibold">
          Repositories <span className="font-normal text-ink3 tabular-nums">{visible.length}</span>
        </h2>
        <SyncAllMenu disabled={anyBusy || !repos.length} />
      </div>
      <div role="group" aria-label="Show" className="mt-2 flex flex-wrap items-center gap-0.5">
        {filterButton('all', 'All')}
        {filterButton('changed', 'Changed', visible.filter((r) => r.changed > 0).length)}
        {filterButton('behind', 'Behind', visible.filter((r) => r.behind > 0 || !!r.baseBehind).length)}
        {favs.length > 0 && filterButton('favorites', 'Favorites', visible.filter((r) => favs.includes(r.id)).length)}
        {hiddenRepos.length > 0 && filterButton('hidden', 'Hidden', hiddenRepos.length)}
        {show === 'hidden' && (
          <button
            onClick={() => {
              for (const r of hiddenRepos) setRepoHidden(r.id, false)
              setFilter('all')
            }}
            className="ml-auto h-7 rounded-md px-2.5 text-[12px] font-medium text-acc hover:bg-sunken"
          >
            Show them all again
          </button>
        )}
      </div>

      {!desk.repos && <Skeleton rows={6} label="Reading repositories" />}

      {desk.repos && (
        <div
          aria-hidden
          className="mt-2 hidden items-center gap-2.5 border-b border-line px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-ink3 uppercase @min-[38rem]:flex"
        >
          <span className="w-5" />
          <span className="w-40">Name</span>
          <span className="flex-1">Branch</span>
          <span className="w-24">Lines</span>
          <span className="w-28">Sync</span>
          <span className="hidden w-24 @4xl:block">Fetched</span>
          <span className="w-24" />
        </div>
      )}

      <ul ref={nav} aria-label="Repositories">
        {lead.map((r) => {
          const wt = worktreesOf(r.id)
          const open = openTrees.includes(r.id)
          return (
            <Fragment key={r.id}>
              <RepoRow r={r} wt={wt} open={open} list={list} onOpen={onOpen} />
              {open && wt.map((w) => <RepoRow key={w.id} r={w} list={list} onOpen={onOpen} />)}
            </Fragment>
          )
        })}
        {quietCount > 0 && (
          <li>
            <button
              onClick={() => keepQuiet(!showQuiet)}
              aria-expanded={showQuiet}
              className="flex w-full items-center gap-1.5 px-2 py-2 text-left text-[12px] text-ink3 hover:text-ink2"
            >
              {showQuiet ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              {showQuiet ? 'Leave out the ones with nothing to do' : `${quietCount} more with nothing to do`}
            </button>
          </li>
        )}
        {desk.repos && !shown.length && <li className="py-6 text-center text-[13px] text-ink3">No repository here.</li>}
      </ul>

      <button onClick={onSettings} className="mt-3 text-[12px] text-ink3 hover:text-ink2">
        Showing repositories from {desk.roots.map((r) => r.replace(/^\/(Users|home)\/[^/]+/, '~')).join(', ')} · Change
      </button>
    </section>
  )
}
