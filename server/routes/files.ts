// A repository's files: reading, searching, editing, discarding, and opening them in an editor.
import type { EditorId } from '../../shared/types.ts'
import { blame, fileText, history, imageBytes, openInEditor } from '../files.ts'
import { discardHunk, saveFile } from '../hunks.ts'
import { markdownFiles } from '../markdown.ts'
import { writeLocalFile, writeNotesFile } from '../notesFile.ts'
import { discardFile } from '../repos.ts'
import { repoChange, repoGet, repoPost, sendImage, str, text, type Route } from '../router.ts'
import { applySuggestion } from '../suggestion.ts'
import { compareFolders, takeFile } from '../tasks.ts'
import { allFiles, grepRepo } from '../tree.ts'

export const fileRoutes: Route[] = [
  repoGet('tree', (repo) => allFiles(repo)),
  repoGet('grep', (repo, c) =>
    grepRepo(repo, {
      q: c.q.get('q') ?? '',
      caseSensitive: c.q.get('case') === '1',
      word: c.q.get('word') === '1',
      regex: c.q.get('regex') === '1',
      path: c.q.get('path') ?? '',
    }),
  ),
  repoGet('file', async (repo, c) => ({ text: await fileText(repo, c.q.get('path') ?? '', c.q.get('rev') || null) })),
  repoGet('raw', async (repo, c) => {
    const path = c.q.get('path') ?? ''
    return sendImage(c.res, path, await imageBytes(repo, path, c.q.get('rev') || null))
  }),
  repoGet('blame', (repo, c) => blame(repo, c.q.get('path') ?? '', c.q.get('rev') || null)),
  repoGet('history', (repo, c) => history(repo, c.q.get('path') ?? '')),
  repoGet('markdown', (repo) => markdownFiles(repo)),

  repoPost('open', async (repo, c) => {
    const b = c.body
    await openInEditor(repo, str(b.path, 'path'), Number(b.line), str(b.editor, 'editor') as EditorId)
    return { ok: true }
  }),
  repoChange('save-file', (repo, c) => saveFile(repo, str(c.body.path, 'path'), text(c.body.text))),
  repoChange('discard', (repo, c) => discardFile(repo, str(c.body.path, 'path'))),
  repoChange('discard-hunk', (repo, c) => discardHunk(repo, str(c.body.path, 'path'), str(c.body.header, 'header'))),
  repoChange('apply-suggestion', (repo, c) => {
    const b = c.body
    return applySuggestion(repo, {
      path: str(b.path, 'path'),
      startLine: Number(b.startLine),
      line: Number(b.line),
      text: text(b.text),
      branch: str(b.branch, 'branch'),
    })
  }),
  repoChange('take-file', (repo, c) => takeFile(repo, str(c.body.commit, 'commit'), str(c.body.path, 'path'))),
  repoPost('compare-folders', (repo, c) => compareFolders(repo, str(c.body.path, 'path'))),

  repoPost('notes-file', async (repo, c) => ({ file: await writeNotesFile(repo, str(c.body.text, 'text')) })),
  repoPost('review-file', async (repo, c) => ({
    file: await writeLocalFile(repo.path, 'REVIEW.md', str(c.body.text, 'text')),
  })),
]
