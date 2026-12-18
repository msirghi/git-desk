/** Code cell: highlighted HTML when the language is known, else plain text. */
export function Code({ html, text, className }: { html?: { __html: string }; text?: string; className: string }) {
  return html ? <td className={className} dangerouslySetInnerHTML={html} /> : <td className={className}>{text}</td>
}
