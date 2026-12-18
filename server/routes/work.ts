// Running things for a repository: its scripts, tests, Copilot, branch tests, bisect, task worktrees.
import type { CopilotMode } from '../../shared/types.ts'
import { copilotInfo, openCopilotTerminal, runCopilot } from '../copilot.ts'
import { impactOf, runTests } from '../impact.ts'
import { summarize } from '../repos.ts'
import {
  HttpError,
  get,
  post,
  repoChange,
  repoGet,
  repoPost,
  sendImage,
  str,
  strs,
  text,
  type Route,
} from '../router.ts'
import { agentJobs, jobOutput, jobsOf, runScript, scriptsOf, stopJob } from '../scripts.ts'
import { addTask, bisectMark, bisectReset, bisectRun, bisectStart, bisectState, removeTask } from '../tasks.ts'
import { runFile, runsOf, testRun } from '../testRuns.ts'
import { branchTest, openTestBrowser, postRun, runBranchTest } from '../verify.ts'

export const workRoutes: Route[] = [
  // Scripts and their jobs
  repoGet('scripts', (repo) => scriptsOf(repo)),
  repoGet('jobs', (repo) => jobsOf(repo)),
  repoPost('run', (repo, c) => runScript(repo, str(c.body.script, 'script'))),
  get('/api/agents', () => agentJobs()),
  get('/api/jobs/:job', (c) => jobOutput(c.params.job, Number(c.q.get('from') ?? 0))),
  post('/api/jobs/:job/stop', (c) => {
    stopJob(c.params.job)
    return { ok: true }
  }),

  // Tests affected by the changes
  repoPost('impact', (repo, c) => impactOf(repo, strs(c.body.paths))),
  repoPost('run-tests', (repo, c) => runTests(repo, strs(c.body.tests))),

  // Copilot
  repoGet('copilot', (repo) => copilotInfo(repo)),
  repoPost('copilot-run', (repo, c) =>
    runCopilot(repo, str(c.body.prompt, 'prompt'), text(c.body.mode, 'safe') as CopilotMode, {
      resume: c.body.resume === true,
      model: text(c.body.model),
    }),
  ),
  repoChange('copilot-terminal', async (repo) => openCopilotTerminal(repo)),

  // Testing a branch in a browser
  repoGet('branch-test', (repo, c) => branchTest(repo, c.q.get('scope') ?? undefined)),
  repoPost('branch-test', (repo, c) => {
    const b = c.body
    return runBranchTest(repo, {
      prompt: str(b.prompt, 'prompt'),
      url: str(b.url, 'url'),
      browser: b.browser === 'chrome' || b.browser === 'terminal' ? b.browser : 'profile',
      scope: b.scope === 'uncommitted' ? 'uncommitted' : 'branch',
      screens: b.screens === 'mobile' || b.screens === 'both' ? b.screens : 'desktop',
      notes: text(b.notes).slice(0, 4000),
      start: text(b.start),
      rounds: Number(b.rounds) || 0,
      model: text(b.model),
    })
  }),
  repoChange('test-browser', (_repo, c) => openTestBrowser(str(c.body.url, 'url'))),
  repoGet('test-runs', (repo) => runsOf(repo.path)),
  get('/api/test-runs/:run', (c) => testRun(c.params.run)),
  get('/api/test-runs/:run/files/:file', (c) => sendImage(c.res, c.params.file, runFile(c.params.run, c.params.file))),
  post('/api/test-runs/:run/post', (c) => postRun(c.params.run, c.body.to === 'jira' ? 'jira' : 'pull')),

  // Bisect
  repoGet('bisect', (repo) => bisectState(repo)),
  repoPost('bisect', async (repo, c) => {
    const b = c.body
    const op = str(b.op, 'op')
    if (op === 'start') return bisectStart(repo, text(b.bad), str(b.good, 'good'))
    if (op === 'good' || op === 'bad' || op === 'skip') return bisectMark(repo, op)
    if (op === 'run') {
      const { runner, scripts } = scriptsOf(repo)
      const script = str(b.script, 'script')
      if (!runner || !scripts.some((x) => x.name === script)) throw new HttpError(400, `There is no script “${script}”`)
      return bisectRun(repo, runner, script)
    }
    if (op !== 'reset') throw new HttpError(400, 'Unknown bisect step')
    await bisectReset(repo)
    return summarize(repo)
  }),

  // Task worktrees
  repoPost('task-add', async (repo, c) => ({
    path: await addTask(repo, str(c.body.branch, 'branch').trim(), text(c.body.from)),
  })),
  repoChange('task-remove', (repo, c) => removeTask(repo, str(c.body.path, 'path'), c.body.force === true)),
]
