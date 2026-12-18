// An image that changed: before and after, side by side.
import type { FileChange, FileSource } from '../../../../shared/types/index.ts'
import { rawUrl } from '../../../lib/raw'
import { Side } from './Side'

export function ImageDiff({ file, source }: { file: FileChange; source: FileSource }) {
  const before = file.status === 'added' ? null : rawUrl(source, file.oldPath ?? file.path, 'old')
  const after = file.status === 'deleted' ? null : rawUrl(source, file.path, 'new')
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-2">
      <Side label="Before" url={before} tone="del" missing={file.status === 'added' ? 'New file' : 'Not available'} />
      <Side label="After" url={after} tone="add" missing="Deleted" />
    </div>
  )
}
