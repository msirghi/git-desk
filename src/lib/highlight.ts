// Syntax colours for diffs. Each side of a hunk (old: context + removed, new: context +
// added) is highlighted as one block, so comments and strings that span lines keep their
// colour; the result is then cut back into lines.
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import go from 'highlight.js/lib/languages/go'
import groovy from 'highlight.js/lib/languages/groovy'
import ini from 'highlight.js/lib/languages/ini'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import markdown from 'highlight.js/lib/languages/markdown'
import python from 'highlight.js/lib/languages/python'
import rust from 'highlight.js/lib/languages/rust'
import scss from 'highlight.js/lib/languages/scss'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import type { DiffLine } from '../../shared/types/index.ts'

const languages = {
  bash,
  css,
  dockerfile,
  go,
  groovy,
  ini,
  java,
  javascript,
  json,
  kotlin,
  markdown,
  python,
  rust,
  scss,
  sql,
  typescript,
  xml,
  yaml,
}
for (const [name, lang] of Object.entries(languages)) hljs.registerLanguage(name, lang)

const BY_EXTENSION: Record<string, keyof typeof languages> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'scss',
  html: 'xml',
  xml: 'xml',
  svg: 'xml',
  vue: 'xml',
  md: 'markdown',
  mdx: 'markdown',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  py: 'python',
  kt: 'kotlin',
  kts: 'kotlin',
  java: 'java',
  gradle: 'groovy',
  groovy: 'groovy',
  go: 'go',
  rs: 'rust',
  sql: 'sql',
  toml: 'ini',
  ini: 'ini',
  env: 'ini',
}

function languageOf(path: string): string | null {
  const name = path.split('/').pop() ?? ''
  if (/^dockerfile/i.test(name)) return 'dockerfile'
  if (name.startsWith('.env')) return 'ini'
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return BY_EXTENSION[ext] ?? null
}

/** Cuts highlighted HTML into lines, closing and reopening spans at each line break. */
function splitLines(html: string): string[] {
  const out: string[] = []
  const open: string[] = []
  let line = ''
  for (const m of html.matchAll(/(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+)/g)) {
    if (m[1]) {
      open.push(m[1])
      line += m[1]
    } else if (m[2]) {
      open.pop()
      line += m[2]
    } else if (m[3]) {
      out.push(line + '</span>'.repeat(open.length))
      line = open.join('')
    } else line += m[4]
  }
  out.push(line)
  return out
}

function side(text: string[], lang: string): string[] {
  return splitLines(hljs.highlight(text.join('\n'), { language: lang, ignoreIllegals: true }).value)
}

/** Highlighted HTML for each line of a hunk (same order), or null for unknown languages. */
export function highlightHunk(path: string, lines: DiffLine[]): string[] | null {
  const lang = languageOf(path)
  if (!lang) return null
  try {
    const oldSide = side(
      lines.filter((l) => l.type !== 'add').map((l) => l.text),
      lang,
    )
    const newSide = side(
      lines.filter((l) => l.type !== 'del').map((l) => l.text),
      lang,
    )
    let o = 0
    let n = 0
    return lines.map((l) => {
      if (l.type === 'add') return newSide[n++]
      if (l.type === 'del') return oldSide[o++]
      o++
      return newSide[n++]
    })
  } catch {
    // highlight.js gave up on this text: the diff shows plain
    return null
  }
}

/** Highlighted HTML for each line of a whole file, or null for unknown languages and big files. */
export function highlightFile(path: string, text: string): string[] | null {
  const lang = languageOf(path)
  if (!lang || text.length > 400_000) return null
  try {
    return splitLines(hljs.highlight(text, { language: lang, ignoreIllegals: true }).value)
  } catch {
    // highlight.js gave up on this text: the file shows plain
    return null
  }
}
