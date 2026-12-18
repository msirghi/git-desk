// Red flags in a set of changes: the things worth a second look when an agent changed a
// lot at once. Read from the diff only; a flag is a hint, not a verdict.
import type { FileChange } from '../../shared/types/index.ts'

export type FlagKind = 'tests' | 'suppress' | 'deps' | 'ci' | 'secret' | 'large' | 'focus'

export interface Flag {
  kind: FlagKind
  path: string
  line?: number
  text: string
}

const TEST_FILE = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py)$|(^|\/)test_[^/]+\.py$/
const TEST_CASE = /^\s*(it|test|describe)(\.\w+)?\s*\(|^\s*def test_|^\s*func Test/
const SUPPRESS =
  /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|#\s*noqa|#\s*type:\s*ignore|\/\/\s*nolint|@SuppressWarnings|oxlint-disable|biome-ignore|istanbul ignore|c8 ignore/
const FOCUS = /\b(it|test|describe)\.(only|skip)\s*\(|\b(xit|xdescribe|fit|fdescribe)\s*\(/
const DEPS =
  /(^|\/)(package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|Cargo\.(toml|lock)|go\.(mod|sum)|requirements[^/]*\.txt|poetry\.lock|pyproject\.toml|Gemfile(\.lock)?|composer\.(json|lock))$/
const CI = /(^|\/)(\.github\/workflows\/|\.gitlab-ci\.yml$|\.circleci\/|Jenkinsfile$|Dockerfile$|\.husky\/)/
const SECRET =
  /(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35}|(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"\s]{8,}['"])/i
const LARGE = 800

export const FLAG_LABEL: Record<FlagKind, string> = {
  tests: 'Tests removed',
  suppress: 'Checks silenced',
  focus: 'Tests skipped or focused',
  deps: 'Dependencies changed',
  ci: 'Build or CI changed',
  secret: 'Looks like a secret',
  large: 'Very large change',
}

export function flagsOf(files: FileChange[]): Flag[] {
  const out: Flag[] = []
  for (const f of files) {
    if (f.directory) continue
    if (f.status === 'deleted' && TEST_FILE.test(f.path))
      out.push({ kind: 'tests', path: f.path, text: 'Test file deleted' })
    if (DEPS.test(f.path))
      out.push({ kind: 'deps', path: f.path, text: `${f.status === 'added' ? 'Added' : 'Changed'}` })
    if (CI.test(f.path)) out.push({ kind: 'ci', path: f.path, text: `${f.status === 'added' ? 'Added' : 'Changed'}` })
    if (f.additions + f.deletions > LARGE && !/lock|\.snap$/.test(f.path))
      out.push({ kind: 'large', path: f.path, text: `+${f.additions} −${f.deletions}` })
    let removedCases = 0
    let firstRemoved: number | undefined
    for (const h of f.hunks)
      for (const l of h.lines) {
        if (l.type === 'del' && TEST_FILE.test(f.path) && TEST_CASE.test(l.text) && f.status !== 'deleted') {
          removedCases++
          firstRemoved ??= l.oldNo
        }
        if (l.type !== 'add') continue
        const at = l.newNo
        const m = SUPPRESS.exec(l.text)
        if (m) out.push({ kind: 'suppress', path: f.path, line: at, text: l.text.trim().slice(0, 120) })
        if (FOCUS.test(l.text)) out.push({ kind: 'focus', path: f.path, line: at, text: l.text.trim().slice(0, 120) })
        if (SECRET.test(l.text))
          out.push({ kind: 'secret', path: f.path, line: at, text: l.text.trim().slice(0, 60) + '…' })
      }
    if (removedCases)
      out.push({
        kind: 'tests',
        path: f.path,
        line: firstRemoved,
        text: `${removedCases} test ${removedCases === 1 ? 'case' : 'cases'} removed`,
      })
  }
  return out
}
