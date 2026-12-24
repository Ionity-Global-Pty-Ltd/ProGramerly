# Security policy

Ionity (Pty) Ltd | AEDI | Policy 986 AED
Applies to **ProGramerly 4.0.1 and later**.

## Reporting a vulnerability

Report privately to **ai@ionity.today** with the subject `SECURITY: ProGramerly`.
Include the version, operating system, what an attacker would need (local user,
malicious renderer content, malicious repository, …) and reproduction steps.
Please do not open a public issue for a vulnerability before a fix is released.

You can expect an acknowledgement within 3 working days and a fix or mitigation
plan within 10 working days for confirmed issues. Credit is given unless you ask
not to be named.

## Supported versions

| Version | Security fixes |
| --- | --- |
| 4.0.x | Yes |
| 3.x and older | No - upgrade |

## What ProGramerly does to reduce risk

ProGramerly is a privileged desktop tool: it installs software, edits the
registry, opens terminals and talks to GitHub. The design assumes the renderer
window can be compromised and keeps the dangerous capabilities in the main
process behind validated, named IPC calls.

### Process and window isolation

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  `webSecurity: true` and `webviewTag: false` on every window (main, intro and
  HUD). The preload bridge exposes only fixed, named calls - no `fs`, no
  `child_process`, no arbitrary channel names.
- `webviewTag: false`; every `web-contents-created` gets `will-attach-webview`
  blocked, child windows denied, and `will-navigate` refused unless the target
  is the bundled renderer file.
- All web permission requests and permission checks (camera, microphone,
  geolocation, notifications, serial, USB, MIDI, clipboard read, …) are denied
  for the renderer; the OS features the app uses run in the main process.
- Strict CSP on `index.html`, `intro.html` and `hud.html`:
  `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'`.

### Input validation in the main process

- **Git Workbench**: `git` is run through `execFile` with argument arrays - no
  shell. The repository must resolve inside the dev root and be a real git
  worktree; file arguments are repo-relative and refused on traversal; branch
  names pass `git check-ref-format --branch`; commit hashes must be hex; push
  never forces.
- **Tasks**: the renderer sends only a task id. The command is resolved from
  the main process's own discovery inside the dev root; one run at a time; Stop
  ends the whole process tree.
- **Forge**: names are validated, the destination is always inside the dev
  root and must not exist, and template paths are checked against traversal.
- **Opening files and links**: `shell.openPath` refuses executables, scripts,
  shortcut types and bundle extensions - including files downloaded through
  the cloud clipboard (`cloud:saveTemp` / `cloud:openExternalFile`).
  `shell.openExternal` accepts only `https://` URLs with no embedded
  credentials. `ocr:read` only reads the file picked in the native dialog in
  the current session.
- **Environments**: pip / freeze / compose operations are only allowed inside
  the dev root or `~/.virtualenvs`; environment removal requires one of those
  roots and a recognised environment marker.
- **Bundled Ionity utilities** are verified against byte-size and SHA-256 pins
  before they are staged or launched; the payload is never downloaded from a
  public source.
- **Secrets**: the Anthropic API key and the GitHub publish token are stored
  with Electron `safeStorage` (OS keychain / DPAPI / libsecret), never in
  `settings.json`.

### Build and supply chain

- **Zero runtime dependencies**: `package.json` has no `dependencies`; only
  `electron`, `electron-builder` and `playwright-core` are development tools.
  All are kept on current patched releases (Electron 45 line, electron-builder
  26 line) and tracked by Dependabot and the audit gate (`scripts/audit.js`,
  backed by `npm audit`) in CI.
- **Electron fuses** baked into packaged binaries: `runAsNode` off,
  `NODE_OPTIONS` off, CLI inspector arguments off, cookie encryption on, app
  loaded only from the ASAR archive.
- **GitHub Actions**: top-level `contents: read`; only the release job may
  write repository contents; every action is pinned to a full commit SHA;
  checkouts do not persist credentials. The Electron runtime binary is fetched
  explicitly after `npm ci` (`scripts/install-electron.js`, also wired as the
  project `postinstall`) because Electron 45 no longer downloads it from its
  own package postinstall.
- **Repository hardening**: Dependabot alerts and security updates, secret
  scanning, push protection and CodeQL default setup (extended queries for
  JavaScript/TypeScript and Actions) are enabled on the repository.

### Platform honesty

- Windows elevation happens once per session via UAC; macOS/Linux route `sudo`
  through a per-run, token-authenticated native askpass helper and never run
  the GUI as root.
- ProGramerly never uploads telemetry. AI providers are off until the operator
  turns one on, and the app states when a prompt leaves the machine (Claude).

## Out of scope

- A user installing packages or running tasks from untrusted repositories
  (that is executing the project's own code by design).
- Weaknesses in third-party package managers, git, Ollama, Docker or the
  operating system itself.
- The Windows SmartScreen warning on unsigned builds - that is publisher
  reputation and requires a code-signing certificate in repository secrets.
