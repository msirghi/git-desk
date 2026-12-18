import type { ReactNode } from 'react'

/** Rows under a line (comment threads, a draft), kept in view when the diff scrolls sideways. */
export function Below({ node, span }: { node: ReactNode; span: number }) {
  if (!node) return null
  return (
    <tr>
      <td colSpan={span} className="border-y border-line bg-bg p-0 font-sans text-[13px] leading-normal">
        <div className="sticky left-0 w-[min(46rem,88vw)] px-3 py-2">{node}</div>
      </td>
    </tr>
  )
}
