import { type ReactNode } from 'react'

import type { FileChange } from '../../../../../shared/types/index.ts'
import type { FileSource } from '../../../../../shared/types/index.ts'

import { type Annotations } from '../../../../ui'

export interface ReviewProps {
  files: FileChange[]
  /** Turns on the progress bar and the Viewed checkboxes. */
  onViewed?: (file: FileChange, value: boolean) => void
  /** Buttons in each file's header (say, Discard). */
  fileActions?: (file: FileChange) => ReactNode
  annotations?: Annotations
  /** Shown above the tree, next to the totals. */
  aside?: ReactNode
  /** A back button at the start of the sticky bar, so it is always one click away. */
  back?: { label: string; onClick: () => void }
  /** Buttons at the end of the sticky bar (Commit…, Review). */
  barActions?: ReactNode
  /** Keyboard shortcuts (off for reviews nested in a list, like a stash). Default on. */
  keys?: boolean
  /** Where the files come from: lines around changes, whole file, blame, open in editor. */
  source?: FileSource
  /** Files change on disk while you look (uncommitted changes): offers Latest first and Follow. */
  live?: boolean
}
