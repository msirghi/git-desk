// Build the npm package @msirghi/reef in release/reef/:
//   reef.mjs      the whole server in one file (Node built-ins only)
//   ui/           the built UI
//   VERSION, package.json, README.md, LICENSE
//   git-desk.mjs  for the move from 1.x only: 1.x restarts itself after an update by this file's
//                 name. It hands over to reef.mjs. Once nobody updates from 1.x, it goes.
// The workflow .github/workflows/npm.yml runs this and publishes the folder.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const out = 'release/reef'

execFileSync('pnpm', ['build'], { stdio: 'inherit' })
rmSync('release', { recursive: true, force: true })
mkdirSync(out, { recursive: true })

await build({
  entryPoints: ['server/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: `${out}/reef.mjs`,
  define: { __REEF_VERSION__: JSON.stringify(version) },
  logLevel: 'warning',
})
writeFileSync(
  `${out}/git-desk.mjs`,
  `#!/usr/bin/env node
// Reef 1.x restarts itself by this name after updating: start reef.mjs as if it were run itself,
// so start at login and reef:// are set up again with the new name.
import { fileURLToPath } from 'node:url'
process.argv[1] = fileURLToPath(new URL('./reef.mjs', import.meta.url))
await import('./reef.mjs')
`,
)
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
  bin: { reef: 'reef.mjs' },
  engines: { node: '>=22.18' },
  keywords: ['git', 'github', 'pull-requests', 'code-review', 'copilot', 'jira', 'local'],
}
writeFileSync(`${out}/package.json`, JSON.stringify(npmPackage, null, 2) + '\n')
cpSync('README.md', `${out}/README.md`)
cpSync('LICENSE', `${out}/LICENSE`)
console.log(`Built ${out} (${version})`)
