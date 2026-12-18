// pnpm release [patch|minor|major]
// Bumps the version, builds the archive, commits, tags vX.Y.Z, pushes, and publishes a
// GitHub release with git-desk.tgz and git-desk.tgz.sha256 (install.sh and git-desk update
// check it). Notes list the commits since the previous release.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim()
const bump = process.argv[2] ?? 'patch'
if (!['patch', 'minor', 'major'].includes(bump)) throw new Error('Usage: pnpm release [patch|minor|major]')

if (sh('git', ['branch', '--show-current']) !== 'main') throw new Error('Release from main')
if (sh('git', ['status', '--porcelain'])) throw new Error('Commit or stash your changes first')
sh('git', ['fetch', '--tags', '--quiet'])

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const [ma, mi, pa] = pkg.version.split('.').map(Number)
const version = bump === 'major' ? `${ma + 1}.0.0` : bump === 'minor' ? `${ma}.${mi + 1}.0` : `${ma}.${mi}.${pa + 1}`
const tag = `v${version}`

let previous = ''
try {
  previous = sh('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'])
} catch {
  /* first release */
}
// Each change: its subject, and the commit's longer description under it (as Settings →
// App shows it), without the Co-Authored-By lines.
const log = sh('git', ['log', '--format=%s%x1f%b%x1e', previous ? `${previous}..HEAD` : 'HEAD'])
  .split('\x1e')
  .map((entry) => {
    const [subject = '', body = ''] = entry.trim().split('\x1f')
    const text = body
      .split('\n')
      .filter((l) => !/^\s*Co-Authored-By:/i.test(l))
      .join('\n')
      .trim()
    return { subject: subject.trim(), text }
  })
  .filter((c) => c.subject && !c.subject.startsWith('chore: release'))
const item = ({ subject, text }) => (text ? `- **${subject}**\n\n${text.replace(/^(?=.)/gm, '  ')}\n` : `- ${subject}`)
const notes = [
  log.length ? log.map(item).join('\n') : '- Maintenance',
  '',
  'Update: `reef update`, or the Update button in the app.',
  'First install: `curl -fsSL https://raw.githubusercontent.com/msirghi/reef/main/install.sh | sh`',
].join('\n')

pkg.version = version
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
execFileSync('node', ['scripts/bundle.mjs'], { stdio: 'inherit' })

sh('git', ['commit', '-am', `chore: release ${tag}`])
sh('git', ['tag', '-a', tag, '-m', tag])
execFileSync('git', ['push', 'origin', 'main', tag], { stdio: 'inherit' })
execFileSync(
  'gh',
  ['release', 'create', tag, 'release/git-desk.tgz', 'release/git-desk.tgz.sha256', '--title', tag, '--notes', notes],
  {
    stdio: 'inherit',
  },
)
console.log(`\nReleased ${tag}`)
