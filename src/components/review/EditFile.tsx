// Fix a line without leaving the review: the whole file in a text box, ⌘S / ⌘↵ saves.
import { useEffect, useRef, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { api } from '../../lib/api'
import { errorText, notify } from '../../lib/notify'
import { Button } from '../../ui'
import { Dialog } from '../Dialog'
import { keys } from '../../lib/keyLabel'

export function EditFile({
  repoId,
  path,
  line,
  onClose,
}: {
  repoId: string
  path: string
  line: number
  onClose: () => void
}) {
  const [text, setText] = useState<string | null>(null)
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const close = useRef(onClose)
  useEffect(() => {
    api.fileText({ kind: 'local', repoId }, path).then(
      (t) => {
        setText(t)
        setSaved(t)
      },
      (e) => {
        notify(errorText(e), 'error')
        close.current()
      },
    )
  }, [repoId, path])

  const box = (el: HTMLTextAreaElement | null) => {
    if (!el || el.dataset.placed || text === null) return
    el.dataset.placed = '1'
    // caret at the first changed line
    const at =
      text
        .split('\n')
        .slice(0, Math.max(0, line - 1))
        .join('\n').length + (line > 1 ? 1 : 0)
    el.focus()
    el.setSelectionRange(at, at)
    el.scrollTop = Math.max(0, (line - 6) * 18)
  }
  const save = async () => {
    if (text === null || busy) return
    setBusy(true)
    try {
      await api.saveFile(repoId, path, text)
      notify(`Saved ${path.split('/').pop()}`)
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const dirty = text !== null && text !== saved
  return (
    <Dialog
      label={`Edit ${path}`}
      onClose={onClose}
      className="flex h-[86vh] w-full max-w-5xl flex-col rounded-2xl border border-line bg-surface p-4 shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 truncate font-mono text-[13px]">{path}</h2>
        <span className="text-[12px] text-ink3">
          {keys('⌘S')} to save · Esc to close{dirty && ' without saving'}
        </span>
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!dirty || busy} onClick={() => void save()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
        </Button>
      </div>
      {text === null ? (
        <div className="flex flex-1 items-center justify-center text-ink2">
          <Loader2 size={16} className="animate-spin" />
        </div>
      ) : (
        <textarea
          ref={box}
          value={text}
          spellCheck={false}
          aria-label={`Contents of ${path}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) {
              e.preventDefault()
              void save()
            }
            // Tab types a tab here; ⇧Tab and Esc still leave
            if (e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
              e.preventDefault()
              const el = e.currentTarget
              const { selectionStart: a, selectionEnd: b } = el
              setText(text.slice(0, a) + '\t' + text.slice(b))
              requestAnimationFrame(() => el.setSelectionRange(a + 1, a + 1))
            }
          }}
          className="mt-3 flex-1 resize-none rounded-md border border-line2 bg-bg p-3 font-mono text-[12px] leading-[18px] outline-none focus:border-acc"
        />
      )}
    </Dialog>
  )
}
