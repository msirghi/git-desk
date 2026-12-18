import { Bot } from 'lucide-react'

export function NoRuns() {
  return (
    <div className="grid h-[40vh] place-items-center rounded-lg border border-dashed border-line2 text-center">
      <div className="max-w-sm text-[13px] text-ink2">
        <Bot size={20} className="mx-auto mb-2 text-ink3" />
        Give Copilot a task. Its output shows here; when it finishes, review what it changed in Changes and undo the
        whole run in Snapshots if you don't want it.
      </div>
    </div>
  )
}
