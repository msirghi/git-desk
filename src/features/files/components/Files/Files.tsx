// Every file of the repository, as in an IDE: a tree, a quick filter by name (t), a search
// through the text of all files (⇧F), and the file itself, highlighted, on the right.
import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Folder, Search } from 'lucide-react'
import type { RepoSummary } from '../../../../../shared/types/index.ts'
import { OPEN_FILE_EVENT, filesOf } from '../../../../lib/repoFiles'
import { usePageKeys } from '../../../../lib/usePageKeys'
import { notify } from '../../../../lib/notify'
import { keys } from '../../../../lib/keyLabel'
import { PathBar } from './PathBar'
import type { Mode, Open } from './types'
import { buildTree, loadState, stateKey } from './utils'
import { FilesPane } from './FilesPane'
import { ModeTab } from './ModeTab'
import { SearchPane } from './SearchPane'
import { Viewer } from './Viewer'
import { writeStored } from '../../../../lib/storage'

export function Files({ repo }: { repo: RepoSummary }) {
  const saved = useMemo(() => loadState(repo.id), [repo.id])
  const [files, setFiles] = useState<string[] | null>(null)
  const [cut, setCut] = useState(false)
  const [mode, setMode] = useState<Mode>(saved.mode)
  const [open, setOpen] = useState<Open | null>(saved.open)
  const [q, setQ] = useState(saved.q)
  const tree = useMemo(() => (files ? buildTree(files) : null), [files])
  const nameInput = useRef<HTMLInputElement>(null)
  const grepInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let stale = false
    filesOf(repo.id, true).then(
      (r) => {
        if (stale) return
        setFiles(r.files)
        setCut(r.cut)
      },
      (e: Error) => !stale && (notify(e.message, 'error'), setFiles([])),
    )
    return () => {
      stale = true
    }
  }, [repo.id])

  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ repoId: string; path: string; line?: number }>).detail
      if (d.repoId !== repo.id) return
      setMode('files')
      setQ('')
      setOpen({ path: d.path, line: d.line })
    }
    window.addEventListener(OPEN_FILE_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_FILE_EVENT, onOpen)
  }, [repo.id])

  useEffect(() => {
    writeStored(stateKey(repo.id), { mode, open, q }, 'session')
  }, [repo.id, mode, open, q])

  usePageKeys({
    t: () => {
      setMode('files')
      setTimeout(() => nameInput.current?.select())
    },
    F: () => {
      setMode('search')
      setTimeout(() => grepInput.current?.select())
    },
  })

  return (
    <div className="flex h-[max(28rem,calc(100vh-15rem-var(--dock-h,0px)))] overflow-hidden rounded-lg border border-line">
      <aside className="flex w-80 shrink-0 flex-col border-r border-line">
        <div className="flex items-center gap-1 border-b border-line p-1.5">
          <div role="tablist" aria-label="Files or search" className="flex gap-0.5 rounded-md bg-sunken p-0.5">
            <ModeTab
              on={mode === 'files'}
              onClick={() => setMode('files')}
              title="Files: the tree, and finding a file by name (t)"
            >
              <Folder size={13} /> Files
            </ModeTab>
            <ModeTab
              on={mode === 'search'}
              onClick={() => setMode('search')}
              title="Search the text of every file (⇧F)"
            >
              <Search size={13} /> Search
            </ModeTab>
          </div>
          {files && (
            <span
              className="ml-auto pr-1 text-[11px] text-ink3 tabular-nums"
              title={cut ? 'Only the first 50,000 are listed' : undefined}
            >
              {files.length.toLocaleString()} files{cut && '+'}
            </span>
          )}
        </div>
        {mode === 'files' ? (
          <FilesPane
            files={files}
            tree={tree}
            q={q}
            setQ={setQ}
            input={nameInput}
            open={open?.path ?? null}
            onOpen={(path) => setOpen({ path })}
          />
        ) : (
          <SearchPane repo={repo} input={grepInput} onOpen={setOpen} />
        )}
      </aside>
      <div className="min-w-0 flex-1">
        {open ? (
          <Viewer
            key={open.path}
            repo={repo}
            file={open}
            path={<PathBar tree={tree} repoName={repo.name} path={open.path} onOpen={(p) => setOpen({ path: p })} />}
          />
        ) : (
          <div className="grid h-full place-items-center p-6 text-center text-[13px] text-ink3">
            <div>
              <FileText size={28} className="mx-auto mb-2 opacity-60" />
              Pick a file on the left.
              <div className="mt-1 text-[12px]">
                <kbd className="font-mono">t</kbd> finds a file by name, <kbd className="font-mono">{keys('⇧F')}</kbd>{' '}
                searches the text of every file.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
