import { Bot, ChevronDown, Plus, SquareTerminal } from 'lucide-react'
import { Button } from '../../../../../ui'
import { ask } from '../../../../../lib/commands'
import { useMenu } from '../../../../../lib/useMenu'

/** Terminal, with a menu beside it: a new shell, or Copilot in a new terminal. */
export function TerminalButton() {
  const { open, setOpen, box } = useMenu()
  const item = (label: string, hint: string, run: () => void, icon: React.ReactNode) => (
    <button
      role="menuitem"
      onClick={() => {
        setOpen(false)
        run()
      }}
      className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-sunken"
    >
      <span className="text-ink3">{icon}</span>
      <span className="flex-1">{label}</span>
      <span className="text-[11px] text-ink3">{hint}</span>
    </button>
  )
  return (
    <div ref={box} className="relative flex">
      <Button
        onClick={() => ask('terminal')}
        title="Show or hide the terminal, in this repository's folder (Ctrl+`)"
        className="rounded-r-none"
      >
        <SquareTerminal size={14} /> <span className="hidden sm:inline">Terminal</span>
      </Button>
      <Button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More terminals"
        title="New terminal, or Copilot in a terminal"
        className="-ml-px rounded-l-none px-1.5"
      >
        <ChevronDown size={13} />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 w-56 rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          {item('New terminal', '', () => ask('new-terminal'), <Plus size={14} />)}
          {item('Copilot', 'in a new terminal', () => ask('copilot-terminal'), <Bot size={14} />)}
        </div>
      )}
    </div>
  )
}
