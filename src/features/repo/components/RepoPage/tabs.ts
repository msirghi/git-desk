// The repository page's tabs, under the names this page uses.
import { REPO_TABS, REPO_TAB_GROUPS, REPO_TAB_ICON, REPO_TAB_LABEL, type RepoTab } from '../../../../lib/repoTabs'

export type Tab = RepoTab
export const TABS = REPO_TABS
export const tabInHash = (): Tab | null => {
  const t = new URLSearchParams(location.hash.split('?')[1] ?? '').get('tab')
  return TABS.includes(t as Tab) ? (t as Tab) : null
}
export const GROUPS = REPO_TAB_GROUPS
export const ICON = REPO_TAB_ICON
export const LABEL = REPO_TAB_LABEL
