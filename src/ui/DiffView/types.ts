import type { ReactNode } from 'react'
import type { DiffLine, FileChange } from '../../../shared/types/index.ts'

/** Extras a diff can carry: comment threads under lines, and starting a comment. */
export interface Annotations {
  below?: (path: string, line: DiffLine) => ReactNode
  onComment?: (path: string, line: DiffLine) => void
  /** ⌥-click on a line number: open the file there in the editor. */
  onOpen?: (path: string, line: number) => void
  /** Throw away one hunk of an uncommitted change. */
  onDiscardHunk?: (path: string, header: string) => void
}

export type Lines = FileChange['hunks'][number]['lines']
export type Line = Lines[number]
/** A line's code as HTML: highlighted, with word changes and find matches marked. */
export type CodeOf = (l: Line | undefined) => { __html: string } | undefined

export interface HunkProps {
  path: string
  lines: Lines
  code: CodeOf
  annotations?: Annotations
}
