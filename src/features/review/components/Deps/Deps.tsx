// Above a package.json or lock file in a review: which packages changed and how, in plain words.
import { useState } from 'react'
import { ChevronDown, ChevronRight, Package } from 'lucide-react'
import type { FileChange } from '../../../../../shared/types/index.ts'
import { depsOf, npmLink, type DepChange } from '../../../../lib/deps'
import { cx } from '../../../../lib/format'

function counts(changes: DepChange[]) {
  const updated = changes.filter((c) => c.from && c.to).length
  const added = changes.filter((c) => !c.from).length
  const removed = changes.filter((c) => !c.to).length
  const major = changes.filter((c) => c.major).length
  return [
    updated && `${updated} updated`,
    added && `${added} added`,
    removed && `${removed} removed`,
    major && `${major} major`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function Deps({ file }: { file: FileChange }) {
  const deps = depsOf(file)
  const [open, setOpen] = useState(deps?.kind === 'manifest')
  if (!deps) return null
  const shown = deps.changes.slice(0, 300)
  return (
    <div className="border-t border-line bg-sunken/40 px-4 py-2 text-[12px]">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 text-ink2 hover:text-ink">
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Package size={13} />
        {`${deps.kind === 'lock' ? 'Packages in the lock file' : 'Dependencies'}: ${counts(deps.changes)}${deps.partial ? ' (at least: the diff is cut)' : ''}`}
      </button>
      {open && (
        <table className="mt-1.5 mb-1 w-full max-w-2xl text-left">
          <tbody>
            {shown.map((c) => (
              <tr key={c.name}>
                <td className="py-0.5 pr-3 font-mono">
                  <a
                    href={npmLink(c.name)}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-acc hover:underline"
                    title="Versions and changelog on npm"
                  >
                    {c.name}
                  </a>
                </td>
                <td className={cx('py-0.5 pr-3 font-mono whitespace-nowrap', c.major && 'text-warn')}>
                  {c.from && c.to ? `${c.from} → ${c.to}` : c.to ? `+ ${c.to}` : `− ${c.from}`}
                </td>
                <td className="py-0.5 text-ink3">
                  {c.major ? 'major' : !c.from ? 'added' : !c.to ? 'removed' : ''}
                  {c.section && c.section !== 'dependencies' ? ` ${c.section}` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
