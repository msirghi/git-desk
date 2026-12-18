// The release signing key: where it lives and how to open it. Used by keygen.mjs and release.mjs.
// The key is an Ed25519 private key in a PKCS#8 PEM file encrypted with a passphrase, 0600,
// outside the repository. Its public half goes in server/app/releaseKeys.ts and install.sh.
import { createPrivateKey } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const KEY_FILE = process.env.REEF_SIGNING_KEY_FILE ?? join(homedir(), '.config', 'reef', 'release-key.pem')

/** Asks in the terminal without echoing what is typed. */
export function askHidden(question) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    if (!stdin.isTTY) return reject(new Error('No terminal to ask in: set REEF_SIGNING_PASSPHRASE'))
    process.stdout.write(question)
    let typed = ''
    const finish = (value) => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      process.stdout.write('\n')
      if (value === null) reject(new Error('Cancelled'))
      else resolve(value)
    }
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish(typed)
        if (ch === '\u0003' || ch === '\u0004') return finish(null)
        if (ch === '\u007f' || ch === '\b') typed = typed.slice(0, -1)
        else typed += ch
      }
    }
    stdin.setRawMode(true)
    stdin.setEncoding('utf8')
    stdin.on('data', onData)
    stdin.resume()
  })
}

/** The private key, opened with its passphrase ($REEF_SIGNING_PASSPHRASE, or asked). */
export async function openReleaseKey() {
  if (!existsSync(KEY_FILE)) throw new Error(`No release key at ${KEY_FILE}: make one with pnpm release:keygen`)
  const passphrase = process.env.REEF_SIGNING_PASSPHRASE ?? (await askHidden('Passphrase of the release key: '))
  try {
    return createPrivateKey({ key: readFileSync(KEY_FILE, 'utf8'), passphrase })
  } catch {
    throw new Error('Wrong passphrase, or not a release key')
  }
}
