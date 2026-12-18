import { type ReactNode } from 'react'

import {
  ArrowLeft,
  ChevronsDownUp,
  ChevronsUpDown,
  Keyboard,
  SlidersHorizontal,
  Pilcrow,
  Search,
  Columns2,
  PanelLeftClose,
  PanelLeftOpen,
  Rows2,
  Clock,
  LocateFixed,
} from 'lucide-react'

import { cx } from '../../../../../lib/format'
import { Button } from '../../../../../ui'

import { MENU_ITEM, MenuButton, MenuLine, MenuToggle } from '../../../../../components/MenuButton'
import { FindBar } from '../../../../../components/review/FindBar'
import { Kbd } from '../../Kbd'
import type { ReviewProps } from '../types'
import type { ReviewState } from '../useReview'

import { ModeButton } from './ModeButton'
import { Shortcuts } from './Shortcuts'

interface ReviewToolbarProps {
  review: ReviewState
  options: ReviewProps
  totals: ReactNode
}
export function ReviewToolbar({ review, options, totals }: ReviewToolbarProps) {
  const { back, barActions, onViewed, files, keys = true, live = false } = options
  const {
    tree,
    find,
    nav,
    done,
    all,
    barRef,
    split,
    setMode,
    latest,
    ws,
    setWhitespace,
    allOpen,
    toggleAll,
    help,
    setHelp,
  } = review
  return (
    <div
      ref={barRef}
      className="sticky top-0 z-20 flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1.5 bg-bg py-1.5"
    >
      {back && (
        <button
          onClick={back.onClick}
          title={`Back to ${back.label}`}
          aria-label={`Back to ${back.label}`}
          className="-ml-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
        >
          <ArrowLeft size={15} />
        </button>
      )}
      <button
        onClick={tree.toggle}
        title={tree.hidden ? 'Show the file tree' : 'Hide the file tree'}
        className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink lg:flex"
      >
        {tree.hidden ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
      </button>
      {find.active ? (
        <FindBar find={find} />
      ) : (
        <button
          onClick={find.open}
          title="Find in the diffs (f)"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
        >
          <Search size={15} />
        </button>
      )}
      {!find.active && nav.current ? (
        <span className="hidden max-w-[16rem] min-w-0 truncate text-[13px] font-medium xl:inline" title={nav.current}>
          {nav.current.split('/').pop()}
        </span>
      ) : null}
      {onViewed ? (
        <>
          <div className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-add transition-all"
              style={{ width: `${(done / Math.max(files.length, 1)) * 100}%` }}
            />
          </div>
          <span
            title={`${done} of ${files.length} files marked as viewed`}
            className={cx(
              'hidden text-[13px] whitespace-nowrap tabular-nums md:inline',
              all ? 'text-add' : 'text-ink2',
            )}
          >
            {all ? 'All reviewed' : `${done}/${files.length}`}
          </span>
          {!all && (
            <Button
              kind="secondary"
              className="h-7 px-2.5 text-[12px]"
              onClick={nav.nextUnviewed}
              title="Go to the next file you haven't marked as viewed (n)"
            >
              Next <Kbd>n</Kbd>
            </Button>
          )}
        </>
      ) : (
        <div className="flex-1">{tree.hidden && totals}</div>
      )}
      <div className="flex shrink-0 items-center gap-1">
        <div className="flex rounded-md border border-line2 p-0.5">
          <ModeButton
            active={!split}
            onClick={() => setMode(false)}
            title="One column: removed and added lines one under the other (s)"
          >
            <Rows2 size={14} />
          </ModeButton>
          <ModeButton
            active={split}
            onClick={() => setMode(true)}
            title="Two columns: the old file on the left, the new on the right (s)"
          >
            <Columns2 size={14} />
          </ModeButton>
        </div>
        <div className="relative">
          <MenuButton
            label="View"
            title="How the changes are shown"
            icon={<SlidersHorizontal size={14} />}
            width="w-72"
          >
            {live && (
              <>
                <MenuToggle
                  on={latest.latest}
                  onChange={() => latest.setLatest(!latest.latest)}
                  icon={<Clock size={15} />}
                  label="Latest changed first"
                  shortcut="l"
                />
                <MenuToggle
                  on={latest.follow}
                  onChange={() => latest.setFollow(!latest.follow)}
                  icon={<LocateFixed size={15} />}
                  label="Follow each change"
                />
              </>
            )}
            <MenuToggle
              on={ws}
              onChange={() => setWhitespace(!ws)}
              icon={<Pilcrow size={15} />}
              label="Hide whitespace changes"
              shortcut="w"
            />
            <MenuLine />
            <button role="menuitem" onClick={toggleAll} className={MENU_ITEM}>
              {allOpen ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />}
              <span className="flex-1">{allOpen ? 'Collapse all files' : 'Expand all files'}</span>
              <kbd className="font-mono text-[11px] text-ink3">e</kbd>
            </button>
            {keys && (
              <button role="menuitem" onClick={() => setHelp(true)} className={MENU_ITEM}>
                <Keyboard size={15} />
                <span className="flex-1">Keyboard shortcuts</span>
                <kbd className="font-mono text-[11px] text-ink3">?</kbd>
              </button>
            )}
          </MenuButton>
          {help && <Shortcuts onClose={() => setHelp(false)} />}
        </div>
      </div>
      {barActions && <div className="ml-auto flex flex-wrap items-center gap-2">{barActions}</div>}
    </div>
  )
}
