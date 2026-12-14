# Git Desk

A light, local Git client for many repositories. See every repo at a glance, fetch / pull / push
one or all of them, find any commit by hash and branch from it, and review what an agent changed —
file by file, with "Viewed" marks that stay until the diff changes.

It runs only on your machine: a small Node server on `127.0.0.1` that calls your own `git`
(so your SSH keys, credential helper and company config just work) and serves the UI to your browser.
Nothing is deployed and nothing leaves the laptop.

## Install

Needs Node.js 22+, git and curl. One command, no clone, no `pnpm install`:

```bash
curl -fsSL https://raw.githubusercontent.com/msirghi/git-desk/main/install.sh | sh
```

It puts the app in `~/.git-desk/app` and a `git-desk` command in `~/.local/bin`
(it tells you if that folder is not on your `PATH` yet).

No access to GitHub from that machine? Copy `git-desk.tgz` from a release over and run
`sh install.sh ./git-desk.tgz`.

## Update

```bash
git-desk update
```

Or press **Update** in the app: it checks GitHub once a day and shows a line on the home page when
a newer version is out. Updating replaces only `~/.git-desk/app` and restarts the server; your
folders, "Viewed" marks and sign-in stay. `git-desk update --from ./git-desk.tgz` installs an
archive from disk.

## Use

```bash
git-desk --root ~/work   # first time: the folder that holds your repos (saved)
git-desk                 # every other time
```

It prints a link and opens it. The link carries a private token and signs this browser in
(a cookie kept for a year). After that `http://localhost:4321` is enough — bookmark it.
Running `git-desk` again while it is already running just opens the page.

**Folders.** On first run the app asks where your repositories are: press **Choose a folder…**
(Finder / Explorer opens), click one of the code folders it found on the computer, or type a
path. Change them any time in **Settings** (the gear on the home page). Folders are saved, and the
picker reopens where you chose last time. Repos are found in each folder and up to two levels
below it.

**Search.** The search box on the home page (⌘K or `/`) finds repositories by name, branch or
path, and commits in every repository by hash or message. Enter opens a repository, or starts a
new branch from a commit. It also runs actions: “push orders”, “fetch all”. On every other page
⌘K opens a list of actions — fetch, pull, push, commit, new branch, open a pull request, go to
a tab — for the repository you are in, and jumps to any other repository.

**Start page.** Pull requests waiting for your review, the longest waiting first, with how long. To-dos on the left: write your own, or pick up the `TODO`, `FIXME` and `HACK`
comments you added in code (only the lines new on your branch). Any to-do, or a review note, can
become a Jira issue in one click. Below them, your pull requests with their checks and review, and
your tickets. After a few hours away, **While you were away** lists what needs you: reviews asked of
you, failed checks, requested changes, changed tickets, repositories behind origin, work left
uncommitted for a day.

**A ticket everywhere.** Type a ticket key (`PROJ-123`) in the search and pick **Everything about
PROJ-123**: the branches named after it (switch to one, or check it out from the remote), the pull
requests about it and the commits that mention it, in every repository. `PROJ-12` never matches
`PROJ-123`. With Jira set up, the ticket's summary and status are at the top.

**What a change can break.** **Affected** in the Changes bar (or the network icon on a JavaScript or
TypeScript file) lists the files that import the changed files and the tests to run: tests that
import them or are named after them, and — one step further — tests of the files that use them.
Imports are followed by path, with the `paths` aliases of the nearest `tsconfig.json` /
`jsconfig.json`. **Run** starts the picked tests with each package's own `test` script (one run per
package in a monorepo), shown in Scripts.

**Arrange the start page.** The grid button next to Settings: drag sections within or across the
two columns, or focus one and press ⌥↑ ⌥↓ (move), ⌥← ⌥→ (other column), h (hide or show). Every
section can be hidden but Repositories. **Reset** brings back the default; the layout is kept in
this browser.

**Tabs.** Every repository and pull request you open gets a tab at the top, so you can keep several
projects open: ⌃Tab switches between them the last used first (hold ⌃, press Tab to move, let go to open), ⇧1…⇧9 jump to a tab, ⇧← ⇧→ go to the previous or next, ⇧W closes it. ⇧U opens the
search over any page; what you pick opens in a new tab.

**Markdown** (in a repository) shows its `.md` files rendered: the README and docs, and the files agents
work from and write — `TASK.md`, `REVIEW_NOTES.md`, plans — even when git ignores them. The newest are at the
top, links between files open in the viewer, pictures load, and an open file follows edits as they happen.

**Worth a second look.** Above any list of changes (yours, a pull request, a comparison), Git Desk flags
what deserves a closer read: tests or test cases removed, checks silenced (`eslint-disable`, `@ts-ignore`,
`noqa`…), tests skipped or focused, dependencies, build or CI changed, something that looks like a secret,
and very large files. The **?** on a file copies its diff — or only the lines you selected — with a question
to the agent, ready to paste.

**Before the merge.** Compare opens with what merging into the base would do: how far the branch and the
base moved apart, the files changed on both sides and the ones that would conflict (worked out in memory,
nothing is touched). When new commits land on your upstream or on the base, Git Desk says so, on the desktop
too with notifications on; the base's lead shows next to the repository (`main +3`).

**Commit messages with the ticket.** On a branch with a ticket in its name (`teq-123-login`), the message
starts as `feat(TEQ-123): ` — the type the files suggest, the ticket as the scope — when the repository's
history writes them that way (or `TEQ-123: ` without Conventional Commits). The type buttons keep the ticket.
The ticket is found by your Jira projects, or by the ones in recent commit messages.

**Your pull requests, as they move.** Checks failing or passing, an approval, a request for changes, a new
comment from someone else, a review asked of you: Git Desk says so in the app, and on the desktop with
notifications on. Your pull requests show how many review threads are still unresolved.

**Dependencies in plain words.** Above a `package.json` the changed packages read as `react ^19.1.0 → ^19.2.0`,
major bumps marked, each linked to its versions on npm; a lock file (pnpm, npm, yarn) gets one line, such as
"12 updated · 3 added", with the list a click away. In blame, **PR** next to a commit opens the pull request
that brought the line in.

**Find things.** ⇧U also searches the code of every repository (`git grep`, new files included). ⌘E lists
the files you worked with lately in every repository: Enter opens one in your editor, ⌥Enter its repository.
Star a repository (or press `s` on it) to keep it at the top of the start page; drag favorites (or ⌥↑ ⌥↓) into the order you like. To-dos reorder the same way. Commits → **Branch graph**
draws every branch with its merges, remembered per repository.

**Checks** (next to Commit) run the project's own scripts — lint, tests, type checks — all at once
before you commit, and show which failed and why. The commit window says how they went.

**Agents.** **Snapshots** are a timeline of the session: each step shows what changed since the
snapshot before, and **Undo this step** takes just that step back. **Compare** puts this folder next
to another task folder of the same repository (two agents' work side by side) and takes a file
across. On a pull request, **For the agent** turns the unresolved review comments, with their code,
into one text to copy or save as `REVIEW.md`. **Clean up** removes task folders whose branch is
merged, gone on the remote or whose issue is done, and branches already merged.

**Changes** shows a file tree with a filter next to the diffs, like a GitHub pull request
(drag the tree's edge to resize it, or hide it); mark files as Viewed as you go — a file
that changes again after you viewed it is flagged. **Discard** puts one file back as it is
in the last commit. **Commits** opens any commit to its full message and diff.
**Compare** shows everything between two commits or branches, or from a commit to now —
say, all an agent changed since it started. **Branches** lists local branches (how far
ahead or behind, merged or not) and the ones only on the remote: switch, check out, delete,
or delete every merged one at once. **Stash** stashes your changes (all files or some, new
files included or not), lists stashes (look inside, apply, delete) and the repository's
worktrees. **Scripts** runs the project's `package.json` scripts (with pnpm, yarn, bun or npm,
from its lock file) and shows the output; `path:line` in the output opens in your editor.

**Commits** draws the graph of branches and merges (**All branches** for every branch).
Open a commit to **Revert** it, or — one that is not on your branch — **Cherry-pick** it.
**Rewrite from here** rewrites that commit and the ones after it: drag to reorder, then
keep, reword, squash, fixup or drop each one. Local changes are put aside meanwhile. If a
cherry-pick, revert or rewrite stops on conflicts, Changes shows them.

**Reading a diff.** Changed words inside a changed line are marked. `f` finds text in every
diff (Enter / ⇧Enter step through the hits). Lock files, snapshots, build output and
generated code start folded. Changed images show before and after; Markdown files can be
read rendered (the eye button). Between hunks, show
20 more lines or all of them; the unfold button in a file's header shows the whole file.
⌥-click a line number (or the arrow button in the header) to open the file there in your
editor — WebStorm, IntelliJ, VS Code, Cursor or Zed, chosen in Settings. The clock button
shows blame (who changed each line, uncommitted lines included) and the file's history,
each commit's change to it one click away.

**Working with an agent.** Changes updates by itself while files change on disk. Click a
line number to leave a note for the agent; **Notes** in the bar lists them and copies them
all as one message (file, line, code and your note) to paste back to the agent, or saves them
as `REVIEW_NOTES.md` at the top of the repository (git ignores it, through
`.git/info/exclude`) and copies a short prompt that points the agent to it.

**Watch an agent work.** Changes updates by itself as files are saved. The clock button (or `l`)
puts the files changed last at the top, with how long ago; files changed in the last few seconds
are outlined. **Follow** opens and scrolls to each file the moment it changes.

**Only what is new.** **Checkpoint** remembers the files as they are; **Since …** then shows
only what changed after it — the agent's next round, not everything again. On a pull request,
pick **Since your last review** or one commit at a time.

**Committing.** **Commit…** commits the files you pick (all, only the viewed ones, or only
some hunks of a file: open it with ▸), can amend the last commit and push after.
**Undo last commit** takes it back and leaves its changes in the files. When a merge,
rebase or cherry-pick stops on conflicts, Changes shows each conflict side by side: use
ours, theirs or both, then **Continue** (or **Abort**). **New pull request** on a branch
pushes it and opens the pull request, its title and description taken from the commits.
Once the branch has an open pull request, its number and title take that place: one click opens it.

**Reviewing fast.** The bar at the top stays in view: back, the file you are reading,
progress, **Next** (marks the file viewed and goes to the next unviewed one), collapse
all, hide whitespace changes, unified / side by side, and **Commit…** (commit the files
you pick — all, or only the viewed ones — and optionally push). Keys: `n` next
unviewed, `j` / `k` next / previous file, `v` viewed, `e` collapse all, `w` whitespace,
`s` side by side, `/` filter, `?` the list.

**Pull requests** (needs the [GitHub CLI](https://cli.github.com), signed in with
`gh auth login`; works with GitHub Enterprise too): the ones waiting for your review,
the ones you reviewed that are still open, and yours, with checks, approvals and
conflicts. Open one to review it on the same screen as local changes, comment on lines,
then **Review** posts the summary, the verdict (comment, approve, request changes) and
every line comment to GitHub at once. **Suggest a change** in a line comment proposes new text
for the line; a suggestion from someone else has **Apply locally** when the pull request's
branch is checked out here. Ask for reviews (again), remove a request, add or remove labels.
Filter the list by repository, author, checks and drafts. **Check out** switches your local copy to the pull
request's branch. Reply to a thread or resolve it; see the checks and read the log of a
failed GitHub Actions job; **Merge** (squash, merge commit or rebase, and delete the
branch). Desktop notifications (Settings) tell you when a review is requested from you,
when checks fail on your pull request, and when it is approved or changes are requested.
Git Desk never stores a GitHub token: it asks `gh`.

**Look**: in Settings, light or dark (or as the system is), the size of code in diffs
(11–18 px) and a zoom for the whole interface (90–125%).

**Background fetch**: in Settings, fetch every repository every 5–60 minutes, so “behind”
is current without pressing Fetch.

**Copilot** (a tab in every repository) gives a task to [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/use-copilot-agents/use-copilot-cli)
(`npm install -g @github/copilot`, then run `copilot` once in a terminal to sign in). Write the
task (⌘↵ starts it), or take your review notes as the task; continue the last conversation;
run it here or in a new task folder (a worktree) so your own files stay as they are. Choose what it
may do without asking — it cannot ask while it runs here:

| Mode               | Copilot CLI flags                                                               |
| ------------------ | ------------------------------------------------------------------------------- |
| Edits and commands | `--allow-all-tools --deny-tool=shell(git push) --deny-tool=shell(rm)` (default) |
| Only edits         | `--allow-tool=write`                                                            |
| Everything         | `--allow-all-tools`                                                             |

The output shows as it comes; a snapshot is taken before and after, so a run is one step to review in
Changes and undo in **Snapshots**. A notification tells you when it finishes in the background. The
start page lists every task with its folder, branch and changed files. **Open in a terminal**
starts Copilot in a Terminal window in that folder for working with it by hand. The tab also
lists the rule files Copilot reads (`AGENTS.md`, `.github/copilot-instructions.md`,
`.github/instructions/*.instructions.md`). `GIT_DESK_COPILOT` points to another `copilot` command.

**Test this branch** (on the Copilot tab, **Test** in Changes, or ⌘K) has Copilot try the branch in a
browser and report. Git Desk writes the task: the files changed since the base branch (uncommitted
ones too), the commits, the Jira ticket named in the branch, and the files that import the changed
ones. **Uncommitted changes only** narrows it to the files you have not committed yet. Read or change it, give the address where the app runs (start it first), choose the browser,
and start; the address and the browser are remembered per repository. Copilot gets the browser for
this run only (`--additional-mcp-config` with [Playwright MCP](https://github.com/microsoft/playwright-mcp),
fetched with `npx` the first time) and may run commands, but writing files, `rm`, and git commands
that change the branch are refused.

- **Test browser** (default): a Chrome profile of Git Desk's own (`~/.git-desk/test-browser`), kept
  between runs. **Open it to log in** opens it at the app: log in once, close the window, and every
  test is logged in. A profile is used by one Chrome at a time, so a test does not start while it is open.
- **Test browser, no MCP**: the same profile, for where MCP servers are not allowed. Copilot drives
  it with Playwright's command line ([`@playwright/cli`](https://github.com/microsoft/playwright-cli),
  through `npx`) in the terminal; its screenshots and logs go to the run's folder (`--add-dir`), and
  Git Desk closes the browser when the run ends.
- **My Chrome**: your own Chrome, with your sessions, through the
  [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)
  (`--extension`). On the first step Chrome asks which tabs to share. Copilot can then act as you on
  every site you are signed in to, without asking: use it with test accounts and a dev environment.

More in the dialog, all kept per repository:

- **Where the app runs**: save addresses by name (Local, Dev, Staging) and pick one with a click.
  **If nothing answers there, start it with** a script (`dev`, say): Git Desk starts it, waits up
  to two minutes for the address to answer, and stops it when the test ends.
- **Screen sizes**: desktop, phone (375×812) or both.
- **When it fails**: report and stop, or **fix and test again** up to 1–5 times. Each fix is an
  ordinary Copilot run that changes files (one step in Snapshots); the next test checks the problems
  the last one found first. The tab follows the loop from run to run.
- **My instructions**: your own notes for every test here (a test login, pages to always check),
  kept in Git Desk, not in git. They go at the end of the task, with the screen sizes.

The report ends every run: the verdict, each check ✅ or ❌, the problems with `file:line` and a
screenshot each, what the ticket asks that the code does not do, browser console errors, failed
network requests and accessibility gaps. Runs are kept in `~/.git-desk/test-runs` (the newest 200)
with their screenshots: **Earlier tests** on the Copilot tab lists them, and a report says how it
compares with the last test of the branch. The last problems of a branch are in its next task, to
check first. From a report: **PR** posts it on the branch's open pull request, the ticket button on
its Jira ticket, **E2E tests** makes the passing checks Playwright end-to-end tests (as the next
Copilot task), and **Fix** makes the problems the next task.

**Test** on a pull request page tests someone else's pull request without touching your work: its
latest commit goes in a folder of its own next to your copy (branch `test/pr-<n>`, updated the next
time when it has no changes of its own), and the test opens there.

**Undo anything**: Commits → **Undo…** (or ⌘K) lists every move of the branch — commit, amend,
rebase, reset, pull — newest first. **Go back** returns there and keeps your uncommitted changes.

**Small fixes in a review**: **Discard this part** on any hunk of an uncommitted change, and the
pencil on a file opens it in place (⌘S saves).

**Snapshots**: Changes → **Snapshots** keeps copies of your uncommitted files outside every
branch — by hand, or every 2–30 minutes (Settings) while an agent works. Pick one to see what
changed since and put any file back.

**A task per folder**: Stash → **New task in its own folder** makes a branch in a worktree next
to the repository, so a second agent works there without touching your files.

**Tags** (Branches): create (with a message: annotated), push, delete here or on the remote, and
compare a tag with the one before it.

**Find when it broke**: on a commit, **Find when it broke** starts a bisect from the last commit
that worked; answer Works / Broken on each commit, or let a script decide.

**Check before push**: Scripts → **Before every push, run** a script; when it fails, nothing is
pushed (Push, Commit and push, and new pull requests).

**Commit messages**: in a repository that uses Conventional Commits, the commit dialog shows the
types (the files' guess first) and warns when the title does not follow the format or is long.

**More of a pull request**: edit its title and description, the conversation (comments not on a
line), **Ready for review** / **Back to draft** / **Close** / **Reopen**, and **Re-run failed**
for failed GitHub Actions jobs. **Issues** (home page) lists the issues assigned to you and opens
new ones.

**Clean up**: on the home page, delete merged branches in every repository at once. A repository
whose uncommitted changes are older than a day is marked.

**Install as an app**: in Chrome or Edge, the install icon in the address bar, or the
button in Settings. It opens in its own window; `git-desk` still has to be running.

| Flag            | Meaning                       |
| --------------- | ----------------------------- |
| `--root <dir>`  | Also scan this folder (saved) |
| `--port <port>` | Another port (default 4321)   |
| `--no-open`     | Do not open the browser       |

Other commands: `git-desk version`, `git-desk stop`, `git-desk update`.

To keep it running in the background, tick **Start Git Desk when I log in** in Settings: a
LaunchAgent on macOS (`~/Library/LaunchAgents/dev.git-desk.plist`), an autostart entry on
Linux. It runs with `--no-open`.

### Jira

Connect Jira Cloud in **Settings → Jira**: your site (`your-team.atlassian.net`), email and an
[API token](https://id.atlassian.com/manage-profile/security/api-tokens). The start page becomes a
dashboard: your tickets on the left (current sprint or all open; in board order, grouped by status,
by priority or recently updated), your repositories on the right.

- **Keys link everything.** `PROJ-123` in a branch name, commit or pull request title links it to the
  issue: a chip with its status shows on the repository, the branch and the pull request.
- **Start an issue.** Open it, pick the repository and press Start: a branch `PROJ-123-short-title`
  from the latest base branch, or its own folder (a worktree) for an agent, plus `TASK.md` with the
  issue for the agent (git ignores it). The issue moves to In Progress.
- **Hand it to an agent.** Copy the issue as Markdown, or save it as `TASK.md` in the repository.
- **Commits** start with `PROJ-123: ` on the issue's branch, and you are told when the key is missing.
- **Pull requests** opened here get the key and summary as their title and a link to the issue; the issue
  gets a link back and moves to In Review. Merging here moves it to Done. The statuses are set in Settings.
- **Subtasks and linked issues** show in the issue panel; click one to open it.
- **Post an update**: a comment on the issue written from the commits and pull requests of its branches.
  You edit it before it goes.
- **Open any ticket** from the start page search or ⌘K on any page: type `PROJ-123`, just `123`, or words
  from its title.

The token stays in `~/.git-desk/jira.json`, readable by you only, and is sent only to your
`*.atlassian.net` site.

**The agent went quiet.** With notifications on (Settings → Notifications), Git Desk tells you when files in a
repository changed for a while and then stopped for 2 minutes: the agent has finished or is waiting for you.

### Keyboard

Everything works without the mouse. The focus ring shows only when you use the keyboard.

| Where                                                                              | Keys                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any list (repositories, pull requests, commits, branches, stashes, scripts, files) | ↑ ↓ or j k to move, Home / End, Enter to open. ↓ starts on the list when nothing is focused                                                                                                                                                                      |
| Repository on the start page                                                       | f fetch · p pull · ⇧P push                                                                                                                                                                                                                                       |
| Branches                                                                           | Enter switches to the branch, Delete asks to delete it                                                                                                                                                                                                           |
| File tree and commit dialog                                                        | ← → fold and unfold folders and hunks, Space ticks a file                                                                                                                                                                                                        |
| Repository page                                                                    | ← → or 1–7 switch tabs, u back to all repositories                                                                                                                                                                                                               |
| Pull request, pull requests, settings                                              | u goes back                                                                                                                                                                                                                                                      |
| Dialogs                                                                            | Tab stays inside, Esc closes, the focus returns to what opened it                                                                                                                                                                                                |
| Everywhere but the start page                                                      | ⌘K actions                                                                                                                                                                                                                                                       |
| Everywhere                                                                         | ⇧⌫ back to the start page · g h start page · g t write a to-do · g p pull requests · g i issues · g s settings                                                                                                                                                   |
| Tabs                                                                               | Every repository and pull request you open gets a tab at the top. ⇧1…⇧9 a tab by its place · ⇧← ⇧→ previous / next · ⇧W close · ⇧U search from any page · ⌃Tab (hold ⌃, Tab to move, let go to open) the last used first, as in JetBrains IDEs · ⌘E recent files |

## What each button does

| Action                | Git                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Fetch                 | `git fetch --all --prune`                                                                                   |
| Pull                  | `git pull --ff-only` — never creates a merge commit                                                         |
| Push                  | `git push`, or `git push -u origin HEAD` for a new branch                                                   |
| Branch from a commit  | `git switch -c <name> <hash>` (fetches first if the commit is not local)                                    |
| Changes               | `git diff HEAD` plus untracked files                                                                        |
| Commit…               | `git commit -- <files>`; with hunks, built in a separate index so nothing else staged goes in               |
| Undo last commit      | `git reset --soft HEAD~1` — the changes stay in the files                                                   |
| Switch / Check out    | `git switch <branch>` / `git switch --track origin/<branch>`                                                |
| Delete merged         | `git branch -d` for each branch merged into the base                                                        |
| Continue / Abort      | `git commit --no-edit` (merge) or `git <rebase\|cherry-pick> --continue`; `--abort`                         |
| New pull request      | push, then `gh pr create`                                                                                   |
| Merge                 | `gh pr merge --squash\|--merge\|--rebase`                                                                   |
| Cherry-pick / Revert  | `git cherry-pick <hash>` / `git revert --no-edit <hash>`                                                    |
| Rewrite from here     | `git rebase -i --autostash <parent>` with your plan as the todo list, no editor                             |
| Stash changes         | `git stash push [-m <message>] [--include-untracked] [-- <files>]`                                          |
| Checkpoint            | a commit of the files as they are, under `refs/git-desk/checkpoint` (no branch moves)                       |
| Reviewers / labels    | `gh pr edit --add-reviewer\|--remove-reviewer\|--add-label\|--remove-label`                                 |
| Undo… / Go back       | `git log -g` (the reflog) / `git reset --keep <hash>`                                                       |
| Discard this part     | `git apply -R` of that hunk                                                                                 |
| Undo this step        | `git apply -R` of the diff between the snapshot before and that one                                         |
| Checks                | `<runner> run <script>` for each script you tick, side by side                                              |
| Clean up task folders | `git worktree remove` (never with uncommitted files), then `git branch -d` / `-D`                           |
| Snapshot              | a commit of the files under `refs/git-desk/snapshots`; restore: `git restore --source=<snapshot> -- <file>` |
| New task              | `git worktree add -b <branch> ../<repo>--<branch>`                                                          |
| Tags                  | `git tag [-a -m]`, `git push origin refs/tags/<tag>`, `git tag -d` / `git push origin :refs/tags/<tag>`     |
| Find when it broke    | `git bisect start <bad> <good>`, `good` / `bad` / `skip`, `run <runner> run <script>`, `reset`              |
| Re-run failed         | `gh run rerun <run> --failed`                                                                               |
| Ready / draft / close | `gh pr ready [--undo]`, `gh pr close`, `gh pr reopen`                                                       |
| Apply a suggestion    | replaces those lines in the file; you commit it                                                             |

Anything git refuses (diverged branches, conflicts with uncommitted work, no network) shows as a
short message; sort those out in the terminal.

## Safety

- Listens on `127.0.0.1` only and accepts only `localhost` / `127.0.0.1` as the Host
  (blocks DNS-rebinding pages).
- Every API call needs the token cookie (`HttpOnly`, `SameSite=Strict`); writes also need an
  `X-Git-Desk` header and a JSON body, which no other site can send without a CORS preflight.
- Git runs without a shell and never waits for a password prompt. File paths are checked
  to stay inside the repository before a file is read or opened.
- Data lives in `~/.git-desk` (`config.json`, `reviewed.json`, `token`, `jira.json`, all `0600`). The Jira token is sent only to an `https://*.atlassian.net` address.
  Delete `token` to sign every browser out.

## Develop and release

```bash
pnpm install
pnpm dev                # API on :4321 (restarts on change) + Vite UI on :5180
pnpm release            # patch; or: pnpm release minor | major
```

`pnpm release` (from a clean `main`) bumps the version, builds `release/git-desk.tgz` — the server
bundled into one `git-desk.mjs` plus the built UI, no dependencies — commits, tags `vX.Y.Z`, pushes
and publishes a GitHub release with the archive. Installed copies see it within a day.
`pnpm bundle` builds the archive without releasing.

Use the link the API prints, with port 5180. `GIT_DESK_HOME=/some/dir` keeps a separate config
for testing.

- `server/` — HTTP server (`http.ts`), git calls and parsers (`git.ts`), repo operations
  (`repos.ts`), local storage (`store.ts`)
- `shared/types.ts` — what the API returns
- `src/` — React UI (`pages/`, `ui.tsx`, `useDesk.ts`)
- `scripts/` — `bundle.mjs` (release archive), `release.mjs` (publish); `install.sh` at the root

The clickable design prototype the UI was chosen from (variants A–D) lives on the
`prototype/ui-variants` branch.
