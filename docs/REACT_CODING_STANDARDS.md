# React coding standards — Reef UI

> Applies to everything under `src/`. New code follows these rules; existing code moves to them
> when it is touched (see [Where we are today](#16-where-we-are-today)). Review checks them, and
> so should an agent editing the UI.

The UI is React 19 + TypeScript (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`), built by
Vite, styled with Tailwind 4. It talks only to the local server in `server/`; the types both sides
share live in `shared/types/` (one file per domain, imported from `shared/types/index.ts`). The
server has its own guide: [SERVER_CODING_STANDARDS.md](SERVER_CODING_STANDARDS.md).

---

## 1. Commits

[Conventional Commits](https://www.conventionalcommits.org/): `<type>: <subject>`, then a body
when the change needs a _why_.

| Type       | When                                       |
| ---------- | ------------------------------------------ |
| `feat`     | Something a user can see or do that is new |
| `fix`      | A bug fixed                                |
| `refactor` | Code restructured, behaviour unchanged     |
| `test`     | Tests added or changed                     |
| `docs`     | Documentation                              |
| `chore`    | Dependencies, build, release               |
| `style`    | Formatting only                            |

**Release notes are built from the `feat` and `fix` commits only** (`scripts/releaseNotes.mjs`): the
subject without its prefix, and the **first paragraph** of the body. They are what GitHub shows
and what Settings → _What's new_ lists, so both are written for the person using Reef: what
they get, not what the code does. Module names, hooks and files go in the later paragraphs,
which stay in Git. `refactor`, `test`, `docs`, `chore` and merges never reach the notes.

```
feat: the branch's open pull request beside its name
fix: toasts that come together share one
refactor: split the HTTP API into a route table and per-domain routers
```

- Lower case, no scope, no full stop, under ~72 characters.
- `feat` / `fix`: a phrase about the result. Other types: imperative ("split", "add", "move").
- One logical change per commit; `pnpm test`, `pnpm type-check` and `pnpm lint` pass on each.

---

## 2. Directory structure — by feature

Code is organised by **feature**, not by file type. Each feature is a folder whose `index.ts` is
its only public surface.
`test/clientBoundaries.test.ts` keeps it so: it fails when code sits outside `features/`, `ui/`,
`lib/` and `app/`, when a feature or the app reaches past another feature's `index.ts`, when `ui/`
or `lib/` imports a feature or the app, and when two features depend on each other.

```
src/
├── main.tsx                # mounts <App/>; nothing else
├── App.tsx                 # the shell: providers, layout, the page table — no feature logic
├── app/                    # app-wide wiring
│   ├── DeskContext/        # the desk state every page reads: useDeskContext()
│   └── routes.ts           # page id → component
├── features/
│   ├── repo/               # a repository's page: changes, commit, sync
│   │   ├── components/
│   │   │   ├── CommitBox/
│   │   │   │   ├── CommitBox.tsx
│   │   │   │   ├── useCommitBox.ts
│   │   │   │   └── index.ts
│   │   │   └── ...
│   │   ├── hooks/          # used by 2+ components of this feature; one folder each
│   │   ├── utils/          # pure functions of this feature; one folder each, with tests
│   │   ├── types.ts
│   │   └── index.ts
│   ├── review/  files/  pulls/  jira/  copilot/  terminal/  settings/
│   ├── home/  search/  deployments/  todos/  branches/  commits/  stash/  snapshots/
│   └── navigation/  update/  scripts/  compare/  bisect/  impact/  undo/
├── ui/                     # the component library: no feature knowledge
│   ├── Button/  Dialog/  Confirm/  Empty/  Skeleton/  Toasts/  Count/  DiffView/ ...
│   └── README.md           # what is there and how to use it
└── lib/                    # app-wide hooks and pure utilities; one folder per module
    ├── api/                # the only module that calls the server
    ├── storage/            # the only module that touches localStorage
    ├── useDialog/  useListNav/  usePageKeys/
    └── worddiff/  graph/  time/  format/ ...
```

`shared/` at the repository root stays what it is: types shared with the server. The UI's own
reusable code is `src/ui/` (components) and `src/lib/` (hooks, utilities) — two names, so nothing
is confused with the root `shared/`.

### Rules

- **Features do not import from each other's internals.** A feature imports another feature only
  through its `index.ts`, and only for something it exposes on purpose (a chip, a panel). Shared
  state goes through `app/DeskContext`; shared pieces move to `ui/` or `lib/`.
- **`ui/` and `lib/` never import from `features/` or `app/`.**
- **Every component lives in its own folder** named after it, with an `index.ts` (§4).
- **Every hook and utility module that is not private to one component lives in its own folder**
  with an `index.ts` and, for utilities, its test.
- **The server is called only from `lib/api`.** No `fetch` in components or feature hooks.
- **`localStorage` is used only through `lib/storage`** (typed key, JSON, fallback, same-tab and
  cross-tab change events).

---

## 3. Hooks own the logic

Components render. Hooks hold state, effects, data loading, handlers with logic, derived values,
subscriptions (SSE, WebSocket, timers) and storage.

A component may: destructure props, call hooks, decide what to render, wire handlers to JSX.

```tsx
// ✅ the hook owns the logic
function useStashRow(stash: Stash) {
  const { toast } = useDeskContext()
  const [open, setOpen] = useState(false)
  const drop = () => api.dropStash(stash.repoId, stash.index).then(() => toast('Stash dropped'))
  return { open, toggle: () => setOpen((o) => !o), drop }
}

export function StashRow({ stash }: StashRowProps) {
  const { open, toggle, drop } = useStashRow(stash)
  return (/* JSX only */)
}

// ❌ effect and request inside the component
export function StashRow({ stash }: StashRowProps) {
  const [files, setFiles] = useState<FileChange[]>([])
  useEffect(() => { api.stashFiles(stash.repoId, stash.index).then(setFiles) }, [stash])
  // ...
}
```

### Loading data

Use the shared `useApi` hook (from `lib/api`) for every request a component needs:

```ts
const { data, error, loading, reload } = useApi((signal) => api.branches(repo.id, { signal }), [repo.id])
```

It cancels the request when the inputs change or the component goes away, so a slow answer for
an old repository never overwrites the current one. Hand-written `useEffect` + `.then(setState)`
for a request is not allowed in new code.

### Where hooks live

| Used by                      | Lives in                                             |
| ---------------------------- | ---------------------------------------------------- |
| One component                | That component's folder: `CommitBox/useCommitBox.ts` |
| 2+ components of one feature | `features/<f>/hooks/useX/useX.ts` + `index.ts`       |
| Several features             | `lib/useX/useX.ts` + `index.ts`                      |

Size is never a reason to skip the folder once a hook leaves its component.

---

## 4. Components

**Every component has its own folder** named exactly like it (PascalCase):

```
CommitBox/
├── CommitBox.tsx        # the component — JSX
├── useCommitBox.ts      # its logic
├── types.ts             # its props and types, if more than a couple
├── CommitBox.test.tsx   # its test
└── index.ts             # export { CommitBox } from './CommitBox'
```

- Import a component from its folder (`'../CommitBox'`), never from the `.tsx` inside it.
- `index.ts` exports the component only. Its hook and types stay private unless another component
  genuinely needs them — then they move up to the feature's `hooks/` or `types.ts`.
- **Sub-components are components**: a sub-component gets a folder nested inside its parent's.
  The one exception: a private piece used only in one file, a few lines of JSX with no state of
  its own, may stay in that file while the file is under the size cap.
- Utilities private to a component go in a `utils/` folder inside it, with `utils.test.ts`.

### Size

- **300 lines per component file is a hard cap.** Past ~150, look for a sub-component to extract.
- A file over 300 lines is split before anything else is added to it.

### Single responsibility

Split when a component renders two sections that change for different reasons, when several props
apply to only part of its JSX, or when JSX nests deeper than ~4 levels.

### Props

- A named `interface XProps` for every exported component; no inline object types in the signature.
- About 6 props at most. More means a data object, or a component that does too much.
- Do not pass `desk` (the whole app state) down as a prop. Read what you need from `useDeskContext()`.
- A finite set of values comes from its type (§5), never a bare string literal at the call site
  when a named constant exists.

---

## 5. Finite sets of values

TypeScript `enum` is not available: the project compiles with `erasableSyntaxOnly` (the server's
`.ts` files run in Node without a build step). Use string-literal unions, and an `as const` object
when the values are listed, iterated or labelled:

```ts
// wire types shared with the server: a union in shared/types/
export type SyncOp = 'fetch' | 'pull' | 'push'

// in the UI, when you need the list or a label for each
export const SYNC_OPS = ['fetch', 'pull', 'push'] as const satisfies readonly SyncOp[]

export const SYNC_LABEL: Record<SyncOp, string> = {
  fetch: 'Fetch',
  pull: 'Pull',
  push: 'Push',
}
```

- Label and icon maps are `Record<Union, …>`, so adding a value fails to compile until every map
  handles it.
- Values that cross the network are defined once, in `shared/types/`. The UI never redefines them.
- `switch` over a union ends with an exhaustiveness check (`const _: never = value`) when the
  cases must cover every value.

---

## 6. Types

| Scope                      | Where                               |
| -------------------------- | ----------------------------------- |
| One component              | Its folder (`types.ts`) or its file |
| One feature                | `features/<f>/types.ts`             |
| Several features (UI only) | `src/lib/types.ts`                  |
| Shared with the server     | `shared/types/`                     |

- **No `any`.** Use `unknown` and narrow it.
- `interface` for object shapes, `type` for unions, intersections and aliases.
- `import type` for types (enforced by `verbatimModuleSyntax`).
- Data parsed from `localStorage`, `JSON.parse` or an event is `unknown` until checked.

---

## 7. Imports

Groups, a blank line between them, alphabetical inside a group:

```ts
// 1. React
import { useState } from 'react'

// 2. Packages
import { GitBranch } from 'lucide-react'

// 3. Types shared with the server
import type { Branch } from '../../../../shared/types/index.ts'

// 4. App-wide: lib, ui, app
import { api, useApi } from '../../../../lib/api'
import { Button } from '../../../../ui/Button'

// 5. This feature
import { useBranchFilter } from '../../hooks/useBranchFilter'

// 6. This folder
import { useBranchRow } from './useBranchRow'
```

- No re-exporting of packages (no `lib/icons` that re-exports `lucide-react`).
- When the relative paths get long, we add a Vite/TS alias (`@/` → `src/`) in one change for the
  whole tree; until then, relative paths.

---

## 8. Performance

Measure first; optimise only what the React Profiler shows as slow.

- `useMemo` for real work (filtering or sorting long lists, parsing a diff) or for a value that is
  another hook's dependency. Not for property access.
- `useCallback` when a function is a dependency of another hook or a prop of a memoised child.
- `memo` rarely, and only with a measurement. Diff rows and file trees are the usual candidates.
- Long lists (diffs, logs, trees) render what is visible or cap what they show; they never
  render thousands of rows at once.

---

## 9. Errors, loading, empty

- Every view that loads data shows each state: loading (`Skeleton`), failed (a message and a way
  to retry), empty (`Empty`), and the data.
- Hooks return the error; the component decides how to show it. A failed action shows a toast
  with the server's message.
- **No empty `catch {}`.** A caught error is shown, logged, or the `catch` says in a comment why it
  is safe to ignore (`catch { /* no origin remote: nothing to show */ }`).
- Each page is wrapped in an error boundary (`ui/ErrorBoundary`), so one broken panel does not
  blank the whole app.

---

## 10. Styling

- **Tailwind classes only.** No CSS modules, no styled-components.
- Colours, radii and fonts come from the tokens in `src/index.css` (`@theme`): `bg-surface`,
  `text-ink2`, `border-line`, `bg-acc-soft`… No arbitrary hex values (`text-[#333]`), so the light
  and dark themes keep working.
- `style={{ … }}` only for values computed at runtime: a width in %, an indent by depth, a panel
  size, a colour that comes from data (a label's colour). Never for static styling.
- Conditional classes: a template string, or a small `cx(...)` from `lib` if it gets busy. No new
  dependency for it.

---

## 11. Testing

| What                                | How                                              |
| ----------------------------------- | ------------------------------------------------ |
| Pure logic (`lib`, feature `utils`) | `node --test`, next to the code or in `test/`    |
| Hooks                               | Vitest + `renderHook` from React Testing Library |
| Components                          | Vitest + React Testing Library + `user-event`    |

- Test what the user sees and does (roles, names, text), not state or implementation details.
- A bug fix comes with a test that fails without it.
- `pnpm test` runs everything.

Vitest (jsdom) runs `src/**/*.test.{ts,tsx}`; `node --test` runs `test/`. `pnpm test` runs both.

---

## 12. Accessibility

Reef is driven from the keyboard as much as by mouse; that is a feature, not a nice-to-have.

- **Semantic elements first**: `button` for actions, `a` for navigation, `nav`, `ul/li`, `table`
  for tables. `role="button"` on a `div` is a last resort and needs `tabIndex={0}` and Enter/Space.
- **No interactive element inside another** (`button` inside `button`, or inside a `role="button"`
  row). Put the row's own action on its title, and the other buttons next to it.
- **Dialogs** use `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and the `useDialog` hook
  (focus inside, Tab stays inside, Esc closes the top one, focus returns to the opener). Docked
  panels that leave the page usable (the terminal, the issue panel) are not dialogs.
- **Focus ring**: the global `:focus-visible` rule in `src/index.css` draws it. Do not remove
  outlines per component.
- **Lists navigated with arrows** use `useListNav` and `data-nav`; page shortcuts use
  `usePageKeys`; every shortcut is listed in the shortcut sheet.
- Every input has a label (visible, or `aria-label` when the context makes it obvious).
- Icon-only buttons have an `aria-label` (the tooltip is not enough).
- Status that changes on its own (sync finished, tests running) uses `role="status"`; streaming
  output (terminal, Copilot) is not inside a live region until it is complete.

---

## 13. Exports

- Named exports only, for components, hooks and functions. No `export default`.
- `index.ts` re-exports only what is public:

```ts
// features/review/index.ts
export { Review } from './components/Review'
export type { ReviewScope } from './types'
```

---

## 14. Naming

| What                         | Convention                                                  |
| ---------------------------- | ----------------------------------------------------------- |
| Component                    | `PascalCase/PascalCase.tsx` + `index.ts`                    |
| Component's own hook / types | inside its folder: `useCommitBox.ts`, `types.ts`            |
| Component's own utilities    | `CommitBox/utils/utils.ts` + `utils.test.ts` + `index.ts`   |
| Shared hook                  | `useCamelCase/useCamelCase.ts` + `index.ts`                 |
| Utility module               | `camelCase/camelCase.ts` + `camelCase.test.ts` + `index.ts` |
| Constant list / label map    | `SCREAMING_SNAKE` (`SYNC_OPS`, `SYNC_LABEL`)                |
| Test                         | same name with `.test`, same folder                         |

Words follow the app: the UI says _repository_, _pull request_, _review_, _snapshot_; the code
uses the same words.

---

## 15. Checklist

Before a UI change is done:

- [ ] Logic (state, effects, requests, handlers) is in a hook, not in the component
- [ ] Requests go through `lib/api` and `useApi`; storage through `lib/storage`
- [ ] Every component file is under 300 lines
- [ ] Every component has its own folder with `index.ts`; shared hooks and utils too
- [ ] No import from another feature's internals; `ui/` and `lib/` import no feature
- [ ] Finite sets are unions with `Record` maps; nothing redefines `shared/types/`
- [ ] No `any`; `import type` for types
- [ ] Props have a named interface; ~6 props at most; no `desk` passed down
- [ ] Imports grouped: React → packages → shared types → lib/ui/app → feature → folder
- [ ] `useMemo` / `useCallback` / `memo` only where measured
- [ ] Loading, error and empty states are shown; no empty `catch {}`
- [ ] Tailwind tokens only; `style` only for runtime values
- [ ] Named exports only
- [ ] Tests for the logic and the behaviour changed
- [ ] Keyboard works; dialogs use `useDialog`; icon buttons and inputs are labelled
- [ ] `pnpm test`, `pnpm type-check`, `pnpm lint` pass

---

## 16. Where we are today

Updated on 18 December 2026. These are the remaining gaps in the clean-up plan.

| Rule                             | Today                                                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| By feature, folder per component | Feature folders now also cover review, copilot, deployments, navigation, pulls, search, settings, terminal and todos. Smaller legacy modules move as they are touched.                                                   |
| 300-line cap                     | All production TSX files are under 300 lines; `test/uiStructure.test.ts` enforces the cap.                                                                                                                               |
| Logic in hooks, `useApi`         | Review, terminal, search, branch testing, deployments, sidebar, pulls and todos have feature-specific hooks. Search debounces input and loads through `useApi`; terminal lifecycle and polling retain their own effects. |
| No `desk` prop drilling          | Done in step 4: `useDeskContext()` everywhere                                                                                                                                                                            |
| `lib/storage` only               | Done in step 6: every read and write goes through `lib/storage` (`readStored`, `writeStored`, `useStored`, `storedValue`, with parsers); no direct `localStorage` / `sessionStorage` call is left                        |
| No empty `catch {}`              | Done in step 6: none left; every `catch` falls back with a comment saying why, and silent `.catch(() => {})` loaders moved to `useApi`                                                                                   |
| Error boundary per page          | none                                                                                                                                                                                                                     |
| Component and hook tests         | Vitest and React Testing Library cover keyboard navigation, review, search, branch test forms, deployment retry, repository rows, review submission, todo editing and terminal layout.                                   |
| a11y lint                        | `jsx-a11y` not enabled; turning it on reports ~100 warnings (role on non-interactive elements, click without key handlers)                                                                                               |
| Routing                          | A table: `app/routes` reads and writes the hash (`parseHash`, `hashOf`) and maps each page to what it draws and how wide (`PAGES`)                                                                                       |
| Already met                      | no `any`, no `export default`, Tailwind tokens, `useDialog` focus trap, global focus ring                                                                                                                                |

Steps 4 (`useApi`, `DeskContext`), 5 (the component library, feature folders, the route table) and
6 (`lib/storage`, no empty `catch`) are done. The component size cap and regression tests are in place. Smaller legacy modules, page error boundaries and accessibility lint remain for incremental clean-up.
