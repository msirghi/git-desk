// A run's output. Paths with a line number (src/a.ts:12:5) open in the editor.
import { Fragment, useEffect, useRef } from 'react'
import { editorName, openFile } from '../../../../lib/editor'
import { errorText, notify } from '../../../../lib/notify'

const LOCATION = /((?:\/|\.{0,2}\/)?(?:[\w@.-]+\/)*[\w@.-]+\.[a-zA-Z]{1,6})[:(](\d+)(?:[:,](\d+))?\)?/g
// eslint-disable-next-line no-control-regex -- strips terminal colour codes
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g

export function Output({ text, repoId, repoPath }: { text: string; repoId: string; repoPath: string }) {
  const box = useRef<HTMLPreElement>(null)
  const stick = useRef(true)
  useEffect(() => {
    const el = box.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [text])
  const lines = text.replace(ANSI, '').split('\n')
  return (
    <pre
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
      className="thin-scroll h-[60vh] overflow-auto rounded-xl border border-line bg-sunken p-4 font-mono text-[12px] leading-5 whitespace-pre-wrap"
    >
      {lines.map((l, i) => (
        <Fragment key={i}>
          <Line text={l} repoId={repoId} repoPath={repoPath} />
          {'\n'}
        </Fragment>
      ))}
    </pre>
  )
}

function Line({ text, repoId, repoPath }: { text: string; repoId: string; repoPath: string }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(LOCATION)) {
    let path = m[1]
    if (path.startsWith(repoPath + '/')) path = path.slice(repoPath.length + 1)
    else if (path.startsWith('/')) continue
    path = path.replace(/^\.\//, '')
    if (path.startsWith('../') || path.includes('node_modules/')) continue
    parts.push(text.slice(last, m.index))
    const line = Number(m[2])
    parts.push(
      <button
        key={m.index}
        onClick={() => openFile(repoId, path, line).catch((e) => notify(errorText(e), 'error'))}
        title={`Open in ${editorName()}`}
        className="text-acc underline decoration-acc/40 hover:decoration-acc"
      >
        {m[0]}
      </button>,
    )
    last = m.index + m[0].length
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}
