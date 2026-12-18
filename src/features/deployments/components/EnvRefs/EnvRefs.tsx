import { Rocket } from 'lucide-react'

import { type EnvMark } from '../../../../lib/deployments'
import { cx } from '../../../../lib/format'

interface EnvRefsProps {
  marks: EnvMark[] | undefined
  repoId: string
}

export function EnvRefs({ marks, repoId }: EnvRefsProps) {
  if (!marks?.length) return null
  return (
    <>
      {marks.map((m) => (
        // not an <a>: the commit's row is a button
        <span
          key={`${m.name}:${m.current}`}
          role="link"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation()
            location.hash = `/repo/${repoId}?tab=deployments`
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.stopPropagation()
            location.hash = `/repo/${repoId}?tab=deployments`
          }}
          title={
            m.current
              ? `Deployed to ${m.name}: it runs there now`
              : `${m.state === 'failure' ? 'Failed to deploy' : 'Deploying'} to ${m.name}`
          }
          className={cx(
            'relative z-10 inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-px font-mono text-[11px] whitespace-nowrap',
            m.current
              ? 'bg-add-soft text-add'
              : m.state === 'failure'
                ? 'bg-del-soft text-del'
                : 'bg-warn-soft text-warn',
          )}
        >
          <Rocket size={10} />
          {m.name}
          {!m.current && (m.state === 'failure' ? ' ✕' : ' …')}
        </span>
      ))}
    </>
  )
}
