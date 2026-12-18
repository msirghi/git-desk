// Which editor "Open in editor" uses: chosen in Settings, kept in this browser.
import type { EditorId, FileSource } from '../../shared/types/index.ts'
import { api } from './api'
import { recordFile } from './recentFiles'
import { oneOf, readStored, writeStored } from './storage'

export const EDITORS: { id: EditorId; name: string }[] = [
  { id: 'webstorm', name: 'WebStorm' },
  { id: 'idea', name: 'IntelliJ IDEA' },
  { id: 'vscode', name: 'VS Code' },
  { id: 'cursor', name: 'Cursor' },
  { id: 'zed', name: 'Zed' },
  { id: 'system', name: 'Default app' },
]

const KEY = 'git-desk:editor'

export function editor(): EditorId {
  return readStored<EditorId>(KEY, 'webstorm', { parse: oneOf(EDITORS.map((e) => e.id)) })
}

export function setEditor(id: EditorId) {
  writeStored(KEY, id)
}

export const editorName = () => EDITORS.find((e) => e.id === editor())?.name ?? 'editor'

/** The local repository a review's files can be opened from, if there is one. */
export function localRepo(src: FileSource | undefined): string | undefined {
  if (!src) return undefined
  return src.kind === 'local' ? src.repoId : src.localRepoId
}

export function openFile(repoId: string, path: string, line: number) {
  recordFile(repoId, path, line)
  return api.open(repoId, path, line, editor())
}
