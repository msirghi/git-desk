// The Markdown files of a repository, for the Markdown viewer: tracked and new ones, plus
// the files Reef and agents keep beside the code that git ignores (TASK.md,
// REVIEW_NOTES.md, REVIEW.md, and any other .md at the top of the folder).
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { MarkdownFile } from '../../shared/types/index.ts'
import { gitMaybe } from '../git/index.ts'
import type { RepoRef } from '../git/index.ts'

const MD = /\.(md|markdown|mdx)$/i
const MAX = 2000

export async function markdownFiles(repo: RepoRef): Promise<MarkdownFile[]> {
  const listed = await gitMaybe(repo.path, [
    'ls-files',
    '-z',
    '--cached',
    '--others',
    '--exclude-standard',
    '--',
    '*.md',
    '*.markdown',
    '*.mdx',
  ])
  const paths = new Set((listed ?? '').split('\0').filter(Boolean))
  const tracked = new Set(paths)
  let top: string[] = []
  try {
    top = readdirSync(repo.path).filter((n) => MD.test(n))
  } catch {
    // the folder is gone; the list from git is all there is
  }
  for (const n of top) paths.add(n)
  const out: MarkdownFile[] = []
  for (const path of paths) {
    if (out.length >= MAX) break
    try {
      const st = statSync(join(repo.path, path))
      if (!st.isFile()) continue
      out.push({ path, mtime: st.mtime.toISOString(), size: st.size, ignored: !tracked.has(path) })
    } catch {
      // deleted but still in the index: nothing to show
    }
  }
  return out.sort((a, b) => b.mtime.localeCompare(a.mtime))
}
