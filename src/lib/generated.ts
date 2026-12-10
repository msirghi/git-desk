// Files people don't read in a review: lock files, snapshots, build output, minified and
// generated code. They start folded.
const NAMES = new Set([
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'Cargo.lock',
  'go.sum',
  'poetry.lock',
  'Pipfile.lock',
  'composer.lock',
  'Gemfile.lock',
  'flake.lock',
  'Podfile.lock',
  'gradle.lockfile',
  'npm-shrinkwrap.json',
])

const PATTERNS = [
  /(^|\/)(dist|build|out|\.next|coverage|vendor|node_modules)\//,
  /(^|\/)__snapshots__\//,
  /\.snap$/,
  /\.min\.(js|css)$/,
  /\.map$/,
  /\.(generated|gen)\.\w+$/,
  /\.pb(\.\w+)?\.go$/,
  /_pb2\.py$/,
]

export function isGenerated(path: string): boolean {
  const name = path.split('/').pop() ?? path
  return NAMES.has(name) || PATTERNS.some((re) => re.test(path))
}
