export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export const short = (hash: string) => hash.slice(0, 7)

/** Rough client check; the server asks git (check-ref-format) for the final word. */
export const isBranchName = (name: string) =>
  /^[\w./-]+$/.test(name) && !name.startsWith('-') && !name.endsWith('/') && !name.endsWith('.') && !name.includes('..')

export const pullHash = (p: { host: string; repo: string; number: number }) => `#/pull/${p.host}/${p.repo}/${p.number}`
