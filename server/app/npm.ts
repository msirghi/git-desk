// Reef installed with `npm install -g @msirghi/reef`: npm, not Reef, puts new versions in place.
// The latest version is asked from npm itself, so the registry in the person's .npmrc (a company
// mirror that lets in only what security has approved) decides what "latest" is.
import { execCommand } from '../platform/index.ts'

export const NPM_PACKAGE = '@msirghi/reef'

function npm(args: string[], timeout: number): Promise<string> {
  return new Promise((resolve, reject) =>
    execCommand('npm', args, { timeout, env: process.env }, (err, out, errOut) =>
      err ? reject(new Error(errOut.trim() || err.message)) : resolve(out),
    ),
  )
}

/** `npm view … version --json` prints "1.2.3", or a list when several match. */
export function parseNpmVersion(out: string): string | null {
  try {
    const v: unknown = JSON.parse(out.trim())
    const last = Array.isArray(v) ? v[v.length - 1] : v
    return typeof last === 'string' && /^\d+\.\d+\.\d+$/.test(last) ? last : null
  } catch {
    return null
  }
}

/** The latest version on the person's npm registry. */
export async function npmLatest(): Promise<string | null> {
  return parseNpmVersion(await npm(['view', NPM_PACKAGE, 'version', '--json'], 20_000))
}

/** Installs that version globally, where npm put Reef before. */
export async function npmInstall(version: string): Promise<void> {
  try {
    await npm(['install', '--global', '--ignore-scripts', `${NPM_PACKAGE}@${version}`], 5 * 60_000)
  } catch (e) {
    const msg = (e as Error).message
    const hint = /EACCES|EPERM/.test(msg)
      ? ` npm has no right to write its global folder: run \`npm install -g ${NPM_PACKAGE}@${version}\` yourself.`
      : ''
    throw new Error(`npm could not install Reef ${version}: ${msg.split('\n').slice(-3).join(' ')}${hint}`)
  }
}
