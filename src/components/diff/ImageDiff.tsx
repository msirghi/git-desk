// An image that changed: before and after, side by side.
import { useState } from 'react'
import type { FileChange, FileSource } from '../../../shared/types.ts'
import { rawUrl } from '../../lib/raw'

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

function Side({
  label,
  url,
  tone,
  missing,
}: {
  label: string
  url: string | null
  tone: 'add' | 'del'
  missing: string
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [failed, setFailed] = useState(false)
  return (
    <figure className="min-w-0">
      <figcaption className={`mb-1.5 text-[12px] ${tone === 'add' ? 'text-add' : 'text-del'}`}>
        {label}{' '}
        {size && (
          <span className="text-ink3">
            · {size.w} × {size.h}
          </span>
        )}
      </figcaption>
      <div
        className="grid min-h-24 place-items-center rounded-lg border border-line p-2"
        style={{
          background: 'repeating-conic-gradient(var(--color-sunken) 0% 25%, transparent 0% 50%) 50% / 16px 16px',
        }}
      >
        {url && !failed ? (
          <img
            src={url}
            alt={label}
            className="max-h-96 max-w-full object-contain"
            // Icons and tiny images are shown larger, with sharp pixels.
            style={
              size && Math.max(size.w, size.h) < 64
                ? { width: size.w * zoom(size), imageRendering: 'pixelated' }
                : undefined
            }
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="text-[12px] text-ink3">{failed ? 'Could not load' : missing}</span>
        )}
      </div>
    </figure>
  )
}

const zoom = (s: { w: number; h: number }) => Math.max(1, Math.floor(96 / Math.max(s.w, s.h, 1)))
