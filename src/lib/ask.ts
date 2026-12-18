// "Ask the agent" about a change: the file's diff (or only the lines you selected in it),
// with a question to finish, copied to paste into the agent's chat.
import type { FileChange } from '../../shared/types/index.ts'
import { errorText, notify } from './notify'

const MAX = 12_000

function diffText(f: FileChange): string {
  const out: string[] = []
  for (const h of f.hunks) {
    out.push(h.header)
    for (const l of h.lines) out.push(`${l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '}${l.text}`)
  }
  const text = out.join('\n')
  return text.length > MAX ? `${text.slice(0, MAX)}\n… (cut: the rest is in the file)` : text
}

export async function askAbout(f: FileChange, from?: HTMLElement) {
  // only a selection inside this file's own box counts
  const sel = window.getSelection()
  const box = from?.closest('section')
  const inside = !!box && !!sel?.anchorNode && box.contains(sel.anchorNode)
  const picked = inside ? (sel?.toString().trim() ?? '') : ''
  const part = picked.length > 3 && picked.length < MAX ? picked : null
  const text = [
    `Explain this change in ${f.path}: what it does, why it is needed, and anything that looks risky or wrong.`,
    '',
    part ? 'The lines I mean:' : 'The diff:',
    '```' + (part ? '' : 'diff'),
    part ?? diffText(f),
    '```',
    '',
    'My question: ',
  ].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    notify(
      part
        ? 'Copied the selected lines with a question for the agent: add yours after “My question:”'
        : `Copied the change in ${f.path.split('/').pop()} for the agent: add your question after “My question:”`,
    )
  } catch (e) {
    notify(errorText(e), 'error')
  }
}
