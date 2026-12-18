// GitHub Copilot as an agent the app starts, and task folders (worktrees) for work in parallel.
export { PLAYWRIGHT_CLI, TEST_PROFILE, copilotInfo, openCopilotTerminal, runCopilot } from './copilot.ts'
export {
  addTask,
  bisectMark,
  bisectReset,
  bisectRun,
  bisectStart,
  bisectState,
  compareFolders,
  createTag,
  deleteTag,
  pushTag,
  removeTask,
  tagsOf,
  takeFile,
} from './tasks.ts'
