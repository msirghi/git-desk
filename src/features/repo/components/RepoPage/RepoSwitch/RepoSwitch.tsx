import { ChevronDown } from 'lucide-react'
import type { RepoSummary } from '../../../../../../shared/types/index.ts'
import { useMenu } from '../../../../../lib/useMenu'

export function RepoSwitch({ repo, repos }: { repo: RepoSummary; repos: RepoSummary[] }) {
  const { open, setOpen, box } = useMenu()
  const others = repos.filter((r) => r.id !== repo.id).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div ref={box} className="relative min-w-0">
      <h1 className="min-w-0">
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-haspopup="menu"
          title={`${repo.path}\nSwitch to another repository`}
          className="flex min-w-0 items-center gap-1.5 rounded-md px-1 text-xl font-semibold tracking-tight hover:bg-sunken"
        >
          <span className="truncate">{repo.name}</span>
          <ChevronDown size={15} className="shrink-0 text-ink3" />
        </button>
      </h1>
      {open && (
        <div
          role="menu"
          className="quiet-scroll absolute top-full left-0 z-30 mt-1 max-h-80 w-72 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          <p className="truncate px-2.5 pt-1 pb-1.5 font-mono text-[11px] text-ink3" title={repo.path}>
            {repo.path.replace(/^\/(Users|home)\/[^/]+/, '~')}
          </p>
          {others.map((r) => (
            <a
              key={r.id}
              role="menuitem"
              href={`#/repo/${r.id}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-[13px] hover:bg-sunken"
            >
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              {r.changed > 0 && <span className="text-[11px] text-warn">{r.changed}</span>}
              <span className="max-w-[7rem] truncate font-mono text-[11px] text-ink3">{r.branch}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
