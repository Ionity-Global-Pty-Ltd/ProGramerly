# ProGramerly 4.0 - the complete developer toolkit plan

Ionity (Pty) Ltd | AEDI | Policy 986 AED
Author: Johan Wilhelm van Antwerp
Date: 2026-12-24
Scope: what ProGramerly has today, what a complete developer toolkit still needs, and how 4.0 closes the gap without breaking the product's rules.

---

## 1. Where it stands (audit of `main` @ `a6be3d7`, 2026-12-20)

ProGramerly 3.9.1 is already a strong **provisioning and operations** tool:

| Capability | Workspace | State |
| --- | --- | --- |
| Catalog installer (166 items, 5 profiles, dependency order, cancel, logs) | Software | Mature |
| Sync, tray, self-update, network probe | Operations / Network | Mature |
| System Doctor, cleanup, ports, registry repair | Doctor / Maintenance | Mature |
| AI: local Ollama or Claude (both off by default), OCR, DOME, Predict, Relations | AEDi / Reading / Predict / Relations / DOME | Mature (3.4 - 3.9) |
| Environments (venv, uv, conda, Node, Docker compose) | Environments | Mature |
| Terminal launcher, hardware sensors, RGB, fans | Terminals / Hardware | Mature |
| Projects | Projects | **Read-only**: branch, dirty count, `git fetch`, last commit, "open in VS Code" |

Connected repositories reviewed: `Ionity-Global-Pty-Ltd/ProGramerly` (source of truth),
`Book-of-Code` (static knowledge index, independent), `programerly-payload` (private,
SHA-256 pinned Windows utilities), `FANZi-IO-nity` / `WISP` (separate products linked
from the catalogue). Nothing in the other repositories replaces a developer toolkit.

### The gap

After ProGramerly has provisioned the machine, the developer still leaves it for
the daily loop. The toolkit is missing the **inner loop**:

1. **Version control** - no stage, commit, diff, branch, pull, push, history, stash, clone or init.
2. **Starting a project** - no scaffolding; every new repo starts from a blank folder.
3. **Running the project** - no way to see or run `package.json` scripts, Make targets, Cargo/Go tasks, compose stacks, or project-defined tasks with streamed output.
4. **Everyday utilities** - JSON, Base64, hashing, JWT, timestamps, regex, diff, colour contrast all require a website or another app.
5. **Fast navigation** - no command palette; every workspace is a dock click away only.

---

## 2. The plan - four new workspaces and one quality pass (v4.0.0)

Design rules carried over from 3.x: zero runtime dependencies, strict CSP (`style-src 'self'`,
no inline `style=""` in generated markup), `contextIsolation` with named IPC only, every
path validated in the main process, every action honest about what it did, and everything
works offline.

### 2.1 Git Workbench (`PGApps.git`, service `src/main/services/git.js`)

A real git client over the developer's repositories, using `git` through `execFile` with
argument arrays - **no shell string is ever built from renderer input**.

- Repo list: every git repo under the dev root (reuses `projects.findRepos`), with branch, dirty state, ahead/behind.
- Status: branch, upstream, ahead/behind, operation in progress (merge/rebase/cherry-pick), staged / changed / untracked files parsed from `git status --porcelain=v1 -z`.
- Actions: stage / unstage / stage all, discard (with confirmation), commit (message, amend, sign-off; runs hooks), fetch, pull (`--ff-only`), push (sets upstream when missing, never force), branch switch / create, stash push / pop / apply / drop / list, init repo, clone repo (https/ssh only, into a validated folder name), history (log + commit detail with patch).
- Diff viewer: coloured unified diff for worktree and staged views, plus new-file content for untracked files.
- Security: `configure({ root })`; every operation resolves the repo path and requires it inside the configured root and a real git repository. File paths are repo-relative, normalised, and refused on traversal. Branch names pass `git check-ref-format --branch` and a character allow-list. Commit hashes must be hex.

### 2.2 Forge - New Project (`PGApps.forge`, service `src/main/services/scaffold.js`)

Create a project from a curated template, offline, in one click:

| Template | Stack |
| --- | --- |
| `node-cli` | Node 18+ ESM CLI with `node --test` tests |
| `node-ts` | TypeScript Node service (build, start, test) |
| `express-api` | Express REST API + node:test suite |
| `vite-react-ts` | Vite + React + TypeScript |
| `next-ts` | Next.js App Router + TypeScript |
| `electron` | Electron desktop app (secure preload bridge) |
| `vscode-ext` | VS Code extension in TypeScript |
| `static-web` | Plain HTML/CSS/JS |
| `python-cli` | Python package with `pyproject.toml`, src layout, pytest |
| `fastapi` | FastAPI service with tests and task file |
| `flask` | Flask app factory with tests and task file |
| `go-cli` | Go module, internal package and tests |
| `rust-cli` | Cargo binary with unit test |
| `cpp-cmake` | C++20 CMake project |

Options: template, name, description, author (profile), `git init`, initial commit,
install dependencies (Node templates, opt-in, uses the lockfile-appropriate manager),
licence (none / MIT). Name and destination are validated (`[A-Za-z0-9][A-Za-z0-9._-]*`, inside dev root, must not exist). Files are written from memory; a failure cleans up the folder it created.

### 2.3 Tasks - project task runner (`PGApps.tasks`, service `src/main/services/tasks.js`)

Task discovery from the conventions projects already use:

- `package.json` scripts (manager auto-detected: pnpm-lock -> pnpm, yarn.lock -> yarn, bun.lockb -> bun, else npm)
- `Makefile` / `makefile` / `GNUmakefile` targets
- `Cargo.toml`: build, test, run, check, clippy, fmt
- `go.mod`: build, test, run, vet, fmt
- `docker-compose.yml` / `compose.yaml`: up, down, ps, logs, restart
- `programerly.tasks.json`: `{ "tasks": [{ "id", "label", "cmd", "desc" }] }` for anything else (FastAPI, Flask templates ship one)

Task execution is resolved in the main process **by task id** (the renderer never sends a command line), streams `task:log` packets, supports stop (process tree), enforces one run at a time, and validates the directory inside the dev root.

### 2.4 Toolbox (`PGApps.toolbox`, service `src/main/services/devtools.js`)

Offline utilities with pure, unit-tested logic in the main process:

- JSON format / minify / validate with line and column of the error
- Base64 encode / decode (UTF-8, optional URL-safe)
- URL encode / decode (component and full URI)
- Hash: SHA-256, SHA-512, SHA-1, MD5 (hex + base64)
- UUID v4 (single or batch), plus a random token generator
- JWT decode (header, payload, `exp`/`iat`/`nbf` annotated, expiry verdict - no signature check, and it says so)
- Timestamp converter (epoch s/ms, ISO 8601, local time, relative)
- Case converter (camel, Pascal, snake, kebab, CONSTANT, dot, Title)
- Regex tester with groups and named groups, run in a worker thread with a timeout so a catastrophic pattern cannot hang the app
- Text diff (line-level LCS) with added/removed stats
- Colour tools: hex -> RGB/HSL and WCAG contrast ratio

### 2.5 Quality pass ("make it better even")

- **Command palette**: `Ctrl/Cmd+P` (and `Ctrl/Cmd+Shift+P`) opens a fuzzy switcher for every workspace and key action (New project, Open Git, Run task, Open dev folder, Check updates). `Ctrl/Cmd+K` keeps its existing "Ask AEDi" role.
- **Projects workspace**: each repo gets a **Git** button that opens the Git Workbench on that repository; copy in the old view stops calling the screen read-only.
- **Dock and tiles**: Git, Forge, Tasks and Toolbox get Ionity three-layer icons in the dock, tiles on the deck, and window heads.
- **Version and docs**: 4.0.0 across `package.json`, `index.html`, release notes, README, download page and version index.
- **Tests**: new `scripts/test-toolkit.js` covering git operations against real temporary repositories, every scaffold template (create -> validate files -> git init -> commit), task discovery, and every Toolbox function. Wired into `npm test` and the CI `validate` job.
- **UI check**: `scripts/ui-check-400.js` drives the real Electron app through Git, Forge, Tasks, Toolbox and the palette under Playwright.

---

## 3. IPC surface added

| Channel | Purpose |
| --- | --- |
| `git:repos` | repos under the dev root with live summary |
| `git:status`, `git:diff`, `git:file` | read state and content |
| `git:stage`, `git:unstage`, `git:discard`, `git:commit` | index and commit actions |
| `git:branches`, `git:checkout`, `git:fetch`, `git:pull`, `git:push` | branch and remote actions |
| `git:log`, `git:show`, `git:stash`, `git:remotes` | history and stash |
| `git:init`, `git:clone` | create / import repositories |
| `forge:templates`, `forge:create` | scaffold a project |
| `tasks:discover`, `tasks:run`, `tasks:stop` | discover, run, stop; `task:log` / `task:done` events |
| `devtools:*` | boxed pure helper calls for the Toolbox |

Preload exposes these as `programerly.git.*`, `programerly.forge.*`, `programerly.tasks.*` and `programerly.devtools.*`; nothing else is reachable from the window.

---

## 4. Acceptance checklist

- [x] `node scripts/syntax-check.js` parses every file
- [x] `node scripts/test-toolkit.js` passes (git, scaffold, tasks, devtools) - 51/51 checks
- [x] existing `test-390`, `test-engine`, `test-predict`, `validate-catalog`, `dry-run` still pass
- [x] real Electron run: open Git, Forge, Tasks, Toolbox and the command palette without console errors (`scripts/ui-check-400.js`)
- [x] README, release notes, download page and version index updated for 4.0.0

## 5. What shipped (2026-12-24)

| Piece | File(s) |
| --- | --- |
| Git Workbench backend | `src/main/services/git.js` |
| Forge templates + creation | `src/main/services/scaffold.js` |
| Tasks discovery + runner | `src/main/services/tasks.js` (+ `onSpawn` hook in `src/main/installer/runner.js`) |
| Toolbox functions | `src/main/services/devtools.js` |
| IPC + preload | `src/main/main.js`, `src/main/preload.js` (`git:*`, `forge:*`, `tasks:*`, `devtools:run`) |
| Surfaces | `src/renderer/gitbench.js`, `forge.js`, `runner-ui.js`, `toolbox.js`, `kit.css` |
| Shell | `src/renderer/shell.js` (apps, tiles, Ctrl+P palette, `window.PGShell`), `renderer.js` (surfaces, Projects buttons), `index.html`, `icons.js`, `aios.css` (compact deck tiles, dock sizing) |
| Tests | `scripts/test-toolkit.js` (unit, incl. real temporary git repos), `scripts/ui-check-400.js` (Playwright over real Electron) |
| CI | `.github/workflows/build.yml` runs `test-toolkit.js` in validate and `ui-check-400.js` in smoke |
| Docs | `README.md`, `docs/RELEASE-4.0.0.md`, `docs/index.html`, `docs/versions/index.html`, `docs/assets/icons.js` |

Deck fit verified by measurement in the real Electron renderer at 1224x824,
1366x768, 1440x900, 1600x1000 and 1000x1000: all 16 tiles fit without clipping
or a scrollbar, no title truncation, and the dock never overlaps the build
chip or the Ionity mark.
