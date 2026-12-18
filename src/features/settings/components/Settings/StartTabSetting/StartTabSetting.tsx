import { useState } from 'react'

import { START_TABS, setStartTab, startTabSetting, type StartTab } from '../../../../../lib/repoTabs'

import { Segmented } from '../Segmented'

const START_LABEL: Record<StartTab, string> = {
  files: 'Files',
  changes: 'Changes',
  auto: 'Changes, if any',
  commits: 'Commits',
}

export function StartTabSetting() {
  const [v, setV] = useState(startTabSetting)
  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-[15px] font-semibold">Opening a project</h2>
      <p className="mt-1 text-[13px] text-ink2">
        The tab a project opens on. “Changes, if any” opens Changes when there are uncommitted files, and Files when
        there are none. Right-click a project anywhere to open it on another tab.
      </p>
      <div className="mt-4">
        <Segmented
          options={START_TABS.map((_, i) => i)}
          value={START_TABS.indexOf(v)}
          label={(i) => START_LABEL[START_TABS[i]]}
          onChange={(i) => {
            setStartTab(START_TABS[i])
            setV(START_TABS[i])
          }}
        />
      </div>
    </section>
  )
}
