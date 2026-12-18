import { Folder, Loader2, X } from 'lucide-react'

import { Button } from '../../../../../ui'

import { FolderPicker } from '../../../../../components/FolderPicker'

import { useFolders } from './useFolders'

const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')

export function Folders() {
  const { folders, error, reload, removeRoot } = useFolders()

  return (
    <section>
      <h2 className="text-[15px] font-semibold">Repository folders</h2>
      <p className="mt-1 text-[13px] text-ink2">
        Reef shows every repository in these folders, up to two levels deep. They are saved, so you set them once.
      </p>

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {error && (
          <li role="alert" className="py-3 text-[13px] text-del">
            {error}{' '}
            <button className="underline" onClick={reload}>
              Retry
            </button>
          </li>
        )}
        {!folders && !error && (
          <li className="flex items-center gap-2 py-3 text-[13px] text-ink2">
            <Loader2 size={14} className="animate-spin" /> Reading…
          </li>
        )}
        {!error && folders?.length === 0 && <li className="py-3 text-[13px] text-ink2">No folders yet.</li>}
        {folders?.map((f) => (
          <li key={f.path} className="flex items-center gap-3 py-3">
            <Folder size={16} className="shrink-0 text-ink3" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-[13px]" title={f.path}>
                {tilde(f.path)}
              </div>
              <div className={f.repos ? 'text-[12px] text-ink3' : 'text-[12px] text-del'}>
                {f.repos ? `${f.repos} ${f.repos === 1 ? 'repository' : 'repositories'}` : 'No repositories found here'}
              </div>
            </div>
            <Button
              kind="ghost"
              className="h-8 px-2.5 text-[12px]"
              title="Stop showing this folder"
              onClick={() => void removeRoot(f.path)}
            >
              <X size={14} /> Remove
            </Button>
          </li>
        ))}
      </ul>

      <div className="mt-5">
        <FolderPicker />
      </div>
    </section>
  )
}
