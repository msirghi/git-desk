// Adding a folder to scan, three ways: pick it in Finder / Explorer, one click on a
// suggested code folder, or type a path. Every way shows that it is working.
import { useEffect, useState } from 'react'
import { FolderOpen, FolderPlus, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../ui'
import { useDeskContext } from '../app/DeskContext'

const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')

export function FolderPicker({ big = false }: { big?: boolean }) {
  const desk = useDeskContext()
  const [suggestions, setSuggestions] = useState<{ path: string; repos: number }[]>([])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState<'pick' | 'add' | null>(null)

  useEffect(() => {
    api
      .folderSuggestions()
      .then(setSuggestions)
      .catch(() => {})
  }, [desk.roots])

  const add = async (path: string) => {
    setBusy('add')
    await desk.addRoot(path)
    setBusy(null)
    setTyped('')
  }

  const pick = async () => {
    setBusy('pick')
    try {
      const { path } = await api.pickFolder()
      if (path) {
        await add(path)
        return
      }
    } catch (e) {
      desk.toast(e instanceof Error ? e.message : String(e), 'error')
    }
    setBusy(null)
  }

  return (
    <div className="space-y-5">
      <Button
        kind="primary"
        className={big ? 'h-10 px-4 text-[14px]' : ''}
        disabled={!!busy}
        onClick={() => void pick()}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <FolderOpen size={16} />}
        {busy === 'pick' ? 'Waiting for Finder…' : busy === 'add' ? 'Scanning…' : 'Choose a folder…'}
      </Button>

      {suggestions.length > 0 && (
        <div>
          <div className="text-[12px] text-ink3">Found on this computer</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.path}
                disabled={!!busy}
                onClick={() => void add(s.path)}
                className="flex items-center gap-2 rounded-lg border border-line2 bg-surface px-3 py-2 text-[13px] hover:border-acc disabled:opacity-50"
              >
                <FolderPlus size={14} className="text-acc" />
                <span className="font-mono text-[12px]">{tilde(s.path)}</span>
                <span className="text-ink3">
                  {s.repos} {s.repos === 1 ? 'repo' : 'repos'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (typed.trim()) void add(typed.trim())
        }}
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="or type a path, e.g. ~/work"
          className="h-9 min-w-0 flex-1 rounded-md border border-line2 bg-surface px-3 font-mono text-[13px] outline-none focus:border-acc focus:ring-2 focus:ring-acc/20"
        />
        <Button type="submit" disabled={!typed.trim() || !!busy}>
          Add
        </Button>
      </form>
    </div>
  )
}
