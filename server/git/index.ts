// The base every domain stands on: the git CLI (no shell, no prompts) and its parsers, a
// repository's identity and paths, the lock around changes, and the rule that a GET reads only.
export {
  GitError,
  LOG_FORMAT,
  NO_HOOKS,
  fingerprint,
  git,
  gitBytes,
  gitMaybe,
  gitOptional,
  gitRun,
  literalPath,
  parseDiff,
  parseLog,
  parseStatus,
} from './git.ts'
export { writeLocalFile, writeNotesFile } from './notesFile.ts'
export { inBackground, readOnly } from './readOnly.ts'
export { checkPath, inTree, treeEntry } from './repoPaths.ts'
export { backgroundAllowed, trustRepository } from './trust.ts'
export {
  LEGACY_REF_PREFIXES,
  gitPath,
  headTree,
  mutateRepository,
  ownedByMe,
  recoveryRefs,
  treeHasFile,
  verifyRef,
} from './repository.ts'
export type { RepoRef } from './repository.ts'
