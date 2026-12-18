// What Reef keeps for itself in ~/.git-desk (atomic writes, private files), its settings,
// and secrets kept in the system's keychain.
export { secretPlace, secretStore } from './secrets.ts'
export type { SecretPlace } from './secrets.ts'
export { HOME_DIR, ensureHome, readJson, writeFileAtomic, writeJson } from './storage.ts'
export {
  RootError,
  addRoot,
  isReviewed,
  pruneReviewed,
  readConfig,
  readToken,
  rememberPicked,
  removeRoot,
  repoSettings,
  resetToken,
  setFetchEvery,
  setRepoSettings,
  setReviewed,
  setSnapshotEvery,
  wasReviewed,
} from './store.ts'
