// Build the release archive: release/git-desk.tgz
//   git-desk/git-desk.mjs  the whole server in one file (Node built-ins only)
//   git-desk/ui/           the built UI
//   git-desk/VERSION
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const out = 'release/git-desk'

execFileSync('pnpm', ['build'], { stdio: 'inherit' })
rmSync('release', { recursive: true, force: true })
mkdirSync(out, { recursive: true })

await build({
  entryPoints: ['server/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: `${out}/git-desk.mjs`,
  define: { __GIT_DESK_VERSION__: JSON.stringify(version) },
  logLevel: 'warning',
})
cpSync('dist', `${out}/ui`, { recursive: true })
writeFileSync(`${out}/VERSION`, version + '\n')
execFileSync('tar', ['-czf', 'release/git-desk.tgz', '-C', 'release', 'git-desk'])
console.log(`Built release/git-desk.tgz (${version})`)
