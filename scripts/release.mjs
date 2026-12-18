// pnpm release [patch|minor|major]
// Bumps the version, builds the archive, signs it, commits, tags vX.Y.Z, pushes, and
// publishes a GitHub release with git-desk.tgz, git-desk.tgz.sha256 and git-desk.tgz.sig
// (install.sh and reef update check both). Notes list what changed for users since the
// previous release (releaseNotes.mjs). The signing key's passphrase is asked first
// ($REEF_SIGNING_PASSPHRASE skips the question).
import { execFileSync } from 'node:child_process'
import { sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { RELEASE_KEYS, keyId, signatureValid } from '../server/app/releaseKeys.ts'
import { openReleaseKey } from './releaseKey.mjs'
import { parseLog, releaseNotes } from './releaseNotes.mjs'

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim()
const bump = process.argv[2] ?? 'patch'
if (!['patch', 'minor', 'major'].includes(bump)) throw new Error('Usage: pnpm release [patch|minor|major]')

if (sh('git', ['branch', '--show-current']) !== 'main') throw new Error('Release from main')
if (sh('git', ['status', '--porcelain'])) throw new Error('Commit or stash your changes first')
sh('git', ['fetch', '--tags', '--quiet'])

// Before anything changes: a release that cannot be signed is not made at all.
const key = await openReleaseKey()
if (!RELEASE_KEYS.includes(keyId(key)))
  throw new Error('This key is not in server/app/releaseKeys.ts: installed Reefs would refuse what it signs')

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
const archive = readFileSync('release/git-desk.tgz')
const signature = sign(null, archive, key).toString('base64')
if (!signatureValid(archive, signature)) throw new Error('The new signature does not check out: nothing was released')
writeFileSync('release/git-desk.tgz.sig', signature + '\n')

sh('git', ['commit', '-am', `chore: release ${tag}`])
sh('git', ['tag', '-a', tag, '-m', tag])
execFileSync('git', ['push', 'origin', 'main', tag], { stdio: 'inherit' })
execFileSync(
  'gh',
  [
    'release',
    'create',
    tag,
    'release/git-desk.tgz',
    'release/git-desk.tgz.sha256',
    'release/git-desk.tgz.sig',
    '--title',
    tag,
    '--notes',
    notes,
  ],
  {
    stdio: 'inherit',
  },
)
console.log(`\nReleased ${tag}`)
