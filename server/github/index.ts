// GitHub through its CLI (`gh`): pull requests, their reviews, checks and conversation,
// issues and deployments.
export { GhError, gh, pullRef } from './client.ts'
export type { PullRef } from './client.ts'
export { commitPull } from './commitPull.ts'
export { createPull } from './createPull.ts'
export { deployments, deploymentsOf } from './deployments.ts'
export {
  checkLog,
  commitFiles,
  compareFiles,
  editPull,
  mergePull,
  pullCommits,
  replyTo,
  repoLabels,
  resolveThread,
} from './pullActions.ts'
export {
  addComment,
  conversation,
  createIssue,
  editDescription,
  myIssues,
  rerunFailed,
  setPullState,
} from './pullMore.ts'
export {
  branchPull,
  checkoutPull,
  localCopyOf,
  markPullReviewed,
  pullDetail,
  pullFileBytes,
  pullFileText,
  pullLists,
  submitReview,
} from './pulls.ts'
export { applySuggestion } from './suggestion.ts'
