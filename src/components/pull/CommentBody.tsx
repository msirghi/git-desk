// A review comment's text; a ```suggestion block shows as the proposed lines, with
// "Apply" when the pull request branch is checked out here.
import { Fragment } from 'react'
import { Wand2 } from 'lucide-react'

const BLOCK = /```suggestion[^\n]*\n([\s\S]*?)```/g

export function CommentBody({ body, onApply }: { body: string; onApply?: (text: string) => void }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of body.matchAll(BLOCK)) {
    const before = body.slice(last, m.index).trim()
    if (before)
      parts.push(
        <div key={`t${m.index}`} className="whitespace-pre-wrap">
          {before}
        </div>,
      )
    const text = m[1]
    parts.push(
      <div key={`s${m.index}`} className="my-1.5 overflow-hidden rounded-md border border-line">
        <div className="flex items-center gap-2 border-b border-line bg-sunken px-2.5 py-1 text-[12px] text-ink2">
          Suggested change
          {onApply && (
            <button
              onClick={() => onApply(text)}
              className="ml-auto flex items-center gap-1 text-acc hover:underline"
              title="Replace those lines in your working copy; then commit it"
            >
              <Wand2 size={12} /> Apply locally
            </button>
          )}
        </div>
        <pre className="bg-add-soft px-2.5 py-1.5 font-mono text-[length:var(--code-size,12px)] whitespace-pre-wrap">
          {text.replace(/\n$/, '') || <span className="text-ink3 italic">(remove these lines)</span>}
        </pre>
      </div>,
    )
    last = m.index + m[0].length
  }
  const rest = body.slice(last).trim()
  if (rest)
    parts.push(
      <div key="rest" className="whitespace-pre-wrap">
        {rest}
      </div>,
    )
  return <Fragment>{parts}</Fragment>
}
