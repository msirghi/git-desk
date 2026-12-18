// The repositories themselves: finding them, and everything Git does in one.
//
// scan.ts and folders.ts: the repositories under your folders; summary.ts: one at a glance;
// changes.ts and hunks.ts: what differs from HEAD; commit.ts, push.ts: committing and pushing;
// history.ts: commits, search and sync; branches.ts, rewrite.ts, conflicts.ts, mergePreview.ts:
// branches and changing history; stash.ts: stashes; codeSearch.ts: the code of every repository;
// fetcher.ts and watch.ts: fetching in the background and live changes.
export {
  checkName,
  currentBranch,
  deleteBranch,
  deleteMerged,
  listBranches,
  pullDefaults,
  switchBranch,
} from './branches.ts'
export { changesOf, compare, discardFile, markReviewed } from './changes.ts'
export { codeSearch } from './codeSearch.ts'
export { commitChanges, lastCommit, undoLastCommit } from './commit.ts'
export { conflictsOf, finishOp, markResolved, resolveConflict } from './conflicts.ts'
export { scheduleFetch } from './fetcher.ts'
export { listFolders, pickFolder, suggestFolders } from './folders.ts'
export { commitDetail, commitsOf, createBranch, searchAll, sync } from './history.ts'
export { discardHunk, saveFile } from './hunks.ts'
export { mergePreview } from './mergePreview.ts'
export { checkedPush } from './push.ts'
export { busy, cherryPick, createStash, rebase, revertCommit } from './rewrite.ts'
export { countRepos, findRepo, listRepos, parseRemote, remoteOf, repoId } from './scan.ts'
export { stashAction, stashDiff, stashes } from './stash.ts'
export { baseBranch, summarize, worktrees } from './summary.ts'
export { subscribe } from './watch.ts'
