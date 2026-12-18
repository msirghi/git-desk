// Atlassian Document Format: plain text into it, and Markdown out of it (for TASK.md and the
// agent).

/** A Jira document from plain text: blank lines split paragraphs, "- " lines make a list. */
export function adf(text: string) {
  const content: unknown[] = []
  for (const block of text.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n')
    if (lines.every((l) => /^\s*[-*] /.test(l)))
      content.push({
        type: 'bulletList',
        content: lines.map((l) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: l.replace(/^\s*[-*] /, '') }] }],
        })),
      })
    else
      content.push({
        type: 'paragraph',
        content: lines.flatMap((l, i) => [
          ...(i ? [{ type: 'hardBreak' }] : []),
          ...(l ? [{ type: 'text', text: l }] : []),
        ]),
      })
  }
  return { type: 'doc', version: 1, content }
}

interface Node {
  type: string
  text?: string
  content?: Node[]
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

export function adfToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return typeof doc === 'string' ? doc : ''
  return block(doc as Node, '').replace(/\n{3,}/g, '\n\n')
}

function inline(nodes: Node[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') {
        let t = n.text ?? ''
        for (const m of n.marks ?? []) {
          if (m.type === 'code') t = `\`${t}\``
          else if (m.type === 'strong') t = `**${t}**`
          else if (m.type === 'em') t = `*${t}*`
          else if (m.type === 'strike') t = `~~${t}~~`
          else if (m.type === 'link') t = `[${t}](${String(m.attrs?.href ?? '')})`
        }
        return t
      }
      if (n.type === 'hardBreak') return '\n'
      if (n.type === 'mention') return String(n.attrs?.text ?? '@someone')
      if (n.type === 'emoji') return String(n.attrs?.text ?? n.attrs?.shortName ?? '')
      if (n.type === 'inlineCard') return String(n.attrs?.url ?? '')
      if (n.type === 'status') return `[${String(n.attrs?.text ?? '')}]`
      if (n.type === 'date') return new Date(Number(n.attrs?.timestamp)).toISOString().slice(0, 10)
      return inline(n.content)
    })
    .join('')
}

function block(n: Node, indent: string): string {
  const kids = (sep = '\n\n') => (n.content ?? []).map((c) => block(c, indent)).join(sep)
  switch (n.type) {
    case 'doc':
      return kids()
    case 'paragraph':
      return indent + inline(n.content).replace(/\n/g, `\n${indent}`)
    case 'heading':
      return `${'#'.repeat(Math.min(6, Number(n.attrs?.level ?? 2)))} ${inline(n.content)}`
    case 'bulletList':
    case 'orderedList':
      return (n.content ?? [])
        .map((item, i) => {
          const mark = n.type === 'orderedList' ? `${i + 1}.` : '-'
          const inner = (item.content ?? []).map((c) => block(c, `${indent}  `).trimStart()).join(`\n`)
          return `${indent}${mark} ${inner}`
        })
        .join('\n')
    case 'taskList':
      return (n.content ?? [])
        .map((item) => `${indent}- [${item.attrs?.state === 'DONE' ? 'x' : ' '}] ${inline(item.content)}`)
        .join('\n')
    case 'codeBlock':
      return `\`\`\`${String(n.attrs?.language ?? '')}\n${inline(n.content)}\n\`\`\``
    case 'blockquote':
      return kids()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    case 'rule':
      return '---'
    case 'panel':
      return kids()
    case 'table':
      return (n.content ?? [])
        .map(
          (row) =>
            `| ${(row.content ?? []).map((cell) => inline(cell.content?.flatMap((c) => c.content ?? []))).join(' | ')} |`,
        )
        .join('\n')
    case 'mediaSingle':
    case 'mediaGroup':
      return '(attachment)'
    default:
      return n.content ? kids() : inline([n])
  }
}
