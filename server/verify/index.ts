// "Test this branch": Copilot goes through what the branch changed in a browser and reports.
// Reef gathers what to test (the changes since the base, the ticket from the branch name,
// what imports the changed files) into one task; the run itself is a Copilot run in test mode.
//
// plan.ts: what a test covers and the task for the agent; browser.ts: the test browser and how
// the agent drives it; run.ts: the test and fix rounds; report.ts: posting what a test found;
// testRuns.ts: finished tests kept on disk.
export { openTestBrowser } from './browser.ts'
export { branchTest } from './plan.ts'
export { postRun, pullTestFolder } from './report.ts'
export { runBranchTest } from './run.ts'
export { runFile, runsOf, testRun } from './testRuns.ts'
