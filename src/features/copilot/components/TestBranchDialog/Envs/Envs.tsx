import { Plus, X } from 'lucide-react'

import type { TestEnv } from '../../../../../../shared/types/index.ts'

import { cx } from '../../../../../lib/format'
import { Button } from '../../../../../ui'

import { useTestEnvs } from './useTestEnvs'

/** Saved places the app runs (Local, Dev, Staging): one click puts the address in. */
interface EnvsProps {
  repoId: string
  url: string
  envs: TestEnv[]
  onEnvs: (e: TestEnv[]) => void
  onPick: (url: string) => void
}

export function Envs({ repoId, url, envs, onEnvs, onPick }: EnvsProps) {
  const { naming, setNaming, name, setName, save, add, known } = useTestEnvs(repoId, url, envs, onEnvs)
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {envs.map((e) => (
        <span
          key={e.name}
          className={cx(
            'inline-flex h-7 items-center rounded-md border text-[12px]',
            e.url === url.trim() ? 'border-acc text-ink' : 'border-line2 text-ink2',
          )}
        >
          <button type="button" title={e.url} onClick={() => onPick(e.url)} className="h-full px-2 hover:text-ink">
            {e.name}
          </button>
          <button
            type="button"
            aria-label={`Forget ${e.name}`}
            onClick={() => void save(envs.filter((x) => x.name !== e.name))}
            className="flex h-full items-center pr-1.5 text-ink3 hover:text-del"
          >
            <X size={11} />
          </button>
        </span>
      ))}
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
          className="flex items-center gap-1"
        >
          <input
            autoFocus
            aria-label="Name for this address"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(false))}
            placeholder="Local, Dev, Staging…"
            className="h-7 w-36 rounded-md border border-line2 bg-surface px-2 text-[12px]"
          />
          <Button type="submit" className="h-7 px-2 text-[12px]" disabled={!name.trim()}>
            Save
          </Button>
        </form>
      ) : (
        !known &&
        url.trim() && (
          <button
            type="button"
            onClick={() => setNaming(true)}
            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-acc hover:underline"
          >
            <Plus size={12} /> Save this address
          </button>
        )
      )}
    </div>
  )
}
