// A push uses the repository's configured pre-push check, if any.
import { GitError } from './git.ts'
import { sync } from './repos.ts'
import type { RepoRef } from './repository.ts'
import { runScript, scriptsOf, waitJob } from './scripts.ts'
import { repoSettings } from './store.ts'

/** Push, after the repository's check script passes (Settings → per repository). */
export async function checkedPush(repo: RepoRef): Promise<void> {
  const check = repoSettings(repo.path).prePush
  if (check) {
    if (!scriptsOf(repo).scripts.some((s) => s.name === check))
      throw new GitError(`The check before push, “${check}”, is not a script here any more`)
    const job = await waitJob(runScript(repo, check).id)
    if (job.status !== 'ok') throw new GitError(`${check} failed, so nothing was pushed. Its output is in Scripts.`)
  }
  await sync(repo, 'push')
}
