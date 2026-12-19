# Server coding standards — Reef server

> Applies to everything under `server/` and `shared/`. New code follows these rules; existing code
> moves to them when it is touched (see [Where we are today](#15-where-we-are-today)). Review
> checks them, and so should an agent editing the server. The UI has its own guide:
> [REACT_CODING_STANDARDS.md](REACT_CODING_STANDARDS.md).

The server is TypeScript run by Node ≥ 22.18 directly (type stripping, no build step in
development), with **Node's built-in modules only**: no npm package is loaded at run time. It
listens on 127.0.0.1, serves the UI and a JSON API, and does its work by running `git`, `gh` and
Copilot. The release bundles it into one file with esbuild (`scripts/bundle.mjs`).

The server runs on the user's own computer, with the user's credentials, against repositories that
anyone may have written. Most rules below exist for that reason. A rule that looks fussy is
usually a security rule.

---

## 1. Commits

Commits follow [the UI guide's rules](REACT_CODING_STANDARDS.md#1-commits): Conventional
Commits, written for the person using Reef in `feat` and `fix`, one logical change per commit,
and `pnpm test`, `pnpm type-check` and `pnpm lint` passing on each.

---

## 2. Directory structure: by domain, in layers

Code is organised by **domain**, not by kind of file. Each domain is a folder whose `index.ts` is
its only public surface. The domains stand in **layers**: a domain imports only from the layers
below its own.

```
server/
├── index.ts          # the entry point: reads the command line, starts the server
├── http/             # the HTTP server: who may call it, static files, the WebSocket upgrade
├── routes/           # the API: one file per area, each a table of routes; router.ts helps
├── verify/  housekeeping/
├── jira/
├── copilot/
├── github/  undo/  terminal/  todos/
├── repos/            # the repositories: finding them, and everything Git does in one
├── files/
├── scripts/
├── git/  app/        # the git CLI and a repository's identity; Reef's own version and update
└── storage/  platform/   # ~/.reef and secrets; starting programs on every OS
shared/
└── types/            # what the API returns, one file per domain; import from types/index.ts
```

| Layer | Domains                               | What                                                                                   |
| ----- | ------------------------------------- | -------------------------------------------------------------------------------------- |
| 10    | `http`                                | The server itself. Imports any domain below it, `routes` included                      |
| 9     | `routes`                              | The API: validates input, calls one domain, returns JSON. No logic of its own          |
| 8     | `verify`, `housekeeping`              | Work that brings several domains together (a branch test, tidying up)                  |
| 7     | `jira`                                | Jira, and what links issues to branches and pull requests                              |
| 6     | `copilot`                             | The agent, and task folders (worktrees)                                                |
| 5     | `github`, `undo`, `terminal`, `todos` | Each on top of the repositories                                                        |
| 4     | `repos`                               | The repositories: scan, summary, changes, commits, branches, stashes, push and pull    |
| 3     | `files`                               | One file at a time: text, blame, history, impact                                       |
| 2     | `scripts`                             | A project's own scripts, run as jobs                                                   |
| 1     | `git`, `app`                          | The git CLI and its parsers, `RepoRef`, the change lock, read-only GETs; Reef's update |
| 0     | `storage`, `platform`                 | Files in `~/.reef`, settings, secrets; starting programs, system certificates          |

The layers are the list `LAYERS` in `test/serverBoundaries.test.ts`, and that test is what keeps
them. A new domain goes into `LAYERS` when its folder is made.

Inside a domain, files are named for what they hold (`scan.ts`, `issues.ts`, `client.ts`), never
`utils.ts` or `helpers.ts`. A domain's `index.ts` starts with a comment that says what the domain
does and, when it has several files, what each holds.

### Rules

- **A domain is reached only through its `index.ts`.** `index.ts` re-exports what other domains
  use and nothing else: it is a list of `export { … } from './file.ts'` lines, with no code of its
  own. Inside a domain, files import each other directly.
- **Imports go down, never up or sideways.** If two domains in one layer need each other, or a
  lower one needs a higher one, the code is in the wrong place: move the piece that is needed
  down, or move the piece that needs it up. `createPull` lives in `github`, not in
  `repos/branches.ts`, for this reason. An import that goes up makes a circle, and in an ES
  module a circle means a value that is still `undefined` when another file loads.
- **`routes/` holds no logic.** A route reads and checks its input with the helpers in
  `routes/router.ts`, calls one function of a domain, and returns what it gets. Anything worth a
  test goes in the domain.
- **Tests may reach into a domain** (`test/` imports files directly) to test what is not public.

---

## 3. A file

- **One responsibility**, said in the comment at the top of the file: what it is for, and any
  rule the code keeps that a reader would not see ("Every write goes to a temporary file … so a
  crash never leaves half a file").
- **At most 300 lines.** A file that grows past it is split by responsibility into files of the
  same domain. `test/serverBoundaries.test.ts` enforces the cap, with today's exceptions listed
  in `OVER_CAP`, which may only shrink.
- **Exports are few.** Helpers stay private to their file. A name exported only for a test is
  fine; one exported "in case" is not.
- **Order**: imports, constants, private helpers, then the exported functions they serve. Read
  top to bottom, the file explains itself.
- **No `export default`.** Named exports only, so a name is the same everywhere it is used.

---

## 4. Routes

```ts
// from routes/todos.ts and routes/repo.ts
get('/api/todos', () => todos()),
repoGet('changes', (repo) => changesOf(repo)),
repoChange('branch', (repo, c) => createBranch(repo, str(c.body.name, 'name').trim(), str(c.body.hash, 'hash'))),
```

- `get` and `post` for app-wide routes. `repoGet` and `repoPost` for routes under
  `/api/repos/:repo/`: they find the repository, and `repoPost` holds the repository's change lock
  ([§7](#7-reads-and-changes)). `repoChange` answers with the repository's fresh summary.
- Input is checked with `str`, `text`, `optText`, `strs`, `obj` and `oneOf` from
  `routes/router.ts`. A bad field is a `400` that names the field. A handler never trusts the type
  of `c.body`.
- A `GET` reads. Everything that changes something is a `POST`.
- Every path is unique per method. `test/routes.test.ts` checks it.

---

## 5. Errors

| Thrown                                                          | Answer | Seen by the user                |
| --------------------------------------------------------------- | ------ | ------------------------------- |
| `HttpError(status, message)`                                    | status | the message                     |
| A domain error: `GitError`, `GhError`, `JiraError`, `RootError` | 422    | the message                     |
| Anything else                                                   | 500    | "Something went wrong" (logged) |

- **A domain error's message is written for the person using Reef**: what happened and what to do
  ("HEAD is detached: switch to a branch first"). It never holds a token, a full command line with
  secrets, or a stack.
- A domain that can fail in a way the user should see has its own `Error` subclass, mapped in
  `http/server.ts`. Anything unexpected stays a plain `Error`, is logged and becomes a 500.
- **No empty `catch`.** A `catch` that falls back says why in a comment, or in the fallback's
  name (`.catch(() => [])` on a folder that may have gone away is fine; a swallowed write is not).
- Validate at the edge (routes), trust within a domain. Do not repeat a check three layers down,
  except the ones in [§6](#6-running-programs) and [§8](#8-files-and-paths), which every caller
  gets whether it wants them or not.

---

## 6. Running programs

- **`git` runs through `git/git.ts` only** (`git`, `gitMaybe`, `gitOptional`, `gitRun`,
  `gitBytes`). It sets the environment that keeps Git from prompting, paging, or running the
  repository's own hooks and fsmonitor. `test/git.test.ts` fails if any other file spawns `git`.
- **Every other program runs through `platform/command.ts`** (`spawnCommand`, `execCommand`) with
  its path from `programPath`. That finds the program on `PATH` and never in the repository's folder
  (`noCwdLookup`), because the repository may hold a `git.exe` or `gh.cmd` of its own.
  `gh` goes through `github/client.ts`, which adds its own environment.
- **Never a shell.** Arguments are an array. User input never becomes part of a command string.
  A path given to git goes after `--`, or through `literalPath`.
- **Every call has a timeout.** The default is 20 s. Long work (a push, Copilot) gives its own.
- A program that keeps running (a job, a terminal) is stopped with `killTree`, which also stops
  its children.

---

## 7. Reads and changes

- **A `GET` changes nothing.** `routes/router.ts` runs every `GET` inside `readOnly()` from
  `git/readOnly.ts`. Code that changes a repository calls `assertWritable`, through
  `mutateRepository`, and throws if a `GET` got there. The reason: a page on another site may
  send a `GET` to localhost, but it can neither read the answer nor send a `POST` Reef accepts.
- **Every change to a repository runs inside `mutateRepository(repo, …)`.** It refuses a second
  change to the same repository, or to one of its worktrees, while one is running. `repoPost`
  does this for routes. Background work that changes something calls it itself.
- **Timers run outside the request that started them.** Background fetch and snapshots wrap
  their work in `inBackground`, so they are not read-only just because a `GET` started them.

---

## 8. Files and paths

- **A path from the client is checked before it is used.** `checkPath` (`git/repoPaths.ts`) refuses
  absolute paths, `..`, `.git` and NUL. `inTree` (an existing file) and `treeEntry` (one that may
  not exist yet) resolve the real path and refuse anything that leads outside the repository
  through a symbolic link.
- Files Reef writes into a repository for an agent (`REVIEW_NOTES.md`, `TASK.md`) go through
  `writeLocalFile` (`git/notesFile.ts`), which also keeps them out of `git status`.
- Opening a file with the system's app goes through `systemOpen` (`files/files.ts`). A script or
  an app in a repository opens as text and never runs.

---

## 9. What Reef keeps

- **Everything lives in `HOME_DIR`** (`~/.reef`, or `$REEF_HOME`), through
  `storage/storage.ts`: `readJson`, `writeJson`, `writeFileAtomic`. A write goes to a temporary
  file and is renamed over the old one, so a reader sees the old file or the new one, never half
  of one. Files are private (0600) and the folder is 0700.
- **Settings** go through `storage/store.ts` (`readConfig`, `repoSettings`, …). They are not
  read from a file straight from somewhere else.
- **Secrets** (the Jira token) go through `storage/secrets.ts`: the macOS Keychain or Linux
  Secret Service, with the private file as the fallback. A secret is passed to a program on stdin,
  never as an argument, and never appears in a log, an error message or a URL.
- Tests set `REEF_HOME` to a temporary folder. Nothing in `test/` touches the user's real
  `~/.reef` or keychain.

---

## 10. Talking to the network

- Reef calls a short list of hosts: GitHub (through `gh`), the user's Jira site and Atlassian's
  API address for it, and GitHub releases for updates. A new host is a decision for review, not
  a detail.
- A request that carries a credential uses `redirect: 'manual'` and treats a redirect as an
  error, so the credential never follows a redirect to another host.
- Every request has a timeout (`AbortSignal.timeout`).
- TLS trusts the system's certificates as well (`platform/systemCa.ts`), so company proxies work.
  A certificate error gets the hint in `CERT_HINT` and never turns verification off.
- **An update is installed only by npm** (`app/npm.ts`), from the person's own registry, and never
  an older version than the one running (`checkNewer`).

---

## 11. Async and speed

- **The server must keep answering while it works.** Anything that can take long (walking
  folders, many files, a program) is async. Sync file calls are fine for Reef's own small files
  and at start-up, never in a loop over the user's folders.
- Work that many callers may ask for at once is done once: scans share one in-flight promise
  (`listRepos`), and answers that are slow to get are kept for a short time (remotes, the
  repository list, release notes).
- Independent awaits run together (`Promise.all`), not one after another.
- Background timers (fetch, snapshots) can be turned off in Settings.

---

## 12. TypeScript

- **Only syntax that type stripping can erase** (`erasableSyntaxOnly`): no `enum`, no
  `namespace`, no parameter properties (`constructor(private x)`). A finite set is a union of
  string literals, with a `Record<Union, …>` for what goes with each value.
- Relative imports name the file with its `.ts` extension: `'./scan.ts'`, `'../git/index.ts'`.
- Types are imported with `import type` (`verbatimModuleSyntax`).
- **No `any`.** Data from outside (JSON from GitHub, Jira, a file) is `unknown`, or a narrow
  interface of the fields used (`RawIssue`), and is checked where it comes in.
- **What the API returns is defined once, in `shared/types/<domain>.ts`**, and imported from
  `shared/types/index.ts` by both sides. These files hold types only, no code.
- Node built-ins are imported with the `node:` prefix. No npm package at run time.

---

## 13. Comments and names

- Comments say **why**, or what a reader cannot see: a rule kept, an edge case, what an outside
  program does. They don't repeat the code.
- Every exported function has a one-line `/** … */` when its name doesn't say everything: what it
  returns in the odd cases (`null` when …), what it refuses.
- Plain English, written for the next reader, who may be an agent. Sentences, not keyword lists.
- Names say what a thing is in the user's words: `listRepos`, `changesOf`, `afterPullMerged`.
  Functions that answer are nouns or `…Of`; functions that act are verbs. No `data`, `info`,
  `manager` or `handle…`.
- Constants are `UPPER_CASE` and come with their unit: `SCAN_MS`, `MAX_UNTRACKED_BYTES`.

---

## 14. Testing

- `node:test` and `node:assert/strict`, in `test/*.test.ts`, run by `pnpm test` with the UI tests.
- **Test with the real thing where it is cheap.** Real Git repositories in temporary folders
  (`mkdtemp`). A local HTTP server for an outside API (`test/jira.test.ts`). A fake program
  first on `PATH` for one that must not really run (`security` in `test/jira.test.ts`).
- Every test that writes sets `REEF_HOME` to its own temporary folder and removes it after.
- A bug fixed gets a test that failed before the fix.
- Structural rules are tests too: `test/serverBoundaries.test.ts` (folders, layers, the line cap),
  `test/routes.test.ts` (unique paths), `test/git.test.ts` (git only through `git/git.ts`).

---

## 15. Where we are today

Updated on 18 December 2026.

| Rule                        | Today                                                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| By domain, in layers        | Done: every file is in a domain folder, imports go through `index.ts`, and no domain imports up                                                    |
| 300-line cap                | `github/pulls.ts` (392) and `git/git.ts` (370) are over, and listed in `OVER_CAP`                                                                  |
| Sync calls on request paths | A few remain in `files/impact.ts`, `files/markdown.ts` and `repos/summary.ts`, on small reads                                                      |
| Already met                 | Node built-ins only, no shell, every program through `git/git.ts` or `platform/command.ts`, read-only GETs, atomic writes, secrets in the keychain |

---

## 16. Checklist

- [ ] The file is in the right domain, and imports only from layers below through `index.ts`
- [ ] `index.ts` exports only what another domain uses
- [ ] The file has its header comment, one responsibility, and fewer than 300 lines
- [ ] The route only checks input and calls the domain
- [ ] Every change to a repository runs in `mutateRepository`; a `GET` changes nothing
- [ ] Programs run through `git/git.ts` or `platform/command.ts`, with an argument array and a timeout
- [ ] Paths from the client go through `checkPath` / `inTree`
- [ ] Reef's own files go through `storage/`; secrets never reach an argument, a log or a URL
- [ ] A request with a credential does not follow redirects and has a timeout
- [ ] Errors the user sees are written for them; no empty `catch`
- [ ] No `any`, no `enum`, `.ts` in relative imports, `import type` for types
- [ ] New API shapes are in `shared/types/<domain>.ts`
- [ ] Tests use temporary folders and `REEF_HOME`; `pnpm test`, `pnpm type-check`, `pnpm lint` pass
