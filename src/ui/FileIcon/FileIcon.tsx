import { FileMinus, FilePen, FilePlus, FileSymlink } from 'lucide-react'
import type { FileChange } from '../../../shared/types/index.ts'

export function FileIcon({ status, size = 14 }: { status: FileChange['status']; size?: number }) {
  if (status === 'added') return <FilePlus size={size} className="shrink-0 text-add" />
  if (status === 'deleted') return <FileMinus size={size} className="shrink-0 text-del" />
  if (status === 'renamed') return <FileSymlink size={size} className="shrink-0 text-acc" />
  return <FilePen size={size} className="shrink-0 text-warn" />
}
