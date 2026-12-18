// pnpm release:keygen
// Makes the release signing key (Ed25519): the private half, encrypted with a passphrase you
// choose, in ~/.config/reef/release-key.pem ($REEF_SIGNING_KEY_FILE); the public half is added
// to server/app/releaseKeys.ts and install.sh, to commit. Never overwrites a key that is there.
//
// Keep a copy of the key file and its passphrase somewhere safe (a password manager). Without
// them no release can be signed for the Reefs already installed: they would have to install
// again with install.sh.
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { KEY_FILE, askHidden } from './releaseKey.mjs'

if (existsSync(KEY_FILE)) throw new Error(`There is a key at ${KEY_FILE} already: nothing was changed`)

const passphrase =
  process.env.REEF_SIGNING_PASSPHRASE ?? (await askHidden('Passphrase for the new key (12 characters or more): '))
if (passphrase.length < 12) throw new Error('The passphrase is too short: nothing was changed')
if (!process.env.REEF_SIGNING_PASSPHRASE && (await askHidden('The same passphrase again: ')) !== passphrase)
  throw new Error('The two passphrases differ: nothing was changed')

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const pem = privateKey.export({ format: 'pem', type: 'pkcs8', cipher: 'aes-256-cbc', passphrase })
const id = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')

mkdirSync(dirname(KEY_FILE), { recursive: true, mode: 0o700 })
writeFileSync(KEY_FILE, pem, { mode: 0o600, flag: 'wx' })

// newest first, in both lists
const keysTs = 'server/app/releaseKeys.ts'
const ts = readFileSync(keysTs, 'utf8')
const list = /export const RELEASE_KEYS: string\[\] = \[([^\]]*)\]/.exec(ts)
if (!list) throw new Error(`RELEASE_KEYS not found in ${keysTs}: add ${id} by hand`)
const items = [
  `'${id}'`,
  ...list[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
]
writeFileSync(keysTs, ts.replace(list[0], `export const RELEASE_KEYS: string[] = [\n  ${items.join(',\n  ')},\n]`))

const sh = readFileSync('install.sh', 'utf8')
const shList = /^RELEASE_KEYS="([^"]*)"$/m.exec(sh)
if (!shList) throw new Error(`RELEASE_KEYS not found in install.sh: add ${id} by hand`)
writeFileSync(
  'install.sh',
  sh.replace(shList[0], `RELEASE_KEYS="${[id, ...shList[1].split(' ').filter(Boolean)].join(' ')}"`),
)

console.log(`Release key made: ${KEY_FILE}
Public key ${id}
added to server/app/releaseKeys.ts and install.sh: commit them.
Keep a copy of the key file and its passphrase in a password manager.`)
