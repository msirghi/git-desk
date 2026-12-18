import { FlaskConical, Loader2, Play } from 'lucide-react'

import { keys } from '../../../../lib/keyLabel'
import { Button } from '../../../../ui'
import { Dialog } from '../../../../ui/Dialog'

import { BrowserChoice } from './BrowserChoice'
import { Envs } from './Envs'
import { Label } from './Label'
import { Segmented } from './Segmented'
import { Summary } from './Summary'
import type { TestBranchDialogProps } from './types'
import { useBranchTestDialog } from './useBranchTestDialog'

export function TestBranchDialog(props: TestBranchDialogProps) {
  const { repo, model, onClose } = props
  const {
    plan,
    prompt,
    setPrompt,
    url,
    browser,
    setBrowser,
    screens,
    setScreens,
    notes,
    setNotes,
    start,
    setStart,
    rounds,
    setRounds,
    envs,
    setEnvs,
    busy,
    changeScope,
    changeUrl,
    go,
    error,
    reload,
  } = useBranchTestDialog(props)
  return (
    <Dialog
      label="Test this branch"
      onClose={onClose}
      className="flex max-h-[92vh] w-[min(50rem,94vw)] flex-col rounded-2xl border border-line bg-surface p-5 shadow-2xl"
    >
      <h2 className="flex items-center gap-2 text-[16px] font-semibold">
        <FlaskConical size={16} className="text-acc" /> Test this branch
      </h2>
      {error ? (
        <div role="alert" className="mt-4 text-[13px] text-del">
          {error}{' '}
          <button className="underline" onClick={reload}>
            Retry
          </button>
        </div>
      ) : !plan ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-ink2">
          <Loader2 size={15} className="animate-spin" /> Reading the branch and its ticket…
        </div>
      ) : (
        <div className="thin-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <div className="mt-3">
            <Segmented
              label="What to test"
              value={plan.scope}
              onChange={changeScope}
              options={[
                { id: 'branch', label: 'The whole branch' },
                { id: 'uncommitted', label: 'Uncommitted changes only' },
              ]}
            />
          </div>
          <Summary plan={plan} />
          <Label htmlFor="test-url">Where the app runs</Label>
          <Envs repoId={repo.id} url={url} envs={envs} onEnvs={setEnvs} onPick={changeUrl} />
          <input
            id="test-url"
            value={url}
            onChange={(e) => changeUrl(e.target.value)}
            placeholder="http://localhost:3000"
            className="mt-1 h-8 w-full rounded-md border border-line2 bg-surface px-2 font-mono text-[12px]"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-ink2">
            <label htmlFor="test-start">If nothing answers there, start it with</label>
            <select
              id="test-start"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="h-7 rounded-md border border-line2 bg-surface px-1.5 font-mono text-[12px]"
            >
              <option value="">nothing (I start it)</option>
              {plan.scripts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {start && <span className="text-ink3">stopped again when the test ends</span>}
          </div>

          <BrowserChoice repoId={repo.id} url={url} browser={browser} onChange={setBrowser} />

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            <div>
              <span className="block text-[12px] text-ink3">Screen sizes</span>
              <div className="mt-1">
                <Segmented
                  label="Screen sizes"
                  value={screens}
                  onChange={setScreens}
                  options={[
                    { id: 'desktop', label: 'Desktop' },
                    { id: 'mobile', label: 'Phone' },
                    { id: 'both', label: 'Both' },
                  ]}
                />
              </div>
            </div>
            <div>
              <label htmlFor="test-rounds" className="block text-[12px] text-ink3">
                When it fails
              </label>
              <select
                id="test-rounds"
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="mt-1 h-8 rounded-md border border-line2 bg-surface px-1.5 text-[12px]"
              >
                <option value={0}>Report and stop</option>
                {[1, 2, 3, 5].map((n) => (
                  <option key={n} value={n}>
                    {`Fix and test again, up to ${n} ${n === 1 ? 'time' : 'times'}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {rounds > 0 && (
            <p className="mt-1 text-[11px] text-ink3">
              Each fix is a Copilot run that changes files (not push or rm): one step each in Snapshots, to undo.
            </p>
          )}

          <Label htmlFor="test-notes">My instructions for every test here (kept in Reef, not in git)</Label>
          <textarea
            id="test-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="e.g. Log in as test@example.com first. Always check /orders."
            className="mt-1 w-full resize-y rounded-md border border-line2 bg-surface p-2 text-[12px]"
          />

          <Label htmlFor="test-task">The task for Copilot: change it if you like</Label>
          <textarea
            id="test-task"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void go()
              }
            }}
            className="thin-scroll mt-1 h-[14rem] w-full resize-y rounded-lg border border-line2 bg-sunken p-3 font-mono text-[12px] leading-relaxed outline-none focus:border-acc"
          />
          <p className="mt-2 text-[11px] text-ink3">
            Copilot may run commands and use the browser (Playwright, fetched with npx the first time). How to drive the
            browser is added at the end, with the screen sizes and your instructions. Writing files, rm, and git
            commands that change the branch are refused. {model ? ` Model: ${model}.` : ''}
          </p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button kind="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={!plan || busy || !prompt.trim() || !url.trim()} onClick={() => void go()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          {busy && start ? 'Starting the app…' : 'Start testing'}
          <kbd className="ml-1 text-[11px] opacity-70">{keys('⌘↵')}</kbd>
        </Button>
      </div>
    </Dialog>
  )
}
