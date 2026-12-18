// Trust the certificates this computer trusts, not only the ones Node ships with.
// A company proxy or VPN (Zscaler, Netskope…) re-signs HTTPS with its own root certificate,
// which IT installs in the system's store (the macOS keychain, Windows' certificate store).
// Node doesn't read that store by default, so Jira and GitHub fail with
// SELF_SIGNED_CERT_IN_CHAIN. Everything the app fetches goes through Node's default list,
// so adding the system's certificates to it once, at start, covers them all.
import tls from 'node:tls'

type CaTls = typeof tls & {
  getCACertificates?: (type: 'default' | 'system' | 'bundled' | 'extra') => string[]
  setDefaultCACertificates?: (certs: string[]) => void
}

/** Adds the system's trusted certificates to Node's default list; false where Node can't (before 22.19). */
export function trustSystemCertificates(t: CaTls = tls): boolean {
  if (!t.getCACertificates || !t.setDefaultCACertificates) return false
  try {
    const system = t.getCACertificates('system')
    if (!system.length) return false
    // 'default' already holds Node's own list and NODE_EXTRA_CA_CERTS
    t.setDefaultCACertificates([...new Set([...t.getCACertificates('default'), ...system])])
    return true
  } catch {
    return false
  }
}

/** The error codes a certificate the network replaced shows up as. */
export const CERT_CODES = new Set([
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_UNTRUSTED',
])

/** What to do about such an error, in a sentence. */
export const CERT_HINT =
  'A proxy or VPN on this network replaces the site’s certificate. Make sure your company’s root certificate is installed on this computer, or point NODE_EXTRA_CA_CERTS at it and restart Reef.'
