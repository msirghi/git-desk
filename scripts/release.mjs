// pnpm release [patch|minor|major]
// Bumps the version, checks that the package builds, commits, tags vX.Y.Z, pushes, and makes a
// GitHub release with what changed for users since the previous one (releaseNotes.mjs): text
// only, for "What's new" in the app. The pushed tag starts .github/workflows/npm.yml, which
// builds the package from that commit and stages it on npm; it goes live once you approve it
// (npm stage list, then npm stage approve <id>).
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseLog, releaseNotes } from './releaseNotes.mjs'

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
const log = parseLog(sh('git', ['log', '--format=%s%x1f%b%x1e', previous ? `${previous}..HEAD` : 'HEAD']))
const notes = releaseNotes(log)

pkg.version = version
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
execFileSync('node', ['scripts/bundle.mjs'], { stdio: 'inherit' })

sh('git', ['commit', '-am', `chore: release ${tag}`])
sh('git', ['tag', '-a', tag, '-m', tag])
execFileSync('git', ['push', 'origin', 'main', tag], { stdio: 'inherit' })
execFileSync('gh', ['release', 'create', tag, '--title', tag, '--notes', notes], {
  stdio: 'inherit',
})
console.log(`
Released ${tag}. npm: once the "Publish to npm" run is done, approve it:
  npm stage list @msirghi/reef
  npm stage approve <id>`)
