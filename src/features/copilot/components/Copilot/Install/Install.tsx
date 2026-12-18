export function Install() {
  return (
    <div className="rounded-lg border border-line p-4 text-[13px]">
      <p className="font-medium">Copilot CLI is not installed</p>
      <p className="mt-1 text-ink2">Install it, sign in once in a terminal, then come back:</p>
      <pre className="mt-2 rounded-md bg-sunken p-2 font-mono text-[12px]">
        npm install -g @github/copilot{'\n'}copilot
      </pre>
      <p className="mt-2 text-[12px] text-ink3">
        Or <span className="font-mono">brew install copilot-cli</span>. It needs a Copilot subscription. Reef looks for
        the <span className="font-mono">copilot</span> command on the PATH it was started with.
      </p>
    </div>
  )
}
