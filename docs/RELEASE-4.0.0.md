# ProGramerly 4.0.0 - the complete developer toolkit

Ionity (Pty) Ltd | AEDI | 2026-12-24
Author: Johan Wilhelm van Antwerp
Document ID: DOC-2026-12-010 | Version 4.0.0 | Builds on 3.9.1 (2026-10-21)

3.x provisioned the machine and kept it healthy. **4.0 is the inner loop**:
four new workspaces, a command palette and a deck that fits them all - built
with the same rules as every release: zero runtime dependencies, strict CSP,
named IPC calls only, every path checked in the main process, and everything
works offline.

See [`TOOLKIT-4.0-PLAN.md`](TOOLKIT-4.0-PLAN.md) for the audit, the gap
analysis and the plan this release implements.

---

## Git Workbench

A real git client for every repository under the dev folder - not a status
list, the whole working loop:

- **Status** parsed from `git status --porcelain=v1 -z`: branch, upstream,
  ahead / behind, detached HEAD, unborn branch, and any merge / rebase /
  cherry-pick / revert in progress.
- **Changes**: staged and unstaged lists with `M A D R C U ?` badges.
  Stage, unstage, stage all, unstage all, discard (confirmed per file, tracked
  and untracked).
- **Diffs**: coloured unified diff for the working tree or the index; an
  untracked file shows its content as a new file.
- **Commit**: message box (Ctrl+Enter), amend, sign-off. Hooks run as normal.
- **Branches**: switch local branches, check out a remote branch as a tracking
  branch, create a new branch from the current HEAD.
- **Remote**: fetch (`--all --prune`), pull (`--ff-only`, explains divergence),
  push (sets upstream on the first push; never forces).
- **History**: the last 40 commits with refs; open any commit for its patch.
- **Stash**: stash tracked and untracked changes with a message, then pop,
  apply or drop each entry.
- **New repo / Clone**: initialise a repository in a validated folder name
  inside the dev folder, or clone an `https://`, `ssh://` or `git@` URL.
- **Safety**: every call runs `git` through `execFile` with an argument array -
  no shell string is ever built from input. The repository must resolve inside
  the configured dev root and be a real git worktree; file arguments are
  repo-relative and refused on traversal; branch names pass
  `git check-ref-format --branch`; commit hashes must be hex.

## Forge - new project, ready to work

Pick a template, name it, press Create. Forge writes the files inside the dev
folder, runs `git init -b main` + the first commit, and optionally installs
dependencies (Node stacks, opt-in). No network is needed for the scaffold.

| Template | Stack |
| --- | --- |
| Node CLI | ESM command-line app with `node --test` suite |
| TypeScript Node | Strict TypeScript build / dev / start / test |
| Express API | REST API + HTTP test suite |
| Vite + React + TS | Modern React SPA |
| Next.js | App Router + TypeScript |
| Electron app | Secure preload bridge + CSP |
| VS Code extension | TypeScript command + status bar item |
| Static web | HTML / CSS / vanilla JS |
| Python CLI | Installable package, argparse CLI, pytest |
| FastAPI | Health/items routes + TestClient suite |
| Flask | App factory + pytest |
| Go CLI | Module, internal package, tests |
| Rust CLI | Cargo binary with unit test |
| C++ / CMake | C++20, library + executable |

Options: description, author (from your profile), MIT licence, git init +
first commit, install dependencies. After creating, open the project straight
in Git Workbench, Tasks, VS Code, your file manager or a terminal.

## Tasks - run what the project already defines

Discovery reads the conventions a repository already carries:

- `package.json` scripts - using the lockfile's manager (pnpm, yarn, bun, npm)
- `Makefile` / `makefile` / `GNUmakefile` targets
- `Cargo.toml`: build, run, test, check, clippy, fmt
- `go.mod`: build, test, run, vet, fmt
- `docker-compose.yml` / `compose.yaml`: up, ps, logs, restart, down
- `programerly.tasks.json` for anything else - the FastAPI, Flask and Python
  CLI templates ship with one

Output streams line by line into the console. The renderer only ever sends a
task id; the main process resolves the command from its own discovery, guards
the folder against the dev root, allows one run at a time, and Stop ends the
whole process tree. A running task is re-attached if you close and reopen the
workspace.

## Toolbox - eleven everyday utilities, offline

JSON (format / minify / validate with line + column), Base64 (UTF-8,
URL-safe), URL encode/decode, Hash (SHA-256, SHA-512, SHA-1, MD5, SHA3-256,
SHA3-512, hex or base64), UUID v4 + random tokens, JWT decode (header, payload,
`exp`/`iat`/`nbf` verdicts, explicit "signature NOT verified"), Timestamp
(epoch s/ms, ISO, UTC, local, relative), Case (camel, pascal, snake, kebab,
constant, dot, title, sentence, lower, upper), line Diff (LCS, up to 2000
lines per side), Regex tester (groups, named groups; runs in a worker thread
with a 750 ms timeout so a catastrophic pattern cannot freeze the app) and
Colour (hex/RGB/HSL, luminance, WCAG AA/AAA contrast).

## Command palette and integration

- **Ctrl/Cmd+P** opens the command palette: type to jump to any workspace or
  run an action (New project, Open Git Workbench, Run a project task, Open
  Toolbox, Open the dev folder, Check for updates, Ask AEDi). Arrow keys move,
  Enter opens, Esc closes. Ctrl/Cmd+K keeps its "focus the ask box" job.
- **Projects**: every repository row now has **Git** and **Tasks** buttons
  that open the workbench on that repository, and the header has **New
  project** for Forge. Fetch still only updates remote refs.
- **Deck and dock**: the four new workspaces have Ionity three-layer icons
  in the dock, window heads and the deck. The deck tiles are now compact so
  all sixteen workspaces fit in four rows without clipping or a scrollbar on
  1224x824 and larger windows (single-line tiles on shorter screens); the dock
  steps down in size so every icon stays on one row clear of the build chip
  and the Ionity mark.

## Verification

- `node scripts/test-toolkit.js` - 51 checks: every Toolbox function incl. the
  regex timeout; Git Workbench against real temporary repositories (status,
  stage, unstage, diff, file content, discard, stash, branches, commit, log,
  show, remotes, push through a local bare remote, fetch, pull, init and every
  refusal); all 14 Forge templates created on disk with git init + first
  commit; Tasks discovery + streamed run + stop.
- `node scripts/ui-check-400.js` - drives the real Electron app under
  Playwright: Forge creates a Node CLI project, Git stages / diffs / commits /
  shows history / branches / stashes it, Tasks discovers and runs the tests,
  Toolbox formats JSON, hashes, diffs, decodes a JWT and runs a regex, the
  palette opens Toolbox, Projects links into Git, and the workbench fits at
  980 px. Zero page or console errors.
- Existing suites unchanged and green: `test-390`, `test-engine`,
  `test-predict`, `validate-catalog`, `syntax-check`, `dry-run`.

## Upgrade notes

- `package.json` version 4.0.0; `src/renderer/kit.css` and the four new
  renderer modules (`gitbench.js`, `forge.js`, `runner-ui.js`, `toolbox.js`)
  ship inside the app package. No new runtime dependencies.
- New IPC channels are additive; existing channels are unchanged.
- CI `validate` runs `test-toolkit.js`; the `smoke` job runs `ui-check-400.js`
  and uploads `docs/screenshots/4.0.0`.
