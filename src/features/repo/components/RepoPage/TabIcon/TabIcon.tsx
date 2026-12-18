import { ICON, type Tab } from '../tabs'

export function TabIcon({ tab }: { tab: Tab }) {
  const Icon = ICON[tab]
  return <Icon size={14} className="shrink-0 opacity-80" />
}

/** The repository's name; opens a short list to jump to another one. */
