# Developing and releasing Reef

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

The README pictures are taken on a made-up company's repositories, in a folder of their own, so no real
code or account shows (Google Chrome, port 4400):

```bash
pnpm bundle && node scripts/demo/make.mjs /tmp/reef-demo
sh scripts/demo/run.sh /tmp/reef-demo        # in another terminal
node scripts/demo/shoot.mjs /tmp/reef-demo   # writes docs/screenshots/*.png
```

| Path               | What                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `server/`          | One folder per domain (`git/`, `repos/`, `github/`, `jira/`, …), in layers: see `docs/SERVER_CODING_STANDARDS.md`     |
| `shared/types/`    | What the API returns, one file per domain                                                                             |
| `src/`             | React UI: `features/` (one folder per feature), `ui/` (components), `lib/` (api, storage, utilities), `app/` (wiring) |
| `scripts/`         | `bundle.mjs` (the npm package), `release.mjs` (version, tag and release notes)                                        |
| `docs/screenshots` | The pictures in this README, taken on demo repositories                                                               |
| `scripts/demo/`    | Makes those demo repositories, runs Reef on them with stand-ins for `gh` and `copilot`, and takes the pictures        |

The clickable design prototype the UI was chosen from (variants A–D) lives on the `prototype/ui-variants`
branch.
