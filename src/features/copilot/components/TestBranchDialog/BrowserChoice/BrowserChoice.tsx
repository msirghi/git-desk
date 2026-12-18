import { ExternalLink, Loader2, LogIn, TriangleAlert } from 'lucide-react'

import type { TestBrowser } from '../../../../../../shared/types/index.ts'

import { Segmented } from '../Segmented'

import { useTestBrowser } from './useTestBrowser'

const EXTENSION = 'https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm'

/** Which browser Copilot drives: Reef's test browser (log in once), or your own Chrome. */
interface BrowserChoiceProps {
  repoId: string
  url: string
  browser: TestBrowser
  onChange: (b: TestBrowser) => void
}

export function BrowserChoice({ repoId, url, browser, onChange }: BrowserChoiceProps) {
  const { opening, open } = useTestBrowser(repoId, url)
  return (
    <div className="mt-3">
      <span className="block text-[12px] text-ink3">The browser Copilot uses</span>
      <div className="mt-1">
        <Segmented
          label="The browser Copilot uses"
          value={browser}
          onChange={onChange}
          options={[
            { id: 'profile', label: 'Test browser' },
            { id: 'terminal', label: 'Test browser, no MCP' },
            { id: 'chrome', label: 'My Chrome' },
          ]}
        />
      </div>
      {browser !== 'chrome' ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink3">
          <span>
            {browser === 'terminal'
              ? 'The same test browser, driven by Playwright’s command line in the terminal instead of an MCP server: for where MCP servers are not allowed.'
              : 'A Chrome window of its own that keeps its login between tests.'}{' '}
            Close it before you start.
          </span>
          <button
            type="button"
            disabled={opening || !url.trim()}
            onClick={open}
            className="inline-flex items-center gap-1 text-acc hover:underline disabled:opacity-50"
          >
            {opening ? <Loader2 size={11} className="animate-spin" /> : <LogIn size={11} />} Open it to log in
          </button>
        </div>
      ) : (
        <div className="mt-1.5 space-y-1 text-[11px] text-ink3">
          <p className="flex gap-1.5 text-warn">
            <TriangleAlert size={12} className="mt-px shrink-0" />
            Copilot works in your own Chrome with every account you are signed in to, and clicks without asking. Use
            test accounts and a dev environment.
          </p>
          <p>
            Needs the{' '}
            <a
              href={EXTENSION}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-acc hover:underline"
            >
              Playwright Extension <ExternalLink size={10} />
            </a>{' '}
            in Chrome. On the first step Chrome asks which tabs to share: choose the tab with the app, or none for a new
            one.
          </p>
        </div>
      )}
    </div>
  )
}
