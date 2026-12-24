<div align="center">

<img src="src/renderer/assets/logo.png" alt="Ionity" width="110" />

# ProGramerly
### Basic Coding Software for All

**One free desktop app. A complete development machine in one run —
then kept in sync, watched from the tray, and repaired when Windows breaks it.**

Windows · macOS · Linux · No licence key · No account · No telemetry · AI off until you turn it on

[![Build installers](https://github.com/Ionity-Global-Pty-Ltd/ProGramerly/actions/workflows/build.yml/badge.svg)](https://github.com/Ionity-Global-Pty-Ltd/ProGramerly/actions/workflows/build.yml)
[![Licence: CC BY-NC-SA 4.0](https://img.shields.io/badge/licence-CC%20BY--NC--SA%204.0-00c6ff)](LICENSE)
[![Policy 986 AED](https://img.shields.io/badge/governance-Policy%20986%20AED-0d1b2a)](https://www.ionity.today)

_Antwerp Designs | Ionity (Pty) Ltd | AEDI — Building Tomorrow, Today._

</div>

---

## New in 4.0.0 - the complete developer toolkit

3.x provisioned the machine. **4.0 is the inner loop** - four new workspaces,
a command palette, and a deck that fits them all.

**Install in one line**

```bash
# macOS (Apple Silicon or Intel) - verifies SHA256.txt, installs to /Applications, opens the app
curl -fsSL https://raw.githubusercontent.com/Ionity-Global-Pty-Ltd/ProGramerly/main/scripts/install-mac.sh | bash
```

Windows and Linux: grab the installer for your system from
[Releases](https://github.com/Ionity-Global-Pty-Ltd/ProGramerly/releases/latest)
(`.exe`, `.AppImage`, `.deb`, `.rpm`).

| | |
| --- | --- |
| **Git Workbench** | A real git client for every repository under the dev folder: status, staged / unstaged lists, coloured diffs, stage / unstage / discard, commit (amend, sign-off), branches (switch, remote tracking, create), fetch, pull (`--ff-only`), push (never force), history with commit patches, stash push / pop / apply / drop, new repo and clone. Every git call is `execFile` with an argument array - no shell - and every path is checked against the dev root. |
| **Forge** | Start a project from 14 curated templates - Node CLI, TypeScript Node, Express API, Vite + React + TS, Next.js, Electron, VS Code extension, static web, Python CLI, FastAPI, Flask, Go, Rust, C++/CMake. Files, `git init -b main`, first commit and (opt-in) `npm install`, all offline. |
| **Tasks** | Discover and run what a project already defines: `package.json` scripts (pnpm / yarn / bun / npm), Makefile targets, Cargo, Go, Docker compose and `programerly.tasks.json`. Output streams line by line; Stop ends the whole process tree. The renderer only sends a task id. |
| **Toolbox** | Eleven everyday utilities, computed on this machine: JSON (error line + column), Base64, URL, Hash (SHA-256 / 512, SHA-1, MD5, SHA3), UUID v4 + tokens, JWT decode (signature never verified, and it says so), Timestamp, Case, line Diff, Regex (worker thread + timeout) and WCAG Colour contrast. |
| **Command palette** | **Ctrl/Cmd+P** jumps to any workspace or action - type "git", "forge", "json", "new project". Ctrl/Cmd+K still focuses the ask box. |
| **Fits the deck** | Compact tiles fit all sixteen workspaces in four rows at 1224x824 and larger with no clipping or scrollbar (single-line tiles on shorter windows); the dock steps down so the icons stay on one row clear of the build chip and the Ionity mark. Projects rows gain **Git** and **Tasks** buttons. |

Full notes: [`docs/RELEASE-4.0.0.md`](docs/RELEASE-4.0.0.md) - plan and audit:
[`docs/TOOLKIT-4.0-PLAN.md`](docs/TOOLKIT-4.0-PLAN.md) - earlier:
[`docs/RELEASE-3.9.0.md`](docs/RELEASE-3.9.0.md) and
[`docs/RELEASE-3.9.1.md`](docs/RELEASE-3.9.1.md).

## Security - 4.0.1

The security policy lives in [`SECURITY.md`](SECURITY.md); the release notes
are [`docs/RELEASE-4.0.1.md`](docs/RELEASE-4.0.1.md).

- **Toolchain on patched releases**: Electron 45.8.2, electron-builder 26.18.0, playwright-core 1.66.1; `tar` overridden to 8.2.0. `npm audit` reports 0 high / 0 critical (the 7 remaining moderate advisories are in electron-builder's dev-only packaging chain). CI runs `scripts/audit.js` (npm audit with retry; high or critical advisories fail the build); Dependabot (npm + Actions) is configured and CodeQL default setup is enabled; Dependabot alerts, automated security fixes, secret scanning and push protection are enabled on the repository.
- **Sandboxed renderers, locked navigation**: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false` on the main, intro and HUD windows. Webviews and child windows are denied, navigation away from the bundled renderer is blocked, and every web permission request / check is denied.
- **Stricter CSP** (`object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'`), **Electron fuses** in packaged builds (`runAsNode` off, `NODE_OPTIONS` off, inspector args off, encrypted cookies, ASAR-only loading), and **least-privilege GitHub Actions** (`contents: read` by default, write only on the release job, every action pinned to a commit SHA, no persisted checkout credentials).
- **Main-process guards**: `shell.openPath` and cloud temp downloads refuse executables and scripts (`.js`, `.py`, `.ps1`, `.sh`, `.bat`, `.exe`, `.url`, …) and sanitise names; `openExternal` allows only plain `https://` URLs; project and environment operations are confined to the dev root / `~/.virtualenvs`; `ocr:read` only reads the file picked in the native dialog.
- **Verified**: `scripts/ui-check-400.js` now runs 73 checks under Electron 45, including 14 security assertions.

---

## What it does

You hand a new machine to a developer. Two days later they are still installing
things. ProGramerly is the answer to that: tick a profile, press **Install**,
walk away. It drives the package managers the platform already trusts — never a
mystery binary from a random URL.

| Platform | Engine | Fallback |
| --- | --- | --- |
| Windows 10/11 | `winget` | Chocolatey (bootstrapped automatically) |
| macOS 12+ | Homebrew (bootstrapped automatically) | — |
| Linux (Debian/Ubuntu, Fedora, Arch, openSUSE) | `apt` / `dnf` / `pacman` / `zypper` — whichever is on PATH | Flatpak (Flathub), then snap — **3.7.0** |
| Everywhere | `npm -g`, `pip`, `uvx` | — |

Nothing is redistributed. ProGramerly asks the official package manager to
fetch from the official vendor source, so what lands on disk is exactly what
the vendor shipped.

Then it stays. Four things run after the install is finished:

| | |
| --- | --- |
| **Keeps everything in sync** | 08:00 and 20:00 every day, it walks the whole installed code base — winget, Chocolatey, Homebrew, npm globals, pipx and uv tools, VS Code extensions, cloned repos, Ollama models — and the official link registry. It installs what it finds by default; untick one box and nothing is touched, every program stays exactly where it is, and the scan becomes a report. |
| **Updates itself from GitHub** | Straight from the release feed. No store, no background installer service, no silent replacement — you are told, and you choose. The download is checksum-verified against the release's `SHA256.txt` when one is published. |
| **Lives in the tray** | Hover the icon: CPU load, CPU temperature, free space on every drive, live up and down throughput, and current ping. Right-click for a sync, an update check or a speed test. |
| **Repairs the machine** | A curated set of Microsoft-documented registry fixes, every key exported to a `.reg` file before the first change, plus SFC, DISM, Winsock, TCP/IP and the Windows Update component reset. |

---

## Profiles

| Profile | Items (Windows) | Roughly | Good for |
| --- | ---: | --- | --- |
| **Full Stack** | 150 | 70–120 GB | A fresh machine you want finished — apps, comms, drives, CAD, every runtime, every IDE |
| **AI Dev** | 64 | 14–30 GB | Claude, Kiro, Gemini, Codex, Copilot, MCP, Firebase, PyTorch, Node, Python. Local models are opt-in (AEDi local core tick) since 3.9.0 |
| **Minimal** | 26 | 6–12 GB | Git, Node + toolbelt, Python, VS Code, Chrome, pwsh, WhatsApp, Drive, OneDrive |
| **Maker & Embedded** — 3.7.0 | 31 | 8–14 GB | Arduino IDE 2 + every common core, PlatformIO, ESP-IDF, MicroPython, serial tools, KiCad, Pi Imager, VS Code with the embedded extension set, WSL |
| **Custom** | — | — | Tick exactly what you want |

Every item is individually toggleable regardless of profile, and dependencies
are pulled in automatically — tick *MCP servers* and Node and Python arrive
with it.

---

## The developer toolkit - 4.0.0

After provisioning, the daily loop stays inside ProGramerly. Open any of the
four from the dock, the first row of deck tiles, **Ctrl/Cmd+P**, or from a
Projects row.

### Git Workbench

- **Repositories**: every git repo under the dev folder (two levels deep), with a filter box; **New repo** and **Clone** (`https://`, `ssh://`, `git@` only).
- **Status**: branch select (local + remote), upstream / ahead / behind, merge / rebase state, staged and unstaged lists with `M A D R C U ?` badges.
- **Diffs**: click any file - unified diff for the working tree or the index; untracked files render as new files. Stage / unstage / discard per file, or all at once.
- **Commit**: message box (`Ctrl+Enter`), amend, sign-off; hooks run as normal.
- **Remote**: Fetch (`--all --prune`), Pull (`--ff-only`; explains divergence), Push (first push sets upstream; never force).
- **Branches**: switch, check out a remote branch as a tracking branch, create a new branch.
- **History**: last 40 commits with refs; open one for its full patch.
- **Stash**: push tracked + untracked changes with a message; pop, apply or drop.
- **Guardrails**: repo must resolve inside the dev root and be a git worktree; file paths are repo-relative and refused on traversal; branch names pass `git check-ref-format --branch`; commit hashes must be hex. No shell is ever involved.

### Forge - new project

| Template | Stack | Template | Stack |
| --- | --- | --- | --- |
| `node-cli` | ESM CLI + `node --test` | `python-cli` | package + argparse + pytest |
| `node-ts` | strict TypeScript service | `fastapi` | FastAPI + TestClient + tasks |
| `express-api` | Express REST + HTTP tests | `flask` | app factory + pytest + tasks |
| `vite-react-ts` | Vite + React + TypeScript | `go-cli` | Go module + internal pkg + tests |
| `next-ts` | Next.js App Router | `rust-cli` | Cargo binary + unit test |
| `electron` | contextIsolated Electron app | `cpp-cmake` | C++20 CMake library + exe |
| `vscode-ext` | TypeScript extension | `static-web` | HTML / CSS / vanilla JS |

Options: name, description, author (from your profile), MIT licence, git init + first commit, install dependencies (Node stacks only, opt-in, `npm install`). The result panel shows the files written, git / install outcome, next steps and buttons to open the folder, VS Code, Git Workbench, Tasks or a terminal.

### Tasks

Discovery reads `package.json` scripts (manager detected from the lockfile), `Makefile` / `makefile` / `GNUmakefile`, `Cargo.toml` (build, run, test, check, clippy, fmt), `go.mod` (build, test, run, vet, fmt), compose files (up, ps, logs, restart, down) and `programerly.tasks.json`:

```json
{ "tasks": [ { "id": "dev", "label": "Dev server", "cmd": "python -m uvicorn app.main:app --reload" } ] }
```

Output streams line by line; one task runs at a time; **Stop** kills the whole process tree; a running task is re-attached when you reopen the workspace; tasks whose tool is not on PATH are shown disabled with a "needs X" hint.

### Toolbox

| Tool | What it does |
| --- | --- |
| JSON | Format (2/4 spaces), minify, sort keys, validate - reports line + column of the first syntax error |
| Base64 | UTF-8 encode / decode, URL-safe option, refuses garbage |
| URL | Encode / decode a component or a full URI |
| Hash | SHA-256, SHA-512, SHA-1, MD5, SHA3-256, SHA3-512 - hex or base64 |
| UUID & tokens | UUID v4 (batch, uppercase) or cryptographically random Base64URL tokens |
| JWT | Header, payload, `exp`/`iat`/`nbf` verdicts - signature **not** verified, stated clearly |
| Timestamp | Epoch seconds / ms, ISO 8601, UTC, local, date, time, relative |
| Case | camel, pascal, snake, kebab, constant, dot, title, sentence, lower, upper |
| Diff | Line-level LCS diff with `+` / `-` counts (up to 2000 lines per side) |
| Regex | Matches, groups and named groups; runs in a worker thread with a 750 ms timeout |
| Colour | Hex -> RGB / HSL / luminance, WCAG AA / AAA contrast verdicts |

### Command palette

**Ctrl/Cmd+P** (or Ctrl/Cmd+Shift+P) opens the palette: every workspace plus actions (New project, Open Git Workbench, Run a project task, Open Toolbox, Open the dev folder, Check for updates, Ask AEDi). Arrow keys move, Enter opens, Esc closes. **Ctrl/Cmd+K** keeps its original job - focusing the ask box.

---

## What's in the catalog

<details open>
<summary><b>Desktop applications</b></summary>

Claude Desktop · Google Chrome · GitHub Desktop · OBS Studio · Canva ·
Obsidian · Notion · Miro · Docker Desktop · 7-Zip / Keka · **PowerToys** ·
**LibreOffice**
</details>

<details>
<summary><b>Communication</b> — 3.6.0</summary>

**WhatsApp Desktop** · **Microsoft Teams** · **Zoom** · **Slack + Discord** ·
**Telegram + Signal**. Installed and left signed out — you link your own phone
and accounts afterwards; ProGramerly never touches one.
</details>

<details>
<summary><b>Cloud drives and sync</b> — 3.6.0</summary>

**Google Drive for desktop** · **Microsoft OneDrive** (made current — it is
usually already there) · **Dropbox** · **rclone** for scripting any of them
from the terminal (`rclone config` is yours to run).
</details>

<details open>
<summary><b>IDEs and editors</b> — the IDE Lab, 3.7.0</summary>

**Visual Studio Community 2026** (ManagedDesktop, NetWeb, NativeDesktop, Node,
Azure, NetCrossPlat, **Python**, **ManagedGame** workloads; falls back to the
2022 package) · Visual Studio Community 2022 side by side · Visual Studio Build
Tools · VS Code + a **58-extension critical pack** · **VS Code Insiders** ·
**Kiro** (AWS agentic IDE) · **Google Antigravity** (IDE + CLI) · Cursor ·
Windsurf · Zed · JetBrains Toolbox · **IntelliJ IDEA Community** · **PyCharm
Community** · **WebStorm** · **Rider** · **CLion** · **Eclipse** (Java + C/C++)
· **Sublime Text 4** · **Notepad++** · **Helix + Lapce** · Neovim · Android
Studio · Unity Hub · Godot. GitHub Desktop sits with the source-control items
and now installs on Linux too (shiftkey build).
</details>

<details open>
<summary><b>Embedded and IoT</b> — 3.7.0</summary>

**Arduino IDE 2 + arduino-cli + cores** (AVR, SAMD, Mbed RP2040, ESP32, ESP8266,
community RP2040, and a starter library set) · PlatformIO Core + IDE extension ·
**ESP-IDF v5** (shallow clone + Espressif's installer for esp32/s3/c3/c6/h2) ·
esptool, mpremote, rshell, Thonny · **VS Code embedded extension set** (Arduino,
PlatformIO, ESP-IDF, Cortex-Debug, Serial Monitor, Wokwi, Pico) · **Serial
terminals** (PuTTY, Tera Term 5 / minicom, picocom, screen) + pyocd · **Raspberry
Pi Imager + balenaEtcher** · **STM32 & Cortex tooling** (Arm GNU toolchain,
OpenOCD, stlink). On Linux the serial-port group and the PlatformIO udev rules
are set, so a board shows up without sudo.
</details>

<details>
<summary><b>Browsers and extensions</b></summary>

Google Chrome · Microsoft Edge Dev · Firefox Developer Edition ·
**uBlock Origin Lite** and **Claude in Chrome**, force-installed through Chrome's
documented `ExtensionInstallForcelist` policy when you have administrator rights,
or opened at their Web Store pages when you do not.
</details>

<details>
<summary><b>Language runtimes</b></summary>

**Node** — fnm + LTS + Latest + a system Node, pnpm, Yarn, ncu, and the
**toolbelt** (pm2, nodemon, vite, tsx, eslint, prettier, npm-check-updates,
serve, http-server, concurrently, dotenv-cli) · **Bun + Deno**
**Python** — 3.13 and 3.12, uv, pipx, poetry, ruff
**.NET** — SDK 10, 9, 8 side by side + Framework 4.8 Dev Pack
**Java** — Temurin 21 LTS and 17 LTS
**Go** · **Rust** (rustup) · **C/C++** (LLVM, CMake, Ninja) · **Ruby** · **PHP**
**Electron** — electron, electron-builder, Forge
**TypeScript** — tsc, tsx, ESLint, Prettier
</details>

<details>
<summary><b>Shells and terminal</b></summary>

PowerShell 7+ · Windows Terminal · Git Bash · Nushell · Oh My Posh ·
Starship · Cascadia Code and JetBrains Mono Nerd Fonts ·
plus a "*update every shell and package source*" sweep
</details>

<details>
<summary><b>AI tooling</b></summary>

Claude Code CLI · **Claude Code ⇄ GitHub relations** (git, gh, the official
`claude-code-action` workflow template cloned beside your repos, version checks —
no token, no login) · **Gemini CLI** · **OpenAI Codex CLI** · **GitHub Copilot
CLI** · **OpenCode** · Qwen Code CLI · **Aider** · Continue CLI · Goose ·
LM Studio ·
**Ollama** with a five-model starter pull — `qwen2.5-coder` for code,
`llama3.2` for chat, `deepseek-r1` for reasoning, `nomic-embed-text` for
embeddings, `llava` for vision ·
Anthropic / OpenAI / Google GenAI SDKs for Python and Node
</details>

<details>
<summary><b>ML and AI frameworks</b></summary>

Everything here installs into **one managed virtual environment** at
`Development/.venvs/ionity` — nothing lands in the system Python, and the whole
set is removable by deleting one folder.

**PyTorch** (torch, torchvision, torchaudio — CPU wheels, swap the index for CUDA) ·
**TensorFlow** + Keras 3 + TensorBoard ·
**Hugging Face** (transformers, datasets, accelerate, tokenizers, safetensors,
sentence-transformers, peft, trl, `huggingface_hub[cli]`) ·
**Agent frameworks** (LangChain, LangGraph, LlamaIndex, CrewAI, ChromaDB, FAISS,
the `mcp` SDK, FastAPI) ·
**Data science** (numpy, pandas, scipy, scikit-learn, matplotlib, seaborn,
JupyterLab, OpenCV, Polars, PyArrow)
</details>

<details>
<summary><b>Databases</b></summary>

**SQLite** + DB Browser · **MongoDB** Community + Compass + mongosh + Database
Tools · **PostgreSQL** + pgAdmin · **MySQL** + Workbench ·
**SQL Server Express** + SSMS + Azure Data Studio · **Redis** ·
**DBeaver** universal client
</details>

<details>
<summary><b>Web stacks</b></summary>

**XAMPP** (Apache + MariaDB + PHP + Perl) ·
**PHP** + Composer + Laravel installer + Symfony CLI ·
**Ruby on Rails** (rails, bundler, rake) ·
**Django** + DRF + Celery + Gunicorn + PostgreSQL and MySQL drivers ·
**React / Express / Vite / NestJS / PM2** ·
**.NET web** (dotnet-ef, ASP.NET scaffolder, Azure Functions Core Tools) ·
a **MERN starter project** written into `Development/Sandbox/mern-starter` —
server, client, scripts, README, and an in-memory fallback so `npm run dev`
works before MongoDB is even running
</details>

<details>
<summary><b>Mobile and cross-platform</b></summary>

**Flutter** + **Dart** · **Kotlin** + Gradle + Maven ·
**Android SDK** command line tools, platform tools and a licence acceptance pass ·
**React Native** + Expo + EAS CLI
</details>

<details>
<summary><b>Embedded and IoT</b></summary>

**Arduino IDE 2** + `arduino-cli` with the AVR and ESP32 cores pre-installed ·
**PlatformIO** Core + the VS Code extension ·
**ESP-IDF** VS Code extension · esptool, mpremote, ampy, pyserial ·
**Thonny** for MicroPython
</details>

<details>
<summary><b>APIs and testing</b></summary>

**Postman** · **Insomnia** · **Bruno** · HTTPie · Newman · Redocly CLI · swagger-cli ·
http-server · **Twilio CLI** (SMS, WhatsApp Business, Verify, Voice — `twilio login` is yours)
</details>

<details>
<summary><b>Maker · CAD · PCB · 3D</b> — 3.6.0</summary>

**Blender** · **FreeCAD** · **KiCad** (with the symbol and footprint libraries) ·
**PrusaSlicer + Cura**. The toolmaker's bench, one tick.
</details>

<details>
<summary><b>MCP servers for Claude Desktop</b></summary>

`filesystem` · `memory` · `sequential-thinking` · `git` · `fetch` · `time` ·
`playwright` · `context7` · **`firebase`** (firebase-tools' own MCP server —
talks to whatever project *you* select with `firebase use`) · **`desktop-commander`**

They are pre-cached so Claude launches them instantly, and
`claude_desktop_config.json` is **merged, not overwritten** — anything you
already configured stays, and a timestamped `.bak` is written first.
</details>

<details>
<summary><b>SDKs, cloud and libraries</b></summary>

Windows SDK · Android SDK · Google ADK (`google-adk`) ·
Azure CLI · AWS CLI · Google Cloud CLI ·
**Firebase CLI + local emulators** — firebase-tools and the Firestore,
Database, Storage, Pub/Sub and Emulator UI jars so `firebase emulators:start`
works offline (Java as a dependency; nothing deployed, no project linked) ·
**Serverless** — AWS SAM (Lambda), Azure Functions Core Tools,
Cloudflare Wrangler (Workers), Vercel, Netlify · **n8n** (self-hosted workflow
automation on `localhost:5678`) ·
**Cloudflare WARP** desktop client + `cloudflared` ·
jq, ripgrep, fzf, fd, bat, delta, curl, wget ·
OpenSSL, pkg-config, libffi, protobuf
</details>

<details>
<summary><b>Windows Subsystem for Linux</b></summary>

WSL 2 + Ubuntu, set to version 2. Flagged **reboot** in the UI because it needs one.
</details>

<details>
<summary><b>Ionity / AEDI</b></summary>

Clones the public Ionity fork of [`archify`](https://github.com/Ionity-Global-Pty-Ltd/archify)
(MIT upstream `tt-a1i/archify`), runs `npm install` in it and registers it as a
global agent skill for Claude Code / Codex / Cursor; clones
[`ionity-assets1`](https://github.com/AntwerpDesignsIonity/ionity-assets1);
then lays out the standard dev tree
(`Projects/ Clients/ POC/ Scripts/ Assets/ Hardware/ Docs/ Archive/ Sandbox/ .mcp/`)
with a Policy 986 AED README at the root.

> `archify` is a private repo. Run `gh auth login` first, or that one item
> reports a warning and everything else carries on.
</details>

---

## Antigravity, curl and friends

Four catalogue items added in v2.2.0, each verified against its source before it
went in:

- **curl** — `cURL.cURL` on winget, `curl` on Homebrew. Windows ships an older
  `curl.exe`; this puts the current one on PATH. Every install script below
  assumes it exists, so it is in all three profiles.
- **Google Antigravity IDE** — `Google.AntigravityIDE` on winget, cask
  `antigravity` on Homebrew.
- **Google Antigravity CLI (`agy`)** — installed with Google's own script,
  exactly as documented: `curl -fsSL https://antigravity.google/cli/install.cmd
  -o install.cmd && install.cmd && del install.cmd` on Windows,
  `curl -fsSL https://antigravity.google/cli/install.sh | bash` on macOS.
  Depends on curl, so the order takes care of itself. Run `agy` once to sign in.
- **Antigravity auto-accept** — clones Ionity's own utility from
  `Ionity-Global-Pty-Ltd/antigravity-auto-accept` into the dev root.

---

## Staying current

ProGramerly does not stop when the install finishes.

### Keeping the code base in sync

At **08:00 and 20:00** local, every day, it walks everything it put on the
machine and reports what has moved:

| Scope | What it checks |
| --- | --- |
| Package managers | `winget upgrade`, `choco outdated`, `brew outdated` (formulae and casks) |
| npm | every global package, via `npm outdated -g` |
| Python | pipx tools and uv tools |
| VS Code | every installed extension |
| Git | every repository under the dev root — fetches, counts how far behind |
| Ollama | every local model |
| Links | the official Ionity, package-source, AI and cloud endpoints, with latency |

**Install the updates it finds** is on by default. Untick it and nothing is
touched: every program stays exactly where it is and the twice-daily run becomes
a report you can read in the Updates tab. Each scope is individually
toggleable, each run writes a JSON report to `userData/sync/`, and the newest
thirty are kept.

A laptop that slept through 08:00 re-arms its schedule the moment it wakes.

### Updating ProGramerly itself

The updater reads **GitHub Releases directly** — `api.github.com/repos/<repo>/releases`
— picks the asset for this platform and architecture, and stops there. It tells
you a new build exists; you press the button. The download is verified against
the release's `SHA256.txt` when one is published, and a mismatched file is
deleted rather than run. Stable-only by default; switch to the pre-release
channel in Settings. Point `updateRepo` anywhere you like — it is a setting, not
a constant.

---

## The tray

Minimise and ProGramerly goes to the tray instead of the taskbar. Hover the icon
and a live panel appears — the OS tooltip stops at 127 characters, which is not
enough room to tell the truth about six drives:

- **CPU load** — computed from `os.cpus()` deltas, so it is the same number on every OS
- **CPU temperature** — ACPI thermal zone, or LibreHardwareMonitor / OpenHardwareMonitor when either is running; honestly reported as unavailable when the machine exposes no sensor
- **Every drive** — fixed, removable and network, with free space and a fill bar that turns amber at 80% and red at 92%
- **Network** — live download and upload throughput from the adapter counters, plus current ping

Right-click for: open, live monitor, network sweep, sync now, check for a new
build, run a speed test, open the log, quit. The two sync switches are in that
menu too.

On Windows one long-lived PowerShell process streams the readings as JSON —
starting PowerShell every two seconds would cost more than the readings are
worth. macOS and Linux read `df`, `netstat`, `/proc/net/dev` and
`/sys/class/thermal` directly, which is cheap enough to do per tick. **No native
modules and no npm dependency** for any of it.

---

## Network

A five-second sweep per region against Cloudflare, Google and a regional host —
**Brazil, United States, United Kingdom, China, India, New Zealand, South
Africa**, plus wherever this machine actually is, resolved from the Cloudflare
edge trace and marked *local*.

Being straight about what that measures: these are **TCP handshakes to the live
service port, not ICMP** — which is what an application actually feels — and
Cloudflare and Google are anycast, so a country target answers from the nearest
edge that serves that name. Each region reports min, average, p95, jitter, loss
and how many of its targets answered at all. A target that is blocked or
unresolvable is counted as unreachable, not as packet loss, so one firewalled
host cannot make a 20 ms region look "poor".

The throughput test runs against `speed.cloudflare.com` and reports download,
upload, latency and jitter with the edge that served it.

---

## Maintenance — registry repair

Windows only, and deliberately conservative. Three rules the module will not
break:

1. **It only writes values Microsoft documents as the correct setting.** Every
   entry carries a link to the Microsoft article it comes from.
2. **It never deletes anything** unless Microsoft's own guidance names that value
   as the fault — and even then only when you tick the removals box, which is
   off by default.
3. **Every key it is about to touch is exported to a `.reg` file first**, into a
   timestamped folder with a manifest telling you how to put it back.

A value that is already correct is reported and left alone.

| Fix | Why |
| --- | --- |
| `.exe` file association | Double-clicking a program opens the wrong thing |
| Windows Installer start type | Error 1719 — blocks nearly every `.msi` |
| BITS / wuauserv / CryptSvc / WSearch start types | Windows Update and search stop working after a "tuning" script |
| **Long paths** | `LongPathsEnabled=1` — `node_modules`, Gradle caches and deep monorepos stop failing |
| **Developer Mode** | Symlinks without elevation, which is what npm, pnpm and Flutter need |
| Show file extensions and hidden files | Per user, no elevation |
| Re-enable UAC | Only written when it has been switched off |
| CD/DVD class filters *(removal)* | KB 314060 — optical drive vanishes after a burning tool is uninstalled |
| Orphaned WSUS policy *(removal)* | Update error 0x80244019 on a machine that has left a domain |

Alongside them: SFC, DISM component-store repair, Winsock reset, TCP/IP reset,
DNS flush, an online read-only `chkdsk`, the Windows Update component reset,
Store cache clear, policy refresh — and a button that opens `regedit` on the key
you are looking at.

---

## AI — services, models, environments

### What is actually running

Twelve local inference and vector services are probed on their default ports —
Ollama, LM Studio, llama.cpp, vLLM, Jan, Text generation WebUI, LocalAI, Open
WebUI, ComfyUI, Stable Diffusion WebUI, Qdrant, Chroma. A service moved to
another port will not be found, which is honest and better than calling it
absent when it is merely elsewhere.

### Models

Ollama's own API, spoken directly over HTTP — no CLI shelling, no scraping:

- every model on disk, with parameter size, quantisation and family
- **what is loaded in VRAM right now**, and whether it is on the GPU or has
  fallen back to CPU — the thing you actually want to know before starting a
  long generation
- **pulling a model** streams Ollama's own newline-delimited progress, so the
  percentage and the byte counts on the bar are the download's, not an
  estimate. Ten curated models are offered with a sentence each on when to
  reach for them, and any tag can be typed instead.
- removing a model, when the disk gets tight

### LLM console

Talk to any model the scan found — Ollama through its native API, everything
else through the OpenAI-compatible `/v1/chat/completions` — streamed token by
token into the window, with a rolling twelve-turn transcript sent back as
context. Nothing leaves the machine.

- **Explain this** treats the box as an error, log excerpt or stack trace and
  asks the model for what it means, the likely cause and the single next thing
  to try, under 200 words, no speculation beyond the evidence.
- **Benchmark** times a fixed prompt. For Ollama the tokens-per-second figure
  comes from the server's own `eval_count` / `eval_duration` — the honest
  number. For servers that send no usage block it is chunk-counted and the
  stats line says *estimate* rather than pretending.
- An NVIDIA GPU shows free VRAM and a one-line reading of what that room
  comfortably runs, so the model picker is informed rather than hopeful.

### Environments

Virtual environments are found by their `pyvenv.cfg` marker. A venv is exactly
a folder containing that file, so this finds every one of them and nothing
else — no guessing from folder names, no `venv`-called-something-else missed.
Each row shows the interpreter version it was built from, its full path, and
whether **this session is standing in it**. Conda environments come from conda
itself, and fnm/nvm Node versions are listed alongside.

---

## Projects

Every git repository under the development folder, two levels deep — enough
for a `root/org/repo` layout — with the four things you want before opening
one: branch, uncommitted work (modified and untracked counted separately),
ahead/behind the remote, and the last commit with its age. What each is built
with is read from the marker files a stack leaves behind (`package.json`,
`pyproject.toml`, `Cargo.toml`, `platformio.ini`, `*.kicad_pro`, `Dockerfile`
and twenty more), not guessed from the folder name. Dirty repositories sort to
the top and carry an amber edge.

Read-only apart from **Fetch** (`git fetch --all --prune`), which changes
nothing in a working tree. Repositories are read one at a time on purpose:
forty parallel git processes on a laptop disk is slower than forty in a row.
Each row opens in the file manager or in VS Code — and if `code` is not on the
PATH the button says so instead of silently doing nothing.

---

## Terminals

Every shell on the machine, found by looking for it rather than assuming, and
opened in your development folder from a button: Windows Terminal, PowerShell 7,
Windows PowerShell 5.1, Command Prompt, Git Bash, Git CMD, WSL and each
installed distribution separately, Nushell, the Anaconda Prompt, and the
Developer Command Prompt with the MSVC toolchain on PATH. On macOS: Terminal,
iTerm2, Warp, kitty, Alacritty.

Nothing is emulated in the window. A terminal emulator inside an Electron app
is a worse terminal than the one already installed — so this launches the real
one, detached, and lets go of it. Where Windows Terminal exists, console shells
are hosted inside it rather than in conhost, because it is the better console.

---

## Hardware — sensors, fans, RGB, memory

### Sensors

Temperatures, fan RPM, controller duty, loads, voltages, power and clocks, read
live from LibreHardwareMonitor's WMI namespace and grouped by the chip they came
off. Tick **Live** for a three-second refresh. If LHM is not running the panel
says exactly that and offers to install it, rather than showing empty dials.

### Fan control — the honest version

Setting a fan curve means writing to the Super IO or embedded controller. On
Windows that needs a signed kernel-mode driver, which is precisely what
FanControl and LibreHardwareMonitor ship and why they exist. ProGramerly does
not ship a kernel driver, and an application claiming to set your fan curve
without one would be lying to you.

So it does the part it can do well: detects both tools, installs either through
winget on request, launches them, shows which are running, and reads their
sensors on the panel above. The curve is set in the tool that owns the driver.
That is the correct division of labour, not a limitation being dressed up as
one.

### RGB — a real OpenRGB SDK client

A complete, dependency-free implementation of the OpenRGB network protocol,
spoken over TCP to a running OpenRGB server (127.0.0.1:6742 — switch it on
under **Settings → General → Start server**). That reaches motherboard 12 V
headers, 5 V addressable headers, GPU, RAM, AIO pumps, fan controllers,
keyboards and mice, because OpenRGB already carries the per-vendor reverse
engineering and reimplementing any of it would be worse in every way.

What the client does:

- enumerates every controller, its zones (with LED counts per zone, so a 12 V
  header and a 24-LED ARGB strip are told apart) and every built-in mode
- sets one colour across a single device or every device at once, via
  `SETCUSTOMMODE` then a per-LED `UPDATELEDS` write
- applies any of a device's own effects by re-serialising its mode

The protocol negotiation deliberately caps at version 3. Version 4 adds zone
segments and version 5 adds controller flags, neither of which this client
needs — asking for 3 makes the server emit exactly the layout the parser
implements, which removes a whole class of parsing bug. One unreadable
controller is reported as unreadable and costs you none of the others.

### Memory and cache

- **RAM flush** calls `EmptyWorkingSet` on every reachable process. Pages move
  to the standby list, where Windows can still reuse them — and the panel says
  so, rather than claiming memory was freed.
- **Purge standby list** is the `NtSetSystemInformation` call RAMMap makes,
  which actually returns those pages to free. It needs `SeProfileSingleProcess`
  privilege and an administrator token; without them it reports privilege not
  held instead of silently doing nothing.
- Free memory is read **before and after both**, so every number reported is
  measured.
- **Clear temp cache** empties the OS temporary folder and nothing else. Not
  browser caches, not package caches, not anything inside a project. Files a
  running program still holds open are counted as left alone, not as deleted.

---

## Profile

Name, email, role, organisation and a preferred install profile, stored in
settings — alongside a read-only summary of the machine itself: host and user,
OS build, processor and core count, memory, GPU, free space, whether this
session holds an administrator token, the development folder, and how many
catalogue items ProGramerly has installed here.

---

## System Doctor — diagnose, then fix

A tab of its own. It answers three questions for every check: what is wrong,
why that matters on a development machine specifically, and whether this app
can repair it without turning you into a systems administrator.

Two rules hold throughout, and they are the reason it is safe to press:

- **A check never changes anything.** Running diagnostics is always safe.
- **A Fix button only appears on a check that actually failed**, and it always
  reports the command it ran and what came back. Nothing is silently
  "handled".

**Fix everything safe** does exactly the subset that is safe unattended.
Anything needing administrator rights, a restart, or a judgement call is
deliberately left out and stays a single deliberate click — the run tells you
which ones it left alone and why.

What it looks at:

| Check | The failure it catches |
| --- | --- |
| Free space | Package managers unpack before they install; under a few GB, installs fail looking like network errors |
| Temporary files | Failed installers abandon unpacked payloads in TEMP — usually the biggest pile of dead weight on the machine |
| ProGramerly's own logs | A log per launch adds up; prunes anything over 30 days |
| Node and npm | Missing or pre-18 Node quietly breaks every npm-installed item in the catalogue |
| npm cache integrity | A half-written cache entry survives every retry until the cache is verified |
| Git identity | Commits attributed to nobody, which some hosts reject outright |
| Git credential helper | The reason every push asks again — and the fix is the same `gh auth setup-git` that kills the popups |
| PATH sanity | Dead and duplicated entries, plus the Windows length limit that silently truncates |
| Environment variables | `NODE_TLS_REJECT_UNAUTHORIZED=0`, stray `PYTHONHOME`, global `NODE_ENV=production`, blanket `NODE_OPTIONS` |
| Package managers | winget / Chocolatey / Homebrew present, and their source index refreshed |
| Long path support | Windows truncating at 260 characters is why deep `node_modules` trees refuse to copy or delete |
| Developer Mode | Without it, creating a symlink needs elevation — which is why pnpm and bun fail on Windows and nowhere else |
| PowerShell execution policy | `Restricted` blocks the `.ps1` files package managers write for you |
| Pending restart | Installers failing for reasons that have nothing to do with the installer |
| Xcode command line tools | macOS: native npm modules cannot build without them |
| ProGramerly itself | Catalogue parses, settings parse, log folder is writable |

The PATH fix only ever rewrites the **user** value, never the machine one, and
writes the old value to a timestamped backup file first. On macOS and Linux it
refuses to touch anything — your shell profile is yours — and just names the
dead entries so you know which lines to delete.

### The report folder

**Full report** runs everything, snapshots the machine, checks the usual
development ports, and leaves one timestamped folder under
`userData/diagnostics/` containing:

```
report.md      the whole thing, readable, with a "why this matters" section
report.json    the same data, for anything that wants to parse it
path.txt       every PATH entry, one per line
<newest>.log   the current ProGramerly log, copied in
```

That folder is the thing to zip and send when something needs a second pair of
eyes. **Reports folder** opens it.

### Toolbox

- **Environment report** — OS, CPU, RAM, GPU, disks, and the version of every
  development tool it can find, written into the report folder.
- **Disk cleanup** — measures first, deletes second. npm, pip, Electron and
  electron-builder caches, Chocolatey downloads, Homebrew's cache, TEMP over 7
  days, ProGramerly's own logs over 30. Everything offered is re-downloaded
  when next needed; nothing here is state you cannot lose. Windows'
  `%LOCALAPPDATA%\\Packages` is deliberately **not** offered — it holds live
  application state as well as installer payloads, and there is no safe line
  between the two from outside.
- **Port inspector** — what is holding a port, by name and PID, with the full
  command line on Windows. The answer to `EADDRINUSE` without opening a
  terminal. It can also sweep the usual suspects (3000, 5173, 5432, 8080,
  11434, 27017 and friends).

---

## The backdrop

A small graph of soft gradient nodes drifting behind the whole application,
linked to their neighbours by gradients that belong to both endpoints, all
breathing on one shared eleven-second oscillator — so the field inhales and
exhales as a single thing rather than as thirty independent animations.

Restraint is the point. Few nodes, low alpha, no hard edges, nothing that
competes with the text in front of it. A backdrop you notice is a backdrop
that failed.

It costs nothing when nobody is looking at it: the loop stops on window blur
and on tab hide, the node count scales with the window area and caps at thirty,
`prefers-reduced-motion` gets one still frame and no loop at all, and the
Settings switch stops it drawing entirely.

---

## One prompt, then silence — administrator handling

Windows raises a UAC consent dialog for every machine-scope installer. Across a
full profile that is a hundred dialogs, which is not an install, it is a
data-entry job. ProGramerly asks once instead.

**Settings → "Run as administrator automatically"** (on by default) means that
at launch, before a window is even drawn, ProGramerly checks whether it holds an
administrator token. If it doesn't, it restarts itself with one — a single
consent dialog — and every `winget` and `choco` install for the rest of that
session inherits the elevated token and runs silently. The package commands
already carry `--silent --disable-interactivity --accept-package-agreements
--accept-source-agreements` and `choco -y`, so with elevation sorted there is
nothing left to click.

Three details in that restart matter, and each of them was a real bug worth
naming:

- **The single-instance lock is released first.** Otherwise the elevated copy
  loses the race against the copy that spawned it, quits during startup, and
  you consented to a UAC prompt for nothing at all.
- **The relaunch is awaited, and a decline is honoured.** Cancelling UAC leaves
  the app running normally as a standard user. It does not quit into nothing.
- **The original arguments are forwarded, plus an `--elevated` marker.** The
  new copy starts exactly the way this one did, and the marker means a
  misreporting `IsInRole` check can never spawn prompts in a loop.

Turn the setting off and ProGramerly runs as a standard user; the install run
then warns you once, up front, that each package will ask for itself — rather
than discovering that fact a hundred dialogs in. The **Restart as
Administrator** badge in the header does the same thing on demand.

On macOS the GUI is never run as root, which would be wrong. Instead the
install run primes `sudo` once through the system's own authorisation prompt
and keeps that credential warm for the length of the run, so cask installers
do not stall halfway.

---

## Push & release — maintainer only

On the **Updates** tab, when ProGramerly is run from its own source checkout
(`npm start`, not the packaged install — a packaged app has no `.git` to
push), there is a **Push & Release** card. It turns the whole "get this onto
GitHub as a proper Release" chore into one button:

1. Writes `.github/workflows/build.yml` from the copy bundled inside the app,
   so the CI workflow is never a step you do by hand.
2. Runs `git init` if this isn't a repository yet, and points `origin` at the
   configured owner/repo (`Ionity-Global-Pty-Ltd/ProGramerly` by default).
3. Creates the GitHub repository if it doesn't exist — via the `gh` CLI if
   you're signed in, or via a GitHub token you can store in the same card
   (encrypted at rest with the OS keychain; used only for this one call,
   never for the push itself). No `gh`? The card has its own **Install
   GitHub CLI** button (`winget install GitHub.cli` / `brew install gh`) so
   you never have to go find it in the Software tab first.
4. Commits everything, pushes to `main` through your system's own git
   credential manager (no token ever goes near the push URL), tags the
   release as `v<version>` from `package.json`, and pushes the tag.

That tag push is what fires the real build: GitHub's own `windows-latest`
and `macos-latest` runners build the actual installer and the actual macOS
`.dmg`, and publish both together as a GitHub Release a few minutes later.
Nothing in ProGramerly itself ever fakes a Mac build — that only happens on
Apple's own OS, on GitHub's runner.

Every step reports honestly in the card's own console: if `git` isn't on the
`PATH`, or the repo can't be created automatically, it says so and stops
rather than pretending to have finished.

### Or: `PUBLISH.cmd` — the same thing, without opening the app

Double-click **`PUBLISH.cmd`** in the checkout root. It runs
`scripts/publish-github.ps1`, which is deliberately boring and safe to run
again as many times as you like — every step checks before it acts:

1. Installs Git and the GitHub CLI through `winget` if they are missing, then
   re-reads `PATH` in-process so the run can use what it just installed
   instead of telling you to open a new window.
2. Signs you in with GitHub's device flow — a one-time code you paste into
   your own browser. No password is typed by anything but you.
3. Runs `gh auth setup-git`. **This is the step that removes the Git
   Credential Manager popups**: git then pushes with the token `gh` already
   holds, and stops opening dialogs of its own.
4. Creates `Ionity-Global-Pty-Ltd/ProGramerly` if it does not exist, commits, pushes,
   tags `v<version>`, pushes the tag, and opens the Actions page so you can
   watch the build.

If your account cannot create repositories in the organisation, it says exactly
that and tells you what to ask an owner for, instead of failing halfway.

---

## The intro

ProGramerly opens with the IONITY loader: the charging beam with its rising
tone, the 6 kHz impact and quadruple flash, the block logo, the typed
`ANYTHING IS POSSIBLE | BY CREATOR FOR CREATION`, the loader bar with its status
lines, then six pulses with scattered stars at 4 kHz. `Console.Beep` was a square
wave, so the audio is a square oscillator with a short envelope — the same
instrument, in the browser.

The wordmark is drawn from rectangles rather than typed with box-drawing
characters: the console original relied on a font that is not on every machine,
and one missing glyph turns a logo into rubble. Click, press any key, or hit
**Skip** to jump straight in — and there is a hard 12-second ceiling in the main
process, because an application must never be held hostage by an animation.
Both the intro and its sound are switches in Settings.

---

## Install

### Windows

Download `ProGramerly-Setup-1.0.0-x64.exe` from
[Releases](https://github.com/Ionity-Global-Pty-Ltd/ProGramerly/releases) and run it.
It installs per-user, so no admin prompt to install ProGramerly itself. The app
then asks for elevation once, when you actually press Install.

There is also a **portable** build that runs from a USB stick with no install.

### macOS

Download `ProGramerly-1.0.0-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel),
drag it to Applications. macOS asks for your password once at the start of a
run so cask installers do not stall halfway through.

### No installer, just the script

If you would rather not run a GUI at all, the same catalog runs headless:

```powershell
# Windows - elevated PowerShell
irm https://raw.githubusercontent.com/Ionity-Global-Pty-Ltd/ProGramerly/main/scripts/programerly.ps1 | iex
```

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/Ionity-Global-Pty-Ltd/ProGramerly/main/scripts/programerly.sh | bash
```

Both accept `--profile ai|minimal|embedded|full`, `--only git,node,claude-desktop`,
`--list` and `--dry-run` (`-WhatIf` on PowerShell). On Linux the bash script
uses whichever of `apt-get`, `dnf`, `pacman` or `zypper` is on PATH, then
Flatpak and snap for the apps that only ship that way.

---

## Adding your own software

Everything ProGramerly installs lives in one file:
[`src/main/catalog/catalog.json`](src/main/catalog/catalog.json). The GUI, the
PowerShell script and the bash script all read it — add an entry once and it
appears in all three.

```jsonc
{
  "id": "my-tool",
  "name": "My Tool",
  "group": "libs",
  "desc": "One line that shows under the name in the UI.",
  "profiles": ["full"],
  "dependsOn": ["node-system"],
  "win": { "winget": ["Publisher.MyTool"], "choco": ["my-tool"] },
  "mac": { "brew": { "cask": ["my-tool"] } },
  "linux": { "apt": ["my-tool"], "dnf": ["my-tool"], "pacman": ["my-tool"], "flatpak": ["org.example.MyTool"], "snap": ["my-tool --classic"] },
  "npm": ["my-tool-cli"],
  "steps": [
    { "type": "shell", "cmd": "my-tool --version", "allowFail": true }
  ]
}
```

`winget` takes an **array of candidate IDs** and tries each in turn — when a
publisher renames a package, add the new ID next to the old one instead of
replacing it, and the entry keeps working on machines with either. Add
`"stopOnFirstSuccess": true` to the `win` block when the IDs are alternatives
(Visual Studio 2026, then 2022) rather than a set you want all of (Python 3.13
*and* 3.12).

`linux` takes a list per native manager — `apt`, `dnf`, `pacman`, `zypper` —
and the engine uses the one that is on PATH. `flatpak` (Flathub application
ids) and `snap` (name plus flags, e.g. `code --classic`) are tried only when the
native list did not deliver, so a distro package is never shadowed by a
sandboxed copy. `sudo` in a Linux shell step is rewritten to `pkexec` when the
desktop has no passwordless sudo, so the system's own authentication dialog
appears instead of a hang.

Step types:

| Type | Does |
| --- | --- |
| `shell` | Runs a command. `cmd`, plus optional `winCmd` / `macCmd` overrides, and `allowFail` |
| `vscodeExt` | Installs VS Code extensions with `--force`, tolerating individual failures |
| `gitClone` | Clones into the dev root, or pulls if it is already there. `branch` pins a tag (ESP-IDF `v5.5`), `recursive` brings submodules |
| `workspace` | Lays out the standard Ionity dev tree |
| `mcpConfig` | Merges the MCP servers into a client's config. `target`: `claude` (default), `claude-code`, `kiro`, `cursor`, `windsurf` |
| `chromeExt` | Chrome extensions, by enterprise policy when elevated, by Web Store page when not |
| `venv` | Creates the managed virtual environment at `Development/.venvs/ionity` |
| `venvPip` | `pip install` into that environment — `packages`, plus optional `args` for a custom index |
| `scaffold` | Writes a starter project. Never overwrites a folder that already has anything in it |

A platform block also takes `pre` (runs before the package managers — Homebrew
taps, extra repositories) and `post` (runs after them).

Then check your work:

```bash
node scripts/validate-catalog.js      # schema, groups, profiles, step types, dependency cycles
node scripts/dry-run.js full win      # print the exact command plan, run nothing (win | mac | linux)
node scripts/syntax-check.js          # parse every shipped .js and .json
```

---

## The Ai-OS shell — the home screen

Since 3.1.0 ProGramerly opens in the **IONITY Ai-OS operator layout** — the
DOME shell, lifted from the Ai-OS 1.6.0 build and driven by ProGramerly's own
data. Top bar: clock, a status capsule that says in words what the machine is
doing ("memory pressure · disk space low"), the local-AI core chip, privilege
badge, kiosk and power. Hero: a greeting and **one ask box** — type a question
and the local Ollama model answers in a thread right there; type a workspace
name and it opens. Lower deck: the **workstation dome** (five strata — Hardware,
System, Storage, Toolchain, Local AI — read live, click a band to open its
workspace), four stats, and module tiles. Bottom: a **dock**. Every workspace —
Software, Local AI, Projects, Monitor, Network, Hardware, Doctor, Terminals,
Maintenance, Operations, Settings — opens as an app window over the deck; Esc
or the × parks it again with its state intact.

The Ionity tools sit in the same shell: **Fan control** opens the Hardware
workspace with an *Open Fanzi FanControl* action in the window head, **CiC** is
a dock button and a tile, and the internal MCP audit tool is a violet side
button on the right of the dock (maintainers; asks before it runs). **Ctrl+K**
focuses the ask box from anywhere; **Ctrl+Shift+K** toggles kiosk mode, which
always keeps a visible exit.

Implementation note: `src/renderer/shell.js` wraps `boot()` and `showTab()`
from `renderer.js` and moves each existing view element into the app window on
open, so all workspace logic is unchanged; `aios.css` draws only the shell.

### The Ionity DOME

The deck's centrepiece is the **DOME**: this workstation modelled as navigable
structure rather than a picture. Five strata — **Hardware, System, Storage,
Toolchain, Intelligence** — carrying **25 segments**, each bound to real data
sets on this machine. Click a band or a legend row and the full surface opens:
strata scored live, segments with their own icon, purpose and what to watch
for, and under each segment the actual sets behind it with a sample of their
rows.

Readiness is computed at the moment you look, by `services/dome.js`, from the
readers that already exist — sensors, metrics, the doctor, the registry scan,
the catalogue, the projects sweep, Ollama. It is never stored and never carried
between runs.

### Data sets and presets — what the model can see

`src/main/data/datasets.json` is the boundary, stated in one file: **29 data
sets** the local model may read, each with a class that governs how a figure
may be reported —

| Class | Meaning |
| --- | --- |
| `measured` | Read from a sensor, the OS or a live scan on this machine, now |
| `catalogue` | Curated data shipped inside the application |
| `manifest` | A pinned record — sizes and SHA-256 digests |
| `state` | What this installation has recorded about itself |
| `computed` | Derived from other sets. Never a reading |

Nothing outside that registry is servable: `dome.dataset('etc.passwd')` is
refused by design, not by filtering. The **brief** handed to the model is built
only from listed sets, each rendered as a compact table with its class tag, and
the system preamble tells the model to answer only from them, to cite the set
id for every figure, and to report a gap rather than estimate around it.

**11 analysis presets** are the standing questions — state of the machine,
thermal and airflow brief, which curve to run, disk pressure and reclaim,
toolchain gaps, repository standing, model fit, *what can this machine read*,
integrity and privilege, explain the last scan, and *what can you see*. Each
declares the sets it reads.
Ask one from the dome, a stratum, a segment, or the data-set registry; the
answer streams back in place with the model, the set count and the context size
shown above it.

### The local core, everywhere — 3.3.0

From 3.3.0 the model is not a workspace you visit. It is on the deck.

**The launch brief.** As soon as the shell is up, ProGramerly asks the local
model one standing question — *State of the machine* by default — and the
answer opens as a panel on the deck, streaming, with the model that answered,
how many of the brief's sets were readable, and the tokens per second it
managed. The question is any preset you like, the panel dismisses with × and
comes back from the orb, and the whole thing is one switch in Settings for
anyone who would rather launch to silence.

**Ask, scoped, in every workspace.** Each workspace window carries its own Ask
control bound to what that workspace covers: Hardware asks about thermal,
Projects about repositories, Doctor about the last scan, Storage about disk
pressure. The answer opens inside that window, built from that scope's sets.

**The orb.** The dock orb and the engine chip open the preset menu: all ten
standing questions, each with the question it will actually ask, and the name
of the model that will answer. **Ctrl+/** runs the launch brief from anywhere.

**Settings — Ionity DOME and local AI.** One card: launch brief on or off and
which preset it asks, which local model answers, how often the dome re-reads
(20 s to only-when-asked), the shell accent, the Ionity mark, kiosk, and five
actions — re-read the dome, write a DOME report to Markdown, open the report
folder, open the fan profile folder, open the data-set registry.

**Two-pass dome.** The first pass skips any scan-cost set that is not already
cached, so the deck is complete the moment the shell is up; the full pass —
which walks the drives, the listening ports and every repository under the
development root — lands behind it and repaints. A segment that has not been
scanned yet says so rather than guessing.

**The shell has a colour.** Five accents (Ionity cyan, signal blue, violet,
lime, amber) drive the orb, the ask box, the chips, the brief and every primary
control through one variable; the dome's five strata each carry their own hue
in the band, the legend and the segment icons; the four gauges are coloured by
what they measure. The official transparent IONITY GLOBAL wordmark sits bottom
left, and the intro assembles the dome arc by arc from the real machine facts
before the shell appears.

### Reading — OCR and the local vision models — 3.4.0

**Reading** is a workspace of its own: choose a page — an image or a PDF —
choose a reader, and get the words. Everything happens here; a document is
never uploaded to be read.

Two kinds of reader, side by side, and the answer always names which one
produced it:

| Reader | Installed by | Character |
| --- | --- | --- |
| **Tesseract** | *Tesseract OCR engine* | Deterministic. Returns the characters it found. Best on clean scans and screenshots |
| **RapidOCR** | *OCR toolkit* | ONNX runtime, CPU only, no system dependency, good on mixed layouts |
| **EasyOCR** | *OCR toolkit* | Heavier and slower, better on photographs and odd fonts |
| **moondream** | *Tiny OCR and vision* | ~1.7 GB. Reads a screenshot or a page in seconds, on CPU |
| **granite3.2-vision** | *Tiny OCR and vision* | ~2.4 GB. Built for documents — tables, forms, invoices, scans |
| llava, llama3.2-vision, gemma3 (4b+) | the AI workspace | The heavier readers |

A PDF is rasterised first — 200 dpi, up to 20 pages, with PyMuPDF in the
managed environment — and read page by page, streaming. A vision model can be
asked a question about the page (*"what is the invoice total and its date"*)
instead of transcribing it; an OCR engine cannot, and the surface says so.

Every result carries the engine, the pages, the elapsed time, the mean
confidence where the reader reports one, and a note that distinguishes *these
are the characters it found* from *this is a model's reading — check anything
that matters*. Illegible text is asked for as `[illegible]`, never guessed. A
reader that is not installed is listed with the reason and the catalogue item
that installs it. Saved readings go to `<userData>/readings`.

The dome gained a segment for it: **Reading and OCR** in the Intelligence
stratum, reading `ocr.engines`, scored honestly — having both an engine and a
vision model is the healthy state, one of the two is a warning, neither is an
error, because then a scan cannot be read at all without sending it somewhere.
The standing question **"what can this machine read"** asks the model to
report exactly that.

### Gemma — 3.4.0

Gemma is a first-class family in the catalogue and the curated list:

| Tag | Size | What it is for |
| --- | --- | --- |
| `gemma3:1b` | ~815 MB | Pocket size, quick triage. **Text only** |
| `gemma2:2b` | ~1.6 GB | Small, steady instruction following |
| `gemma3:4b` | ~3.3 GB | The middle step; multimodal, so it reads pages too |
| `gemma4:e2b` | ~7.2 GB | The everyday model above the starter — what to move up to |
| `gemma4:e4b` | ~9.6 GB | Long reasoning and document work, where the memory is there |

*Gemma family* (`gemma4:e2b` + `gemma3:1b`) is in the **full** and **ai**
profiles; *Gemma, the larger cut* is opt-in. Multimodality is stated exactly —
Gemma 3 reads images from 4b upwards, and `gemma3:1b` is listed as text only,
so the Reading workspace never offers a model that cannot read.

Every curated model now declares a **role** — `chat`, `code`, `reason`,
`vision`, `embed` — and the application reads the role rather than guessing
from the name.

### The DOME boot — 3.4.0

After the intro window closes, the shell comes up behind the **startup of the
official IONITY Ai-OS DOME build**: the mark, the `Ai-OS · Building Tomorrow,
Today.` line, the fill, and the step list.

The difference is that the steps are real. Each is ticked by the milestone it
names — *verifying the integrated tools · loading the analysis presets ·
reading sensors and volumes · waking the local core · assembling the dome* —
so the fill is the share of real work done and cannot run ahead of the
machine. A 20-second ceiling clears it whatever happens, exactly as the intro
has one, because nobody is ever left looking at a boot screen.

Full detail of the AI and ML structure — models, roles, the registry, the
readers, the stack and the startup — is in
[`docs/AI-AND-ML.md`](docs/AI-AND-ML.md).

### Fan control

The fan surface is the sensor tree folded into something you can work with:
every **channel** with its live RPM, the controller driving it and the role it
plays (CPU, GPU, pump, intake, exhaust); every **temperature source** that
could drive a curve; and a **curve editor** — click the plot to add a point,
click a point to remove it — with minimum duty, a stop-below threshold and
hysteresis. Curves are stored per machine, evaluated against the live
temperature, and shown as *commanded* (computed) beside *measured*, so a curve
that would ask for 30 points more duty than the fan is actually running says so
in words. Four presets seed a curve: Silent, Balanced, Cooling, Full speed.
Export writes the whole thing to JSON — channel, source, points, floor.

What ProGramerly does not do is write the curve to the chip. That needs a
signed kernel-mode driver, which is what Fanzi FanControl ships and why it
exists. ProGramerly designs, previews, stores and exports; the apply belongs to
the tool that owns the driver. The window head carries that handoff.

### Ionity tools built in

ProGramerly is the combined Ionity workstation. The tools below are
capabilities of the app, not products of their own, and they are never offered
for separate download:

| Capability | Where it lives in the app |
| --- | --- |
| **Fan control** (FANZi IO-nity, component `Fanzi.FanControl`; public release v4.0.0 linked) | Hardware workspace, next to the sensors it reads |
| **AiOS operator layout** | The layout the Command Center follows - telemetry on top, one command box, tools as tiles, escapable kiosk |
| **CiC** | One tile in the Command Center |
| an internal audit side tool | maintainers only, asks before it runs |

Together they are ~495 MB, three files over GitHub's 100 MB per-file limit, so
they are **not in git**. They live as assets on the `programs-v1` release of the
**private** repository `Ionity-Global-Pty-Ltd/programerly-payload`, and
`src/main/data/programs.json` pins each one by byte size and SHA-256:

- **Windows installer from CI.** The `windows` job downloads the payload with a
  read-only token (repository secret `PAYLOAD_TOKEN`), runs
  `scripts/check-programs.js --strict` (size + hash for every file, nothing
  unpinned in the folder), and electron-builder packs them into
  `resources/programs`. Without the token the installer still builds and the
  Command Center shows those tiles as "not in this build".
- **Local build on the maintainer machine.** The `PROGRAMS TO REF AND USE\`
  folder sits next to `package.json`; `npm run check:programs` verifies it,
  `--write-sums` regenerates `SHA256-programs.txt`, and `PUBLISH-PROGRAMS.cmd`
  refreshes the private payload release.
- **At run time** `programs.js` stages the file from resources into the managed
  folder, verifies it again immediately before `shell.openPath`, and the
  renderer only ever sends a catalogue id - never a path or a file name.
  `payload.download` is `false`, so the app never reaches for the network for
  these; the download-and-verify path stays in the code for a future public
  payload. The self-updater ignores non-version tags.

**FANZi IO-nity has a public release.** The fan tool bundled here is FANZi
IO-nity (component `Fanzi.FanControl`); its first public GitHub release is
**v4.0.0, 2026-10-11** (Windows 10 / 11 x64: Installer .zip, Portable .exe,
Portable .zip, `SHA256SUMS.txt`). The `fanzi` entry in `programs.json` carries a
`release` block for it (repo, tag, page, assets, highlights) and `programs.list()`
passes it through as `release` after keeping only `https://github.com/` links. The
Hardware → Fan control window shows a *FANZi IO-nity 4.0.0 · release* button in
its head and a release card under *Who writes the curve*; every button opens the
browser through `app:openExternal` - the app never downloads or runs anything
from that release, and the bundled payload pin is unchanged. On a build without
the payload the *not in this build* button opens the public release instead of a
dead end. The download page has an *Also free from Ionity* section with the same
links. See `docs/RELEASE-FANZI-4.0.0.md`.

### Local AI by default

The Command Center's copilot is Ollama on this machine. `settings.aiDefaultModel`
(`llama3.2:1b`, ~1.3 GB) is the small model it prefers and offers to set up:
if Ollama is not running the **Set up local AI** button ticks `ollama` and
`ollama-small` in Software and hands over to the installer engine; if Ollama is
running without the model it pulls it with live progress. The `full` and `ai`
profiles include `ollama-small`, so a fresh machine has a working local model
the first time the Home tab opens. Larger models stay a choice in the AI
workspace.

### AEDi, Relations, Environments, System — 3.5.0

**AEDi** is the name of the Ionity local core throughout the app, and wherever
it appears the engine under it is named too: the top-bar chip reads
`AEDi · <model>` with "powered by Ollama on this machine" in its title; with no
model it reads `AEDi · no model yet` / `AEDi · offline` and every Ask control is
disabled. A tick-box at the top of the Software list — **AEDi local core** —
adds Ollama and a starter model (`llama3.2:1b`, the Gemma family, or the coding
set) to the install run; its state line reads whether Ollama is actually
running and which models it holds. There is no canned answer anywhere.

**Relations** (`src/main/services/graph.js`, `src/renderer/relations.js`) draws
the machine as one graph: processes — including the session-0 processes a task
list hides — listening ports, services, volumes, interfaces, GPU, Ollama and its
models, environments, repositories, installed tool groups and the bundled
programs, joined by the relations that exist right now (`spawned`, `listens`,
`runs-as`, `holds`, `inside`, `contains`, `stored-on`). Gradient edges between
the two node hues with flow particles; hue by kind; filter chips; search. A node
opens its facts, its actions (end process, restart / stop service, open folder,
inspect port) and **Ask AEDi**, which answers from the node, its relations and
the registered sets its kind belongs to. Sources that failed are listed as gaps
and are absent from the picture — never sketched.

**Environments** (`src/main/services/envs.js`, `src/renderer/manage.js`) makes
real environments: Python venv, uv venv, conda, Node project, Docker compose
stack. Describe what you need and **Draft it**: AEDi returns a JSON recipe, the
form fills, Create runs the real commands and streams them. Nothing is reported
created until its marker (`pyvenv.cfg`, `package.json`, the compose file,
`conda env list`) is there. Per environment: open folder, terminal here, pip
list, freeze, add packages, compose up / down / status, remove (only inside the
managed roots, only with a marker present).

**System** (`src/main/services/system.js`) is what is running, seen and unseen:
Processes, Services, Startup and Ports as sortable, filterable tables read from
the OS — Win32_Process + Get-Process, Win32_Service, Run keys / Startup folders
/ Task Scheduler, Get-NetTCPConnection on Windows; `ps`, `systemctl`,
`launchctl`, `ss` or `/proc/net` elsewhere. One action per row: End, Start /
Stop / Restart, Disable / Enable (backed up to `<userData>/startup-backups`
first, restorable), Inspect.

**No simulated data.** Every DOME score names its source class and a constant
is never labelled `measured`; two dead segments (Doctor findings, reclaimable
space) read again; resolvers probe winget / choco / brew / apt / uv / conda; the
standby list comes from the Memory performance counters; a model pull that
fails says *failed*. The registry is now 26 segments, 34 sets, 14 presets. The
intro is the IONITY GLOBAL wordmark and the DOME in the brand gradient, drawn
from facts read off the machine. `node scripts/ui-check-350.js` drives the real
application — 33 checks, including a venv created and removed through the
surface — and CI runs it on every push.

### AEDi Predict, comms, drives, maker — 3.6.0

**AEDi Predict** (`src/main/services/predict.js`, `src/renderer/predict.js`)
forecasts the run before it starts, on this machine. For the ticked selection
it gives a likelihood per item, the expected number of clean installs, minutes
with a range, download size against free disk and an 8 GB reserve, and a risk
list. The inputs are read at that moment — engines on PATH, package hosts that
answer a TCP connect, free disk, elevation — and an engine the queue installs
earlier counts as present. Every figure carries its class: `measured`,
`learned`, `computed`, `assumed`. After each run the outcomes and durations go
into `<userData>/predict/history.json` and the next forecast is a shrunk
posterior (three real outcomes outweigh the shipped prior); minutes switch to
the learned median after two timings; a speed factor scales the priors to this
line. One sample every five minutes feeds the **machine forecast** — GB/day and
days-to-full per disk once six samples span two hours, 24-hour memory and CPU,
an install budget. **Belongs next** is the catalog's stated relations, profile
completion and the run's own dependencies; **Explain** hands the pack to the
local model with the instruction to restate and add nothing. The Software
footer carries the one-line version — `AEDi Predict: ~42 min · ≈29/31 clean ·
2 risks` — redone half a second after the last tick. Nothing leaves the machine;
**Forget the history** returns to the priors.

**The catalog** grew from 116 to 143 items in 22 groups: Communication, Cloud
Drives & Sync and Maker · CAD · PCB · 3D are new groups; Gemini CLI, Codex CLI,
Copilot CLI, Claude Code ⇄ GitHub relations, Firebase CLI + local emulators,
Node toolbelt, Bun + Deno, GitKraken + lazygit, PowerToys, LibreOffice, Unity
Hub, Godot, Bruno, Twilio CLI and n8n join the existing groups. archify points
at the public Ionity fork, installs its Node dependencies and registers itself
as a global agent skill. The MCP writer adds Firebase's own MCP server and
Desktop Commander. **No account is linked anywhere** — every client is
installed and left signed out, and the Firebase web config stays a placeholder.
`node scripts/test-predict.js` (14 checks, injected facts) and
`node scripts/ui-check-360.js` (39 checks against the running app) cover it.

---

### The DOME in 3D, the icon set, Apple Silicon — 3.6.1

The DOME is a shaded 3D glass hemisphere (`src/renderer/dome3d.js`, no
dependencies). Its five strata are lit bands, and each segment is a node you can
hover. Drag it to turn it and click it to drill in. It is used on the deck, in
the DOME workspace and in the intro. The intro now opens with the Ionity
implosion film and then the official wordmark. `src/renderer/icons.js` adds 29
layered custom icons for the tiles, dock and top bar. The official IONITY logo
is fixed small in the bottom-right corner of the app and the site. CI now builds
the macOS arm64 and x64 images separately and fails if either `.dmg` is
missing. See `docs/RELEASE-3.6.1.md`.

### Pulse flow, every OS — 3.6.2

The Command Center shows the run as four steps: Pick → Predict → Install →
Watch. A pulse travels between them, and each caption is a live reading the app
already shows. The flow speeds up during an install. The download page is down to
about 240 words, and its Windows, macOS and Linux tiles link straight to each
build. See `docs/RELEASE-3.6.2.md`.

### IDE Lab, Maker & Embedded, Linux installs — 3.7.0

The catalog goes from 143 to 166 items. **Kiro** (IDE + `kiro-cli`), **Visual
Studio Community 2026** with the Python and Unity workloads, the five JetBrains
IDEs outright, Eclipse, Sublime Text, Notepad++, VS Code Insiders, Helix + Lapce.
A **Maker & Embedded** profile: Arduino IDE 2 with six board cores and a starter
library set, ESP-IDF v5, the VS Code embedded extension set, serial terminals,
Pi Imager + Etcher, the STM32/Cortex toolchain. **WSL** gets Ubuntu 24.04, a
`.wslconfig`, a dev toolchain written inside the distro, and Debian + Kali as
extras. **Linux is a first-class install target**: 129 items carry an `apt` /
`dnf` / `pacman` / `zypper` list with Flatpak and snap fallbacks, the engine
rewrites `sudo` to `pkexec` where the desktop needs it, and the bash script does
the same with its own planner. The MCP writer now also fills Kiro, Cursor,
Windsurf and Claude Code. The runner refreshes PATH before every step, so a
tool installed one step earlier is callable in the next. See
`docs/RELEASE-3.7.0.md`.

### Hardened — 3.9.1

Ships 3.7.0 and 3.9.0 and fixes 39 bugs. The one-password-per-run session now
covers Linux as well as macOS, and its socket only answers a helper that holds
a one-run token. **Cancel** stops the step in
progress and its whole process tree. On Windows, MCP servers now actually start
(`cmd /c npx`) and Git repo sync runs. Downloads, settings and MCP configs are
written atomically, and the IPC surface no longer runs a path the window names.
New `scripts/test-engine.js` (34 checks) runs in CI on Linux, Windows and macOS.
See `docs/RELEASE-3.9.1.md`.

## The download page

`docs/index.html` is the public landing page, served by GitHub Pages from the
`docs/` folder at **<https://www.ionity.fun>** (`docs/CNAME`; the
`ionity-global-pty-ltd.github.io/ProGramerly` address keeps working). It reads
the latest release straight from the GitHub API at load time, so the version,
the file sizes and every download link are whatever is actually published, not
something hard-coded that rots on the next tag. A second section describes what is
inside the suite - names only; the integrated tools are not offered for
separate download. The backdrop is a flow field of dashes on one slow ~13-second
breath: stroke opacity, drift speed, trail length and the core glow all ride the
same oscillator, so the whole field inhales and exhales together instead of
looking like six unrelated animations. The pointer pushes the field away from
itself. `prefers-reduced-motion` gets a single static frame, and the canvas
stops entirely when the tab is hidden.

---

## Build from source

```bash
git clone https://github.com/Ionity-Global-Pty-Ltd/ProGramerly.git
cd ProGramerly
npm install
npm start              # run the GUI
npm run start:min      # start straight into the tray
npm run validate       # catalog
npm run lint:syntax    # parse every shipped source file
npm run check:programs # bundled-utilities manifest (+ payload folder if present)
npm test               # 3.9 + engine + predict + toolkit unit tests (git, forge, tasks, toolbox)
node scripts/ui-check-400.js  # real Electron drive-through of the 4.0 toolkit (needs npm install)
npm run dist:win       # -> dist/ProGramerly-Setup-*.exe   (on Windows)
npm run dist:mac       # -> dist/ProGramerly-*.dmg         (on macOS)
npm run dist:linux     # -> dist/*.AppImage, .deb, .rpm    (on Linux)
```

`PROGRAMERLY_UI_FIXTURES=1` makes the Windows-only readers return a fixed
sample, so the registry screen can be rendered and screenshotted from a Linux
CI runner. A screen nobody has ever looked at is a screen nobody has tested.

Cross-compiling desktop installers is unreliable, so CI builds each target on
its own runner — `windows-latest`, `macos-latest` (native `.dmg` + `.zip` for
Apple Silicon and Intel) and `ubuntu-latest` (AppImage, `.deb`, `.rpm`). Push a
`v*` tag and the workflow attaches all of them, plus `SHA256.txt`, to a GitHub
Release. Add `MAC_CERT_P12_BASE64`, `MAC_CERT_PASSWORD`, `APPLE_ID`,
`APPLE_APP_PASSWORD` and `APPLE_TEAM_ID` as repository secrets and the macOS
build signs and notarises itself.

**Windows and SmartScreen.** The purple "Windows protected your PC" dialog is
Microsoft's reputation check on an unsigned or unknown publisher; no code change
removes it. The `windows` job signs automatically once secrets exist, in either
of two ways: **Azure Trusted Signing** (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`,
`AZURE_CLIENT_SECRET`, `AZURE_SIGNING_ENDPOINT`, `AZURE_SIGNING_ACCOUNT`,
`AZURE_SIGNING_PROFILE` - the cheapest route, and reputation is immediate), or
a classic Authenticode `.pfx` (`WIN_CSC_LINK` as base64, `WIN_CSC_KEY_PASSWORD`).
The job prints the Authenticode status of every `.exe` it built.

---

## How a failure behaves

Nothing aborts the run. Each item reports **ok / partial / failed / skipped**,
the full console output is written to a timestamped log
(`%APPDATA%\ProGramerly\logs` or `~/Library/Application Support/ProGramerly/logs`),
and you can re-run just the items that failed. The most common cause is a
package ID that moved — the fix is one line in `catalog.json`.

Windows exit codes that mean *"already installed, nothing to do"* are treated
as success, not failure.

---

## Design notes

- **`contextIsolation: true`, `nodeIntegration: false`, strict CSP.** The
  renderer gets a fixed list of named IPC calls and no filesystem, no Node and
  no arbitrary channel names.
- **Zero runtime dependencies.** Metrics, the network probe, the GitHub updater
  and the registry reader are all built on Node's standard library and the
  shell the OS already has. `package.json` has no `dependencies` block at all —
  only Electron and electron-builder to build it.
- **The window is created before the intro plays** and only revealed when it
  ends, so the renderer is warm by the time the logo lands — and the app can
  never quit itself in the gap between the two windows.
- **Elevation happens once**, not per package. Windows relaunches elevated on
  request; macOS primes `sudo` through `osascript` and keeps the timestamp
  warm for the length of the run.
- **Dependencies are resolved, then topologically sorted**, with catalog order
  as the tiebreaker so package managers bootstrap first.
- **The catalog is data, not code**, so the GUI, PowerShell and bash paths can
  never drift apart.

---

<div align="center">

**Ionity (Pty) Ltd** — formerly Antwerp Designs — AEDI
Johan Wilhelm van Antwerp · Centurion, Gauteng, South Africa
[ionity.today](https://www.ionity.today) · [ionity.world](https://www.ionity.world) · [ionity.co.za](https://www.ionity.co.za)
ORCID [0009-0005-7181-0347](https://orcid.org/0009-0005-7181-0347)

Governance **Policy 986 AED** · Licence CC BY-NC-SA 4.0 where stated
© 2018–2026 Antwerp Designs | Ionity (Pty) Ltd — All rights reserved — TM

_Building Tomorrow, Today. Anything is Possible with God._

</div>
