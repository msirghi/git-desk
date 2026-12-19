<div align="center">

# Reef

**A local workspace for developers who work across many repositories — and with agents.**

Every repo, pull request, ticket and deployment on one screen · browse code, run scripts and terminals ·
review changes file by file · hand tasks to GitHub Copilot and test the branch in a browser

[![Latest release](https://img.shields.io/github/v/release/msirghi/reef?label=release)](https://github.com/msirghi/reef/releases/latest)
![Node.js 22+](https://img.shields.io/badge/node-22%2B-3c873a)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
![No telemetry](https://img.shields.io/badge/telemetry-none-3c873a)

[Install](#install) · [Features](#features) · [Keyboard](#keyboard) · [Safety](#safety) · [Develop](#develop-and-release)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
  <img src="docs/screenshots/home-light.png" alt="The start page: Copilot tasks, to-dos and every repository with its branch and changes" width="900">
</picture>

</div>

> [!NOTE]
> **Your code and data stay on your laptop.** Reef is a small local server on `127.0.0.1` that nothing
> else on the network can reach. It keeps its data in `~/.reef` and talks to GitHub and Jira only
> through your own `git`, `gh` and the Jira site you connect. It has no telemetry, no analytics, no
> crash reports, no account and no Reef cloud. Every version is built in public by GitHub Actions and comes through npm with provenance.
> Everything it sends anywhere is listed under [What leaves your machine](#what-leaves-your-machine).

## Why Reef

Reef started as a Git client and grew into the place a working day happens: what to review, what you
are building, what an agent changed, what is deployed — without hopping between a terminal, an IDE,
GitHub, Jira and a deploy dashboard.

- **Your whole desk on one page.** Every repository with its branch, changes and ahead / behind; the pull
  requests waiting for you; your Jira tickets and to-dos; what runs in each environment. Fetch, pull or
  push one repository or all of them.
- **Work inside a project, not just its history.** Browse every file (⌘P to jump to one), run the
  project's scripts, open terminals that stay alive while you move around, commit, branch, compare,
  stash, bisect and undo — all as tabs of one project page.
- **Made for reviewing agents' work.** Changes file by file with "Viewed" marks that stay until the diff
  changes, snapshots of every step, notes to send back, only what changed since your last look. Give
  GitHub Copilot a task and have it test the branch in a real browser.
- **Pull requests, tickets and deploys in reach.** Review, comment and merge pull requests; open the Jira
  ticket a branch or commit names; see which commit is live where and how far `main` has moved on.
- **Everything on your machine.** A small Node server on `127.0.0.1` calls your own `git` and `gh`, so your
  SSH keys, credential helper and company config just work. Nothing is deployed, nothing leaves the
  laptop except what you send to GitHub or Jira.
- **No setup to speak of.** One npm command installs it on macOS, Windows or Linux; it starts with your
  computer if you like and updates through npm. No clone, no build, no account.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/changes.png" alt="Reviewing changes file by file, with Viewed marks"></td>
    <td width="50%"><img src="docs/screenshots/copilot.png" alt="Giving a task to GitHub Copilot CLI and following its output"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Changes</b>: a file tree, diffs and "Viewed" marks, like a pull request</sub></td>
    <td align="center"><sub><b>Copilot</b>: give it a task, watch it run, review and undo it as one step</sub></td>
  </tr>
</table>

## Install

Needs Node.js 22.18+ and git. Works the same on macOS, Windows and Linux.

```bash
npm install -g @msirghi/reef
```

The package has no dependencies and no install scripts, so installing it runs nothing. It is built and
published by [GitHub Actions](.github/workflows/npm.yml) from the tagged commit, with provenance:
`npm audit signatures` checks that what you installed came from this repository. It installs from the
registry in your `.npmrc`, so a company npm mirror decides which versions get in.

Update with `reef update`, the Update button, or `npm install -g @msirghi/reef@latest`: all three ask
npm, so they see only what your registry offers.

Coming from a version before 1.2, installed with the old install script? Run `reef stop`, delete
`~/.git-desk/app` and the `reef` and `git-desk` commands in `~/.local/bin`, then install with npm. Your
settings move over by themselves on the first start (see [Update](#update)).

### Run

```bash
reef --root ~/work   # first time: the folder that holds your repos (saved)
reef                 # when it is not running
```

It prints a link and opens it. The link signs this browser in once, within ten minutes, and never carries the
token itself (a cookie kept for 30 days, renewed whenever you open Reef). After that `http://localhost:4321` is
enough — bookmark it. Running `reef` again while it is already running opens the page with a fresh link, once it
has checked that what answers on the port is this Reef.

On first run the app asks where your repositories are: press **Choose a folder…** (Finder / Explorer
opens), click one of the code folders it found on the computer, or type a path. Change them any time in
**Settings** (the gear on the home page); the picker reopens where you chose last time. Repos are found in
each folder and up to two levels below it.

| Flag            | Meaning                       |
| --------------- | ----------------------------- |
| `--root <dir>`  | Also scan this folder (saved) |
| `--port <port>` | Another port (default 4321)   |
| `--no-open`     | Do not open the browser       |
| `--autostart`   | Start Reef when you log in    |

Other commands: `reef version`, `reef stop`, `reef update`.

**Keep it running.** Turn on Settings → App → _Start Reef when I log in_ (or start it once with
`reef --autostart`) and it starts in the background (`--no-open`): a LaunchAgent on macOS
(`~/Library/LaunchAgents/dev.reef.plist`, started again if it crashes), an autostart entry on Linux,
`Reef.vbs` in the Startup folder on Windows. It is off until you turn it on: a new login item is what a
company's security tools look for.

**When it is not running**, the page shows **Start Reef**: with start at login on, a `reef://start` link that
Reef registers with the system (a small `Reef.app` in `~/.reef` on macOS, a `.desktop` handler on Linux, an
`HKCU\Software\Classes\reef` key on Windows). The browser asks once; the page opens Reef as soon as it
answers.

**Install as an app.** In Chrome or Edge, the install icon in the address bar, or the button in Settings.
It opens in its own window; Reef still has to be running (see above).

### Update

```bash
reef update
```

Or press **Update** in the app — on the start page or in **Settings → About**. Both run
`npm install -g @msirghi/reef@<version>` and restart the server. Reef asks npm for a new version once a
day. **What's new** in Settings → App lists the last five releases and what each one changed.

Your folders, "Viewed" marks and sign-in stay in `~/.reef`. Before 1.2 Reef was called git-desk and kept
them in `~/.git-desk`: 1.2 moves that folder, the browser's saved layout, the sign-in cookie, start at
login and the undo refs in your repositories (`refs/git-desk/` → `refs/reef/`) over by itself.

## Features

> Click a group to open it.

<details>
<summary><b>Start page and finding things</b> — every repo, your pull requests, to-dos, tickets and search</summary>

**Start page.** Pull requests waiting for your review, the longest waiting first, with how long. To-dos on
the left: write your own, or pick up the `TODO`, `FIXME` and `HACK` comments you added in code (only the
lines new on your branch). Any to-do, or a review note, can become a Jira issue in one click. Below them,
your pull requests with their checks and review, and your tickets. After a few hours away, **While you were
away** lists what needs you: reviews asked of you, failed checks, requested changes, changed tickets,
repositories behind origin, work left uncommitted for a day.

**Search.** The search box on the home page (⌘K or `/`) finds repositories by name, branch or path, and
commits in every repository by hash or message. Enter opens a repository, or starts a new branch from a
commit. It also runs actions: “push orders”, “fetch all”. On every other page ⌘K opens a list of actions —
fetch, pull, push, commit, new branch, open a pull request, go to a tab — for the repository you are in, and
jumps to any other repository.

**A ticket everywhere.** Type a ticket key (`PROJ-123`) in the search and pick **Everything about
PROJ-123**: the branches named after it (switch to one, or check it out from the remote), the pull requests
about it and the commits that mention it, in every repository. `PROJ-12` never matches `PROJ-123`. With Jira
set up, the ticket's summary and status are at the top.

**Find things.** ⌘U also searches the code of every repository (`git grep`, new files included). ⌘E lists the
files you worked with lately in every repository: Enter opens one in your editor, ⌥Enter its repository.
Star a repository (or press `s` on it) to keep it at the top of the start page; drag favorites (or ⌥↑ ⌥↓)
into the order you like. To-dos reorder the same way.

**Arrange the start page.** The grid button next to Settings: drag sections within or across the two
columns, or focus one and press ⌥↑ ⌥↓ (move), ⌥← ⌥→ (other column), h (hide or show). Every section can be
hidden but Repositories. **Reset** brings back the default; the layout is kept in this browser.

**Tabs.** Every repository and pull request you open gets a tab at the top, so you can keep several projects
open: ⌃Tab switches between them the last used first (hold ⌃, press Tab to move, let go to open), ⇧1…⇧9 jump
to a tab, ⇧← ⇧→ go to the previous or next, ⇧W closes it. ⌘U opens the search over any page; what you pick
opens in a new tab.

**Background fetch.** In Settings, fetch every repository every 5–60 minutes, so “behind” is current without
pressing Fetch.

**Clean up.** On the home page, delete merged branches in every repository at once. A repository whose
uncommitted changes are older than a day is marked.

**Look.** In Settings, light or dark (or as the system is), the size of code in diffs (11–18 px) and a zoom
for the whole interface (90–125%).

</details>

<details>
<summary><b>Reviewing changes</b> — a pull-request-style view of your working tree</summary>

**Changes** shows a file tree with a filter next to the diffs, like a GitHub pull request (drag the tree's
edge to resize it, or hide it); mark files as Viewed as you go — a file that changes again after you viewed
it is flagged. **Discard** puts one file back as it is in the last commit. **Compare** shows everything
between two commits or branches, or from a commit to now — say, all an agent changed since it started.

**Reviewing fast.** The bar at the top stays in view: back, the file you are reading, progress, **Next**
(marks the file viewed and goes to the next unviewed one), collapse all, hide whitespace changes, unified /
side by side, and **Commit…**. Keys: `n` next unviewed, `j` / `k` next / previous file, `v` viewed, `e`
collapse all, `w` whitespace, `s` side by side, `/` filter, `?` the list.

**Reading a diff.** Changed words inside a changed line are marked. `f` finds text in every diff (Enter /
⇧Enter step through the hits). Lock files, snapshots, build output and generated code start folded. Changed
images show before and after; Markdown files can be read rendered (the eye button). Between hunks, show 20
more lines or all of them; the unfold button in a file's header shows the whole file. ⌥-click a line number
(or the arrow button in the header) to open the file there in your editor — WebStorm, IntelliJ, VS Code,
Cursor or Zed, chosen in Settings. The clock button shows blame (who changed each line, uncommitted lines
included) and the file's history, each commit's change to it one click away.

**Worth a second look.** Above any list of changes (yours, a pull request, a comparison), Reef flags what
deserves a closer read: tests or test cases removed, checks silenced (`eslint-disable`, `@ts-ignore`,
`noqa`…), tests skipped or focused, dependencies, build or CI changed, something that looks like a secret,
and very large files. The **?** on a file copies its diff — or only the lines you selected — with a question
to the agent, ready to paste.

**Only what is new.** **Checkpoint** remembers the files as they are; **Since …** then shows only what
changed after it — the agent's next round, not everything again. On a pull request, pick **Since your last
review** or one commit at a time.

**Dependencies in plain words.** Above a `package.json` the changed packages read as
`react ^19.1.0 → ^19.2.0`, major bumps marked, each linked to its versions on npm; a lock file (pnpm, npm,
yarn) gets one line, such as "12 updated · 3 added", with the list a click away. In blame, **PR** next to a
commit opens the pull request that brought the line in.

**What a change can break.** **Affected** in the Changes bar (or the network icon on a JavaScript or
TypeScript file) lists the files that import the changed files and the tests to run: tests that import them
or are named after them, and — one step further — tests of the files that use them. Imports are followed by
path, with the `paths` aliases of the nearest `tsconfig.json` / `jsconfig.json`. **Run** starts the picked
tests with each package's own `test` script (one run per package in a monorepo), shown in Scripts.

**Small fixes in a review.** **Discard this part** on any hunk of an uncommitted change, and the pencil on a
file opens it in place (⌘S saves).

**Markdown** (in a repository) shows its `.md` files rendered: the README and docs, and the files agents work
from and write — `TASK.md`, `REVIEW_NOTES.md`, plans — even when git ignores them. The newest are at the top,
links between files open in the viewer, pictures load, and an open file follows edits as they happen.

</details>

<details>
<summary><b>Working with agents</b> — watch, take notes, snapshot every step, undo one</summary>

**Watch an agent work.** Changes updates by itself as files are saved. The clock button (or `l`) puts the
files changed last at the top, with how long ago; files changed in the last few seconds are outlined.
**Follow** opens and scrolls to each file the moment it changes.

**Notes for the agent.** Click a line number to leave a note; **Notes** in the bar lists them and copies them
all as one message (file, line, code and your note) to paste back to the agent, or saves them as
`REVIEW_NOTES.md` at the top of the repository (git ignores it, through `.git/info/exclude`) and copies a
short prompt that points the agent to it.

**Snapshots.** Changes → **Snapshots** keeps copies of your uncommitted files outside every branch — by hand,
or every 2–30 minutes (Settings) while an agent works. They form a timeline of the session: each step shows
what changed since the snapshot before, **Undo this step** takes just that step back, and any file can be
put back.

**A task per folder.** Stash → **New task in its own folder** makes a branch in a worktree next to the
repository, so a second agent works there without touching your files. **Compare** puts this folder next to
another task folder of the same repository (two agents' work side by side) and takes a file across.
**Clean up** removes task folders whose branch is merged, gone on the remote or whose issue is done, and
branches already merged.

**Review comments for the agent.** On a pull request, **For the agent** turns the unresolved review comments,
with their code, into one text to copy or save as `REVIEW.md`.

**The agent went quiet.** With notifications on (Settings → Notifications), Reef tells you when files in a
repository changed for a while and then stopped for 2 minutes: the agent has finished or is waiting for you.

</details>

<details>
<summary><b>GitHub Copilot CLI and testing a branch in a browser</b></summary>

**Copilot** (a tab in every repository) gives a task to
[GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/use-copilot-agents/use-copilot-cli)
(`npm install -g @github/copilot`, then run `copilot` once in a terminal to sign in). Write the task (⌘↵
starts it), or take your review notes as the task; continue the last conversation; run it here or in a new
task folder (a worktree) so your own files stay as they are. Choose what it may do without asking — it cannot
ask while it runs here:

| Mode               | Copilot CLI flags                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Edits and commands | `--allow-all-tools --deny-tool=shell(git push) --deny-tool=shell(rm) --deny-tool=shell(sudo)` (default) |
| Only edits         | `--allow-tool=write`                                                                                    |
| Everything         | `--allow-all-tools`                                                                                     |

The output shows as it comes; a snapshot is taken before and after, so a run is one step to review in Changes
and undo in **Snapshots**. A notification tells you when it finishes in the background. The start page lists
every task with its folder, branch and changed files. **Open in a terminal** starts Copilot in a Terminal
window in that folder for working with it by hand. The tab also lists the rule files Copilot reads
(`AGENTS.md`, `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md`).
`REEF_COPILOT` points to another `copilot` command.

**Test this branch** (on the Copilot tab, **Test** in Changes, or ⌘K) has Copilot try the branch in a browser
and report. Reef writes the task: the files changed since the base branch (uncommitted ones too), the
commits, the Jira ticket named in the branch, and the files that import the changed ones. **Uncommitted
changes only** narrows it to the files you have not committed yet. Read or change it, give the address where
the app runs (start it first), choose the browser, and start; the address and the browser are remembered per
repository. Copilot gets the browser for this run only (`--additional-mcp-config` with
[Playwright MCP](https://github.com/microsoft/playwright-mcp), fetched with `npx` the first time) and may run
commands, but writing files, `rm`, and git commands that change the branch are refused.

- **Test browser** (default): a Chrome profile of Reef's own (`~/.reef/test-browser`), kept between
  runs. **Open it to log in** opens it at the app: log in once, close the window, and every test is logged
  in. A profile is used by one Chrome at a time, so a test does not start while it is open.
- **Test browser, no MCP**: the same profile, for where MCP servers are not allowed. Copilot drives it with
  Playwright's command line ([`@playwright/cli`](https://github.com/microsoft/playwright-cli), through `npx`)
  in the terminal; its screenshots and logs go to the run's folder (`--add-dir`), and Reef closes the
  browser when the run ends.
- **My Chrome**: your own Chrome, with your sessions, through the
  [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)
  (`--extension`). On the first step Chrome asks which tabs to share. Copilot can then act as you on every
  site you are signed in to, without asking: use it with test accounts and a dev environment.

More in the dialog, all kept per repository:

- **Where the app runs**: save addresses by name (Local, Dev, Staging) and pick one with a click. **If nothing
  answers there, start it with** a script (`dev`, say): Reef starts it, waits up to two minutes for the
  address to answer, and stops it when the test ends.
- **Screen sizes**: desktop, phone (375×812) or both.
- **When it fails**: report and stop, or **fix and test again** up to 1–5 times. Each fix is an ordinary
  Copilot run that changes files (one step in Snapshots); the next test checks the problems the last one
  found first. The tab follows the loop from run to run.
- **My instructions**: your own notes for every test here (a test login, pages to always check), kept in Git
  Desk, not in git. They go at the end of the task, with the screen sizes.

The report ends every run: the verdict, each check ✅ or ❌, the problems with `file:line` and a screenshot
each, what the ticket asks that the code does not do, browser console errors, failed network requests and
accessibility gaps. Click a screenshot to see it full size (← → for the others, Esc or × to close). Runs are
kept in `~/.reef/test-runs` (the newest 200) with their screenshots: **Earlier tests** on the Copilot tab
lists them, and a report says how it compares with the last test of the branch. The last problems of a branch
are in its next task, to check first. From a report: **PR** posts it on the branch's open pull request, the
ticket button on its Jira ticket, **E2E tests** makes the passing checks Playwright end-to-end tests (as the
next Copilot task), and **Fix** makes the problems the next task.

**Test** on a pull request page tests someone else's pull request without touching your work: its latest
commit goes in a folder of its own next to your copy (branch `test/pr-<n>`, updated the next time when it has
no changes of its own), and the test opens there.

</details>

<details>
<summary><b>Commits, branches and history</b></summary>

**Committing.** **Commit…** commits the files you pick (all, only the viewed ones, or only some hunks of a
file: open it with ▸), can amend the last commit and push after. **Undo last commit** takes it back and leaves
its changes in the files. When a merge, rebase or cherry-pick stops on conflicts, Changes shows each conflict
side by side: use ours, theirs or both, then **Continue** (or **Abort**). **New pull request** on a branch
pushes it and opens the pull request, its title and description taken from the commits. Once the branch has an
open pull request, its number and title take that place: one click opens it.

**Commit messages.** In a repository that uses Conventional Commits, the commit dialog shows the types (the
files' guess first) and warns when the title does not follow the format or is long. On a branch with a ticket
in its name (`teq-123-login`), the message starts as `feat(TEQ-123): ` — the type the files suggest, the
ticket as the scope — when the repository's history writes them that way (or `TEQ-123: ` without Conventional
Commits). The type buttons keep the ticket. The ticket is found by your Jira projects, or by the ones in
recent commit messages.

**Checks** (next to Commit) run the project's own scripts — lint, tests, type checks — all at once before you
commit, and show which failed and why. The commit window says how they went. **Check before push**: Scripts →
**Before every push, run** a script; when it fails, nothing is pushed (Push, Commit and push, and new pull
requests).

**Commits** draws the graph of branches and merges (**All branches** for every branch; **Branch graph** draws
every branch with its merges, remembered per repository). Open a commit to its full message and diff, to
**Revert** it, or — one that is not on your branch — **Cherry-pick** it. **Rewrite from here** rewrites that
commit and the ones after it: drag to reorder, then keep, reword, squash, fixup or drop each one. Local changes
are put aside meanwhile. If a cherry-pick, revert or rewrite stops on conflicts, Changes shows them.

**Undo anything.** Commits → **Undo…** (or ⌘K) lists every move of the branch — commit, amend, rebase, reset,
pull — newest first. **Go back** returns there and keeps your uncommitted changes.

**Before the merge.** Compare opens with what merging into the base would do: how far the branch and the base
moved apart, the files changed on both sides and the ones that would conflict (worked out in memory, nothing
is touched). When new commits land on your upstream or on the base, Reef says so, on the desktop too with
notifications on; the base's lead shows next to the repository (`main +3`).

**Branches** lists local branches (how far ahead or behind, merged or not) and the ones only on the remote:
switch, check out, delete, or delete every merged one at once. **Tags**: create (with a message: annotated),
push, delete here or on the remote, and compare a tag with the one before it.

**Stash** stashes your changes (all files or some, new files included or not), lists stashes (look inside,
apply, delete) and the repository's worktrees. **Scripts** runs the project's `package.json` scripts (with
pnpm, yarn, bun or npm, from its lock file) and shows the output; `path:line` in the output opens in your
editor.

**Find when it broke.** On a commit, **Find when it broke** starts a bisect from the last commit that worked;
answer Works / Broken on each commit, or let a script decide.

</details>

<details>
<summary><b>Files, terminals, scripts and deployments</b> — the rest of a project, in the same window</summary>

**Files** (the first tab of a project) shows the whole working tree: a folder tree with a filter, the file
with highlighting, and **Search** for text across the project. ⌘P jumps to any file by name, from
anywhere in the project. The path above a file is a bar you can click, as in an IDE: each folder lists
what is in it, step into a subfolder or open a file (↑↓, Enter, ← for the folder above).

**Terminal** opens shells in the project's folder at the bottom of the page: several tabs, side by side
or stacked (`⌘\` splits), `` Ctrl+` `` to show or hide. They live in Reef, not in the page: go to another
project, reload, and they are still there. The arrow next to **Terminal** starts GitHub Copilot in one.

**Scripts** lists the project's `package.json` scripts: run one and read its output there, stop it, run
it again. **Before every push, run** picks the script that has to pass before Reef pushes.

**Deployments** (in the sidebar, and a tab in each project) shows what is deployed where, from
GitHub deployments: per environment the commit that runs there, when and by whom it went out, and how
many commits the base branch has moved on since.

**Open on any tab.** Right-click a project anywhere (the sidebar, the start page) to open it straight on
Files, Changes, Commits or any other tab. Settings → Repositories picks the tab a project opens on.

</details>

<details>
<summary><b>Pull requests</b> — review, comment, merge, without leaving the app</summary>

Needs the [GitHub CLI](https://cli.github.com), signed in with `gh auth login`; works with GitHub Enterprise
too. Reef never stores a GitHub token: it asks `gh`.

The list shows the ones waiting for your review, the ones you reviewed that are still open, and yours, with
checks, approvals and conflicts; filter it by repository, author, checks and drafts. Open one to review it on
the same screen as local changes, comment on lines, then **Review** posts the summary, the verdict (comment,
approve, request changes) and every line comment to GitHub at once. **Suggest a change** in a line comment
proposes new text for the line; a suggestion from someone else has **Apply locally** when the pull request's
branch is checked out here.

- Ask for reviews (again), remove a request, add or remove labels.
- **Check out** switches your local copy to the pull request's branch.
- Reply to a thread or resolve it; see the checks and read the log of a failed GitHub Actions job;
  **Re-run failed** for failed jobs.
- Edit the title and description, the conversation (comments not on a line), **Ready for review** / **Back to
  draft** / **Close** / **Reopen**.
- **Merge** (squash, merge commit or rebase, and delete the branch).
- **Issues** (home page) lists the issues assigned to you and opens new ones.

**Your pull requests, as they move.** Checks failing or passing, an approval, a request for changes, a new
comment from someone else, a review asked of you: Reef says so in the app, and on the desktop with
notifications on (Settings). Your pull requests show how many review threads are still unresolved.

</details>

<details>
<summary><b>Jira</b> — your tickets next to your repositories</summary>

Connect Jira Cloud in **Settings → Jira**: your site (`your-team.atlassian.net`), email and an
[API token](https://id.atlassian.com/manage-profile/security/api-tokens). Safest is **Create API token with
scopes**, for Jira, with `read:jira-work`, `write:jira-work` and `read:jira-user` and an expiry date: a token
without scopes can also act as you in Confluence and the rest of Atlassian. The start page becomes a dashboard:
your tickets on the left (current sprint or all open; in board order, grouped by status, by priority or
recently updated), your repositories on the right.

- **Keys link everything.** `PROJ-123` in a branch name, commit or pull request title links it to the issue: a
  chip with its status shows on the repository, the branch and the pull request.
- **Start an issue.** Open it, pick the repository and press Start: a branch `PROJ-123-short-title` from the
  latest base branch, or its own folder (a worktree) for an agent, plus `TASK.md` with the issue for the agent
  (git ignores it). The issue moves to In Progress.
- **Hand it to an agent.** Copy the issue as Markdown, or save it as `TASK.md` in the repository.
- **Commits** start with `PROJ-123: ` on the issue's branch, and you are told when the key is missing.
- **Pull requests** opened here get the key and summary as their title and a link to the issue; the issue gets
  a link back and moves to In Review. Merging here moves it to Done. The statuses are set in Settings.
- **Subtasks and linked issues** show in the issue panel; click one to open it.
- **Post an update**: a comment on the issue written from the commits and pull requests of its branches. You
  edit it before it goes.
- **Open any ticket** from the start page search or ⌘K on any page: type `PROJ-123`, just `123`, or words from
  its title.

The token is kept in the macOS keychain, or the system keyring on Linux (`secret-tool`); where there is none,
as on Windows, in `~/.reef/jira.json`, readable by you only. It is sent only to your `*.atlassian.net` site,
or for a token with scopes to Atlassian's API address for that site (`api.atlassian.com/ex/jira/<cloud id>`,
found on the first call), and never after a redirect.

</details>

<details>
<summary><b>What each button does in git</b></summary>

| Action                | Git                                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fetch                 | `git fetch --all --prune`                                                                                                                                                  |
| Pull                  | `git pull --ff-only` — never creates a merge commit                                                                                                                        |
| Push                  | `git push`, or `git push -u origin HEAD` for a new branch                                                                                                                  |
| Branch from a commit  | `git switch -c <name> <hash>` (fetches first if the commit is not local)                                                                                                   |
| Changes               | `git diff HEAD` plus untracked files                                                                                                                                       |
| Commit…               | `git commit -- <files>`; with hunks, built in a separate index so nothing else staged goes in                                                                              |
| Undo last commit      | `git reset --soft HEAD~1` — the changes stay in the files                                                                                                                  |
| Switch / Check out    | `git switch <branch>` / `git switch --track origin/<branch>`                                                                                                               |
| Delete merged         | `git branch -d` for each branch merged into the base                                                                                                                       |
| Continue / Abort      | `git commit --no-edit` (merge) or `git <rebase\|cherry-pick> --continue`; `--abort`                                                                                        |
| New pull request      | push, then `gh pr create`                                                                                                                                                  |
| Merge                 | `gh pr merge --squash\|--merge\|--rebase`                                                                                                                                  |
| Cherry-pick / Revert  | `git cherry-pick <hash>` / `git revert --no-edit <hash>`                                                                                                                   |
| Rewrite from here     | `git rebase -i --autostash <parent>` with your plan as the todo list, no editor                                                                                            |
| Stash changes         | `git stash push [-m <message>] [--include-untracked] [-- <files>]`                                                                                                         |
| Checkpoint            | a commit of the files as they are, under `refs/reef/checkpoint` (linked worktrees use `refs/worktree/reef/checkpoint`)                                                     |
| Reviewers / labels    | `gh pr edit --add-reviewer\|--remove-reviewer\|--add-label\|--remove-label`                                                                                                |
| Undo… / Go back       | `git log -g` (the reflog) / `git reset --keep <hash>`                                                                                                                      |
| Discard this part     | `git apply -R` of that hunk                                                                                                                                                |
| Undo this step        | `git apply -R` of the diff between the snapshot before and that one                                                                                                        |
| Checks                | `<runner> run <script>` for each script you tick, side by side                                                                                                             |
| Clean up task folders | `git worktree remove` (never with uncommitted files), then `git branch -d` / `-D`                                                                                          |
| Snapshot              | a commit of the files under `refs/reef/snapshots` (linked worktrees keep their own refs under `refs/worktree/reef/`); restore: `git restore --source=<snapshot> -- <file>` |
| New task              | `git worktree add -b <branch> ../<repo>--<branch>`                                                                                                                         |
| Tags                  | `git tag [-a -m]`, `git push origin refs/tags/<tag>`, `git tag -d` / `git push origin :refs/tags/<tag>`                                                                    |
| Find when it broke    | `git bisect start <bad> <good>`, `good` / `bad` / `skip`, `run <runner> run <script>`, `reset`                                                                             |
| Re-run failed         | `gh run rerun <run> --failed`                                                                                                                                              |
| Ready / draft / close | `gh pr ready [--undo]`, `gh pr close`, `gh pr reopen`                                                                                                                      |
| Apply a suggestion    | replaces those lines in the file; you commit it                                                                                                                            |

Anything git refuses (diverged branches, conflicts with uncommitted work, no network) shows as a short
message; sort those out in the terminal.

</details>

## Keyboard

Everything works without the mouse. The focus ring shows only when you use the keyboard.

| Where                                 | Keys                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Any list                              | ↑ ↓ or j k to move, Home / End, Enter to open. ↓ starts on the list when nothing is focused                    |
| Repository on the start page          | f fetch · p pull · ⇧P push                                                                                     |
| Branches                              | Enter switches to the branch, Delete asks to delete it                                                         |
| File tree and commit dialog           | ← → fold and unfold folders and hunks, Space ticks a file                                                      |
| Repository page                       | ← → or 1–7 switch tabs, u back to all repositories                                                             |
| Pull request, pull requests, settings | u goes back                                                                                                    |
| Dialogs                               | Tab stays inside, Esc closes, the focus returns to what opened it                                              |
| Everywhere but the start page         | ⌘K actions                                                                                                     |
| Everywhere                            | ⇧⌫ back to the start page · g h start page · g t write a to-do · g p pull requests · g i issues · g s settings |
| Tabs                                  | ⇧1…⇧9 a tab by its place · ⇧← ⇧→ previous / next · ⇧W close · ⌃Tab the last used first, as in JetBrains IDEs   |
| Search and files                      | ⌘U search from any page · ⌘E recent files                                                                      |

Lists are repositories, pull requests, commits, branches, stashes, scripts and files. Review keys are under
**Reviewing changes** in [Features](#features).

## Safety

Reef is meant to be safe on a work laptop. It is open source under the [MIT license](LICENSE), so
anyone can read exactly what it does.

### What leaves your machine

This is the complete list. Reef has no telemetry, analytics, crash reports, account or server of its
own.

| Where to                                                  | When                                                                                         | How                                                                                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Your repositories' remotes                                | When you fetch, pull or push, or on a timer if you turn on background fetch (off by default) | Your own `git`, with your SSH keys and credential helper                                                                         |
| GitHub (github.com or your company's GitHub Enterprise)   | Pull requests, issues, Copilot tasks                                                         | Your own `gh` CLI. Reef never sees or stores a GitHub token                                                                      |
| Your Jira site (`https://*.atlassian.net`)                | Only if you connect Jira in Settings                                                         | HTTPS with your API token, to that site (or Atlassian's API address for it, for a scoped token) only, never following a redirect |
| Your npm registry, and GitHub releases of this repository | Once a day, and when you press Check for updates or Update                                   | `npm view` for the latest version, and the release notes for What's new. Nothing about you or your repos is sent                 |
| GitHub Copilot                                            | Only when you give Copilot a task                                                            | Your own `copilot` CLI, under your own Copilot license                                                                           |
| npm registry                                              | Only when you test a branch in a browser                                                     | `npx` downloads the Playwright MCP package, with install scripts off                                                             |

Your code, diffs, commit messages, to-dos, "Viewed" marks and settings stay in your repositories and in
`~/.reef`. No Reef service receives them, because there isn't one.

### Checking it yourself

For a security review:

- **Nothing listens on the network.** The server binds to `127.0.0.1` only
  ([`server/http/server.ts`](server/http/server.ts)). `lsof -iTCP -sTCP:LISTEN | grep node` shows
  `127.0.0.1:4321`, never `*:4321`.
- **Every HTTP request the server makes is in two files**: the update check in
  [`server/app/update.ts`](server/app/update.ts) and Jira in [`server/jira/client.ts`](server/jira/client.ts).
  `grep -rn "fetch(" server` finds them, plus two to `localhost`: the sign-in check and the test
  run's "is the app up yet". Everything else goes through `git`, `gh`, `copilot`, `npm` or `npx`, which you
  already trust and configure.
- **The page loads no code from the web.** Its Content-Security-Policy allows scripts only from Reef
  itself, and fonts and icons are bundled. A picture from the web in a README or pull request loads only
  when you click it.
- **Every version can be traced to its commit.** It is built by GitHub Actions from a tagged commit and
  published with provenance; `npm audit signatures` checks it. It goes out only after the maintainer
  approves it with two-factor authentication (see _Updates through npm_ below).

### How it is protected

- **Local only.** Listens on `127.0.0.1` only and accepts only `localhost` / `127.0.0.1` as the Host (blocks
  DNS-rebinding pages).
- **Signed-in browsers only.** Every API call needs the token cookie (`HttpOnly`, `SameSite=Strict`); writes
  also need an `X-Reef` header and a JSON body, which no other site can send without a CORS preflight. A
  request whose `Sec-Fetch-Site` is not `same-origin` is refused, so a page on another localhost port (which
  counts as the same site for cookies) gets nothing either. The sign-in link works once, for ten minutes.
- **Careful with your files.** Git runs without a shell and never waits for a password prompt. File paths are
  checked to stay inside the repository before a file is read or opened. Reef never starts a repository's
  `core.fsmonitor` program or diff `textconv` drivers, and what it does in the background (fetch, snapshots)
  runs no hooks and skips repositories whose `.git` belongs to another user.
- **No shell reads your text.** Scripts, Copilot and the test browser start with their arguments kept apart,
  on Windows too (npm and pnpm shims run through Node, any other `.cmd` gets every argument escaped), so a
  task or a script name with `&` or a line break stays text.
- **A strict page.** The app is served with a Content-Security-Policy: scripts only from Reef itself, never
  inline, and no other site may frame it (in `pnpm dev` too, with a nonce for Vite's own scripts). Markdown and Jira text is sanitized as well. A picture from the web
  in a README or pull request is not loaded until you click it, and then without a referrer.
- **Your data stays in `~/.reef`** (`0700`): `config.json`, `reviewed.json`, `token`, `jira.json`, all `0600`. The
  Jira token is kept in the system's keychain where there is one, so no file holds it in plain text.
  `reef reset-token` signs every browser out; run `reef` to sign in again.
- **Copilot's modes are guard rails, not a sandbox.** "Only edits", the default, runs no command at all; the fix
  after a test runs that way too, since its report comes from a web page. "Edits + commands" refuses network
  tools (`curl`, `ssh`, `gh`…), shells, interpreters, `npx`, `rm` and `sudo` by name. That stops a slip, not a
  task meant to do harm: a package script still runs, with all you can do. Give Copilot tasks whose text you
  wrote or read through, never one pasted from an issue or a page you have not read. Packages fetched with
  `npx` for the test browser never run install scripts.
- **Updates through npm.** `reef update` and the Update button run `npm install -g` from the registry
  in your `.npmrc`, so a company mirror decides which versions you can get, and npm checks each package
  against its hash. Reef never goes back to an older version. A version is built by
  [GitHub Actions](.github/workflows/npm.yml) from its tag, with no npm token anywhere (trusted
  publishing), and only staged: it is published once the maintainer approves it with 2FA.

## Develop and release

```bash
pnpm install
pnpm dev                # API on :4321 (restarts on change) + Vite UI on :5180
pnpm release            # patch; or: pnpm release minor | major
```

Use the link the API prints, with port 5180. `REEF_HOME=/some/dir` keeps a separate config for testing.

`pnpm test` runs the server tests (`node --test`, in `test/`) and the UI tests (Vitest, next to the code in
`src/`). How UI code is written: [docs/REACT_CODING_STANDARDS.md](docs/REACT_CODING_STANDARDS.md).

`pnpm release` (from a clean `main`) bumps the version, checks that the package builds, commits, tags
`vX.Y.Z`, pushes and makes a GitHub release whose text lists what changed for users (Reef shows it in
**What's new**). The pushed tag starts [`.github/workflows/npm.yml`](.github/workflows/npm.yml): it
type-checks and tests that commit, builds `release/reef` — the server bundled into one `reef.mjs` plus the
built UI, no dependencies — and stages it on npm as `@msirghi/reef` with provenance, through trusted
publishing. Approve it with 2FA to publish it:

```bash
npm stage list @msirghi/reef
npm stage approve <id>
```

Installed copies see it within a day. `pnpm bundle` builds the package without releasing.

| Path               | What                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `server/`          | One folder per domain (`git/`, `repos/`, `github/`, `jira/`, …), in layers: see `docs/SERVER_CODING_STANDARDS.md`     |
| `shared/types/`    | What the API returns, one file per domain                                                                             |
| `src/`             | React UI: `features/` (one folder per feature), `ui/` (components), `lib/` (api, storage, utilities), `app/` (wiring) |
| `scripts/`         | `bundle.mjs` (the npm package), `release.mjs` (version, tag and release notes)                                        |
| `docs/screenshots` | The pictures in this README, taken on demo repositories                                                               |

The clickable design prototype the UI was chosen from (variants A–D) lives on the `prototype/ui-variants`
branch.

## License

[MIT](LICENSE) © Sirghi Mihail
