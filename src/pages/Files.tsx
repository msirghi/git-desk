// Every file of the repository, as in an IDE: a tree, a quick filter by name (t), a search
// through the text of all files (⇧F), and the file itself, highlighted, on the right.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import type { GrepHit, RepoSummary } from '../../shared/types.ts'
import { api } from '../lib/api'
import { OPEN_FILE_EVENT, filesOf, findFiles } from '../lib/repoFiles'
import { cx } from '../lib/format'
import { highlightFile } from '../lib/highlight'
import { editor, editorName } from '../lib/editor'
import { usePageKeys } from '../lib/usePageKeys'
import { notify } from '../lib/notify'
import { isImage } from '../lib/raw'
import { keys } from '../lib/keyLabel'
import { PathBar, type Dir } from './files/PathBar'

type Mode = 'files' | 'search'
interface Open {
  path: string
  line?: number
}

const stateKey = (id: string) => `git-desk:files:${id}`
function loadState(id: string): { mode: Mode; open: Open | null; q: string } {
  try {
    // the file stays open; the finder, not the text search, is what you come back to
    const saved = JSON.parse(sessionStorage.getItem(stateKey(id)) ?? '{}') as { open?: Open | null }
    return { mode: 'files', open: saved.open ?? null, q: '' }
  } catch {
    return { mode: 'files', open: null, q: '' }
  }
}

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
    sessionStorage.setItem(stateKey(repo.id), JSON.stringify({ mode, open, q }))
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

function ModeTab({
  on,
  onClick,
  title,
  children,
}: {
  on: boolean
  onClick: () => void
  title: string
  children: ReactNode
}) {
  return (
    <button
      role="tab"
      aria-selected={on}
      onClick={onClick}
      title={title}
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded px-2 text-[12px] font-medium',
        on ? 'bg-surface text-ink ring-1 ring-line2' : 'text-ink3 hover:text-ink2',
      )}
    >
      {children}
    </button>
  )
}

function Field({
  input,
  value,
  onChange,
  placeholder,
  onEnter,
  children,
}: {
  input?: React.RefObject<HTMLInputElement | null>
  value: string
  onChange: (v: string) => void
  placeholder: string
  onEnter?: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex h-8 items-center gap-1.5 rounded-md border border-line2 bg-surface px-2 focus-within:border-acc">
      <Search size={13} className="shrink-0 text-ink3" />
      <input
        ref={input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter?.()
          if (e.key === 'Escape') onChange('')
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-ink3"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear" className="text-ink3 hover:text-ink">
          <X size={13} />
        </button>
      )}
      {children}
    </div>
  )
}

// ---------- the tree and the name filter ----------

function buildTree(paths: string[]): Dir {
  const root: Dir = { name: '', path: '', dirs: [], files: [] }
  const index = new Map<string, Dir>([['', root]])
  for (const p of paths) {
    const parts = p.split('/')
    let node = root
    for (let i = 0; i < parts.length - 1; i++) {
      const path = parts.slice(0, i + 1).join('/')
      let next = index.get(path)
      if (!next) {
        next = { name: parts[i], path, dirs: [], files: [] }
        index.set(path, next)
        node.dirs.push(next)
      }
      node = next
    }
    node.files.push(p)
  }
  const sort = (d: Dir) => {
    d.dirs.sort((a, b) => a.name.localeCompare(b.name))
    d.dirs.forEach(sort)
  }
  sort(root)
  return root
}

function withParents(s: Set<string>, path: string | null): Set<string> {
  if (!path) return s
  const next = new Set(s)
  const parts = path.split('/')
  for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join('/'))
  return next
}

function FilesPane({
  files,
  tree,
  q,
  setQ,
  input,
  open,
  onOpen,
}: {
  files: string[] | null
  tree: Dir | null
  q: string
  setQ: (v: string) => void
  input: React.RefObject<HTMLInputElement | null>
  open: string | null
  onOpen: (path: string) => void
}) {
  // the folders down to the open file start open, and open as the file changes (from the
  // path bar, a search hit, ⌘P)
  const [expanded, setExpanded] = useState<Set<string>>(() => withParents(new Set(), open))
  const [shown, setShown] = useState(open)
  if (shown !== open) {
    setShown(open)
    setExpanded((s) => withParents(s, open))
  }
  const pick = (path: string) => {
    setExpanded((s) => withParents(s, path))
    onOpen(path)
  }
  const query = q.trim().toLowerCase().replace(/\s+/g, '')
  const matches = useMemo(() => {
    if (!files || !query) return null
    return findFiles(files, query).map((path) => ({ path }))
  }, [files, query])
  const toggle = (path: string) =>
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  return (
    <>
      <div className="p-1.5">
        <Field
          input={input}
          value={q}
          onChange={setQ}
          placeholder="Find a file by name"
          onEnter={() => matches?.[0] && pick(matches[0].path)}
        />
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2 text-[13px]">
        {!files && (
          <p className="flex items-center gap-2 p-2 text-ink3">
            <Loader2 size={13} className="animate-spin" /> Listing files…
          </p>
        )}
        {matches &&
          (matches.length ? (
            matches.map(({ path }) => {
              const slash = path.lastIndexOf('/')
              return (
                <button
                  key={path}
                  onClick={() => pick(path)}
                  title={path}
                  className={cx(
                    'flex w-full min-w-0 items-baseline gap-2 rounded px-2 py-1 text-left hover:bg-sunken',
                    open === path && 'bg-sunken',
                  )}
                >
                  <span className="shrink-0">{path.slice(slash + 1)}</span>
                  <span className="truncate text-[11px] text-ink3">{path.slice(0, Math.max(slash, 0))}</span>
                </button>
              )
            })
          ) : (
            <p className="p-2 text-ink3">No file is called that.</p>
          ))}
        {!matches && tree && (
          <DirRows dir={tree} depth={0} expanded={expanded} toggle={toggle} open={open} onOpen={pick} />
        )}
      </div>
    </>
  )
}

function DirRows({
  dir,
  depth,
  expanded,
  toggle,
  open,
  onOpen,
}: {
  dir: Dir
  depth: number
  expanded: Set<string>
  toggle: (path: string) => void
  open: string | null
  onOpen: (path: string) => void
}) {
  const pad = { paddingLeft: 6 + depth * 14 }
  return (
    <>
      {dir.dirs.map((d) => {
        const on = expanded.has(d.path)
        return (
          <div key={d.path}>
            <button
              onClick={() => toggle(d.path)}
              aria-expanded={on}
              style={pad}
              className="flex w-full items-center gap-1 rounded py-[3px] pr-2 text-left text-ink2 hover:bg-sunken hover:text-ink"
            >
              {on ? (
                <ChevronDown size={13} className="shrink-0 text-ink3" />
              ) : (
                <ChevronRight size={13} className="shrink-0 text-ink3" />
              )}
              {on ? (
                <FolderOpen size={14} className="shrink-0 text-ink3" />
              ) : (
                <Folder size={14} className="shrink-0 text-ink3" />
              )}
              <span className="truncate">{d.name}</span>
            </button>
            {on && (
              <DirRows dir={d} depth={depth + 1} expanded={expanded} toggle={toggle} open={open} onOpen={onOpen} />
            )}
          </div>
        )
      })}
      {dir.files.map((f) => (
        <button
          key={f}
          onClick={() => onOpen(f)}
          title={f}
          style={{ paddingLeft: 6 + depth * 14 + 17 }}
          className={cx(
            'flex w-full items-center gap-1.5 rounded py-[3px] pr-2 text-left hover:bg-sunken',
            open === f ? 'bg-sunken text-ink' : 'text-ink2',
          )}
        >
          <FileText size={13} className="shrink-0 text-ink3" />
          <span className="truncate">{f.slice(f.lastIndexOf('/') + 1)}</span>
        </button>
      ))}
    </>
  )
}

// ---------- search in the text of every file ----------

function SearchPane({
  repo,
  input,
  onOpen,
}: {
  repo: RepoSummary
  input: React.RefObject<HTMLInputElement | null>
  onOpen: (o: Open) => void
}) {
  const [q, setQ] = useState('')
  const [path, setPath] = useState('')
  const [caseSensitive, setCase] = useState(false)
  const [word, setWord] = useState(false)
  const [regex, setRegex] = useState(false)
  const [found, setFound] = useState<{ key: string; hits: GrepHit[]; cut: boolean } | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const active = q.trim().length >= 2
  const key = JSON.stringify([q, path, caseSensitive, word, regex])
  const res = active ? found : null
  const busy = active && found?.key !== key

  useEffect(() => {
    if (!active) return
    let stale = false
    const t = setTimeout(() => {
      api.grep(repo.id, { q, path, caseSensitive, word, regex }).then(
        (r) => !stale && setFound({ key, ...r }),
        () => !stale && setFound({ key, hits: [], cut: false }),
      )
    }, 250)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [repo.id, active, key, q, path, caseSensitive, word, regex])

  const groups = useMemo(() => {
    const m = new Map<string, GrepHit[]>()
    for (const h of res?.hits ?? []) m.set(h.path, [...(m.get(h.path) ?? []), h])
    return [...m]
  }, [res])
  const toggleBtn = (on: boolean, set: (v: boolean) => void, label: string, title: string) => (
    <button
      onClick={() => set(!on)}
      aria-pressed={on}
      title={title}
      className={cx(
        'grid h-5 min-w-5 place-items-center rounded px-0.5 font-mono text-[11px]',
        on ? 'bg-acc text-white' : 'text-ink3 hover:bg-sunken hover:text-ink',
      )}
    >
      {label}
    </button>
  )

  return (
    <>
      <div className="flex flex-col gap-1.5 p-1.5">
        <Field input={input} value={q} onChange={setQ} placeholder="Search the text of every file">
          {toggleBtn(caseSensitive, setCase, 'Aa', 'Match case')}
          {toggleBtn(word, setWord, 'W', 'Whole words')}
          {toggleBtn(regex, setRegex, '.*', 'Regular expression')}
        </Field>
        <input
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="In paths containing… (src/, .tsx)"
          aria-label="Only in paths containing"
          spellCheck={false}
          className="h-7 rounded-md border border-line2 bg-surface px-2 text-[12px] outline-none placeholder:text-ink3 focus:border-acc"
        />
        {res && (
          <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-ink3">
            {busy && <Loader2 size={11} className="animate-spin" />}
            {res.hits.length
              ? `${res.hits.length}${res.cut ? '+' : ''} ${res.hits.length === 1 ? 'match' : 'matches'} in ${groups.length} ${groups.length === 1 ? 'file' : 'files'}`
              : 'Nothing found'}
          </p>
        )}
        {!res && busy && (
          <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-ink3">
            <Loader2 size={11} className="animate-spin" /> Searching…
          </p>
        )}
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {groups.map(([file, hits]) => (
          <div key={file} className="mb-1">
            <div className="flex min-w-0 items-baseline gap-2 px-2 py-1 text-[12px]" title={file}>
              <span className="shrink-0 font-medium">{file.slice(file.lastIndexOf('/') + 1)}</span>
              <span className="truncate text-[11px] text-ink3">
                {file.slice(0, Math.max(file.lastIndexOf('/'), 0))}
              </span>
              <span className="ml-auto text-[11px] text-ink3">{hits.length}</span>
            </div>
            {hits.map((h) => {
              const id = `${h.path}:${h.line}:${h.column}`
              return (
                <button
                  key={id}
                  onClick={() => {
                    setPicked(id)
                    onOpen({ path: h.path, line: h.line })
                  }}
                  className={cx(
                    'flex w-full min-w-0 items-baseline gap-2 rounded py-0.5 pr-2 pl-4 text-left font-mono text-[11.5px] hover:bg-sunken',
                    picked === id && 'bg-sunken',
                  )}
                >
                  <span className="w-8 shrink-0 text-right text-ink3 tabular-nums">{h.line}</span>
                  <span className="truncate text-ink2">
                    <Mark text={h.text} q={q} regex={regex} caseSensitive={caseSensitive} />
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}

/** The line with what was searched for marked. */
function Mark({ text, q, regex, caseSensitive }: { text: string; q: string; regex: boolean; caseSensitive: boolean }) {
  const t = text.trimStart()
  let re: RegExp
  try {
    re = new RegExp(regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'g' : 'gi')
  } catch {
    return <>{t}</>
  }
  const parts: ReactNode[] = []
  let last = 0
  for (const m of t.matchAll(re)) {
    if (!m[0]) break
    parts.push(
      t.slice(last, m.index),
      <mark key={m.index} className="rounded-sm bg-warn-soft text-ink">
        {m[0]}
      </mark>,
    )
    last = m.index! + m[0].length
  }
  parts.push(t.slice(last))
  return <>{parts}</>
}

// ---------- the file ----------

function Viewer({ repo, file, path }: { repo: RepoSummary; file: Open; path: ReactNode }) {
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const image = isImage(file.path)

  useEffect(() => {
    if (image) return
    let stale = false
    api.fileText({ kind: 'local', repoId: repo.id }, file.path).then(
      (t) => !stale && setText(t),
      (e: Error) => !stale && setError(e.message),
    )
    return () => {
      stale = true
    }
  }, [repo.id, file.path, image])

  const binary = text !== null && text.slice(0, 8000).includes('\0')
  const lines = useMemo(() => (text === null || binary ? [] : text.replace(/\n$/, '').split('\n')), [text, binary])
  const html = useMemo(
    () => (text === null || binary ? null : highlightFile(file.path, text.replace(/\n$/, ''))),
    [text, binary, file.path],
  )

  useEffect(() => {
    if (!file.line || !lines.length) return
    box.current?.querySelector(`[data-line="${file.line}"]`)?.scrollIntoView({ block: 'center' })
  }, [file.line, lines.length])

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        {path}
        {lines.length > 0 && (
          <span className="shrink-0 text-[11px] text-ink3">{lines.length.toLocaleString()} lines</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            onClick={() => void navigator.clipboard.writeText(file.path).then(() => notify('Copied the path'))}
            title="Copy the path"
            aria-label="Copy the path"
            className="grid h-7 w-7 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
          >
            <Copy size={14} />
          </button>
          <button
            onClick={() =>
              void api
                .open(repo.id, file.path, file.line ?? 1, editor())
                .catch((e: Error) => notify(e.message, 'error'))
            }
            title={`Open in ${editorName()}`}
            aria-label={`Open in ${editorName()}`}
            className="grid h-7 w-7 place-items-center rounded-md text-ink3 hover:bg-sunken hover:text-ink"
          >
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
      <div ref={box} className="thin-scroll min-h-0 flex-1 overflow-auto">
        {image ? (
          <div className="grid min-h-full place-items-center p-6">
            <img
              src={`/api/repos/${repo.id}/raw?${new URLSearchParams({ path: file.path })}`}
              alt={file.path}
              className="max-h-full max-w-full"
            />
          </div>
        ) : error ? (
          <p className="p-4 text-[13px] text-del">{error}</p>
        ) : text === null ? (
          <p className="flex items-center gap-2 p-4 text-[13px] text-ink3">
            <Loader2 size={13} className="animate-spin" /> Reading…
          </p>
        ) : binary ? (
          <p className="p-4 text-[13px] text-ink3">A binary file: nothing to show as text.</p>
        ) : (
          <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.55]">
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} data-line={i + 1} className={cx(file.line === i + 1 && 'bg-warn-soft')}>
                  <td className="w-px pr-3 pl-3 text-right align-top text-ink3 select-none tabular-nums">{i + 1}</td>
                  {html ? (
                    <td className="pr-4 whitespace-pre" dangerouslySetInnerHTML={{ __html: html[i] ?? '' }} />
                  ) : (
                    <td className="pr-4 whitespace-pre">{l}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
