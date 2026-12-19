// A repository's own programs. Its .git/config may name programs git runs: a filter's clean
// command runs on a plain `git status`, an ssh command on a fetch. A repository that came in an
// archive or a download brings its .git/config with it, and Reef reads every repository in your
// folders as soon as it lists them. So such programs run only once you act on the repository in
// Reef (any change you ask for: trustRepository); until then:
//   - its filters are switched off for every git call (guardEnv),
//   - git does not look inside its submodules' working folders (their configs are theirs),
//   - background work (fetch, snapshots) leaves it alone while it names any program.
// Trust is for the settings as they were when you acted: a program added later is not trusted.
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { noCwdLookup, programPath } from '../platform/index.ts'
import { HOME_DIR, readJson, writeJson } from '../storage/index.ts'

/** Settings in a repository's own config that name a program, or let git reach one. */
const PROGRAM =
  /^(filter\..+\.(clean|smudge|process)|core\.(fsmonitor|sshcommand|askpass|gitproxy|hookspath|pager|editor)|sequence\.editor|credential\.(.+\.)?helper|diff\..+\.(textconv|command)|merge\..+\.driver|gpg\.(.+\.)?program|remote\..+\.(uploadpack|receivepack|vcs)|protocol\.(.+\.)?allow|url\..+\.(insteadof|pushinsteadof))$/i

/** From `git config --show-scope --list -z`: the repository's own (local, worktree) settings that name a program. */
export function programSettings(out: string): [string, string][] {
  const fields = out.split('\0')
  const found: [string, string][] = []
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const scope = fields[i]
    const nl = fields[i + 1].indexOf('\n')
    const key = nl < 0 ? fields[i + 1] : fields[i + 1].slice(0, nl)
    const value = nl < 0 ? '' : fields[i + 1].slice(nl + 1)
    if ((scope === 'local' || scope === 'worktree') && PROGRAM.test(key)) found.push([key.toLowerCase(), value])
  }
  return found.sort(([a, x], [b, y]) => a.localeCompare(b) || x.localeCompare(y))
}

/** The settings that switch a repository's own filters off: an empty command is no filter. */
export function filtersOff(settings: [string, string][]): [string, string][] {
  const drivers = new Set(settings.flatMap(([k]) => /^filter\.(.+)\.(clean|smudge|process)$/.exec(k)?.[1] ?? []))
  return [...drivers].flatMap((d) => [
    [`filter.${d}.clean`, ''],
    [`filter.${d}.smudge`, ''],
    [`filter.${d}.process`, ''],
    [`filter.${d}.required`, 'false'],
  ])
}

const fingerprintOf = (settings: [string, string][]) =>
  createHash('sha256').update(JSON.stringify(settings)).digest('hex')

const read = new Map<string, { stamp: string; settings: [string, string][] }>()

/** When .git/config last changed; null when it can't be told (a linked worktree): read it each time. */
function configStamp(path: string): string | null {
  try {
    const s = statSync(join(path, '.git', 'config'))
    return `${s.mtimeMs}:${s.size}:${s.ino}`
  } catch {
    return null
  }
}

/** The repository's own program settings (reading config runs nothing), from memory while .git/config is unchanged. */
export function repoPrograms(path: string): [string, string][] {
  const stamp = configStamp(path)
  const hit = read.get(path)
  if (stamp && hit?.stamp === stamp) return hit.settings
  let settings: [string, string][] = []
  try {
    const out = execFileSync(programPath('git'), ['config', '--show-scope', '--includes', '--list', '-z'], {
      cwd: path,
      env: { ...noCwdLookup(process.env), GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C' },
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    settings = programSettings(out)
  } catch {
    /* not a repository (yet), or no config: nothing of its own */
  }
  if (stamp) read.set(path, { stamp, settings })
  return settings
}

const TRUST_FILE = join(HOME_DIR, 'trusted.json')
let trusted: Record<string, string> | null = null
const trustedMap = () => (trusted ??= readJson<Record<string, string>>(TRUST_FILE, {}))

/** True once you acted on the repository in Reef, and its program settings are still those. */
export const isTrusted = (path: string) => trustedMap()[path] === fingerprintOf(repoPrograms(path))

/** You act on the repository: its programs (as they are now) may run from now on. */
export function trustRepository(path: string) {
  read.delete(path)
  const fp = fingerprintOf(repoPrograms(path))
  if (trustedMap()[path] === fp) return
  trusted = { ...trustedMap(), [path]: fp }
  writeJson(TRUST_FILE, trusted)
}

/** For background work: a repository that names programs, and that you have not acted on, is left alone. */
export const backgroundAllowed = (path: string) => !repoPrograms(path).length || isTrusted(path)

/** Settings for every git call in `cwd`: none once trusted; else its filters off and submodules unread. */
export function guardEnv(cwd: string): [string, string][] {
  if (isTrusted(cwd)) return []
  return [['diff.ignoreSubmodules', 'dirty'], ...filtersOff(repoPrograms(cwd))]
}
