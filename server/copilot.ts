// GitHub Copilot CLI as an agent the app can start: a task runs as `copilot -p` in the
// repository (or a task folder), its output is a job like a script's, and a snapshot is
// taken before and after so the run shows as one step to look at or undo.
import { execFile, spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { CopilotInfo, CopilotMode, Job } from '../shared/types.ts'
import { GitError } from './git.ts'
import type { RepoRef } from './repos.ts'
import { startJob } from './scripts.ts'
import { takeSnapshot } from './snapshots.ts'

/** The Copilot CLI's command: GIT_DESK_COPILOT points to another one. */
const bin = () => process.env.GIT_DESK_COPILOT || 'copilot'

let version: { at: number; value: string | null } | null = null

function copilotVersion(): Promise<string | null> {
  if (version && Date.now() - version.at < 60_000) return Promise.resolve(version.value)
  return new Promise((resolve) => {
    execFile(bin(), ['--version'], { timeout: 10_000, shell: process.platform === 'win32' }, (err, out) => {
      const value = err ? null : String(out).trim().split('\n')[0] || 'installed'
      version = { at: Date.now(), value }
      resolve(value)
    })
  })
}

/** Instruction files Copilot CLI reads by itself. */
function rulesOf(repo: RepoRef): string[] {
  const found = ['AGENTS.md', '.github/copilot-instructions.md'].filter((f) => existsSync(join(repo.path, f)))
  const dir = join(repo.path, '.github', 'instructions')
  try {
    for (const f of readdirSync(dir, { recursive: true }) as string[])
      if (f.endsWith('.instructions.md')) found.push(`.github/instructions/${f}`)
  } catch {
    /* no path-specific instructions */
  }
  return found
}

export async function copilotInfo(repo: RepoRef): Promise<CopilotInfo> {
  return { version: await copilotVersion(), rules: rulesOf(repo) }
}

/** What the agent may do without asking: it cannot ask here, so anything else is refused. */
export function permissions(mode: CopilotMode): string[] {
  if (mode === 'edit') return ['--allow-tool=write']
  const all = ['--allow-all-tools']
  if (mode === 'all') return all
  return [...all, '--deny-tool=shell(git push)', '--deny-tool=shell(rm)']
}

export function runCopilot(
  repo: RepoRef,
  prompt: string,
  mode: CopilotMode,
  more: { resume?: boolean; model?: string } = {},
): Job {
  const task = prompt.trim()
  if (!task) throw new GitError('Write what Copilot should do')
  if (!['safe', 'edit', 'all'].includes(mode)) throw new GitError('Unknown permission mode')
  const model = more.model?.trim()
  if (model && !/^[\w.:-]+$/.test(model)) throw new GitError('That model name is not valid')
  const args = ['-p', task, ...permissions(mode)]
  if (more.resume) args.push('--continue')
  if (model) args.push(`--model=${model}`)
  const shown = `copilot ${more.resume ? '--continue ' : ''}-p "…" ${permissions(mode).join(' ')}${model ? ` --model=${model}` : ''}`
  // before: so the run is one step in the timeline, whatever was there already
  void takeSnapshot(repo).catch(() => null)
  return startJob(repo, 'copilot', bin(), args, {
    shown,
    prompt: task,
    kind: 'copilot',
    onDone: async () => {
      await takeSnapshot(repo)
    },
  })
}

const sh = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`

/** Opens a terminal window in the folder with Copilot running, for working with it by hand. */
export function openCopilotTerminal(repo: RepoRef): void {
  const dir = repo.path
  if (process.platform === 'darwin') {
    const cmd = `cd ${sh(dir)} && ${bin()}`
    const script = `tell application "Terminal"\nactivate\ndo script "${cmd.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"\nend tell`
    spawn('osascript', ['-e', script], { detached: true, stdio: 'ignore' }).unref()
  } else if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', 'Copilot', 'cmd', '/k', bin()], { cwd: dir, detached: true, stdio: 'ignore' }).unref()
  } else {
    spawn('x-terminal-emulator', ['-e', bin()], { cwd: dir, detached: true, stdio: 'ignore' }).unref()
  }
}
