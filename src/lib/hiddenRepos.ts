// Repositories you hid: they leave the start page and the sidebar until you show them
// again (Hidden on the start page). Kept in this browser.
import { asStrings, storedValue } from './storage'

const hiddenRepos = storedValue<string[]>('git-desk:hidden-repos', [], { parse: asStrings })

export function setRepoHidden(id: string, hide: boolean) {
  const hidden = hiddenRepos.get()
  if (hide === hidden.includes(id)) return
  hiddenRepos.set(hide ? [...hidden, id] : hidden.filter((x) => x !== id))
}

export const useHiddenRepos = (): string[] => hiddenRepos.use()
