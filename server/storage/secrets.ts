// Secrets Reef keeps for you (the Jira API token): in the system's own store where there is
// one, so no file holds them in plain text, to be copied into a backup, a synced dotfiles
// folder or an archive of ~/.git-desk. macOS: the login keychain (the `security` command);
// Linux: the Secret Service (`secret-tool`, GNOME Keyring or KWallet). Elsewhere, or when that
// store does not answer, the secret stays in Reef's own file, readable by you only.
//
// A secret never goes on a command line, where other users of the machine could see it: it
// is written to the command's input. Any program you run can still ask the store for it, as
// it could read the file; what changes is that it is encrypted at rest and in no file.
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { HOME_DIR } from './storage.ts'

export type SecretPlace = 'keychain' | 'secret-service' | 'file'

const SERVICE = 'Reef'

/** One run of a program: its exit code and what it printed. Swapped in tests. */
export type Runner = (cmd: string, args: string[], input?: string) => Promise<{ code: number; stdout: string }>

const run: Runner = (cmd, args, input) =>
  new Promise((resolve) => {
    const child = execFile(cmd, args, { timeout: 10_000, encoding: 'utf8' }, (err, stdout) => {
      const code = err ? (typeof err.code === 'number' ? err.code : -1) : 0
      resolve({ code, stdout: stdout ?? '' })
    })
    // a program that exits without reading its input (a refusal, an old version) closes the pipe:
    // its exit code says what happened, the failed write must not throw
    child.stdin?.on('error', () => {})
    child.stdin?.end(input ?? '')
  })

/**
 * Where secrets go here. A Reef with its own GIT_DESK_HOME (a second setup, the tests) keeps
 * them in that folder, so it never reads or changes the keychain of the Reef you use;
 * $GIT_DESK_SECRETS (keychain, secret-service or file) says otherwise.
 */
export function secretPlace(
  env: NodeJS.ProcessEnv = process.env,
  platform = process.platform,
  home = HOME_DIR,
): SecretPlace {
  const asked = env.GIT_DESK_SECRETS
  if (asked === 'keychain' || asked === 'secret-service' || asked === 'file') return asked
  if (home !== join(homedir(), '.git-desk')) return 'file'
  return platform === 'darwin' ? 'keychain' : platform === 'linux' ? 'secret-service' : 'file'
}

/** What a keychain command line can carry: Atlassian's tokens are letters, digits and - _ = . */
const PLAIN = /^[\w=+./-]+$/

/** The system's store for one secret, by name; null from every call where there is none. */
export function secretStore(place: SecretPlace, runner: Runner = run) {
  // names are Reef's own words (jira): the account of the item, under the service "Reef"
  const id = (name: string) => {
    if (!/^\w+$/.test(name)) throw new Error(`Bad secret name ${name}`)
    return name
  }
  if (place === 'keychain')
    return {
      place,
      async get(name: string): Promise<string | null> {
        const r = await runner('security', ['find-generic-password', '-a', id(name), '-s', SERVICE, '-w'])
        return r.code === 0 ? r.stdout.replace(/\n$/, '') : null
      },
      async set(name: string, value: string): Promise<boolean> {
        if (!PLAIN.test(value)) return false // stays in the file
        // -i reads the command from its input: the secret is never in a process's arguments
        const line = `add-generic-password -U -a ${id(name)} -s ${SERVICE} -l "Reef: ${name}" -w "${value}"\n`
        return (await runner('security', ['-i'], line)).code === 0
      },
      async delete(name: string): Promise<void> {
        await runner('security', ['delete-generic-password', '-a', id(name), '-s', SERVICE])
      },
    }
  if (place === 'secret-service')
    return {
      place,
      async get(name: string): Promise<string | null> {
        const r = await runner('secret-tool', ['lookup', 'service', SERVICE, 'account', id(name)])
        return r.code === 0 && r.stdout ? r.stdout.replace(/\n$/, '') : null
      },
      async set(name: string, value: string): Promise<boolean> {
        const args = ['store', `--label=Reef: ${name}`, 'service', SERVICE, 'account', id(name)]
        return (await runner('secret-tool', args, value)).code === 0
      },
      async delete(name: string): Promise<void> {
        await runner('secret-tool', ['clear', 'service', SERVICE, 'account', id(name)])
      },
    }
  return null
}
