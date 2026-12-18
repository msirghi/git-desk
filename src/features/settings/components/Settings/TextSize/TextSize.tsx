import { CODE_SIZES, TERM_SIZES, UI_SCALES } from '../../../../../lib/appearance'
import { keys } from '../../../../../lib/keyLabel'

import { Segmented } from '../Segmented'

import { useTextSize } from './useTextSize'

export function TextSize() {
  const { code, ui, term, changeCode, changeUi, changeTerm } = useTextSize()
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Text size</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_1fr] sm:items-center">
        <span className="text-[13px] text-ink2">Code in diffs</span>
        <Segmented options={CODE_SIZES} value={code} label={(n) => `${n}`} onChange={changeCode} />
        <span className="text-[13px] text-ink2">Whole interface</span>
        <Segmented options={UI_SCALES} value={ui} label={(n) => `${n}%`} onChange={changeUi} />
        <span className="text-[13px] text-ink2">Terminal</span>
        <div>
          <Segmented options={TERM_SIZES} value={term} label={(n) => `${n}`} onChange={changeTerm} />
          <p className="mt-1 text-[12px] text-ink3">
            Or {keys('⌘')}+ and {keys('⌘')}− in a terminal, {keys('⌘')}0 to go back to the code size.
          </p>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[length:var(--code-size,12px)] leading-[calc(var(--code-size,12px)*1.66)] whitespace-pre">
        <div>
          <span className="hljs-keyword">const</span>
          {' total = files.'}
          <span className="hljs-title function_">reduce</span>
          {'((n, f) => n + f.additions, '}
          <span className="hljs-number">0</span>
          {')'}
        </div>
        <div className="hljs-comment">{'// code in diffs looks like this'}</div>
      </div>
    </section>
  )
}
