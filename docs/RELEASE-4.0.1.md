# ProGramerly 4.0.1 - security hardening

Ionity (Pty) Ltd | AEDI | 2026-12-24
Author: Johan Wilhelm van Antwerp
Document ID: DOC-2026-12-011 | Version 4.0.1 | Hardens 4.0.0 (2026-12-24)

A security release on top of the 4.0.0 developer toolkit. No feature changes:
the same workspaces, the same UI, a much smaller attack surface. The policy
that now governs the project is in [`../SECURITY.md`](../SECURITY.md).

## Supply chain

- **Electron 33.4.11 -> 45.8.2**, **electron-builder 25.1.8 -> 26.18.0**,
  **playwright-core 1.49.1 -> 1.66.1**. This clears the Dependabot backlog
  (82 alerts on the 4.0.0 tree: 51 Electron advisories, the tar extraction
  family, cross-spawn, extract-zip, app-builder-lib, …).
- **`tar` pinned to 8.2.0** through `overrides` for the transitive copy inside
  app-builder-lib (the remaining high advisory). `npm audit` now reports
  0 high / 0 critical; the 7 remaining moderate advisories are in
  electron-builder's packaging chain, with no fixed release yet, and are
  development-only (nothing from devDependencies ships in the app).
- **CI audit gate**: `node scripts/audit.js` runs in the `validate` job. It
  runs `npm audit` with retries and fails the build on a new high or critical
  advisory; if the npm advisory service itself is unreachable after three
  tries it reports a warning instead of failing the build on a network outage.
- **Dependabot** config added for npm and GitHub Actions (weekly, grouped
  Electron toolchain and Actions updates). Dependabot alerts and automated
  security updates were enabled on the repository.
- **CodeQL** analysis relies on the repository's CodeQL default setup
  (extended query suite for JavaScript/TypeScript and Actions, weekly plus
  push/PR); the merge added no duplicate workflow that would conflict with it.
- **Electron 45 binary install**: Electron 45 no longer downloads its runtime
  from the package's own postinstall. `scripts/install-electron.js` is wired
  as the project `postinstall` and as a CI step after `npm ci`, so
  `npm install` and every runner still end up with a runnable Electron.

## GitHub Actions hardening

- Top-level `permissions` reduced from `contents: write` to `contents: read`.
  Only the `release` job gets `contents: write`.
- Every action is pinned to a full commit SHA (`actions/checkout`,
  `actions/setup-node`, `actions/upload-artifact`, `actions/download-artifact`,
  `softprops/action-gh-release`, `github/codeql-action`).
- Every checkout sets `persist-credentials: false` so the job token is not
  left in `.git/config`.

## Electron runtime hardening

- **Sandbox on every renderer**: `sandbox: true`, `contextIsolation: true`,
  `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`,
  `allowRunningInsecureContent: false` on the main window, the intro window
  and the tray HUD. The window now has no `require()` and no `process`.
- **Navigation locked**: a global `web-contents-created` handler refuses
  webviews (`will-attach-webview`), denies all child windows, and blocks
  `will-navigate` unless the target is the bundled renderer file. A link
  request is opened externally only for plain `https://` URLs without
  embedded credentials.
- **Permissions denied**: the session denies every web permission request,
  permission check, device permission and Bluetooth pairing request. OS
  integration stays in the main process.
- **CSP tightened** on `index.html`, `intro.html` and `hud.html` with
  `object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'`
  (plus `media-src 'self' data:` where the intro plays video/audio).
- **Electron fuses** baked into packaged binaries (`electron-builder.yml`):
  `runAsNode: false`, `enableNodeOptionsEnvironmentVariable: false`,
  `enableNodeCliInspectArguments: false`, `enableCookieEncryption: true`,
  `onlyLoadAppFromAsar: true`.

## Main-process guards tightened

- **`shell.openPath` / cloud downloads**: the risky-extension list now also
  covers script and shortcut types (`.js`, `.mjs`, `.cjs`, `.py`, `.pyw`,
  `.pl`, `.rb`, `.php`, `.wsh`, `.msc`, `.scf`, `.url`, …). `cloud:saveTemp`
  and `cloud:openExternalFile` apply the same rule before writing or opening,
  sanitise the file name (leading dots stripped, path separators replaced)
  and verify the destination stays inside the app's own temp folder.
- **`shell.openExternal`** accepts only `https://` URLs with no username or
  password (the window-open path uses the same check).
- **Dev-root guards**: `proj:fetch` and `proj:openEditor` refuse folders
  outside the development root. `env:packages`, `env:install`, `env:freeze`
  and `env:compose` only operate inside the dev root or `~/.virtualenvs`;
  `env:terminal` requires an existing directory.
- **OCR**: `ocr:read` only reads the file the operator picked through the
  native dialog in the current session (`ocr:pick`), not an arbitrary path
  from the renderer.
- **Fresh-machine commits**: Git Workbench commit and Forge fall back to the
  operator profile identity (name / email from Settings, defaulting to the
  Ionity author) when git itself has no `user.name` or `user.email`
  configured - so the first commit works on a new machine or CI runner
  without a global git config, and the commit is still attributed to the
  configured operator rather than a made-up account.
- Documented in `SECURITY.md`: isolation model, validation rules, secret
  storage (`safeStorage`), build hardening and the private disclosure process.

## Verification

- `node scripts/test-toolkit.js` - 51/51
- `node scripts/ui-check-400.js` - 73/73 under Electron 45.8.2 with Playwright
  1.66.1, including 14 new security assertions: renderer has no `require`
  or `process`, CSP directives, `openExternal` refusals (http, file://,
  credentials), temp file/script refusals and traversal containment,
  `openPath` refusal, dev-root refusals for projects and environments,
  OCR pick enforcement, and blocked navigation away from the app.
- `test-390` 34/34, `test-engine` 19/19, `test-predict` 15/15,
  `validate-catalog` OK, `syntax-check` 82 files parse.
- `npm audit`: 0 high, 0 critical (7 moderate, dev-only packaging chain).
- `npx electron-builder --win --dir` packaged with the fuses applied
  (electron-builder 26).
