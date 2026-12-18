// Conventional Commits help: which type the picked files suggest, and whether a message
// follows the format ("type(scope): subject").
import type { FileChange } from '../../../../../shared/types/index.ts'

export const CONVENTIONAL = /^(\w+)(\([^)]*\))?!?: \S/

const kind = (p: string) =>
  /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[jt]sx?$|_test\.(go|py)$/.test(p)
    ? 'test'
    : /\.(md|mdx|txt|rst)$|(^|\/)docs?\//i.test(p)
      ? 'docs'
      : /^\.github\/|^\.gitlab-ci|^\.circleci\//.test(p)
        ? 'ci'
        : /(^|\/)(package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|\.gitignore|\.editorconfig|\.prettierrc.*|tsconfig.*\.json)$/.test(
              p,
            )
          ? 'chore'
          : 'code'

/** The type all the picked files agree on, if they do (code changes: no guess). */
export function guessType(files: FileChange[]): string | null {
  const kinds = new Set(files.map((f) => kind(f.path)))
  if (kinds.size !== 1) return null
  const [k] = kinds
  return k === 'code' ? null : k
}

/** "fix: x" with the type swapped: "feat: x". With no scope yet, `scope` (the ticket) goes in. */
export function withType(message: string, type: string, scope?: string | null): string {
  const [first, ...rest] = message.split('\n')
  const m = /^(\w+)((\([^)]*\))?!?):\s*/.exec(first)
  const subject = m ? first.slice(m[0].length) : first
  const kept = m?.[2] || (scope ? `(${scope})` : '')
  return [`${type}${kept}: ${subject}`, ...rest].join('\n')
}

/** What is wrong with the title line, or null. */
export function titleProblem(message: string, conventional: boolean): string | null {
  const first = message.split('\n')[0]
  if (!first.trim()) return null
  if (conventional && !CONVENTIONAL.test(first))
    return 'This repository uses Conventional Commits: “type: what changed”'
  if (first.length > 72) return `The title is ${first.length} characters: keep it under 72, details go below`
  return null
}
