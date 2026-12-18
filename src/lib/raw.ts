// Addresses of a file's bytes before and after a change (for images).
import type { FileSource } from '../../shared/types/index.ts'

const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i
export const isImage = (path: string) => IMAGE.test(path)
export const isMarkdown = (path: string) => /\.(md|markdown|mdx)$/i.test(path)

export function rawUrl(src: FileSource, path: string, side: 'old' | 'new'): string | null {
  if (src.kind === 'local') {
    const rev = side === 'new' ? (src.rev ?? '') : src.baseRev
    if (rev === undefined) return null
    return `/api/repos/${src.repoId}/raw?${new URLSearchParams({ path, rev })}`
  }
  const sha = side === 'new' ? src.sha : src.baseSha
  if (!sha) return null
  return `/api/pull/raw?${new URLSearchParams({ host: src.host, repo: src.repo, n: '1', sha, path })}`
}
