// Release signatures. Every release carries git-desk.tgz.sig: an Ed25519 signature of
// git-desk.tgz made with a key that stays on the maintainer's machine (scripts/keygen.mjs
// makes it, scripts/release.mjs signs with it). Reef installs only an archive signed by one
// of the keys below, so a swapped release on GitHub is refused even with a matching checksum.
// install.sh holds the same list (a test keeps them equal).
import { createPublicKey, verify, type KeyObject } from 'node:crypto'

/**
 * Public keys (SPKI DER, base64), newest first. A new key is added by a release signed with
 * an old one; an old key leaves only once no version still in use needs it.
 */
export const RELEASE_KEYS: string[] = ['MCowBQYDK2VwAyEARZTwxu37m8U6X/UE2yC0Z+N8G78ABKy2I5rfqBVlBIY=']

/** The key's public half as it is written in RELEASE_KEYS (from either half). */
export const keyId = (key: KeyObject) =>
  (key.type === 'public' ? key : createPublicKey(key)).export({ format: 'der', type: 'spki' }).toString('base64')

/** True when `signature` (base64, as in git-desk.tgz.sig) is one of `keys` signing `archive`. */
export function signatureValid(archive: Buffer, signature: string, keys: readonly string[] = RELEASE_KEYS): boolean {
  const sig = Buffer.from(signature.trim(), 'base64')
  if (sig.length !== 64) return false
  return keys.some((k) => {
    try {
      return verify(null, archive, createPublicKey({ key: Buffer.from(k, 'base64'), format: 'der', type: 'spki' }), sig)
    } catch {
      return false // not an Ed25519 key: never a match
    }
  })
}

/** Throws unless the archive is signed by a release key. */
export function checkSignature(archive: Buffer, signature: string, keys: readonly string[] = RELEASE_KEYS) {
  if (!keys.length) throw new Error('This Reef has no release key to check an update with. Nothing was installed.')
  if (!signatureValid(archive, signature, keys))
    throw new Error('The archive is not signed with Reef’s release key. Nothing was installed.')
}
