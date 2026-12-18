import { useState } from 'react'

import { EDITORS, editor, setEditor } from '../../../../../lib/editor'
import { keys } from '../../../../../lib/keyLabel'

import { Segmented } from '../Segmented'

export function Editor() {
  const [id, setId] = useState(editor)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Editor</h2>
      <p className="mt-1 text-[13px] text-ink2">
        “Open in editor” on a file, {keys('⌥')}-click on a line number, and line numbers in blame open the file here.
      </p>
      <div className="mt-4">
        <Segmented
          options={EDITORS.map((_, i) => i)}
          value={EDITORS.findIndex((e) => e.id === id)}
          label={(i) => EDITORS[i].name}
          onChange={(i) => {
            setEditor(EDITORS[i].id)
            setId(EDITORS[i].id)
          }}
        />
      </div>
    </section>
  )
}
