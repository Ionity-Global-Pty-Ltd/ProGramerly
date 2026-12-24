'use strict';
/**
 * ProGramerly - Basic Coding Software for All
 * Electron main process
 *
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI
 * Author: Johan Wilhelm van Antwerp
 * Governance: Policy 986 AED  |  (c) 2018-2026  All rights reserved  TM
 * https://www.ionity.today
 */

const {
  app, BrowserWindow, ipcMain, shell, dialog, Menu, Notification, powerMonitor, session,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

// Every renderer (intro window here, main window in createWindow, HUD in
// tray.js) sets sandbox: true + contextIsolation: true + nodeIntegration:
// false on its own webPreferences. The preload bridge only uses contextBridge
// and ipcRenderer, which sandboxed preloads support. (app.enableSandbox() is
// deliberately not called process-wide: on Electron 45 it crashes the process
// when a debugger attaches, e.g. under Playwright, and per-window sandbox is
// already on for every BrowserWindow.)

const engine = require('./installer/engine');
const { run, hydratePath, setSessionEnv, killAll } = require('./installer/runner');
const askpass = require('./installer/askpass');

// Finder and desktop launchers hand a GUI app a bare PATH. Fix it before any
// service probes for brew, code, ollama or git.
hydratePath();
const { devRoot } = require('./installer/mcp-config');

const settings = require('./services/settings');
const metrics = require('./services/metrics');
const netprobe = require('./services/netprobe');
const updater = require('./services/updater');
const sync = require('./services/sync');
const registry = require('./services/registry');
const shortcut = require('./services/shortcut');
const publish = require('./services/publish');
const doctor = require('./services/doctor');
const ai = require('./services/ai');
const terminals = require('./services/terminals');
const hardware = require('./services/hardware');
const openrgb = require('./services/openrgb');
const projects = require('./services/projects');
const secrets = require('./services/secrets');
const firebaseAuth = require('./services/firebaseAuth');
const programs = require('./services/programs');
const cloudConfig = require('./services/cloudConfig');
const fans = require('./services/fans');
const dome = require('./services/dome');
const ocr = require('./services/ocr');
const system = require('./services/system');
const envs = require('./services/envs');
const graph = require('./services/graph');
const predict = require('./services/predict');
const git = require('./services/git');
const scaffold = require('./services/scaffold');
const tasks = require('./services/tasks');
const devtools = require('./services/devtools');
const tray = require('./tray');
const assistant = require('./services/assistant');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const CATALOG_PATH = path.join(__dirname, 'catalog', 'catalog.json');
const LINKS_PATH = path.join(__dirname, 'data', 'links.json');

/* --------------------------------------------------------- security helpers -- */
/* One place for the checks the renderer-facing IPC handlers share. The
   window is assumed to be compromised: it is sandboxed, navigation is
   blocked, CSP is locked down, and every path or URL that reaches the OS is
   re-validated here. */
const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const RENDERER_URL_PREFIX = pathToFileURL(`${RENDERER_DIR}${path.sep}`).href;

// Executables, scripts and OS shortcut types are never handed to shell.openPath.
const RISKY_OPEN = /\.(exe|bat|cmd|com|ps1|psm1|psd1|vbs|vbe|wsf|wsh|jse?|mjs|cjs|msi|msp|mst|lnk|scr|pif|hta|cpl|msc|scf|reg|desktop|sh|bash|zsh|command|appimage|run|jar|py|pyw|pl|rb|php|url)$/i;

function isRiskyOpenPath(abs, isDir) {
  return RISKY_OPEN.test(String(abs || '')) || Boolean(isDir && /\.app$/i.test(String(abs || '')));
}

/** True when `p` resolves inside `root` (symlinks and Windows 8.3 names included). */
function underRoot(root, p) {
  if (typeof p !== 'string' || !p.trim()) return false;
  try {
    const base = fs.realpathSync.native(root);
    const abs = path.resolve(p);
    const tail = [];
    let probe = abs;
    while (!fs.existsSync(probe) && path.dirname(probe) !== probe) { tail.unshift(path.basename(probe)); probe = path.dirname(probe); }
    const real = path.join(fs.realpathSync.native(probe), ...tail);
    const rel = path.relative(base, real);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  } catch { return false; }
}

function underDevRoot(p) {
  return underRoot(settings.get('devRoot') || devRoot(), p);
}

function envDirAllowed(dir) {
  return underDevRoot(dir) || underRoot(path.join(os.homedir(), '.virtualenvs'), dir);
}

/** Only plain https URLs without embedded credentials may be handed to the browser. */
function safeExternalUrl(url) {
  try {
    const u = new URL(String(url));
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return u.href;
  } catch { return null; }
}

function safeTempFileName(name) {
  return String(name || '').replace(/[^\w.\-]+/g, '_').replace(/^\.+/, '').slice(-120) || 'download';
}

const START_MINIMISED = process.argv.includes('--minimised') || process.argv.includes('--hidden');

// Set on the copy of ourselves that we start with an administrator token, so
// that copy never tries to elevate again - a failed IsInRole check would
// otherwise spawn UAC prompts forever.
const ELEVATED_FLAG = '--elevated';
const RELAUNCHED_ELEVATED = process.argv.includes(ELEVATED_FLAG);

let win = null;
let intro = null;
let cancelRequested = false;
let running = false;
let logStream = null;
let logFile = null;
let sudoKeepAlive = null;
let quitting = false;
let pendingUpdate = null;
let metricsUnsub = null;
let introFinished = false;
let booting = true;

/* ---------------------------------------------------------------- logging -- */
function openLog() {
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  logFile = path.join(dir, `programerly-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  logStream = fs.createWriteStream(logFile, { flags: 'a' });
  logStream.write([
    '========================================================================',
    ' ProGramerly - Basic Coding Software for All',
    ` Started ${new Date().toISOString()}`,
    ` Platform ${process.platform} ${process.arch} | Node ${process.versions.node}`,
    ' (c) 2018-2026 Antwerp Designs | Ionity (Pty) Ltd - Policy 986 AED',
    '========================================================================',
    '',
  ].join('\n'));

  // Trim to the newest 40 logs so this folder never becomes a problem.
  try {
    const old = fs.readdirSync(dir).filter((f) => f.endsWith('.log')).sort().reverse();
    old.slice(40).forEach((f) => { try { fs.unlinkSync(path.join(dir, f)); } catch { /* locked */ } });
  } catch { /* first run */ }
}

function emit(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function logLine(text, level = 'info') {
  if (logStream) logStream.write(`${new Date().toISOString()} ${text}\n`);
  emit('install:log', { text, level, ts: Date.now() });
}

/* ------------------------------------------------------------- elevation -- */
async function isElevated() {
  if (IS_WIN) {
    const { code } = await run(
      '$id=[Security.Principal.WindowsIdentity]::GetCurrent();'
      + '$p=New-Object Security.Principal.WindowsPrincipal($id);'
      + 'if ($p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 0 } else { exit 1 }',
      { timeoutMs: 15000 },
    );
    return code === 0;
  }
  return true; // macOS never runs the GUI as root; we prime sudo instead.
}

/**
 * Relaunch ProGramerly holding an administrator token.
 *
 * One consent dialog for the entire session: every winget and Chocolatey
 * installer started afterwards inherits the elevated token and installs
 * silently instead of raising its own UAC prompt per package.
 *
 * Three things here are load bearing, and all three were wrong before:
 *
 *  - the single-instance lock is released BEFORE the new process starts.
 *    Without that the elevated copy loses the race, quits during startup,
 *    and the user has consented to a UAC prompt for nothing.
 *  - Start-Process is awaited and its failure honoured, so a declined UAC
 *    leaves this app running normally instead of quitting into thin air.
 *  - the original argv is forwarded (plus ELEVATED_FLAG) so the elevated
 *    copy starts exactly the way this one did, and can never loop.
 */
async function relaunchElevated() {
  if (!IS_WIN) return { ok: false, error: 'Windows only' };
  if (RELAUNCHED_ELEVATED) return { ok: false, error: 'already relaunched once this session' };

  const psq = (v) => `'${String(v).replace(/'/g, "''")}'`;   // single-quote for PowerShell
  const passthrough = process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => a !== ELEVATED_FLAG);
  const argv = app.isPackaged
    ? [...passthrough, ELEVATED_FLAG]
    : [path.join(__dirname, '..', '..'), ...passthrough, ELEVATED_FLAG];

  const cmd = `try { Start-Process -FilePath ${psq(process.execPath)} `
    + `-ArgumentList @(${argv.map(psq).join(',')}) -Verb RunAs -ErrorAction Stop; exit 0 } `
    + 'catch { exit 1 }';

  try { app.releaseSingleInstanceLock(); } catch { /* older Electron: best effort */ }

  const { code } = await run(cmd, { timeoutMs: 180000 });
  if (code !== 0) {
    try { app.requestSingleInstanceLock(); } catch { /* best effort */ }
    return { ok: false, error: 'administrator access was declined' };
  }

  quitting = true;
  setTimeout(() => app.exit(0), 400);
  return { ok: true };
}

/**
 * Make sure this process holds an administrator token before any installer
 * runs. Returns true when we are elevated, false when the user said no and
 * we are carrying on as a standard user.
 */
async function ensureElevated() {
  if (!IS_WIN) return true;
  if (await isElevated()) return true;
  if (RELAUNCHED_ELEVATED) return false;
  const res = await relaunchElevated();
  return res.ok;   // ok === true means this process is already on its way out
}

/**
 * macOS + Linux: ask for the password once per run, natively, and route
 * every `sudo` underneath through SUDO_ASKPASS for the rest of this run (see
 * installer/askpass.js). osascript "with administrator privileges" alone
 * never primed sudo. No dialog at all when sudo is already passwordless.
 */
async function primeSudo() {
  if (IS_WIN) return { ok: true };
  const res = await askpass.begin((l) => logLine(l, 'warn'));
  setSessionEnv(res.ok ? res.env : {});
  engine.resetLinuxFacts();
  return res;
}

function stopSudoKeepAlive() {
  if (sudoKeepAlive) { clearInterval(sudoKeepAlive); sudoKeepAlive = null; }
  setSessionEnv({});
  askpass.end();
  engine.resetLinuxFacts();
}

/* ----------------------------------------------------------------- intro -- */
function showIntro() {
  return new Promise((resolve) => {
    if (!settings.get('showIntro') || START_MINIMISED) { resolve(); return; }

    intro = new BrowserWindow({
      width: 900,
      height: 560,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      center: true,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    intro.loadFile(path.join(__dirname, '..', 'renderer', 'intro.html'));
    intro.once('ready-to-show', () => intro.show());

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (intro && !intro.isDestroyed()) intro.destroy();
      intro = null;
      resolve();
    };
    ipcMain.once('intro:done', finish);
    // Hard ceiling: the app must never be held hostage by an animation.
    setTimeout(finish, 12000);
    // If the intro window itself fails to load, do not strand the app.
    intro.webContents.on('did-fail-load', finish);
  });
}

/* ---------------------------------------------------------------- window -- */
function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: '#070d16',
    title: 'ProGramerly - Basic Coding Software for All',
    icon: path.join(__dirname, '..', '..', 'build', IS_WIN ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: IS_MAC ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
    },
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', revealWindow);

  win.webContents.setWindowOpenHandler(({ url }) => {
    // https links only, without credentials: never hand file:, smb:, javascript:
    // or custom schemes to the OS.
    const safe = safeExternalUrl(url);
    if (safe) shell.openExternal(safe);
    return { action: 'deny' };
  });

  win.on('minimize', (e) => {
    if (settings.get('minimizeToTray') && tray.exists()) {
      e.preventDefault();
      win.hide();
    }
  });

  win.on('close', (e) => {
    if (running) {
      e.preventDefault();
      dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Keep installing', 'Stop and quit'],
        defaultId: 0,
        cancelId: 0,
        message: 'An installation is still running.',
        detail: 'Quitting now leaves packages half-installed. Stop anyway?',
      }).then(({ response }) => {
        // Stop the step in progress too, then really quit - destroy() alone
        // left the app alive in the tray with the install still running.
        if (response === 1) { cancelRequested = true; killAll(); quitting = true; win.destroy(); app.quit(); }
      });
      return;
    }
    if (!quitting && settings.get('closeToTray') && tray.exists()) {
      e.preventDefault();
      win.hide();
      tray.notify('ProGramerly is still running',
        'It keeps your code base in sync in the background. Right-click the tray icon to quit.');
    }
  });
}

/**
 * The window is built before the intro plays, so the renderer is warm by the
 * time the logo lands - but it only becomes visible once the intro is over.
 */
function revealWindow() {
  if (!introFinished) return;
  if (START_MINIMISED || settings.get('startMinimised')) return;
  if (win && !win.isDestroyed() && !win.isVisible()) win.show();
}

function showWindow(tab) {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (tab) emit('ui:tab', tab);
}

function toggleWindow() {
  if (win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()) win.hide();
  else showWindow();
}

/* -------------------------------------------------------------- services -- */
function serviceEmit(channel, payload) {
  emit(channel, payload);
  if (channel === 'sync:log' && logStream) {
    logStream.write(`${new Date().toISOString()} [sync] ${payload.text}\n`);
  }
}

function notifyUpdate(info) {
  pendingUpdate = info;
  emit('update:available', info);
  tray.notify('ProGramerly update available', `Version ${info.latest} is ready. Open ProGramerly to install it.`);
  if (settings.get('notifyAppUpdate') && Notification.isSupported()) {
    const n = new Notification({
      title: `ProGramerly ${info.latest} is available`,
      body: 'You choose when to install it. Click to see what changed.',
      silent: false,
    });
    n.on('click', () => showWindow('updates'));
    n.show();
  }
}

function startServices() {
  metrics.start(settings.get('metricsInterval'));
  metricsUnsub = metrics.subscribe((snap) => {
    predict.observe(snap);           // one sample per five minutes for the machine forecast
    if (win && !win.isDestroyed() && win.isVisible()) {
      win.webContents.send('metrics:tick', { metrics: snap, ping: netprobe.lastPingRef() });
    }
  });

  sync.init(serviceEmit);

  // Internal auth: forward every state change to the renderer, then restore a
  // previously signed-in identity so the UI shows the chip immediately.
  firebaseAuth.onChange((snap) => emit('auth:changed', snap));
  try { firebaseAuth.restore(); } catch { /* nothing persisted */ }

  // Bundled programs remain in read-only application resources until the
  // operator launches one. Staging almost 500 MB on every first run would be
  // wasteful; programs.launch() verifies and copies exactly one on demand -
  // or, in a build that ships without the payload, downloads that one from the
  // pinned programs release. The renderer only ever sees progress packets.
  programs.setProgressSink((packet) => emit('programs:progress', packet));

  // The DOME reads this machine through the services above. It is told where
  // the development root and the catalogue live rather than reaching for them,
  // so the only data it can serve is data a reader in its registry returns.
  dome.configure({
    devRoot,
    catalogPath: () => CATALOG_PATH,
    isElevated,
    osLabel: () => `${os.type()} ${os.release()} (${os.arch()})`,
  });
  // Processes, services, startup entries and the Relations graph read this
  // machine through the same services; nothing here is a stand-in.
  system.configure({ userData: () => app.getPath('userData'), isElevated });
  envs.configure({ devRoot, ai });
  // The 4.0 developer toolkit: Git Workbench, Forge, Tasks and Toolbox all
  // resolve paths against the same development root the rest of the app uses.
  git.configure({
    root: devRoot,
    identity: () => {
      const pub = settings.get('publish') || {};
      const prof = settings.get('profile') || {};
      return {
        name: prof.name || pub.authorName || 'ProGramerly User',
        email: prof.email || pub.authorEmail || 'progamerly@localhost',
      };
    },
  });
  scaffold.configure({ root: devRoot });
  tasks.configure({ root: devRoot });
  graph.configure({
    devRoot,
    catalogPath: () => CATALOG_PATH,
    services: { metrics, system, ai, projects, envs, settings, programs },
  });

  try {
    tray.create({
      show: (tab) => showWindow(tab),
      toggle: toggleWindow,
      quit: () => { quitting = true; app.quit(); },
      openLog: () => { if (logFile) shell.showItemInFolder(logFile); },
      syncNow: async () => { showWindow('updates'); await sync.runSync({ trigger: 'tray' }); },
      checkUpdate: async () => {
        const info = await updater.check();
        if (info.available) notifyUpdate(info);
        else tray.notify('ProGramerly', `You are on the newest build (${info.current}).`);
        showWindow('updates');
        emit('update:checked', info);
      },
      speedTest: () => { showWindow('network'); emit('ui:action', 'speedtest'); },
      setSync: (on) => { settings.save({ keepInSync: on }); sync.schedule(); tray.refreshMenu(); emit('settings:changed', settings.get()); },
      setAutoInstall: (on) => { settings.save({ autoInstallUpdates: on }); tray.refreshMenu(); emit('settings:changed', settings.get()); },
    });
  } catch (err) {
    // A desktop with no system tray (some Linux sessions, a locked-down VDI).
    // Everything else still runs; the window simply closes for real.
    logLine(`tray unavailable: ${err.message}`, 'warn');
  }

  // First app-update check, a little after launch so it never delays the UI.
  if (settings.get('checkAppUpdates')) {
    setTimeout(async () => {
      const info = await updater.check();
      emit('update:checked', info);
      if (info.available) notifyUpdate(info);
      updater.prune();
    }, 12000);
  }

  // Re-arm the schedule after the machine wakes: a laptop that slept through
  // 08:00 should sync when it comes back, not silently miss the day.
  try {
    powerMonitor.on('resume', () => sync.resume());
  } catch { /* not supported everywhere */ }
}

/* -------------------------------------------------------------------- IPC -- */
ipcMain.handle('catalog:get', async () => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  return {
    catalog,
    platform: engine.PLATFORM,
    osLabel: `${os.type()} ${os.release()} (${os.arch()})`,
    elevated: await isElevated(),
    devRoot: devRoot(),
    appVersion: app.getVersion(),
    logFile,
    settings: settings.get(),
    sync: sync.status(),
    update: pendingUpdate,
    fixtures: process.env.PROGRAMERLY_UI_FIXTURES === '1',
  };
});

ipcMain.handle('app:elevate', () => relaunchElevated());
ipcMain.handle('app:isElevated', () => isElevated());

ipcMain.handle('app:openLog', () => {
  if (logFile) shell.showItemInFolder(logFile);
  return logFile;
});

ipcMain.handle('app:openExternal', async (_e, url) => {
  const safe = safeExternalUrl(url);
  if (!safe) return { ok: false, error: 'only https links are opened' };
  await shell.openExternal(safe);
  return { ok: true };
});

ipcMain.handle('app:openDevRoot', () => {
  const root = devRoot();
  fs.mkdirSync(root, { recursive: true });
  shell.openPath(root);
  return root;
});

// Opens a folder or a document. Never an executable: shell.openPath would
// otherwise run any .exe/.bat/.desktop/.app a (compromised) renderer named.
ipcMain.handle('app:openPath', async (_e, p) => {
  if (typeof p !== 'string' || !p) return { ok: false, error: 'no path' };
  const abs = path.resolve(p);
  let isDir = false;
  try { isDir = fs.statSync(abs).isDirectory(); } catch { return { ok: false, error: 'not found' }; }
  if (isRiskyOpenPath(abs, isDir)) return { ok: false, error: 'refused: executables and scripts are never opened from here' };
  const err = await shell.openPath(abs);
  return err ? { ok: false, error: err } : { ok: true, path: abs };
});

ipcMain.handle('app:minimiseToTray', () => {
  if (win && !win.isDestroyed()) win.hide();
  return true;
});

ipcMain.handle('app:quit', () => { quitting = true; app.quit(); return true; });

/* --- settings ----------------------------------------------------------- */
ipcMain.handle('settings:get', () => settings.get());

ipcMain.handle('settings:set', (_e, patch) => {
  const before = settings.get();
  const next = settings.save(patch || {});

  if (patch && (patch.keepInSync !== undefined || patch.syncTimes !== undefined)) sync.schedule();
  if (patch && patch.metricsInterval !== undefined && patch.metricsInterval !== before.metricsInterval) {
    metrics.start(next.metricsInterval);
  }
  if (patch && patch.launchAtLogin !== undefined) {
    shortcut.setLaunchAtLogin(next.launchAtLogin, { minimised: true });
  }
  if (patch && patch.kioskMode !== undefined && win && !win.isDestroyed()) {
    // This is an explicit, reversible operator focus mode. The dashboard keeps
    // a visible exit control and Ctrl+Shift+K sends this same setting back.
    win.setKiosk(Boolean(next.kioskMode));
  }
  tray.refreshMenu();
  emit('settings:changed', next);
  return next;
});

ipcMain.handle('settings:reset', () => {
  const next = settings.reset();
  sync.schedule();
  metrics.start(next.metricsInterval);
  if (win && !win.isDestroyed()) win.setKiosk(Boolean(next.kioskMode));
  tray.refreshMenu();
  emit('settings:changed', next);
  return next;
});

/* --- intro -------------------------------------------------------------- */
ipcMain.handle('intro:config', () => {
  // The intro narrates the machine it is starting on, so the strata it draws
  // are the real ones. Everything here is cheap - no scans, no probes.
  let items = 0;
  let groups = 0;
  try {
    const cat = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    items = (cat.items || []).length;
    groups = (cat.groups || []).length;
  } catch { /* the catalogue is checked elsewhere */ }
  const m = metrics.snapshot() || {};
  const tools = programs.list();
  return {
    sound: Boolean(settings.get('introSound')),
    accent: settings.get('accent') || 'cyan',
    version: app.getVersion(),
    host: os.hostname(),
    os: `${os.type()} ${os.release()}`,
    cores: os.cpus().length,
    memGb: Math.round(os.totalmem() / 1e9),
    catalogue: items,
    groups,
    strata: (dome.FRAMEWORK.strata || []).map((s) => ({ id: s.id, label: s.label, strap: s.strap, segments: s.segments.length })),
    datasets: (dome.REGISTRY.datasets || []).length,
    presets: (dome.REGISTRY.presets || []).length,
    tools: tools.filter((t) => t.available).length,
    toolsTotal: tools.length,
    installed: (settings.get('installedIds') || []).length,
    disks: (m.disks || []).length,
    model: settings.get('aiDefaultModel') || null,
  };
});
ipcMain.on('intro:done', () => { /* resolved by the once() handler in showIntro */ });

/* --- metrics ------------------------------------------------------------ */
ipcMain.handle('metrics:snapshot', () => ({
  metrics: metrics.snapshot(),
  ping: netprobe.lastPingRef(),
}));

/* --- network ------------------------------------------------------------ */
ipcMain.handle('net:geo', () => netprobe.geo());

ipcMain.handle('net:sweep', async () => {
  const res = await netprobe.sweep((p) => emit('net:progress', p));
  return res;
});

ipcMain.handle('net:cancel', () => netprobe.cancel());

ipcMain.handle('net:speedtest', async () => {
  const res = await netprobe.speedTest((p) => emit('net:speed', p));
  emit('net:speedDone', res);
  return res;
});

ipcMain.handle('net:checkLinks', async () => sync.scanLinks());

ipcMain.handle('net:links', async () => {
  const data = JSON.parse(fs.readFileSync(LINKS_PATH, 'utf8'));
  return data;
});

/* --- sync + update ------------------------------------------------------ */
ipcMain.handle('sync:status', () => sync.status());
ipcMain.handle('sync:run', async (_e, opts) => sync.runSync({ trigger: 'manual', ...(opts || {}) }));

ipcMain.handle('update:check', async () => {
  const info = await updater.check();
  if (info.available) notifyUpdate(info);
  emit('update:checked', info);
  return info;
});

let downloadedUpdate = null; // the only file update:install will ever run
ipcMain.handle('update:download', async () => {
  if (!pendingUpdate || !pendingUpdate.available) return { ok: false, error: 'nothing to download' };
  const res = await updater.fetchUpdate(pendingUpdate, (p) => emit('update:progress', p));
  downloadedUpdate = res && res.ok && res.file ? res.file : null;
  emit('update:downloaded', res);
  return res;
});

ipcMain.handle('update:install', async () => {
  // Ignore any path from the renderer: run exactly what was downloaded and
  // SHA-256 checked in this process.
  if (!downloadedUpdate) return { ok: false, error: 'download the update first' };
  return updater.applyUpdate(downloadedUpdate);
});

/* --- registry ----------------------------------------------------------- */
ipcMain.handle('registry:scan', () => registry.scan());

ipcMain.handle('registry:apply', async (_e, ids) => registry.apply(
  ids || [],
  { allowRemovals: Boolean(settings.get('registryAllowFlaggedRemovals')) },
  (t, l) => { logLine(t, l); emit('maint:log', { text: t, level: l, ts: Date.now() }); },
));

ipcMain.handle('registry:tool', async (_e, id) => registry.runTool(
  id,
  (t, l) => { logLine(t, l); emit('maint:log', { text: t, level: l, ts: Date.now() }); },
));

ipcMain.handle('registry:openEditor', (_e, key) => registry.openEditor(key));
ipcMain.handle('registry:openBackups', () => registry.openBackups());

/* --- push & release (developer/maintainer feature) ----------------------- */
function publishLog(t, l) {
  logLine(`[publish] ${t}`, l);
  emit('publish:log', { text: t, level: l, ts: Date.now() });
}

/* --- AI workspace -------------------------------------------------------- */
function aiLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [ai] ${text}\n`);
  emit('ai:log', { text, level, ts: Date.now() });
}

ipcMain.handle('ai:endpoints', () => ai.endpoints());
ipcMain.handle('ai:models', () => ai.ollamaModels());
ipcMain.handle('ai:loaded', () => ai.ollamaLoaded());
ipcMain.handle('ai:curated', () => ai.CURATED);
ipcMain.handle('ai:environments', () => ai.environments(devRoot()));
ipcMain.handle('ai:delete', async (_e, model) => {
  aiLog(`removing ${model}...`);
  const res = await ai.ollamaDelete(model);
  aiLog(res.ok ? `${model} removed.` : `could not remove ${model} (HTTP ${res.code || '?'})`, res.ok ? 'ok' : 'err');
  return res;
});
ipcMain.handle('ai:pull', async (_e, model) => {
  if (!model) return { ok: false, error: 'no model named' };
  aiLog(`ollama pull ${model}`, 'head');
  const res = await ai.ollamaPull(model, (p) => {
    if (p.error) { aiLog(`  ${p.error}`, 'err'); return; }
    emit('ai:pull', { model, ...p });
    if (p.text) aiLog(`  ${p.text}`);
  });
  aiLog(res.ok ? `${model} is on this machine.` : `pull failed: ${res.error || res.code}`, res.ok ? 'ok' : 'err');
  return res;
});

/* --- talking to models ----------------------------------------------------- */
let chatSeq = 0;

ipcMain.handle('ai:targets', () => assistant.targets());
ipcMain.handle('ai:gpu', () => ai.gpu());

ipcMain.handle('ai:chat', async (_e, req) => {
  const id = ++chatSeq;
  const res = await assistant.chat(req, (t) => emit('ai:token', { id, ...t }));
  emit('ai:token', { id, done: true, stats: res.stats || null, ok: res.ok, error: res.error || null });
  return { id, ...res };
});

/* --- the Ionity DOME ----------------------------------------------------- */
/* Five strata bound to real readers, the registered data sets behind them, and
   the local model answering from those sets and nothing else. */

ipcMain.handle('dome:overview', (_e, opts) => dome.overview(opts || {}));
ipcMain.handle('dome:stratum', (_e, id) => dome.stratum(id));
ipcMain.handle('dome:segment', (_e, id) => dome.segment(id));
ipcMain.handle('dome:datasets', () => dome.datasets());
ipcMain.handle('dome:dataset', (_e, id) => dome.dataset(id));
ipcMain.handle('dome:presets', (_e, scope) => dome.presets(scope));
ipcMain.handle('dome:refresh', (_e, prefix) => { dome.invalidate(prefix); return true; });

/** Pick the model the copilot should use: the configured small default first. */
async function preferredTarget(explicit) {
  if (explicit && explicit.model) return explicit;
  const list = await assistant.targets();
  if (!list.length) return null;
  if (list[0].preferred && list[0].cloud) return list[0];
  const want = String(settings.get('aiDefaultModel') || '');
  const base = want.split(':')[0];
  return list.find((t) => String(t.model || '') === want)
    || list.find((t) => String(t.model || '').startsWith(base))
    || list[0];
}

/**
 * Ask the local model a question about this machine. The brief is built from
 * registered sets only; the model never sees anything else, and the reply
 * streams back on its own channel so the AI workspace chat is untouched.
 */
ipcMain.handle('dome:ask', async (_e, req = {}) => {
  const id = ++chatSeq;
  const target = await preferredTarget(req.target);
  if (!target) {
    return { id, ok: false, error: 'No AI provider is on. Open AEDi > Providers: turn on local AI (Ollama) or add a Claude API key.' };
  }
  let pack;
  try {
    pack = await dome.brief({ scope: req.scope, setIds: req.setIds, presetId: req.presetId });
  } catch (err) {
    return { id, ok: false, error: `The brief could not be built: ${err.message}` };
  }
  const question = String(req.question || pack.question || 'Report on the sets above.').slice(0, 4000);
  emit('dome:token', { id, start: true, model: target.model, sets: pack.sets, chars: pack.chars, preset: pack.preset });

  const res = await assistant.chat({
    endpointId: target.endpointId,
    port: target.port,
    model: target.model,
    messages: [{ role: 'system', content: pack.system }, { role: 'user', content: question }],
  }, (t) => emit('dome:token', { id, ...t }));

  emit('dome:token', { id, done: true, ok: res.ok, error: res.error || null, stats: res.stats || null });
  return { id, ...res, model: target.model, sets: pack.sets, question };
});

/**
 * Write the whole dome to a Markdown report: every stratum, every segment with
 * its reading, and every registered set with its state. This is the artefact
 * you hand someone who asks what the machine is.
 */
ipcMain.handle('dome:report', async () => {
  try {
    const ov = await dome.overview();
    const reg = await dome.datasets();
    const L = [];
    L.push('# ProGramerly - workstation DOME report');
    L.push('');
    L.push('Ionity (Pty) Ltd | AEDI - Policy 986 AED');
    L.push(`Machine: ${ov.host} - ${os.type()} ${os.release()} (${os.arch()})`);
    L.push(`Read at: ${new Date().toISOString()}  |  ProGramerly ${app.getVersion()}`);
    L.push('');
    L.push(`${ov.counts.strata} strata, ${ov.counts.segments} segments, `
      + `${ov.counts.datasets} registered data sets, ${ov.counts.presets} analysis presets.`);
    L.push('');
    L.push(`> ${ov.sourceNote}`);
    for (const st of ov.strata) {
      L.push('');
      L.push(`## ${st.order}. ${st.label} - ${st.strap}`);
      L.push('');
      L.push(`${st.summary}`);
      L.push('');
      L.push(`**${st.value == null ? 'not read' : `${st.value}%`}** (${st.level}) - ${st.read}`);
      L.push('');
      L.push('| Segment | Reading | Level | Detail | Reads |');
      L.push('| --- | ---: | --- | --- | --- |');
      for (const sg of st.segments) {
        L.push(`| ${sg.name} (${sg.code}) | ${sg.value == null ? '-' : `${sg.value}%`} `
          + `| ${sg.level} | ${sg.label}${sg.detail ? ` - ${sg.detail}` : ''} | ${sg.reads.join(', ')} |`);
      }
    }
    L.push('');
    L.push('## Data sets');
    L.push('');
    L.push('| Set | Class | State | About |');
    L.push('| --- | --- | --- | --- |');
    for (const d of reg.datasets) {
      L.push(`| \`${d.id}\` | ${d.class} | ${d.available ? `${d.rows} rows` : `unavailable - ${d.reason || 'no reason'}`} | ${d.about} |`);
    }
    L.push('');
    L.push('---');
    L.push('(c) 2018-2026 Antwerp Designs | Ionity (Pty) Ltd - All rights reserved - TM');
    const dir = path.join(app.getPath('userData'), 'reports');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `dome-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
    fs.writeFileSync(file, `${L.join('\n')}\n`, 'utf8');
    return { ok: true, file, segments: ov.counts.segments, datasets: reg.datasets.length };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

/* --- OCR and document reading ------------------------------------------- */
/* Two kinds of reader, both local: an OCR engine (Tesseract, RapidOCR,
   EasyOCR) and a vision model through Ollama. Text streams back on its own
   channel so a long page does not arrive as one lump. */

ipcMain.handle('ocr:engines', () => ocr.engines());

let lastOcrPick = '';
ipcMain.handle('ocr:pick', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Read a page',
    properties: ['openFile'],
    filters: [
      { name: 'Images and PDFs', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tif', 'tiff', 'gif', 'pdf'] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, cancelled: true };
  const file = res.filePaths[0];
  lastOcrPick = path.resolve(file);
  return { ok: true, file, name: path.basename(file), bytes: fs.statSync(file).size };
});

ipcMain.handle('ocr:read', async (_e, req = {}) => {
  // Only the file the operator picked in the native dialog this session can be read.
  if (!req || typeof req.filePath !== 'string' || !lastOcrPick || path.resolve(req.filePath) !== lastOcrPick) {
    return { ok: false, error: 'Pick a page with the native file dialog first.' };
  }
  const id = ++chatSeq;
  emit('ocr:token', { id, start: true, engineId: req.engineId || null, file: req.filePath || '' });
  const res = await ocr.read(req, (token) => emit('ocr:token', { id, token }));
  emit('ocr:token', { id, done: true, ok: res.ok, error: res.error || null });
  dome.invalidate('ds:ocr');
  return { id, ...res };
});

ipcMain.handle('ocr:save', (_e, { text, name } = {}) => {
  try {
    const dir = path.join(app.getPath('userData'), 'readings');
    const file = ocr.saveText(String(text || ''), name || 'reading', dir);
    return { ok: true, file };
  } catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('ocr:openFolder', () => {
  const dir = path.join(app.getPath('userData'), 'readings');
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});

ipcMain.handle('dome:openReports', () => {
  const dir = path.join(app.getPath('userData'), 'reports');
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});

/* --- fan control --------------------------------------------------------- */
/* Channels and temperatures come off the sensor tree; curves are designed,
   previewed and stored here; the apply belongs to the tool with the driver. */

/* --- System: processes, services, startup, listeners --------------------- */
function sysLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [system] ${text}\n`);
  emit('sys:log', { text, level, ts: Date.now() });
}
ipcMain.handle('sys:processes', () => system.processes());
ipcMain.handle('sys:services', () => system.services());
ipcMain.handle('sys:startup', () => system.startup());
ipcMain.handle('sys:listeners', () => system.listeners());
ipcMain.handle('sys:kill', async (_e, pid) => {
  const r = await system.kill(pid);
  sysLog(r.ok ? `ended process ${pid}` : `could not end ${pid}: ${r.error}`, r.ok ? 'info' : 'error');
  return r;
});
ipcMain.handle('sys:service', async (_e, { name, action }) => {
  const r = await system.serviceControl(name, action);
  sysLog(r.ok ? `${action} ${name} → ${r.state}` : `${action} ${name} failed: ${r.error}`, r.ok ? 'info' : 'error');
  return r;
});
ipcMain.handle('sys:startupDisable', async (_e, entry) => {
  const r = await system.startupDisable(entry);
  sysLog(r.ok ? `disabled startup entry ${entry && entry.name}${r.backup ? ` (backup ${r.backup})` : ''}` : `disable failed: ${r.error}`, r.ok ? 'info' : 'error');
  return r;
});
ipcMain.handle('sys:startupEnable', async (_e, entry) => {
  const r = await system.startupEnable(entry);
  sysLog(r.ok ? `restored startup entry ${entry && entry.name}` : `restore failed: ${r.error}`, r.ok ? 'info' : 'error');
  return r;
});
ipcMain.handle('sys:openBackups', () => {
  const dir = path.join(app.getPath('userData'), 'startup-backups');
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});

/* --- Environments -------------------------------------------------------- */
function envLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [envs] ${text}\n`);
  emit('env:log', { text, level, ts: Date.now() });
}
ipcMain.handle('env:tools', () => envs.tools());
ipcMain.handle('env:list', () => envs.list());
ipcMain.handle('env:create', async (_e, spec) => {
  const r = await envs.create(spec || {}, envLog);
  dome.invalidate('ds:python');
  return r;
});
const ENV_OUTSIDE = { ok: false, error: 'that folder is outside the folders ProGramerly manages (the dev root or ~/.virtualenvs)' };
ipcMain.handle('env:packages', (_e, dir) => (envDirAllowed(dir) ? envs.packages(dir) : ENV_OUTSIDE));
ipcMain.handle('env:install', (_e, { dir, packages } = {}) => (envDirAllowed(dir) ? envs.install(dir, packages, envLog) : ENV_OUTSIDE));
ipcMain.handle('env:freeze', (_e, dir) => (envDirAllowed(dir) ? envs.freeze(dir, envLog) : ENV_OUTSIDE));
ipcMain.handle('env:compose', (_e, { dir, action } = {}) => (envDirAllowed(dir) ? envs.compose(dir, action, envLog) : ENV_OUTSIDE));
ipcMain.handle('env:remove', async (_e, entry) => {
  const r = await envs.remove(entry, envLog);
  dome.invalidate('ds:python');
  return r;
});
ipcMain.handle('env:terminal', (_e, dir) => {
  let isDir = false;
  try { isDir = typeof dir === 'string' && fs.statSync(path.resolve(dir)).isDirectory(); } catch { isDir = false; }
  if (!isDir) return { ok: false, error: 'not a folder' };
  const list = terminals.list();
  const first = (Array.isArray(list) ? list : (list && list.terminals) || []).find((t) => t.available);
  if (!first) return { ok: false, error: 'no shell found on this machine' };
  return terminals.open(first.id, dir);
});
/** Ask AEDi for an environment recipe. Returns the parsed spec for the operator to confirm - nothing is created here. */
ipcMain.handle('env:recipe', async (_e, { prompt } = {}) => {
  const target = await preferredTarget();
  if (!target) return { ok: false, error: 'No AI provider is on. Open AEDi > Providers: turn on local AI (Ollama) or add a Claude API key.' };
  let text = '';
  const res = await assistant.chat({
    endpointId: target.endpointId, port: target.port, model: target.model,
    messages: [{ role: 'system', content: envs.RECIPE_SYSTEM }, { role: 'user', content: String(prompt || '').slice(0, 2000) }],
  }, (t) => { if (t.token) text += t.token; });
  if (!res.ok) return { ok: false, error: res.error || 'the model did not answer', model: target.model };
  try { return { ok: true, model: target.model, spec: envs.parseRecipe(text), raw: text }; } catch (err) { return { ok: false, error: err.message, model: target.model, raw: text }; }
});

/* --- Relations graph ----------------------------------------------------- */
let lastGraph = null;
ipcMain.handle('graph:build', async (_e, opts) => {
  lastGraph = await graph.build(opts || {});
  return lastGraph;
});
/** Ask AEDi about one node: the node, its relations, and the live sets its kind belongs to. */
ipcMain.handle('graph:ask', async (_e, { nodeId, question } = {}) => {
  const id = ++chatSeq;
  const target = await preferredTarget();
  if (!target) return { id, ok: false, error: 'No AI provider is on. Open AEDi > Providers: turn on local AI (Ollama) or add a Claude API key.' };
  if (!lastGraph) lastGraph = await graph.build({});
  const desc = graph.describe(lastGraph, nodeId);
  if (!desc) return { id, ok: false, error: `no node "${nodeId}" in the current graph` };
  const n = lastGraph.nodes.find((x) => x.id === nodeId);
  const setsFor = { process: ['metrics.live'], hidden: ['metrics.live'], port: ['ports.listeners'], service: [], volume: ['disks.volumes'], model: ['ollama.models', 'gpu.devices'], env: ['python.envs'], repo: ['projects.repos'], gpu: ['gpu.devices'], cpu: ['metrics.live', 'sensors.tree'], ram: ['metrics.live', 'memory.state'] };
  const pack = await dome.brief({ setIds: setsFor[n.kind] || ['metrics.live'] });
  const q = String(question || `Explain what "${n.label}" is on this machine, what it is related to, whether it looks healthy, and what action if any is worth taking. Be concrete and brief.`).slice(0, 4000);
  emit('dome:token', { id, start: true, model: target.model, sets: pack.sets, chars: pack.chars + desc.length, preset: { id: 'graph', name: `AEDi · ${n.label}`, scope: n.group } });
  const res = await assistant.chat({
    endpointId: target.endpointId, port: target.port, model: target.model,
    messages: [{ role: 'system', content: `${pack.system}\n\n${desc}` }, { role: 'user', content: q }],
  }, (t) => emit('dome:token', { id, ...t }));
  emit('dome:token', { id, done: true, ok: res.ok, error: res.error || null, stats: res.stats || null });
  return { id, ...res, model: target.model };
});

ipcMain.handle('fans:channels', () => fans.channels());
ipcMain.handle('fans:summary', () => fans.summary());
ipcMain.handle('fans:profiles', () => fans.profiles());
ipcMain.handle('fans:save', (_e, profile) => { dome.invalidate('ds:fans'); return fans.saveProfile(profile); });
ipcMain.handle('fans:delete', (_e, id) => { dome.invalidate('ds:fans'); return fans.deleteProfile(id); });
ipcMain.handle('fans:active', (_e, id) => fans.setActive(id));
ipcMain.handle('fans:fromPreset', (_e, { presetId, channelId, sourceSensorId, name }) => {
  dome.invalidate('ds:fans');
  return fans.fromPreset(presetId, { channelId, sourceSensorId, name });
});
ipcMain.handle('fans:export', (_e, id) => fans.exportProfile(id));
ipcMain.handle('fans:openFolder', () => shell.openPath(fans.exportDir()));
ipcMain.handle('fans:presets', () => fans.PRESETS);

ipcMain.handle('ai:benchmark', async (_e, target) => {
  if (!target || target.cloud || target.endpointId === assistant.CLAUDE_ID) {
    return { ok: false, error: 'Benchmark times local models; Claude runs in Anthropic\'s cloud.' };
  }
  aiLog(`benchmark: ${target.model} on ${target.endpoint}`, 'head');
  const res = await ai.benchmark(target, () => {});
  if (res.ok) {
    aiLog(`  ${res.tokens} tokens in ${res.elapsedMs} ms -> ${res.tokensPerSec ?? '?'} tok/s`
      + (res.measured ? ' (server-measured)' : ' (chunk-counted estimate)')
      + (res.loadMs ? `, model load ${res.loadMs} ms` : ''), 'ok');
  } else aiLog(`  failed: ${res.error}`, 'err');
  return res;
});

/*
 * "Explain this" - a paste box for an error, a log excerpt, a stack trace.
 * The system prompt keeps the model on the job: what it means, the likely
 * cause, the next thing to try. No poetry.
 */
ipcMain.handle('ai:explain', async (_e, { target, text, context }) => {
  const id = ++chatSeq;
  const system = 'You are a senior engineer helping on a developer workstation. '
    + 'The user pastes an error, log excerpt or stack trace. Answer in plain prose, under 200 words: '
    + '(1) what it means, (2) the most likely cause, (3) the single next thing to try. '
    + 'If a command would help, give it on its own line. Do not speculate beyond the evidence.'
    + (context ? ` Machine context: ${context}` : '');
  const res = await assistant.chat({ ...target, messages: [{ role: 'system', content: system }, { role: 'user', content: text }] },
    (t) => emit('ai:token', { id, ...t }));
  emit('ai:token', { id, done: true, stats: res.stats || null, ok: res.ok, error: res.error || null });
  return { id, ...res };
});

/* --- projects ------------------------------------------------------------- */
function projLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [proj] ${text}\n`);
  emit('proj:log', { text, level, ts: Date.now() });
}
ipcMain.handle('proj:scan', () => projects.scan(settings.get('devRoot') || devRoot()));
ipcMain.handle('proj:fetch', (_e, dir) => {
  if (!underDevRoot(dir)) return { ok: false, error: 'that folder is outside the development root ProGramerly manages' };
  return projects.fetch(dir, projLog);
});
ipcMain.handle('proj:fetchAll', () => projects.fetchAll(settings.get('devRoot') || devRoot(), projLog));
ipcMain.handle('proj:openEditor', (_e, dir) => {
  if (!underDevRoot(dir)) return { ok: false, error: 'that folder is outside the development root ProGramerly manages' };
  return projects.openInEditor(dir);
});

/* --- Git Workbench (4.0) -------------------------------------------------- */
/* Every operation resolves the repository itself inside the service: the
   renderer's path is only ever a hint, checked to be inside the dev root and
   a real git worktree before a single git command runs. */
function gitLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [git] ${text}\n`);
  emit('git:log', { text, level: level || 'info', ts: Date.now() });
}
ipcMain.handle('git:repos', () => projects.scan(devRoot()));
ipcMain.handle('git:status', (_e, dir) => git.status(dir));
ipcMain.handle('git:diff', (_e, req = {}) => git.diff(req.dir, req));
ipcMain.handle('git:file', (_e, req = {}) => git.fileContent(req.dir, req));
ipcMain.handle('git:stage', async (_e, req = {}) => {
  const r = await git.stage(req.dir, req.files);
  gitLog(r.ok ? `staged ${r.staged.length} file(s)` : `stage failed: ${r.error}`, r.ok ? 'info' : 'warn');
  return r;
});
ipcMain.handle('git:stageAll', (_e, dir) => git.stageAll(dir));
ipcMain.handle('git:unstage', async (_e, req = {}) => {
  const r = await git.unstage(req.dir, req.files);
  gitLog(r.ok ? `unstaged ${r.unstaged.length} file(s)` : `unstage failed: ${r.error}`, r.ok ? 'info' : 'warn');
  return r;
});
ipcMain.handle('git:discard', async (_e, req = {}) => {
  const r = await git.discard(req.dir, req.files);
  gitLog(r.ok ? `discarded changes in ${r.discarded.length} file(s)` : `discard: ${r.error}`, r.ok ? 'info' : 'warn');
  return r;
});
ipcMain.handle('git:commit', async (_e, req = {}) => {
  const r = await git.commit(req.dir, req);
  gitLog(r.ok ? `commit ${r.commit ? r.commit.short : 'ok'}: ${String(req.message || '').split('\n')[0].slice(0, 80)}` : `commit failed: ${r.error}`, r.ok ? 'ok' : 'warn');
  return r;
});
ipcMain.handle('git:branches', (_e, dir) => git.branches(dir));
ipcMain.handle('git:checkout', async (_e, req = {}) => {
  const r = await git.checkout(req.dir, req);
  gitLog(r.ok ? `switched to ${r.branch}` : `checkout failed: ${r.error}`, r.ok ? 'info' : 'warn');
  return r;
});
ipcMain.handle('git:fetch', (_e, dir) => git.fetch(dir));
ipcMain.handle('git:pull', (_e, dir) => git.pull(dir));
ipcMain.handle('git:push', (_e, dir) => git.push(dir));
ipcMain.handle('git:log', (_e, req = {}) => git.log(req.dir, req));
ipcMain.handle('git:show', (_e, req = {}) => git.show(req.dir, req.hash));
ipcMain.handle('git:stash', (_e, req = {}) => git.stash(req.dir, req));
ipcMain.handle('git:remotes', (_e, dir) => git.remotes(dir));
ipcMain.handle('git:identity', (_e, dir) => git.identity(dir));
ipcMain.handle('git:init', async (_e, req = {}) => {
  const folder = git.safeFolderName(req && req.name);
  if (!folder) return { ok: false, error: 'Give the repository a simple folder name (letters, digits, . _ -).' };
  const r = await git.initRepo(path.join(git.root(), folder));
  gitLog(r.ok ? `initialised repository ${r.dir}` : `init failed: ${r.error}`, r.ok ? 'ok' : 'warn');
  return r;
});
ipcMain.handle('git:clone', async (_e, req = {}) => {
  const r = await git.cloneRepo(req && req.url, req && req.name);
  gitLog(r.ok ? `cloned into ${r.dir}` : `clone failed: ${r.error}`, r.ok ? 'ok' : 'warn');
  return r;
});

/* --- Forge: new project from a template (4.0) ----------------------------- */
ipcMain.handle('forge:templates', () => scaffold.list());
ipcMain.handle('forge:create', async (_e, raw = {}) => {
  const prof = settings.get('profile') || {};
  const pub = settings.get('publish') || {};
  const spec = {
    template: String(raw.template || ''),
    name: String(raw.name || ''),
    description: String(raw.description || ''),
    license: raw.license === 'MIT' ? 'MIT' : '',
    gitInit: raw.gitInit !== false,
    initialCommit: raw.initialCommit !== false,
    install: Boolean(raw.install),
    author: String(raw.author || prof.name || pub.authorName || '').trim(),
    authorEmail: String(raw.authorEmail || prof.email || pub.authorEmail || '').trim(),
    root: git.root(),
  };
  const lines = [];
  const forgeLog = (text, level = 'info') => {
    const row = { text: String(text), level, ts: Date.now() };
    lines.push(row);
    if (logStream) logStream.write(`${new Date().toISOString()} [forge] ${row.text}\n`);
    emit('forge:log', row);
  };
  try {
    const res = await scaffold.create(spec, forgeLog);
    if (res && res.ok) forgeLog(`Done - ${res.dir}`, 'ok');
    return { ...res, log: lines };
  } catch (err) {
    forgeLog(`Forge failed: ${err.message}`, 'err');
    return { ok: false, error: err.message, log: lines };
  }
});

/* --- Tasks: run the project's own scripts (4.0) --------------------------- */
ipcMain.handle('tasks:discover', (_e, dir) => tasks.discoverWithTools(dir || devRoot()));
ipcMain.handle('tasks:run', (_e, req = {}) => tasks.start({ dir: req.dir, taskId: req.taskId }, (packet) => emit(packet.type, packet)));
ipcMain.handle('tasks:stop', (_e, runId) => tasks.stop(runId));
ipcMain.handle('tasks:active', () => tasks.activeRun());

/* --- Toolbox: offline developer utilities (4.0) --------------------------- */
ipcMain.handle('devtools:run', (_e, req = {}) => devtools.run(req && req.tool, (req && req.input) || {}));

/* --- terminals ----------------------------------------------------------- */
ipcMain.handle('term:list', () => terminals.list());
ipcMain.handle('term:wsl', () => terminals.wslDistros());
ipcMain.handle('term:open', (_e, { id, extra }) => terminals.open(id, devRoot(), extra));

/* --- hardware ------------------------------------------------------------ */
function hwLog(text, level) {
  if (logStream) logStream.write(`${new Date().toISOString()} [hw] ${text}\n`);
  emit('hw:log', { text, level, ts: Date.now() });
}

ipcMain.handle('hw:sensors', () => hardware.sensors());
ipcMain.handle('hw:tools', () => hardware.toolStatus());
ipcMain.handle('hw:installTool', (_e, id) => hardware.installTool(id, hwLog));
ipcMain.handle('hw:launchTool', (_e, id) => {
  const res = hardware.launchTool(id);
  hwLog(res.ok ? res.detail : `could not launch: ${res.error}`, res.ok ? 'ok' : 'err');
  return res;
});
ipcMain.handle('hw:memory', () => hardware.memoryState());
ipcMain.handle('hw:ramFlush', () => hardware.ramFlush(hwLog));
ipcMain.handle('hw:purgeStandby', () => hardware.purgeStandby(hwLog));
ipcMain.handle('hw:clearTemp', () => hardware.clearTempCache(hwLog));

/* --- RGB (OpenRGB SDK) --------------------------------------------------- */
ipcMain.handle('rgb:status', () => openrgb.status());
ipcMain.handle('rgb:setColor', async (_e, { hex, device }) => {
  const res = await openrgb.setColor(hex, device === null || device === undefined ? null : Number(device));
  hwLog(res.ok
    ? `RGB ${hex} -> ${res.applied.filter((a) => a.ok).length} device(s)`
    : `RGB failed: ${res.error}`, res.ok ? 'ok' : 'err');
  return res;
});
ipcMain.handle('rgb:applyMode', async (_e, { device, mode }) => {
  const res = await openrgb.applyMode(device, mode);
  hwLog(res.ok ? `RGB mode: ${res.detail}` : `RGB mode failed: ${res.error}`, res.ok ? 'ok' : 'err');
  return res;
});

/* --- profile ------------------------------------------------------------- */
ipcMain.handle('profile:get', async () => {
  const env = await doctor.environment(() => {});
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const installed = settings.get('installedIds') || [];
  return {
    profile: settings.get('profile') || {},
    identity: catalog.meta || {},
    machine: env,
    installedCount: installed.length,
    installedNames: catalog.items.filter((i) => installed.includes(i.id)).map((i) => i.name),
    appVersion: app.getVersion(),
    elevated: await isElevated(),
    devRoot: devRoot(),
  };
});
ipcMain.handle('profile:save', (_e, patch) => {
  const next = { ...(settings.get('profile') || {}), ...(patch || {}) };
  settings.save({ profile: next });
  return next;
});

/* --- system doctor ------------------------------------------------------- */
function doctorLog(text) {
  if (logStream) logStream.write(`${new Date().toISOString()} [doctor] ${text}\n`);
  emit('doctor:log', { text, ts: Date.now() });
}

let lastReportDir = '';

ipcMain.handle('doctor:scan', () => doctor.diagnose(doctorLog));
ipcMain.handle('doctor:fix', async (_e, id) => {
  const pub = settings.get('publish') || {};
  // Fixes that need root on a Mac get the same one-password session the
  // installer uses, opened just for the fix and closed straight after.
  const needsRoot = IS_MAC && ['rosetta'].includes(id) && !running;
  if (needsRoot) {
    const primed = await primeSudo();
    if (!primed.ok) return { ok: false, detail: primed.error };
  }
  try {
    return await doctor.fixOne(id, doctorLog, { authorName: pub.authorName, authorEmail: pub.authorEmail });
  } finally { if (needsRoot) stopSudoKeepAlive(); }
});
ipcMain.handle('doctor:fixAll', () => {
  const pub = settings.get('publish') || {};
  return doctor.fixAll(doctorLog, { authorName: pub.authorName, authorEmail: pub.authorEmail });
});
ipcMain.handle('doctor:report', async () => {
  const res = await doctor.fullReport(doctorLog);
  lastReportDir = res.dir;
  return { dir: res.dir, summary: res.diagnostics.summary, results: res.diagnostics.results };
});
ipcMain.handle('doctor:openFolder', async () => {
  const dir = lastReportDir || path.join(app.getPath('userData'), 'diagnostics');
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* already there */ }
  await shell.openPath(dir);
  return dir;
});
ipcMain.handle('doctor:environment', () => doctor.environment(doctorLog));
ipcMain.handle('doctor:cleanScan', () => doctor.cleanupPreview());
ipcMain.handle('doctor:cleanRun', (_e, ids) => doctor.cleanupRun(ids || [], doctorLog));
ipcMain.handle('doctor:port', (_e, port) => doctor.whoHasPort(port));
ipcMain.handle('doctor:portScan', () => doctor.scanCommonPorts());

ipcMain.handle('publish:status', async () => {
  const p = settings.get('publish') || {};
  const st = await publish.status({ owner: p.repoOwner, repo: p.repoName });
  return { ...st, packaged: app.isPackaged, appVersion: app.getVersion() };
});

ipcMain.handle('publish:setRepo', (_e, patch) => {
  const next = settings.save({ publish: patch || {} });
  return next.publish;
});

ipcMain.handle('publish:setToken', (_e, token) => {
  try {
    secrets.setToken(token);
    const next = settings.save({ publish: { hasToken: secrets.hasToken() } });
    return { ok: true, publish: next.publish };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('publish:clearToken', () => {
  secrets.clearToken();
  const next = settings.save({ publish: { hasToken: false } });
  return { ok: true, publish: next.publish };
});

ipcMain.handle('publish:installGh', async () => publish.installGh(publishLog));

ipcMain.handle('publish:run', async () => {
  const p = settings.get('publish') || {};
  const owner = p.repoOwner || 'Ionity-Global-Pty-Ltd';
  const repo = p.repoName || 'ProGramerly';
  const cfg = {
    owner,
    repo,
    remoteUrl: p.remoteUrl || `https://github.com/${owner}/${repo}.git`,
    version: app.getVersion(),
    description: 'Basic Coding Software for All. One free desktop app that installs a complete development environment.',
    author: { name: p.authorName, email: p.authorEmail },
  };
  publishLog(`Starting push & release for v${cfg.version} -> ${owner}/${repo}`, 'head');
  return publish.publishRelease(cfg, publishLog);
});

/* --- shortcuts ---------------------------------------------------------- */
ipcMain.handle('app:createShortcut', async () => shortcut.createDesktopShortcut({
  minimised: Boolean(settings.get('startMinimised')),
}));
ipcMain.handle('app:loginState', () => shortcut.loginState());

/* --- auth (internal Ionity Google sign-in) ------------------------------ */
ipcMain.handle('auth:signIn', async () => {
  try {
    const res = await firebaseAuth.signIn();
    logLine(`Signed in: ${res.user.email}`, 'ok');
    return { ok: true, ...res };
  } catch (e) {
    logLine(`Sign-in failed: ${e.message}`, 'warn');
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('auth:signOut', () => {
  const u = firebaseAuth.currentUser();
  firebaseAuth.signOut();
  if (u) logLine(`Signed out: ${u.email}`);
  return { ok: true };
});
ipcMain.handle('auth:state', () => firebaseAuth.state());
ipcMain.handle('auth:config', () => cloudConfig.effective());

/* --- cloud config (built-in + bring-your-own Firebase) ------------------ */
ipcMain.handle('cloud:config', () => cloudConfig.effective());
ipcMain.handle('cloud:setConfig', (_e, patch) => cloudConfig.setConfig(patch));
ipcMain.handle('cloud:clearConfig', () => cloudConfig.clearConfig());

// Write bytes from a cloud download to a temp file and open it with the OS
// default app (the "open externally" path for CAD/binaries the app cannot
// preview inline). base64 keeps the IPC payload structured-clone-safe.
ipcMain.handle('cloud:saveTemp', async (_e, payload) => {
  try {
    const { name, base64 } = payload || {};
    if (!name || !base64) return { ok: false, error: 'name and base64 are required' };
    const safe = safeTempFileName(name);
    if (isRiskyOpenPath(safe, false)) return { ok: false, error: 'refused: executables and scripts are never written to the download temp folder' };
    const dir = path.join(app.getPath('temp'), 'programerly-files');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.resolve(dir, safe);
    const rel = path.relative(path.resolve(dir), dest);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, error: 'refused: invalid file name' };
    fs.writeFileSync(dest, Buffer.from(String(base64), 'base64'));
    return { ok: true, path: dest };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('cloud:openExternalFile', async (_e, payload) => {
  try {
    const { name, base64 } = payload || {};
    if (!name || !base64) return { ok: false, error: 'name and base64 are required' };
    const safe = safeTempFileName(name);
    // Same rule as app:openPath - a download is opened by the OS only when it
    // is a document, never when it is an executable, script or shortcut.
    if (isRiskyOpenPath(safe, false)) return { ok: false, error: 'refused: executables and scripts are never opened from here' };
    const dir = path.join(app.getPath('temp'), 'programerly-files');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.resolve(dir, safe);
    const rel = path.relative(path.resolve(dir), dest);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, error: 'refused: invalid file name' };
    fs.writeFileSync(dest, Buffer.from(String(base64), 'base64'));
    const err = await shell.openPath(dest);
    if (err) return { ok: false, error: err, path: dest };
    return { ok: true, path: dest };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

/* --- programs (bundled Ionity utilities) -------------------------------- */
ipcMain.handle('programs:list', () => programs.list());
ipcMain.handle('programs:launch', (_e, id) => programs.launch(id));
ipcMain.handle('programs:hydrate', () => programs.hydrate());
ipcMain.handle('programs:openFolder', () => programs.openFolder());

/* --- AEDi Predict ------------------------------------------------------- */
/* Forecasts for the selection and the machine, learned from this machine's
   own runs. Every figure carries its class; the local model may explain a
   pack but never adds a number to it. */
let lastForecast = null;

ipcMain.handle('predict:forecast', async (_e, ids) => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const elevated = IS_WIN ? await isElevated() : true;
  lastForecast = await predict.forecast(catalog, ids || [], { snapshot: metrics.snapshot(), elevated });
  return lastForecast;
});
ipcMain.handle('predict:machine', () => predict.machine(metrics.snapshot()));
ipcMain.handle('predict:suggest', (_e, ids) => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  return predict.suggest(catalog, ids || [], settings.get('installedIds') || []);
});
ipcMain.handle('predict:history', () => predict.history());
ipcMain.handle('predict:facts', (_e, force) => predict.readFacts(Boolean(force)));
ipcMain.handle('predict:reset', () => predict.reset());
ipcMain.handle('predict:explain', async (_e, req = {}) => {
  const id = ++chatSeq;
  const target = await preferredTarget(req.target);
  if (!target) return { id, ok: false, error: 'No AI provider is on. Open AEDi > Providers: turn on local AI (Ollama) or add a Claude API key.' };
  const pack = req.pack || lastForecast;
  if (!pack) return { id, ok: false, error: 'Nothing to explain yet - forecast a selection first.' };
  const messages = predict.explainMessages(pack, predict.machine(metrics.snapshot()));
  emit('predict:token', { id, start: true, model: target.model });
  const res = await assistant.chat({ endpointId: target.endpointId, port: target.port, model: target.model, messages },
    (t) => emit('predict:token', { id, ...t }));
  emit('predict:token', { id, done: true, ok: res.ok, error: res.error || null, stats: res.stats || null });
  return { id, ...res, model: target.model };
});

/* --- AEDi assistant: providers and task helpers (3.9.0) ----------------- */
let lastRun = null;          // { results, queue } of the most recent install run

ipcMain.handle('assistant:status', () => assistant.status());
ipcMain.handle('assistant:configure', (_e, patch = {}) => {
  const allowed = {};
  ['aiLocalEnabled', 'aiClaudeEnabled', 'aiClaudeModel', 'aiProvider', 'aiAutoBrief'].forEach((k) => {
    if (patch[k] !== undefined) allowed[k] = patch[k];
  });
  if (allowed.aiProvider && !['auto', 'local', 'claude'].includes(allowed.aiProvider)) delete allowed.aiProvider;
  settings.save(allowed);
  emit('settings:changed', settings.get());
  return assistant.status();
});
ipcMain.handle('assistant:setKey', async (_e, key) => {
  const res = assistant.setKey(key);
  if (!res.ok) return res;
  if (res.cleared) { settings.save({ aiClaudeEnabled: false }); emit('settings:changed', settings.get()); return { ok: true, cleared: true }; }
  // Prove the key works before switching Claude on.
  const models = await assistant.claudeModels({ force: true });
  if (!models.ok) { assistant.setKey(''); return { ok: false, error: `Anthropic refused the key: ${models.error}` }; }
  const current = settings.get('aiClaudeModel');
  const pick = models.models.some((m) => m.id === current) ? current
    : (models.models.find((m) => /sonnet/i.test(m.id)) || models.models[0] || {}).id || '';
  settings.save({ aiClaudeEnabled: true, aiClaudeModel: pick });
  emit('settings:changed', settings.get());
  return { ok: true, models: models.models, model: pick };
});
ipcMain.handle('assistant:models', () => assistant.claudeModels());

function assistantStream(fn) {
  return async (_e, req = {}) => {
    const id = ++chatSeq;
    const res = await fn(req, (t) => emit('assistant:token', { id, ...t }));
    emit('assistant:token', { id, done: true, ok: res.ok, error: res.error || null, stats: res.stats || null });
    return { id, ...res };
  };
}
ipcMain.handle('assistant:recommend', assistantStream((req, onToken) => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  return assistant.recommend({ text: req.text, catalog, applies: engine.applies }, onToken);
}));
ipcMain.handle('assistant:explainRun', assistantStream((_req, onToken) => {
  if (!lastRun) return Promise.resolve({ ok: false, error: 'No install has run in this session yet.' });
  return assistant.explainRun(lastRun, onToken);
}));
ipcMain.handle('assistant:explainDoctor', assistantStream((req, onToken) => assistant.explainDoctor({ results: req.results }, onToken)));

/* --- installer ---------------------------------------------------------- */
ipcMain.handle('install:cancel', () => {
  cancelRequested = true;
  // Stop the item in progress as well, not only the ones queued after it.
  const stopped = running ? killAll() : 0;
  if (stopped) logLine(`Cancel: stopped ${stopped} running step${stopped === 1 ? '' : 's'}.`, 'warn');
  return true;
});

ipcMain.handle('install:start', async (_e, ids) => {
  if (running) return { ok: false, error: 'already running' };
  running = true;
  cancelRequested = false;

  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const queue = engine.orderSelection(catalog, ids || []);

  if (IS_WIN && !(await isElevated())) {
    // Last line of defence: autoElevate is normally handled at launch, but if
    // it was switched off (or UAC was declined then) say so once, here, rather
    // than letting every package in the queue raise its own dialog.
    logLine('Not running as administrator - each installer will ask for consent on its own.', 'warn');
    logLine('Settings > "Run as administrator automatically" removes those prompts.', 'warn');
    emit('install:needsElevation', true);
  }

  if (!IS_WIN && queue.length) {
    logLine(`Asking for your ${IS_MAC ? 'Mac' : 'Linux'} password once (native dialog)...`);
    const primed = await primeSudo();
    logLine(primed.ok ? 'Administrator access ready - every installer in this run uses it, nothing asks again.'
      : `No administrator access (${primed.error}) - items that need it will fail; everything else continues.`,
    primed.ok ? 'ok' : 'warn');
  }

  emit('install:queue', queue.map((i) => ({ id: i.id, name: i.name })));

  const results = [];
  const runStarted = Date.now();
  for (let idx = 0; idx < queue.length; idx += 1) {
    const item = queue[idx];
    const itemStarted = Date.now();
    if (cancelRequested) {
      emit('install:item', { id: item.id, status: 'skipped', detail: 'cancelled' });
      results.push({ id: item.id, status: 'skipped' });
      continue;
    }
    emit('install:item', { id: item.id, status: 'running', index: idx, total: queue.length });
    logLine('');
    logLine(`--- [${idx + 1}/${queue.length}] ${item.name} -------------------------`, 'head');

    let res;
    const tail = [];        // the last lines of this item's log, for "Explain failures"
    try {
      // eslint-disable-next-line no-await-in-loop
      res = await engine.installItem(item, (l) => { logLine(l); tail.push(l); if (tail.length > 60) tail.shift(); });
    } catch (err) {
      res = { status: 'failed', detail: err.message };
      logLine(`unhandled error: ${err.message}`, 'err');
    }

    logLine(`=> ${item.name}: ${res.status} (${res.detail})`,
      res.status === 'ok' ? 'ok' : res.status === 'failed' ? 'err' : 'warn');
    res.ms = Date.now() - itemStarted;
    emit('install:item', { id: item.id, ...res, index: idx, total: queue.length });
    results.push({ id: item.id, ...res, logTail: res.status === 'ok' ? [] : tail.slice() });
  }

  lastRun = { results, queue: queue.map((i) => ({ id: i.id, name: i.name })) };
  stopSudoKeepAlive();
  running = false;

  // Teach the forecast what this machine actually did.
  try {
    const learned = predict.record({ results, totalMs: Date.now() - runStarted, predicted: lastForecast });
    if (learned.ok) logLine(`AEDi Predict learned from this run (${learned.runs} run${learned.runs === 1 ? '' : 's'} on record, speed factor ${learned.speedFactor}).`);
  } catch (err) {
    logLine(`AEDi Predict could not record this run: ${err.message}`, 'warn');
  }

  // Remember what this machine now has, so the sync run knows what to watch.
  const installed = new Set(settings.get('installedIds') || []);
  results.filter((r) => r.status === 'ok').forEach((r) => installed.add(r.id));
  settings.save({ installedIds: [...installed] });

  const summary = {
    ok: results.filter((r) => r.status === 'ok').length,
    partial: results.filter((r) => r.status === 'partial').length,
    failed: results.filter((r) => r.status === 'failed').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    needsReboot: queue.some((i) => i.reboot),
    logFile,
  };
  logLine('');
  logLine(`DONE  ok=${summary.ok} partial=${summary.partial} failed=${summary.failed} skipped=${summary.skipped}`, 'head');
  emit('install:done', summary);
  return { ok: true, summary, results };
});

/* ---------------------------------------------------------------- macOS menu -- */
/* A Mac app with no Edit menu cannot copy or paste in its own text fields,
   and every Mac user reaches for Cmd+, to open Settings. */
function macMenuTemplate() {
  const open = (tab) => () => showWindow(tab);
  return [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'Cmd+,', click: open('settings') },
        { label: 'Check for Updates…', click: open('updates') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'Go',
      submenu: [
        { label: 'Software', accelerator: 'Cmd+1', click: open('software') },
        { label: 'AEDi Assistant', accelerator: 'Cmd+2', click: open('ai') },
        { label: 'Doctor', accelerator: 'Cmd+3', click: open('doctor') },
        { label: 'Terminals', accelerator: 'Cmd+4', click: open('terminals') },
      ],
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
}

/* ---------------------------------------------------------------- lifecycle -- */
/* Every web contents in this process - main window, intro, HUD - gets the same
   rules: no webviews, no child windows, no navigation away from the bundled
   renderer, and any https link request is handed to the system browser. */
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => { event.preventDefault(); });
  contents.setWindowOpenHandler(({ url }) => {
    const safe = safeExternalUrl(url);
    if (safe) shell.openExternal(safe);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!String(url || '').startsWith(RENDERER_URL_PREFIX)) event.preventDefault();
  });
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(async () => {
    openLog();

    // The renderer needs no camera, microphone, geolocation, notifications,
    // MIDI, serial, USB or clipboard-read permission. Deny every web request
    // and every permission check up front; the OS integration the app does
    // use lives in the main process, not in the window.
    try {
      const ses = session.defaultSession;
      ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      if (typeof ses.setDevicePermissionHandler === 'function') ses.setDevicePermissionHandler(() => false);
      if (typeof ses.setBluetoothPairingHandler === 'function') ses.setBluetoothPairingHandler((_details, callback) => callback({ confirmed: false }));
    } catch (err) {
      logLine(`permission hardening unavailable: ${err.message}`, 'warn');
    }

    // One prompt, at the very start, before a window is ever drawn. Everything
    // the installer does afterwards runs silently underneath it.
    if (IS_WIN && !RELAUNCHED_ELEVATED && settings.get('autoElevate')) {
      if (!(await isElevated())) {
        const res = await relaunchElevated();
        if (res.ok) return;    // the elevated copy takes over; this one exits
        logLine(`Continuing as a standard user: ${res.error}.`, 'warn');
      }
    }
    publish.configure(app.getAppPath());
    doctor.configure({
      userData: app.getPath('userData'),
      logDir: path.join(app.getPath('userData'), 'logs'),
      appPath: app.getAppPath(),
    });
    predict.configure({ userData: app.getPath('userData') });
    Menu.setApplicationMenu(IS_MAC ? Menu.buildFromTemplate(macMenuTemplate()) : null);

    createWindow();      // hidden - warms up while the intro plays
    startServices();
    await showIntro();
    introFinished = true;
    booting = false;
    revealWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else showWindow();
    });
  });

  app.on('before-quit', () => { quitting = true; });

  app.on('window-all-closed', () => {
    // The intro closes before the main window is shown - do not read that as
    // "the user closed everything". The tray also keeps the sync service
    // alive; only a real quit tears it down.
    if (booting) return;
    if (!IS_MAC && !tray.exists()) app.quit();
  });

  app.on('will-quit', () => {
    stopSudoKeepAlive();
    if (metricsUnsub) metricsUnsub();
    metrics.stop();
    sync.stop();
    tray.destroy();
    if (logStream) { try { logStream.end(); } catch { /* already closed */ } }
  });
}
