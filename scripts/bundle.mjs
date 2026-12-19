// Build the release archive: release/git-desk.tgz, and its SHA-256 in release/git-desk.tgz.sha256
//   git-desk/git-desk.mjs  the whole server in one file (Node built-ins only)
//   git-desk/ui/           the built UI
//   git-desk/VERSION
//   git-desk/package.json  the npm package @msirghi/reef: the same folder is published to npm
//   git-desk/README.md, git-desk/LICENSE
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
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
// No dependencies and no install scripts: installing it runs nothing.
const npmPackage = {
  name: '@msirghi/reef',
  version,
  description: 'A local workspace for developers who work across many repositories, and with agents.',
  license: 'MIT',
  author: 'Sirghi Mihail',
  homepage: 'https://github.com/msirghi/reef#readme',
  repository: { type: 'git', url: 'git+https://github.com/msirghi/reef.git' },
  bugs: 'https://github.com/msirghi/reef/issues',
  type: 'module',
  bin: { reef: 'git-desk.mjs' },
  engines: { node: '>=22.18' },
  keywords: ['git', 'github', 'pull-requests', 'code-review', 'copilot', 'jira', 'local'],
}
writeFileSync(`${out}/package.json`, JSON.stringify(npmPackage, null, 2) + '\n')
cpSync('README.md', `${out}/README.md`)
cpSync('LICENSE', `${out}/LICENSE`)
execFileSync('tar', ['-czf', 'release/git-desk.tgz', '-C', 'release', 'git-desk'])
// The `shasum -a 256` / `sha256sum` format, so `shasum -a 256 -c` can check it by hand too.
const sum = createHash('sha256').update(readFileSync('release/git-desk.tgz')).digest('hex')
writeFileSync('release/git-desk.tgz.sha256', `${sum}  git-desk.tgz\n`)
console.log(`Built release/git-desk.tgz (${version})`)
