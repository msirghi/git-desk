// The app itself: errors, editors and terminals.

export type EditorId = 'webstorm' | 'idea' | 'vscode' | 'cursor' | 'zed' | 'system'

export interface ApiError {
  error: string
}

/** A shell running in a repository's folder, shown in the app. */
export interface TerminalInfo {
  id: string
  repoId: string
  /** The shell's name, numbered after the first: "zsh", "zsh 2". */
  title: string
  started: string
}
