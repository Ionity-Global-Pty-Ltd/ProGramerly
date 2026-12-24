'use strict';
/* ProGramerly - the Ai-OS shell (renderer)
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Layout lifted from IONITY Ai-OS 1.6.0: top bar, hero with the ask box, a
   lower deck (workstation dome + four stats + module tiles), a dock, and an
   app window that every workspace opens into. This file is the shell only.
   The workspaces themselves are the existing ProGramerly views: they are
   parked in #apps-store and moved into #aw-content when opened, so all of
   renderer.js keeps working unchanged - showTab() is wrapped, not replaced.

   Loaded by renderer.js after its own definitions, so every top-level
   binding of renderer.js (api, $, VIEWS, showTab, boot, INFO, SETTINGS,
   CATALOG, aiTargets, send, loadTargets, ...) is in scope here. */

(() => {
  /* ------------------------------------------------------------ registry */
  const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const GLYPH = {
    software: SVG('<path d="M12 3v18M3 12h18"/><rect x="4" y="4" width="16" height="16" rx="4"/>'),
    ai: SVG('<path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8z"/>'),
    projects: SVG('<path d="M6 3v12"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>'),
    monitor: SVG('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
    network: SVG('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
    hardware: SVG('<rect x="4" y="4" width="16" height="16" rx="3"/><rect x="9" y="9" width="6" height="6"/>'),
    doctor: SVG('<path d="M12 21s-7-4.5-7-11a7 7 0 0 1 14 0c0 6.5-7 11-7 11z"/><path d="M12 8v6M9 11h6"/>'),
    terminals: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'),
    maintenance: SVG('<path d="M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2 2 0 0 1-2.8-2.8l9.4-9.4z"/>'),
    updates: SVG('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
    settings: SVG('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
    fans: SVG('<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 2-7 5-7 1.5 0 2 1.5 1 3-1.2 1.8-3.5 3-6 4M14 12c4 0 7 2 7 5 0 1.5-1.5 2-3 1-1.8-1.2-3-3.5-4-6M12 14c0 4-2 7-5 7-1.5 0-2-1.5-1-3 1.2-1.8 3.5-3 6-4M10 12c-4 0-7-2-7-5 0-1.5 1.5-2 3-1 1.8 1.2 3 3.5 4 6"/>'),
    cic: SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>'),
    mcp: SVG('<path d="M12 3l8 3v6c0 4.5-3.5 8-8 9-4.5-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    about: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
    dome: SVG('<path d="M3 17a9 9 0 0 1 18 0"/><path d="M2 17h20"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M12 8V5"/>'),
    reading: SVG('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    relations: SVG('<circle cx="12" cy="12" r="2.6"/><circle cx="4.5" cy="6" r="2"/><circle cx="19.5" cy="6" r="2"/><circle cx="4.5" cy="18" r="2"/><circle cx="19.5" cy="18" r="2"/><path d="M6.3 7.2l3.8 3.2M17.7 7.2l-3.8 3.2M6.3 16.8l3.8-3.2M17.7 16.8l-3.8-3.2"/>'),
    envs: SVG('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
    system: SVG('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="M7 9h4M7 12h7"/>'),
    predict: SVG('<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 3v18M5 7l7 4 7-4"/>'),
    git: SVG('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M8.5 6H14a4 4 0 0 1 0 8H8.5"/>'),
    forge: SVG('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/><path d="M12 3v5M9.5 5.5h5"/>'),
    tasks: SVG('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9h6M8 13h6M8 17h3"/><path d="M16 8l4 2.5-4 2.5z"/>'),
    toolbox: SVG('<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'),
  };
  /* The Ionity icon set (icons.js) replaces the line glyphs wherever it loaded:
     tiles, dock and window heads all draw from the same three-layer icons. */
  if (window.PGIcons) {
    for (const k of new Set([...Object.keys(GLYPH), 'predict'])) GLYPH[k] = window.PGIcons.svg(k);
  }
  /* Segment icons live with the DOME surface so both use the same set. */
  const SEG = () => (window.PGApps && window.PGApps.GLYPHS) || {};

  /* One entry per dock button / tile. `tab` is the renderer.js VIEWS key the
     app shows (fans reuses the Hardware workspace); `tool` is a programs.json
     id; `launch` means the app is the tool itself and opens no window. */
  const APPS = {
    software: { name: 'Software', sub: 'Provision a complete toolchain', view: 'softwareApp', tab: 'software', hue: '#2f7ff0', scope: 'toolchain', desc: 'Tick. Install. Done - one elevated run.' },
    ai: { name: 'AEDi · Assistant', sub: 'Local Ollama or Claude - both off until you choose', view: 'aiView', tab: 'ai', hue: '#00c8f0', scope: 'intelligence', desc: 'Providers, models, chat, GPU. You choose what leaves the machine.' },
    projects: { name: 'Projects', sub: 'Git state across every workspace', view: 'projectsView', tab: 'projects', hue: '#8b7cf5', scope: 'repos', desc: 'Every repo under the dev root, live.' },
    // The 4.0 developer toolkit: the inner loop after provisioning.
    git: { name: 'Git Workbench', sub: 'Status - diff - commit - branches - history - stash', builtin: 'git', hue: '#f0a03c', scope: 'repos', desc: 'Stage, commit, branch, pull, push and review diffs.' },
    forge: { name: 'Forge', sub: 'New project from a curated template', builtin: 'forge', hue: '#bdd631', scope: 'toolchain', desc: 'Scaffold, git init and first commit in one step.' },
    tasks: { name: 'Tasks', sub: 'Run project scripts, builds, tests and stacks', builtin: 'tasks', hue: '#3d8f63', scope: 'toolchain', desc: 'Discover and run the tasks a project already defines.' },
    toolbox: { name: 'Toolbox', sub: 'JSON - Base64 - Hash - JWT - Regex - Diff - Colour', builtin: 'toolbox', hue: '#8b7cf5', scope: 'toolchain', desc: 'Everyday developer utilities, offline.' },
    monitor: { name: 'Monitor', sub: 'Telemetry, disks and network history', view: 'monitorView', tab: 'monitor', hue: '#bdd631', scope: 'all', desc: 'CPU, memory, drives, network - live.' },
    network: { name: 'Network', sub: 'Sweep, throughput and official links', view: 'networkView', tab: 'network', hue: '#2f7ff0', scope: 'services-ports', desc: 'Regions, speed test, link registry.' },
    hardware: { name: 'Hardware', sub: 'Sensors, cooling, RGB and memory', view: 'hardwareView', tab: 'hardware', hue: '#f0a03c', scope: 'hardware', desc: 'Sensors, fans, RGB and RAM.' },
    doctor: { name: 'Doctor', sub: 'Diagnostics, cleanup and ports', view: 'doctorView', tab: 'doctor', hue: '#f0686a', scope: 'health-scan', desc: 'Scan, then fix - with a report folder.' },
    terminals: { name: 'Terminals', sub: 'Open a real installed shell', view: 'terminalsView', tab: 'terminals', hue: '#5d7181', scope: 'env-path', desc: 'PowerShell, cmd, Git Bash, WSL, Nushell.' },
    maintenance: { name: 'Maintenance', sub: 'Registry repair and system tools', view: 'maintView', tab: 'maintenance', hue: '#a9762d', scope: 'registry', desc: 'Documented registry fixes, exported first.' },
    updates: { name: 'Operations', sub: 'Updates, sync and releases', view: 'updatesView', tab: 'updates', hue: '#3d8f63', scope: 'toolchain', desc: 'Update checks, scheduled sync, push & release.' },
    settings: { name: 'Settings', sub: 'Profile, startup and application controls', view: 'settingsView', tab: 'settings', hue: '#5d7181', desc: 'Startup, tray, kiosk, profile.' },
    // Ionity tools - capabilities of ProGramerly, laid out the Ai-OS way
    dome: { name: 'The Ionity DOME', sub: 'Five strata · 25 segments · live sets', builtin: 'dome', hue: '#00c8f0', scope: 'all', desc: 'The workstation as structure. Drill in. Ask AEDi.' },
    relations: { name: 'Relations', sub: 'Processes · ports · services · models · repos, as one graph', builtin: 'relations', hue: '#2f7ff0', scope: 'all', desc: 'Everything running, seen and unseen, and how it connects.' },
    envs: { name: 'Environments', sub: 'venv · uv · conda · Node · Docker', builtin: 'envs', hue: '#8b7cf5', scope: 'toolchain', desc: 'Make one in a sentence. Real commands, real folders.' },
    system: { name: 'System', sub: 'Processes · services · startup · ports', builtin: 'system', hue: '#a9762d', scope: 'system', desc: 'End, stop, restart, disable - one click each.' },
    predict: { name: 'AEDi Predict', sub: 'Likelihood · time · disk · what belongs next', builtin: 'predict', hue: '#f0a03c', scope: 'toolchain', desc: 'Forecast the run before it starts. Learns from every run here.' },
    reading: { name: 'Reading', sub: 'OCR engines · local vision models', builtin: 'ocr', scope: 'vision', hue: '#8b7cf5', desc: 'Page, screenshot or PDF → text. On this machine.' },
    fans: { name: 'Fan control', sub: 'Channels · curves · thermal sources', builtin: 'fans', tool: 'fanzi', hue: '#00c8f0', scope: 'thermal', desc: 'Every channel, its curve, and what it commands now.' },
    cic: { name: 'CiC', sub: 'Central Ionity Control', tool: 'cic', launch: true, hue: '#0e9ab8', desc: 'The IONITY CiC workstation utility.' },
    mcp: { name: 'MCP audit', sub: 'Internal side tool · maintainers', tool: 'mcp-audit', launch: true, side: true, hue: '#8b7cf5', desc: 'Internal. Asks before it runs.' },
    about: { name: 'About ProGramerly', sub: 'Ionity (Pty) Ltd · AEDI', about: true, hue: '#00c8f0', desc: '' },
  };
  const TILE_ORDER = ['git', 'forge', 'tasks', 'toolbox', 'dome', 'relations', 'ai', 'predict', 'envs', 'system', 'software', 'projects', 'monitor', 'reading', 'fans', 'cic'];

  /* One hue per stratum. The dome, its legend and every segment icon carry it,
     so the deck reads as five subjects rather than five grey rings. */
  const STRATUM_HUE = {
    hardware: '#f0a03c', system: '#8b7cf5', storage: '#bdd631',
    toolchain: '#2f7ff0', intelligence: '#00c8f0',
  };
  const STAT_HUE = { cpu: '#00c8f0', mem: '#8b7cf5', disk: '#bdd631', net: '#2f7ff0' };

  /* The five shell accents. Chosen in Settings; applied to the ambient field,
     the orb, the ask box and every primary control through one variable. */
  const ACCENTS = {
    cyan: '#00c8f0', blue: '#2f7ff0', violet: '#8b7cf5', lime: '#bdd631', amber: '#f0a03c',
  };

  let tools = [];                 // programs.list()
  let mounted = null;             // { id, el } currently in the app window
  let shellSettings = {};
  let lastMetrics = null;
  let aiSetup = null;             // null | 'install' | 'pull' | 'busy'
  let aiPulling = false;
  let preferredTarget = null;
  let aiList = [];                // api.aiTargets() - the models on this machine
  let domePresets = [];           // the analysis presets in the registry
  let domeTimer = null;           // the re-read interval, rebuilt when it changes
  let briefBusy = false;
  let askSeq = 0;

  const safe = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, Number(v) || 0));
  const setText = (id, t) => { const e = $(id); if (e) e.textContent = t; };
  const store = () => $('apps-store');

  function humanBytes(n) {
    n = Number(n) || 0; if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB']; const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), u.length - 1);
    const v = n / (1024 ** i); return `${v.toFixed(i < 2 || v >= 100 ? 0 : 1)} ${u[i]}`;
  }
  function humanBits(bps) {
    const v = (Number(bps) || 0) * 8;
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)} Gb/s`; if (v >= 1e6) return `${(v / 1e6).toFixed(1)} Mb/s`;
    if (v >= 1e3) return `${Math.round(v / 1e3)} kb/s`; return `${Math.round(v)} b/s`;
  }
  function humanDuration(s) {
    s = Math.max(0, Math.floor(Number(s) || 0));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return `${d ? `${d}d ` : ''}${h}h ${m}m`;
  }

  let toastTimer = null;
  function toast(text, kind = '') {
    const t = $('toast'); setText('toast-text', text);
    t.className = kind; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3400);
  }

  /* ------------------------------------------------------ window manager */
  const coreShowTab = showTab;

  function tabOf(id) { const a = APPS[id]; return a && a.tab ? a.tab : id; }

  function closeApp() {
    if (teardown) { try { teardown(); } catch { /* best effort */ } teardown = null; }
    detachAwAnswer();
    if (mounted) {
      // Park the workspace again; renderer.js state inside it is untouched.
      store().appendChild(mounted.el);
      mounted = null;
    }
    $('overlay').classList.remove('on');
    $('overlay').setAttribute('aria-hidden', 'true');
    document.querySelectorAll('.dock-btn.active').forEach((b) => b.classList.remove('active'));
    activeTab = 'home';
  }

  function paintAppHead(id, app) {
    $('aw-glyph').innerHTML = GLYPH[id] || GLYPH.about;
    $('aw-name').innerHTML = `${safe(app.name)}<span id="aw-sub">${safe(app.sub || '')}</span>`;
    const extra = $('aw-extra'); extra.innerHTML = '';
    if (app.tool) {
      const tool = tools.find((t) => t.id === app.tool);
      const b = document.createElement('button');
      b.className = 'btn primary'; b.id = 'aw-tool-btn';
      b.textContent = tool && tool.available ? `Open ${tool.product || app.name}` : `${app.name} · not in this build`;
      b.disabled = !(tool && tool.launchable);
      b.addEventListener('click', () => launchTool(app.tool, b));
      extra.appendChild(b);
      // The product's public GitHub release, when the manifest carries one
      // (FANZi IO-nity 4.0.0). Opens in the browser; never fetched by the app.
      if (tool && tool.release && tool.release.page) {
        const r = document.createElement('button');
        r.className = 'btn ghost'; r.id = 'aw-release-btn';
        r.textContent = `${tool.product || app.name} ${tool.release.version || ''} · release`.replace(/\s+/g, ' ');
        r.title = tool.release.page;
        r.addEventListener('click', () => api.openExternal(tool.release.page));
        extra.appendChild(r);
      }
    }
    addAskControl(id, app, extra);
  }

  /* Built-in surfaces (the DOME, fan control) are mounted into their own
     element rather than being one of renderer.js's views. Each may return a
     teardown, which runs when the window closes. */
  const builtinEls = new Map();
  let teardown = null;

  /* The window is shown first and the surface loads inside it. A built-in
     surface reads this machine to draw itself; making the operator wait on a
     blank deck for that read would be the wrong way round. */
  function mountBuiltin(id, kind, opts = {}) {
    if (!window.PGApps || !window.PGApps[kind]) {
      toast(`The ${APPS[id].name} surface did not load.`, 'bad');
      return false;
    }
    let el = builtinEls.get(id);
    if (!el) {
      el = document.createElement('main');
      el.id = `${id}App`;
      el.className = 'view pad';
      builtinEls.set(id, el);
      store().appendChild(el);
    }
    $('aw-content').appendChild(el);
    mounted = { id, el, builtin: true };
    activeTab = id;
    Promise.resolve()
      .then(() => window.PGApps[kind].mount(el, { api, toast, openApp, focus: opts.focus, safe }))
      .then((fn) => { if (mounted && mounted.id === id) teardown = fn || null; })
      .catch((error) => {
        if (!mounted || mounted.id !== id) return;
        el.innerHTML = '';
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = `This surface failed to open: ${error.message || error}`;
        el.appendChild(p);
      });
    return true;
  }

  async function openApp(id, opts = {}) {
    const app = APPS[id]; if (!app) return;
    if (id === '_ask') { $('ask-input').focus(); return; }
    if (app.launch) { await launchTool(app.tool); return; }
    if (mounted && mounted.id !== id) closeApp();
    if (app.builtin) {
      const done = mountBuiltin(id, app.builtin, opts);
      if (!done) return;
    } else if (app.about) {
      mountAbout();
    } else {
      coreShowTab(tabOf(id));              // renderer.js: visibility, lazy loaders, activeTab
      const el = $(app.view);
      if (!el) return;
      if (!mounted || mounted.el !== el) { $('aw-content').appendChild(el); mounted = { id, el }; }
    }
    paintAppHead(id, app);
    $('overlay').classList.add('on');
    $('overlay').setAttribute('aria-hidden', 'false');
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('active', b.dataset.app === id));
    if (app.tool === 'fanzi') toast('Fan control: the sensors are live below - open Fanzi for the curves.', 'good');
  }

  function mountAbout() {
    let el = $('aboutApp');
    if (!el) {
      el = document.createElement('main'); el.id = 'aboutApp'; el.className = 'view pad';
      el.innerHTML = `<section class="card">
        <h3>ProGramerly · Basic Coding Software for All</h3>
        <p class="muted">One combined Ionity workstation: the Ai-OS operator layout, a complete toolchain installer, live telemetry, local AI through Ollama, and the Ionity tools - fan control, CiC - built in and verified against their SHA-256 pins before they run.</p>
        <p class="muted" id="aboutVersionLine"></p>
        <p class="muted">Governance: Policy 986 AED · Licence AED 900 · © 2018-2026 Antwerp Designs | Ionity (Pty) Ltd - All rights reserved - TM<br>Author: Johan Wilhelm van Antwerp · <a href="https://www.ionity.today">ionity.today</a> · <a href="https://www.ionity.co.za">ionity.co.za</a><br><i>Building Tomorrow, Today.</i></p>
      </section>`;
      store().appendChild(el);
    }
    el.hidden = false;
    setText('aboutVersionLine', `Version ${INFO.appVersion} · ${INFO.osLabel || ''} · ${INFO.elevated ? 'Administrator' : 'Standard user'}`);
    $('aw-content').appendChild(el); mounted = { id: 'about', el };
  }

  // Wrap renderer.js navigation: any showTab() from a button inside a
  // workspace now lands in the app window too.
  showTab = function shellShowTab(tab) {
    if (!VIEWS[tab] && !APPS[tab]) return;
    openApp(tab);
  };
  // Built-in surfaces can hand off to one another (Relations → Environments).
  window.PGShell = { openApp, closeApp, toast };
  window.addEventListener('pg:ai-changed', async () => {
    try { shellSettings = await api.getSettings(); } catch { /* keep the last copy */ }
    refreshAi();
  });

  async function launchTool(toolId, button) {
    const tool = tools.find((t) => t.id === toolId);
    const app = Object.values(APPS).find((a) => a.tool === toolId) || { name: toolId };
    if (!tool) { toast(`${app.name} is not part of this build.`, 'bad'); return; }
    if (!tool.launchable) {
      if (tool.release && tool.release.page && !tool.available) {
        toast(`${tool.product || app.name} is not bundled in this build - opening the public ${tool.release.version || ''} release.`.replace(/\s+/g, ' '), 'good');
        api.openExternal(tool.release.page);
        return;
      }
      toast(tool.available ? `${app.name} runs on Windows only.` : `${app.name} is not in this build - install the full Windows release.`, 'bad');
      return;
    }
    if (tool.requiresConfirmation && !window.confirm(`${tool.product || app.name} is a setup program. Verify and start it now?`)) return;
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Verifying…'; }
    toast(`Hash-checking ${tool.product || app.name}…`);
    try {
      const r = await api.programs.launch(toolId);
      toast(r.ok ? `${tool.product || app.name} opened from its verified copy.` : `${app.name}: ${r.error || 'could not launch'}`, r.ok ? 'good' : 'bad');
    } catch (e) { toast(`${app.name}: ${e.message || e}`, 'bad'); }
    await loadTools();
    if (button) { button.textContent = label; button.disabled = !tool.launchable; }
  }

  /* -------------------------------------------------------------- tiles */
  function tileLive(id) {
    const app = APPS[id];
    if (!app.tool) return 1;
    const t = tools.find((x) => x.id === app.tool);
    if (!t) return 0;
    if (t.integrity === 'invalid') return 2;
    return t.available ? 1 : 0;
  }
  function buildTiles() {
    const host = $('modules'); host.innerHTML = '';
    TILE_ORDER.forEach((id) => {
      const app = APPS[id];
      const b = document.createElement('button');
      b.className = 'tile'; b.dataset.app = id; b.dataset.live = String(tileLive(id));
      if (app.side) b.dataset.side = '1';
      b.style.setProperty('--hue', hexToRgba(app.hue, 0.18));
      const live = b.dataset.live;
      b.innerHTML = `<span class="tile-glyph">${GLYPH[id]}</span>
        <span><b>${safe(app.name)}</b><p>${safe(app.desc)}</p></span>
        <span class="st"><i></i>${live === '1' ? 'Live' : live === '2' ? 'Check' : app.tool ? 'Not in build' : 'Ready'}</span>`;
      b.addEventListener('click', () => openApp(id));
      host.appendChild(b);
    });
    /* The tile follows the pointer: it tilts toward it, the light sheen
       tracks it and the icon lifts off the face. Transforms go through the
       CSSOM, which the CSP allows. */
    let tilted = null;
    const untilt = (t) => { if (!t) return; t.style.transform = ''; t.classList.remove('tilt'); };
    host.addEventListener('pointermove', (e) => {
      const t = e.target.closest('.tile');
      if (tilted && tilted !== t) { untilt(tilted); tilted = null; }
      if (!t) return;
      const r = t.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width; const ny = (e.clientY - r.top) / r.height;
      t.style.setProperty('--mx', `${nx * 100}%`);
      t.style.setProperty('--my', `${ny * 100}%`);
      t.style.transform = `perspective(720px) rotateX(${((0.5 - ny) * 9).toFixed(2)}deg) rotateY(${((nx - 0.5) * 11).toFixed(2)}deg) translateY(-4px)`;
      t.classList.add('tilt');
      tilted = t;
    });
    host.addEventListener('pointerleave', () => { untilt(tilted); tilted = null; });
  }
  const hueFill = (hex, a) => hexToRgba(hex, a);

  function hexToRgba(hex, a) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return `rgba(0,200,240,${a})`;
    return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  }

  async function loadTools() {
    try { tools = await api.programs.list(); } catch { tools = []; }
    document.querySelectorAll('#modules .tile').forEach((t) => {
      const id = t.dataset.app; if (!APPS[id] || !APPS[id].tool) return;
      const live = String(tileLive(id)); t.dataset.live = live;
      const st = t.querySelector('.st'); if (st) st.innerHTML = `<i></i>${live === '1' ? 'Live' : live === '2' ? 'Check' : 'Not in build'}`;
    });
    if (mounted && APPS[mounted.id] && APPS[mounted.id].tool) paintAppHead(mounted.id, APPS[mounted.id]);
  }

  /* --------------------------------------------------- dome + stats + bar */
  /* The card on the deck is the DOME's own overview, not a second opinion:
     five strata scored by services/dome.js from the registered sets, painted
     here, and drillable into the full surface. */

  let domeData = null;
  let domeBusy = false;

  /* The deck DOME is drawn in 3D by dome3d.js from the same overview the
     DOME surface uses: each stratum a band filled to its score, each segment
     a node in its own level's colour. Drag to turn it, hover for a reading,
     click a node to open that stratum. */
  let dome3d = null;
  function dome3dStrata(strata) {
    return strata.map((st) => ({
      id: st.id, label: st.label, hue: STRATUM_HUE[st.id], value: st.value, level: st.level,
      segments: (st.segments || []).map((g) => ({ id: g.id, name: g.name, value: g.value, level: g.level, label: g.label })),
    }));
  }

  function buildDome(strata) {
    const cv = $('dome3d');
    if (cv && window.Dome3D && !dome3d) {
      dome3d = window.Dome3D.create(cv, {
        strata: dome3dStrata(strata),
        autoRotate: 0.16,
        onPick: (hit) => openApp('dome', hit && hit.stratum ? { focus: hit.stratum.id } : {}),
      });
    }

    const legend = $('dome-legend');
    legend.innerHTML = strata.map((st) => `
      <button data-stratum="${safe(st.id)}" title="${safe(st.summary)}">
        <i data-hue="${safe(st.id)}"></i>
        <span><b>${safe(st.label)}</b><small>reading…</small></span>
        <em>—</em>
      </button>`).join('');
    legend.querySelectorAll('i[data-hue]').forEach((i) => {
      const hue = STRATUM_HUE[i.dataset.hue];
      if (hue) { i.style.background = hue; i.style.boxShadow = `0 0 9px ${hueFill(hue, 0.75)}`; }
    });
    legend.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      openApp('dome', { focus: b.dataset.stratum });
    }));
  }

  function paintDome(data) {
    if (!data) return;
    if (!$('dome-legend').querySelector('button')) buildDome(data.strata);
    if (dome3d) dome3d.setStrata(dome3dStrata(data.strata));
    data.strata.forEach((st) => {
      const row = document.querySelector(`#dome-legend button[data-stratum="${st.id}"]`);
      if (row) {
        row.classList.remove('warn', 'err');
        if (st.level === 'warn' || st.level === 'err') row.classList.add(st.level);
        row.querySelector('em').textContent = st.value == null ? '—' : `${st.value}%`;
        const worst = st.segments.filter((x) => x.level === 'err' || x.level === 'warn')[0];
        row.querySelector('small').textContent = worst
          ? `${worst.name.toLowerCase()} · ${worst.label}`
          : st.strap.toLowerCase();
      }
    });
    const worst = data.strata.reduce((a, s) => (s.level === 'err' ? 'err' : s.level === 'warn' && a !== 'err' ? 'warn' : a), 'ok');
    const pill = $('dome-pill');
    pill.className = `live-pill${worst === 'ok' ? '' : ' warn'}`;
    pill.innerHTML = `<i></i>${worst === 'ok' ? 'Live' : worst === 'warn' ? 'Attention' : 'Critical'}`;
    setText('dome-read', `${data.counts.segments} segments`);
    setText('dome-note', `${data.counts.datasets} data sets in reach · ${data.counts.presets} presets`);
  }

  /* A quick pass skips any scan-cost set that is not already cached, so the
     dome is on the deck immediately; the full pass follows and fills in the
     segments that needed a scan. */
  async function refreshDome(opts = {}) {
    if (domeBusy) return null;
    domeBusy = true;
    try {
      const data = await api.dome.overview(opts);
      domeData = data;
      paintDome(data);
      if (data.deferred && data.deferred.length) {
        setText('dome-note', `${data.counts.datasets} sets in reach · scanning ${data.deferred.length} more…`);
      }
      return data;
    } catch {
      setText('dome-note', 'the dome could not be read');
      return null;
    } finally {
      domeBusy = false;
    }
  }

  function setStat(id, k, t, pct, level) {
    setText(`st-${id}-k`, k); setText(`st-${id}-t`, t);
    const bar = $(`st-${id}-b`);
    if (bar) {
      bar.style.width = `${clamp(pct)}%`;
      const hue = level === 'err' ? '#f0686a' : level === 'warn' ? '#f0a03c' : STAT_HUE[id] || '#00c8f0';
      bar.style.background = `linear-gradient(90deg, ${hueFill(hue, 0.55)}, ${hue})`;
    }
    const box = $(`st-${id}`);
    if (box) {
      box.classList.remove('warn', 'err');
      if (level && level !== 'ok') box.classList.add(level);
      box.style.setProperty('--hue', hueFill(STAT_HUE[id] || '#00c8f0', 0.13));
    }
  }
  const lvl = (v, w, e) => (v >= e ? 'err' : v >= w ? 'warn' : 'ok');

  function paintMetrics(packet) {
    const m = (packet && packet.metrics) || {}; lastMetrics = m;
    const cpu = m.cpu || {}, mem = m.mem || {}, net = m.net || {};
    const temp = m.temp && typeof m.temp.c === 'number' ? m.temp.c : null;
    const disks = Array.isArray(m.disks) ? m.disks : [];
    const sys = disks.find((d) => /^c:?/i.test(String(d.name || ''))) || disks[0] || null;
    const cpuPct = Number(cpu.load) || 0, memPct = Number(mem.usedPct) || 0, diskPct = sys ? Number(sys.usedPct) || 0 : 0;

    setStat('cpu', `${Math.round(cpuPct)}%`, `${cpu.cores || '?'} threads${cpu.speedMHz ? ` · ${Math.round(cpu.speedMHz)} MHz` : ''}${temp != null ? ` · ${Math.round(temp)}°C` : ''}`, cpuPct, lvl(cpuPct, 75, 90));
    setStat('mem', `${Math.round(memPct)}%`, `${humanBytes((mem.total || 0) - (mem.free || 0))} of ${humanBytes(mem.total)}`, memPct, lvl(memPct, 80, 92));
    setStat('disk', sys ? `${Math.round(diskPct)}%` : '—', sys ? `${String(sys.name || 'disk').replace(/\\$/, '')} · ${humanBytes(sys.free)} free` : 'waiting for drive data', diskPct, lvl(diskPct, 82, 92));
    const rx = Number(net.rxBps) || 0, tx = Number(net.txBps) || 0;
    setStat('net', `↓${humanBits(rx).replace(/\s/, '')}`, `↑ ${humanBits(tx)}${packet && packet.ping ? ` · ${Math.round(packet.ping)} ms` : ''}`, clamp(((rx + tx) * 8) / 1e6), 'ok');


    const pressure = []; let severity = 'ok';
    const flag = (c, level, label) => { if (!c) return; pressure.push(label); if (level === 'err' || severity === 'ok') severity = level; };
    flag(cpuPct >= 90, 'err', 'CPU saturated'); flag(cpuPct >= 75 && cpuPct < 90, 'warn', 'CPU busy');
    flag(memPct >= 92, 'err', 'memory critical'); flag(memPct >= 80 && memPct < 92, 'warn', 'memory pressure');
    flag(diskPct >= 92, 'err', 'disk nearly full'); flag(diskPct >= 82 && diskPct < 92, 'warn', 'disk space low');
    flag(temp != null && temp >= 88, 'err', 'temperature critical'); flag(temp != null && temp >= 75 && temp < 88, 'warn', 'temperature elevated');
    const cap = $('status-capsule'); cap.className = severity === 'ok' ? '' : severity;
    setText('status-text', pressure.length ? pressure.join(' · ') : (m.at ? 'System nominal · live telemetry' : 'Warming up…'));
    setText('homeMachineLine', [m.host, m.platform, m.uptimeSec != null ? `uptime ${humanDuration(m.uptimeSec)}` : ''].filter(Boolean).join(' · ') || 'Reading this machine…');
  }

  function updateClock() {
    const now = new Date();
    setText('clock', now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    setText('date', now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }));
    const h = now.getHours();
    const name = shellSettings.profile && shellSettings.profile.name ? `, ${String(shellSettings.profile.name).split(' ')[0]}` : '';
    setText('greeting', h < 5 ? `Night shift${name}` : h < 12 ? `Good morning${name}` : h < 18 ? `Good afternoon${name}` : `Good evening${name}`);
  }

  function paintUser() {
    const p = shellSettings.profile || {};
    const name = p.name || 'Operator';
    setText('who-name', name); setText('who-initial', name.trim().charAt(0).toUpperCase() || 'P');
    setText('who-role', p.role || p.org || 'Ionity workstation');
  }

  /* ----------------------------------------------------------- local AI */
  const defaultModel = () => (shellSettings && shellSettings.aiDefaultModel) || 'llama3.2:1b';

  function showAiSetup(mode, label) {
    aiSetup = mode; const chip = $('ai-setup-chip');
    chip.hidden = !mode; if (label) chip.textContent = label; chip.disabled = mode === 'busy';
  }
  function pickTarget(list) {
    const pref = list.find((t) => t.preferred && t.cloud);
    if (pref) return pref;
    const base = defaultModel().split(':')[0];
    return list.find((t) => String(t.model || '').startsWith(defaultModel())) || list.find((t) => String(t.model || '').startsWith(base)) || list[0] || null;
  }
  async function refreshAi() {
    if (aiPulling) return;
    try {
      const [endpoints, list] = await Promise.all([api.aiEndpoints(), api.aiTargets()]);
      aiList = Array.isArray(list) ? list : [];
      paintTargets(list);                                  // renderer.js keeps its own select in sync
      const ollama = (endpoints || []).find((e) => e.id === 'ollama');
      preferredTarget = pickTarget(list);
      if (preferredTarget) {
        const idx = list.indexOf(preferredTarget); if (idx >= 0) $('aiTarget').value = String(idx);
        const cloud = Boolean(preferredTarget.cloud);
        $('engine-chip').className = cloud ? 'cloud' : ''; setText('engine-label', cloud ? 'AEDi · Claude' : `AEDi · ${preferredTarget.model}`);
        $('engine-chip').title = cloud
          ? `AEDi is answering with Claude (${preferredTarget.model}) through your Anthropic API key - prompts leave this machine`
          : `AEDi - the Ionity local core. Powered by Ollama on this machine · model ${preferredTarget.model}`;
        $('ask-orb').classList.remove('off'); $('ask-send').disabled = false;
        $('ask-input').placeholder = `Ask AEDi (${cloud ? 'Claude' : preferredTarget.model}), or type a workspace name… (Ctrl+K)`;
        showAiSetup(cloud || String(preferredTarget.model || '').startsWith(defaultModel().split(':')[0]) ? null : 'pull', `Add ${defaultModel()}`);
      } else if (!shellSettings.aiLocalEnabled && !shellSettings.aiClaudeEnabled) {
        $('engine-chip').className = 'off'; setText('engine-label', 'AEDi · off');
        $('engine-chip').title = 'AI is off by default. Open AEDi → Providers to turn on local AI (Ollama) or Claude.';
        $('ask-orb').classList.add('off'); $('ask-send').disabled = true;
        $('ask-input').placeholder = 'Type a workspace name - or turn on AEDi (local or Claude) to ask questions here';
        showAiSetup('enable', 'Turn on AEDi');
      } else if (ollama && ollama.up) {
        $('engine-chip').className = 'off'; setText('engine-label', 'AEDi · no model yet');
        $('engine-chip').title = 'Ollama is running but holds no model - AEDi cannot answer until one is pulled';
        $('ask-orb').classList.add('off'); $('ask-send').disabled = true;
        $('ask-input').placeholder = `AEDi needs a model - get ${defaultModel()} to ask here`;
        showAiSetup('pull', `Get ${defaultModel()}`);
      } else {
        $('engine-chip').className = 'off'; setText('engine-label', 'AEDi · offline');
        $('engine-chip').title = 'AEDi runs on Ollama, which is not installed or not running on this machine';
        $('ask-orb').classList.add('off'); $('ask-send').disabled = true;
        $('ask-input').placeholder = 'Type a workspace name, or set up AEDi to ask questions here';
        showAiSetup('install', 'Set up AEDi');
      }
    } catch {
      $('engine-chip').className = 'off'; setText('engine-label', 'AEDi · unavailable'); showAiSetup(null);
    }
    // Every surface that needs a model follows the same answer.
    const ready = Boolean(preferredTarget);
    const askBtn = $('aw-ask-btn'); if (askBtn) askBtn.disabled = !ready;
    document.querySelectorAll('#suggest .preset-chip').forEach((b) => { b.disabled = !ready; });
    setText('om-model', ready ? `${preferredTarget.model} · ${preferredTarget.cloud ? 'Claude · Anthropic API' : 'Ollama on this machine'}` : 'AEDi is off');
    paintOptions();
  }
  async function runAiSetup() {
    const model = defaultModel();
    if (aiSetup === 'enable') { openApp('ai'); return; }
    if (aiSetup === 'install') {
      ['ollama', 'ollama-small'].forEach((id) => { if (CATALOG.items.some((i) => i.id === id)) selected.add(id); });
      renderItems();
      openApp('software');
      toast('AEDi core (Ollama) and the starter model are ticked - press Install.', 'good');
      return;
    }
    if (aiSetup === 'pull') {
      aiPulling = true; showAiSetup('busy', `Pulling ${model}…`); $('ask-orb').classList.add('busy');
      toast(`Pulling ${model} for AEDi - progress is in the AEDi log.`);
      try {
        const r = await api.aiPull(model);
        toast(r && r.ok ? `${model} is on this machine.` : `Pull failed: ${(r && (r.error || r.code)) || 'unknown'}`, r && r.ok ? 'good' : 'bad');
      } catch (e) { toast(`Pull failed: ${e.message || e}`, 'bad'); }
      aiPulling = false; $('ask-orb').classList.remove('busy'); showAiSetup(null); refreshAi();
    }
  }

  /* The hero thread mirrors the Local AI workspace log, so streaming,
     transcript and stats all live in one place (renderer.js send()). */
  function mirrorThread() {
    const log = $('aiChatLog'); const thread = $('thread'); if (!log || !thread) return;
    const msgs = [...log.querySelectorAll('.msg')].slice(-8);
    thread.innerHTML = '';
    msgs.forEach((m) => {
      const c = document.createElement('div'); c.className = m.className;
      const who = m.querySelector('.who'), body = m.querySelector('.body'), cur = m.querySelector('.cursor');
      c.innerHTML = `<span class="who">${safe(who ? who.textContent : '')}</span><span class="body"></span>${cur ? '<span class="cursor"></span>' : ''}`;
      c.querySelector('.body').textContent = body ? body.textContent : '';
      thread.appendChild(c);
    });
    thread.classList.toggle('on', msgs.length > 0);
    thread.scrollTop = thread.scrollHeight;
    $('ask-orb').classList.toggle('busy', Boolean(chatBusy));
  }

  function findAppByName(text) {
    const q = text.trim().toLowerCase(); if (!q || q.length > 24) return null;
    return Object.keys(APPS).find((id) => id === q || APPS[id].name.toLowerCase() === q) || null;
  }
  async function ask() {
    const text = $('ask-input').value.trim(); if (!text) return;
    const appId = findAppByName(text);
    if (appId) { $('ask-input').value = ''; openApp(appId); return; }
    if (!preferredTarget) { toast(aiSetup === 'enable' ? 'AEDi is off - turn on local AI or Claude in AEDi → Providers.' : aiSetup ? 'Set up local AI first - one click on the chip below.' : 'No model is online.', 'bad'); return; }
    if (chatBusy) { toast('The model is still answering.'); return; }
    $('ask-input').value = '';
    $('aiPrompt').value = text;
    await send(false);                                     // renderer.js - streams into aiChatLog, mirrored here
  }

  /* ------------------------------------------ the local core, everywhere */
  /* One streaming helper serves the launch brief, the orb menu and the Ask
     control in every workspace. Each goes through dome:ask, so the answer is
     built from registered sets only and the Local AI transcript is untouched. */

  function answerShell(box, title) {
    box.innerHTML = `<div class="ans-head"><span class="ai-orb busy"></span><b></b><span class="ans-meta"></span></div><div class="ans-body"></div>`;
    const ui = {
      head: box.querySelector('.ans-head b'),
      meta: box.querySelector('.ans-meta'),
      body: box.querySelector('.ans-body'),
      orb: box.querySelector('.ai-orb'),
    };
    ui.head.textContent = title || 'Reading the sets…';
    return ui;
  }

  async function askStream({ scope, presetId, question, box, ui, title }) {
    const t = ui || (box ? answerShell(box, title) : null);
    if (!t) return null;
    if (ui) {
      t.head.textContent = title || 'Reading the sets…';
      t.meta.textContent = '';
      t.body.textContent = '';
      t.orb.classList.add('busy');
    }
    if (box) { box.hidden = false; box.classList.remove('err'); }
    const mine = ++askSeq;
    const off = api.dome.onToken((p) => {
      if (mine !== askSeq) return;
      if (p.start) {
        if (p.preset) t.head.textContent = p.preset.name;
        t.meta.textContent = `${p.model} · ${p.sets.filter((s) => s.available).length}/${p.sets.length} sets`;
      }
      if (p.token) { t.body.textContent += p.token; t.body.scrollTop = t.body.scrollHeight; }
      if (p.error) { t.body.textContent += `\n${p.error}`; if (box) box.classList.add('err'); }
      if (p.done) {
        t.orb.classList.remove('busy');
        if (p.stats && p.stats.tokensPerSec) t.meta.textContent += ` · ${p.stats.tokensPerSec} tok/s`;
        t.body.scrollTop = 0;              // the answer is read from the top
      }
    });
    try {
      const res = await api.dome.ask({ scope, presetId, question });
      if (res && !res.ok && res.error) {
        t.body.textContent = res.error; t.orb.classList.remove('busy');
        if (box) box.classList.add('err');
      }
      return res;
    } catch (e) {
      t.body.textContent = e.message || String(e); t.orb.classList.remove('busy');
      if (box) box.classList.add('err');
      return null;
    } finally { setTimeout(off, 600); }
  }

  /* ------------------------------------------------------- launch brief */
  /* On launch - and from any preset chip - the local model reads the machine
     once and reports on the deck. Nothing is asked of the network. */

  async function runBrief(presetId) {
    const panel = $('brief');
    if (!panel) return;
    if (!preferredTarget) {
      toast(aiSetup === 'install' ? 'Set up local AI first - one click on the chip below.' : `Get ${defaultModel()} to have the machine read itself.`, 'bad');
      return;
    }
    if (briefBusy) { toast('AEDi is still reporting.'); return; }
    briefBusy = true;
    const id = presetId || shellSettings.aiBriefPreset || 'state-of-machine';
    const preset = domePresets.find((p) => p.id === id);
    panel.hidden = false;
    document.body.classList.add('brief-on');
    requestAnimationFrame(() => panel.classList.add('on'));
    await askStream({
      presetId: id,
      title: preset ? preset.name : 'State of the machine',
      ui: { head: $('brief-title'), meta: $('brief-meta'), body: $('brief-body'), orb: $('brief-orb') },
    });
    briefBusy = false;
  }

  function hideBrief() {
    const panel = $('brief');
    panel.classList.remove('on');
    panel.hidden = true;
    document.body.classList.remove('brief-on');
    askSeq += 1;                       // any stream still running stops painting
  }

  /* Hero chips are the registry's own presets, not a hard-coded list: add a
     preset to datasets.json and it appears here. */
  function buildHeroChips() {
    const host = $('suggest'); if (!host) return;
    host.querySelectorAll('.preset-chip').forEach((b) => b.remove());
    const setup = $('ai-setup-chip');
    domePresets.slice(0, 4).forEach((p) => {
      const b = document.createElement('button');
      b.className = 'preset-chip';
      b.dataset.preset = p.id;
      b.title = p.question || '';
      b.textContent = p.name;
      b.addEventListener('click', () => runBrief(p.id));
      host.insertBefore(b, setup);
    });
  }

  /* ------------------------------------------------------------ orb menu */
  function buildOrbMenu() {
    const list = $('om-list'); if (!list) return;
    list.innerHTML = '';
    domePresets.forEach((p) => {
      const b = document.createElement('button');
      b.innerHTML = `<b>${safe(p.name)}</b><small>${safe(p.question || '')}</small>`;
      b.addEventListener('click', () => { closeOrbMenu(); runBrief(p.id); });
      list.appendChild(b);
    });
  }
  function openOrbMenu() {
    const m = $('orbmenu'); if (!m) return;
    setText('om-model', preferredTarget ? `${preferredTarget.model} · on this machine` : 'no local model yet');
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add('on'));
  }
  function closeOrbMenu() {
    const m = $('orbmenu'); if (!m) return;
    m.classList.remove('on');
    setTimeout(() => { if (!m.classList.contains('on')) m.hidden = true; }, 220);
  }

  /* -------------------------------------------- Ask inside every workspace */
  /* When the option is on, each workspace window carries an Ask control that
     is scoped to what that workspace covers: Hardware asks about thermal,
     Projects about repositories, Doctor about the last scan. */
  let awAnswerEl = null;
  function awAnswer() {
    if (!awAnswerEl) {
      awAnswerEl = document.createElement('div');
      awAnswerEl.className = 'dome-answer aw-answer';
      awAnswerEl.hidden = true;
    }
    return awAnswerEl;
  }
  function detachAwAnswer() {
    if (awAnswerEl && awAnswerEl.parentNode) awAnswerEl.parentNode.removeChild(awAnswerEl);
    if (awAnswerEl) { awAnswerEl.hidden = true; awAnswerEl.innerHTML = ''; }
  }
  function addAskControl(id, app, extra) {
    if (!app.scope || app.builtin === 'dome') return;
    if (shellSettings.aiAskEverywhere === false) return;
    const b = document.createElement('button');
    b.className = 'btn ghost aw-ask-btn';
    b.id = 'aw-ask-btn';
    b.textContent = `Ask about ${app.name.toLowerCase()}`;
    b.disabled = !preferredTarget;
    if (!preferredTarget) b.title = 'No local model is online yet.';
    b.addEventListener('click', () => {
      const box = awAnswer();
      const content = $('aw-content');
      if (box.parentNode !== content) content.insertBefore(box, content.firstChild);
      box.scrollIntoView({ block: 'start' });
      const preset = domePresets.find((p) => p.scope === app.scope);
      askStream({
        scope: app.scope,
        presetId: preset ? preset.id : undefined,
        box,
        title: `${app.name} · AEDi`,
      });
    });
    extra.appendChild(b);
  }

  /* ------------------------------------------------------ shell settings */
  async function saveSetting(patch) {
    try { shellSettings = await api.setSettings(patch) || shellSettings; }
    catch (e) { toast(`Could not save that: ${e.message || e}`, 'bad'); }
    return shellSettings;
  }

  function applyAccent(name) {
    const hex = ACCENTS[name] || ACCENTS.cyan;
    document.body.style.setProperty('--sh-accent', hex);
    document.body.style.setProperty('--sh-accent-soft', hueFill(hex, 0.16));
    document.body.style.setProperty('--sh-accent-line', hueFill(hex, 0.42));
    document.body.style.setProperty('--sh-grad', `linear-gradient(120deg, ${hueFill(hex, 0.85)}, ${hex})`);
  }
  function applyWatermark(on) {
    const m = $('shellMark');
    if (m) m.hidden = on === false;
  }

  function scheduleDome() {
    if (domeTimer) { clearInterval(domeTimer); domeTimer = null; }
    const secs = Number(shellSettings.domeInterval);
    if (!secs || secs < 5) return;                       // 0 = only when asked
    domeTimer = setInterval(() => {
      if (!$('overlay').classList.contains('on')) refreshDome();
    }, secs * 1000);
  }

  /* ------------------------------------------------- the options card */
  function fillSelect(sel, rows, value) {
    if (!sel) return;
    const want = rows.map((r) => `${r.value}\u0000${r.label}`).join('|');
    if (sel.dataset.rows !== want) {
      sel.innerHTML = rows.map((r) => `<option value="${safe(r.value)}">${safe(r.label)}</option>`).join('');
      sel.dataset.rows = want;
    }
    if (value != null && sel.value !== String(value)) sel.value = String(value);
  }

  function paintOptions() {
    const card = $('domeOptions'); if (!card) return;
    const set = (id, on) => { const e = $(id); if (e) e.checked = on !== false; };
    set('optAutoBrief', shellSettings.aiAutoBrief);
    set('optAskEverywhere', shellSettings.aiAskEverywhere);
    set('optWatermark', shellSettings.watermark);
    const k = $('optKiosk'); if (k) k.checked = Boolean(shellSettings.kioskMode);

    fillSelect($('optBriefPreset'), domePresets.map((p) => ({ value: p.id, label: p.name })),
      shellSettings.aiBriefPreset || 'state-of-machine');
    fillSelect($('optModel'), aiList.length
      ? aiList.map((t) => ({ value: t.model, label: `${t.model} · ${t.endpoint || t.endpointId || 'local'}` }))
      : [{ value: defaultModel(), label: `${defaultModel()} · not pulled yet` }],
      (preferredTarget && preferredTarget.model) || defaultModel());
    const iv = $('optInterval'); if (iv) iv.value = String(shellSettings.domeInterval == null ? 45 : shellSettings.domeInterval);
    const ac = $('optAccent'); if (ac) ac.value = shellSettings.accent || 'cyan';

    if (domeData) {
      setText('optMeta', `${domeData.counts.strata} strata · ${domeData.counts.segments} segments · ${domeData.counts.datasets} sets · ${domeData.counts.presets} presets`);
    }
  }

  function wireOptions() {
    const card = $('domeOptions'); if (!card) return;
    const on = (id, ev, fn) => { const e = $(id); if (e) e.addEventListener(ev, fn); };

    on('optAutoBrief', 'change', (e) => saveSetting({ aiAutoBrief: e.target.checked }));
    on('optAskEverywhere', 'change', async (e) => {
      await saveSetting({ aiAskEverywhere: e.target.checked });
      if (mounted && APPS[mounted.id]) paintAppHead(mounted.id, APPS[mounted.id]);
    });
    on('optWatermark', 'change', async (e) => { await saveSetting({ watermark: e.target.checked }); applyWatermark(e.target.checked); });
    on('optKiosk', 'change', (e) => setKiosk(e.target.checked));
    on('optBriefPreset', 'change', (e) => saveSetting({ aiBriefPreset: e.target.value }));
    on('optModel', 'change', async (e) => { await saveSetting({ aiDefaultModel: e.target.value }); await refreshAi(); });
    on('optInterval', 'change', async (e) => { await saveSetting({ domeInterval: Number(e.target.value) }); scheduleDome(); });
    on('optAccent', 'change', async (e) => { await saveSetting({ accent: e.target.value }); applyAccent(e.target.value); });

    on('optReread', 'click', async () => {
      await api.dome.refresh();
      toast('Re-reading every set…');
      await refreshDome();
      paintOptions();
      toast('The dome is current.', 'good');
    });
    on('optReport', 'click', async (e) => {
      const b = e.currentTarget; const label = b.textContent;
      b.disabled = true; b.textContent = 'Writing…';
      try {
        const r = await api.dome.report();
        const name = r && r.file ? String(r.file).split(/[\\/]/).pop() : '';
        toast(r && r.ok
          ? `${name} written · ${r.segments} segments, ${r.datasets} sets - open the report folder`
          : `Report failed: ${(r && r.error) || 'unknown'}`, r && r.ok ? 'good' : 'bad');
      } catch (err) { toast(`Report failed: ${err.message || err}`, 'bad'); }
      b.textContent = label; b.disabled = false;
    });
    on('optReports', 'click', () => api.dome.openReports());
    on('optFanFolder', 'click', () => api.fans.openFolder());
    on('optDatasets', 'click', () => openApp('dome', { focus: 'datasets' }));
  }

  /* ------------------------------------------------------- the DOME boot */
  /* The startup of the official Ai-OS DOME build, with one difference: every
     step below is ticked by the milestone it names. The fill is the share of
     real work done, so it cannot run ahead of the machine. */

  const BOOT_STEPS = [
    ['tools', 'verifying the integrated tools…'],
    ['presets', 'loading the analysis presets…'],
    ['metrics', 'reading sensors and volumes…'],
    ['core', 'waking AEDi - the local core…'],
    ['dome', 'assembling the dome…'],
  ];
  const bootDone = new Set();
  let bootFinished = false;

  function bootStep(id) {
    if (bootFinished || bootDone.has(id)) return;
    bootDone.add(id);
    const host = $('boot-steps');
    const entry = BOOT_STEPS.find((x) => x[0] === id);
    if (host && entry) {
      const line = document.createElement('span');
      line.className = 'ok';
      line.textContent = entry[1];
      host.innerHTML = '';
      host.appendChild(line);
    }
    const fill = $('boot-fill');
    if (fill) fill.style.width = `${Math.round((bootDone.size / BOOT_STEPS.length) * 100)}%`;
  }

  function bootClear() {
    if (bootFinished) return;
    bootFinished = true;
    const fill = $('boot-fill');
    if (fill) fill.style.width = '100%';
    const boot = $('boot');
    if (!boot) return;
    setTimeout(() => {
      boot.classList.add('done');
      setTimeout(() => { boot.hidden = true; }, 900);
    }, 260);
  }

  /* ---------------------------------------------------------- kiosk etc */
  function applyKioskUi(on) {
    document.body.classList.toggle('kiosk-shell', Boolean(on));
    $('kioskExitBtn').hidden = !on;
  }
  let kioskBusy = false;
  async function setKiosk(on) {
    if (kioskBusy) return; kioskBusy = true;
    try { shellSettings = await api.setSettings({ kioskMode: Boolean(on) }); applyKioskUi(shellSettings.kioskMode); }
    finally { kioskBusy = false; }
  }

  /* The dock wears the Ionity icon set, and magnifies under the pointer:
     each button grows with its nearness to the cursor, so the row reads like
     a physical shelf rather than a strip of links. */
  function dressDock() {
    if (window.PGIcons) {
      window.PGIcons.ensureDefs();
      document.querySelectorAll('#dock .dock-btn[data-app]').forEach((b) => {
        if (b.id === 'dock-orb') return;
        const old = b.querySelector('svg');
        if (old) old.outerHTML = window.PGIcons.svg(b.dataset.app, 'dock');
      });
      const tb = { 'alert-ic': 'updates', 'kiosk-ic': 'monitor' };
      for (const [id, icon] of Object.entries(tb)) { const el = $(id); const o = el && el.querySelector('svg'); if (o) o.outerHTML = window.PGIcons.svg(icon, 'top'); }
    }
    const dock = $('dock'); if (!dock) return;
    const btns = [...dock.querySelectorAll('.dock-btn')];
    dock.addEventListener('pointermove', (e) => {
      for (const b of btns) {
        const r = b.getBoundingClientRect();
        const d = Math.abs(e.clientX - (r.left + r.width / 2));
        const k = Math.max(0, 1 - d / 120);
        const sc = 1 + 0.42 * k * k;
        b.style.transform = k > 0 ? `translateY(${(-(sc - 1) * 16).toFixed(1)}px) scale(${sc.toFixed(3)})` : '';
        b.classList.toggle('near', k > 0.55);
      }
    });
    dock.addEventListener('pointerleave', () => { for (const b of btns) { b.style.transform = ''; b.classList.remove('near'); } });
  }

  /* The pulse flow under the ask box: Pick -> Predict -> Install -> Watch.
     Each caption is read from what the app already shows - the selection
     count, the forecast line, the run counter, the CPU tile - never made up.
     The pulse runs faster while an install is live. */
  function flow() {
    const nav = $('pflow'); if (!nav) return;
    if (window.PGIcons) nav.querySelectorAll('[data-pgi]').forEach((el) => { el.innerHTML = window.PGIcons.svg(el.dataset.pgi); });
    const txt = (id) => { const el = $(id); return el ? el.textContent.trim() : ''; };
    const set = (id, v) => { const el = $(id); if (el && el.textContent !== v) el.textContent = v; };
    const tick = () => {
      const sel = txt('selCount');
      set('pf-pick', /^0\b/.test(sel) || !sel ? 'nothing yet' : sel);
      const fc = txt('selForecast');
      const m = fc.match(/≈\s*\d+\s*\/\s*\d+\s*clean/) || fc.match(/~\s*\d+\s*min/);
      set('pf-predict', m ? m[0] : 'before it runs');
      const live = document.body.classList.contains('pg-installing');
      set('pf-install', live ? (txt('runCounter') || 'running') : 'idle');
      const cpu = txt('st-cpu-k');
      set('pf-watch', cpu && cpu !== '—' ? `CPU ${cpu}` : 'reading…');
      nav.classList.toggle('busy', live);
    };
    tick();
    setInterval(tick, 1500);
  }

  /* -------------------------------------------------------- palette (4.0) */
  /* Ctrl/Cmd+P opens a quick switcher over every workspace and the key
     actions. Ctrl/Cmd+K keeps its original job - focusing the ask box. */
  let paletteEl = null;
  let paletteIdx = 0;
  let paletteRows = [];
  let paletteOpen = false;

  function paletteCommands() {
    const cmds = Object.entries(APPS).filter(([, a]) => !a.side && !a.about).map(([id, a]) => ({
      id: `app:${id}`, label: a.name, sub: a.sub || a.desc || '', group: 'Workspaces', icon: GLYPH[id] || '', run: () => openApp(id),
    }));
    cmds.push(
      { id: 'act:forge', label: 'New project', sub: 'Open Forge and scaffold from a template', group: 'Actions', icon: GLYPH.forge, run: () => openApp('forge') },
      { id: 'act:git', label: 'Open Git Workbench', sub: 'Stage, commit, branch, push', group: 'Actions', icon: GLYPH.git, run: () => openApp('git') },
      { id: 'act:tasks', label: 'Run a project task', sub: 'package scripts, make, cargo, go, compose', group: 'Actions', icon: GLYPH.tasks, run: () => openApp('tasks') },
      { id: 'act:toolbox', label: 'Open Toolbox', sub: 'JSON, Base64, Hash, JWT, Regex, Diff, Colour', group: 'Actions', icon: GLYPH.toolbox, run: () => openApp('toolbox') },
      { id: 'act:devroot', label: 'Open the dev folder', sub: 'File manager', group: 'Actions', icon: GLYPH.projects, run: () => api.openDevRoot() },
      { id: 'act:update', label: 'Check for updates', sub: 'GitHub Releases', group: 'Actions', icon: GLYPH.updates, run: () => api.checkUpdate() },
      { id: 'act:ask', label: 'Ask AEDi', sub: 'Focus the ask box (Ctrl+K)', group: 'Actions', icon: GLYPH.ai, run: () => { closeApp(); $('ask-input').focus(); $('ask-input').select(); } },
    );
    return cmds;
  }

  function highlightPalette() {
    if (!paletteEl) return;
    paletteEl.querySelectorAll('.cmdk-row').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === paletteIdx));
    const on = paletteEl.querySelector('.cmdk-row.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }

  function paintPalette() {
    if (!paletteEl) return;
    const input = paletteEl.querySelector('#cmdkInput');
    const list = paletteEl.querySelector('#cmdkList');
    const q = (input.value || '').trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    paletteRows = paletteCommands().filter((c) => {
      const hay = `${c.label} ${c.sub} ${c.group} ${c.id}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    }).slice(0, 12);
    if (paletteIdx >= paletteRows.length) paletteIdx = 0;
    if (!paletteRows.length) { list.innerHTML = '<div class="cmdk-empty">Nothing matches that. Try "git", "python", "json" or "task".</div>'; return; }
    list.innerHTML = paletteRows.map((c, i) => `<button class="cmdk-row${i === paletteIdx ? ' on' : ''}" data-i="${i}"><span class="cmdk-ico">${c.icon}</span><span class="cmdk-txt"><b>${safe(c.label)}</b><small>${safe(c.sub)}</small></span><span class="cmdk-grp">${safe(c.group)}</span></button>`).join('');
    list.querySelectorAll('.cmdk-row').forEach((b) => {
      b.addEventListener('mousemove', () => { const i = Number(b.dataset.i); if (i !== paletteIdx) { paletteIdx = i; highlightPalette(); } });
      b.addEventListener('click', () => runPalette(Number(b.dataset.i)));
    });
  }

  function runPalette(i) {
    const row = paletteRows[i]; if (!row) return;
    closePalette();
    setTimeout(() => { try { row.run(); } catch (err) { toast(err.message || String(err), 'bad'); } }, 0);
  }

  function openPalette() {
    if (!paletteEl) {
      paletteEl = document.createElement('div');
      paletteEl.id = 'cmdk'; paletteEl.className = 'cmdk'; paletteEl.hidden = true;
      paletteEl.innerHTML = '<div class="cmdk-card" role="dialog" aria-modal="true" aria-label="Command palette"><div class="cmdk-head">' + GLYPH.toolbox + '<input id="cmdkInput" type="text" placeholder="Jump to a workspace or action - try git, forge, tasks, toolbox, json" autocomplete="off" spellcheck="false" /><kbd>Ctrl+P</kbd></div><div class="cmdk-list" id="cmdkList"></div><div class="cmdk-foot"><span><kbd>&uarr;</kbd><kbd>&darr;</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div></div>';
      document.body.appendChild(paletteEl);
      const input = paletteEl.querySelector('#cmdkInput');
      input.addEventListener('input', () => { paletteIdx = 0; paintPalette(); });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (paletteRows.length) { paletteIdx = (paletteIdx + 1) % paletteRows.length; highlightPalette(); } }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (paletteRows.length) { paletteIdx = (paletteIdx - 1 + paletteRows.length) % paletteRows.length; highlightPalette(); } }
        else if (e.key === 'Enter') { e.preventDefault(); runPalette(paletteIdx); }
        else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
        e.stopPropagation();
      });
      paletteEl.addEventListener('mousedown', (e) => { if (e.target === paletteEl) closePalette(); });
    }
    paletteEl.hidden = false;
    paletteOpen = true;
    const input = paletteEl.querySelector('#cmdkInput');
    input.value = ''; paletteIdx = 0;
    paintPalette();
    requestAnimationFrame(() => { paletteEl.classList.add('on'); input.focus(); });
  }

  function closePalette() {
    if (!paletteEl) return;
    paletteEl.classList.remove('on'); paletteEl.hidden = true; paletteOpen = false;
  }
  function togglePalette() { if (paletteOpen) closePalette(); else openPalette(); }

  function bind() {
    dressDock();
    flow();
    document.querySelectorAll('[data-app]').forEach((b) => {
      if (b.id === 'dock-orb') return;   // the orb opens the preset menu, below
      b.addEventListener('click', () => openApp(b.dataset.app));
    });
    $('aw-close').addEventListener('click', closeApp);
    $('overlay').addEventListener('click', (e) => { if (e.target === $('overlay')) closeApp(); });
    $('dome-card').addEventListener('click', () => openApp('monitor'));
    $('userChip').addEventListener('click', () => openApp('settings'));
    $('engine-chip').addEventListener('click', (e) => {
      e.stopPropagation();
      if (aiSetup && aiSetup !== 'busy') { runAiSetup(); return; }
      openOrbMenu();                       // the chip is the model picker as well
    });
    $('dock-orb').addEventListener('click', (e) => { e.stopPropagation(); openOrbMenu(); });
    $('om-open-ai').addEventListener('click', () => { closeOrbMenu(); openApp('ai'); });
    $('om-open-dome').addEventListener('click', () => { closeOrbMenu(); openApp('dome'); });
    document.addEventListener('click', (e) => { if (!$('orbmenu').contains(e.target)) closeOrbMenu(); });

    $('brief-close').addEventListener('click', hideBrief);
    $('brief-more').addEventListener('click', () => openApp('dome'));
    $('brief-orb').addEventListener('click', () => runBrief());
    $('ai-setup-chip').addEventListener('click', runAiSetup);
    $('ask-send').addEventListener('click', ask);
    $('ask-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } if (e.key === 'Escape') $('ask-input').blur(); });
    document.querySelectorAll('#suggest [data-say]').forEach((b) => b.addEventListener('click', () => { $('ask-input').value = b.dataset.say; ask(); }));
    document.querySelectorAll('#suggest [data-open]').forEach((b) => b.addEventListener('click', () => openApp(b.dataset.open)));

    $('kiosk-ic').addEventListener('click', () => setKiosk(!shellSettings.kioskMode));
    $('kioskExitBtn').addEventListener('click', () => setKiosk(false));
    const pm = $('powermenu');
    $('power-btn').addEventListener('click', (e) => { e.stopPropagation(); pm.hidden = false; requestAnimationFrame(() => pm.classList.toggle('on')); });
    document.addEventListener('click', (e) => { if (!pm.contains(e.target)) pm.classList.remove('on'); });
    $('pm-about').addEventListener('click', () => { pm.classList.remove('on'); openApp('about'); });
    $('pm-kiosk').addEventListener('click', () => { pm.classList.remove('on'); setKiosk(!shellSettings.kioskMode); });
    $('pm-log').addEventListener('click', () => { pm.classList.remove('on'); api.openLog(); });
    $('pm-quit').addEventListener('click', () => api.quit());

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); togglePalette(); return; }
      if (paletteOpen && e.key === 'Escape') { e.preventDefault(); closePalette(); return; }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setKiosk(!shellSettings.kioskMode); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); closeApp(); $('ask-input').focus(); $('ask-input').select(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); runBrief(); return; }
      if (e.key === 'Escape' && !$('orbmenu').hidden) { closeOrbMenu(); return; }
      if (e.key === 'Escape' && $('overlay').classList.contains('on') && $('summarySheet').hidden) closeApp();
    });

    api.onMetrics(paintMetrics);
    api.onSettingsChanged((next) => {
      shellSettings = next || {};
      applyKioskUi(shellSettings.kioskMode);
      applyAccent(shellSettings.accent);
      applyWatermark(shellSettings.watermark);
      paintUser(); paintOptions(); scheduleDome();
    });
    api.onUpdateAvailable((u) => { const on = Boolean(u && u.available); $('updateDot').hidden = !on; $('dockUpdateDot').hidden = !on; if (on) toast(`ProGramerly ${u.latest} is available - open Operations.`, 'good'); });
    api.onUpdateChecked((u) => { const on = Boolean(u && u.available); $('updateDot').hidden = !on; $('dockUpdateDot').hidden = !on; });
    api.programs.onProgress((p) => { if (p && p.phase === 'ready') loadTools(); if (p && p.phase === 'failed') toast(`${p.file}: ${p.error || 'failed'}`, 'bad'); });

    const log = $('aiChatLog');
    if (log) new MutationObserver(mirrorThread).observe(log, { childList: true, subtree: true, characterData: true });
  }

  async function initShell() {
    shellSettings = SETTINGS || {};
    buildTiles(); bind(); paintUser(); wireOptions();
    applyAccent(shellSettings.accent);
    applyWatermark(shellSettings.watermark);
    updateClock(); setInterval(updateClock, 1000);
    setText('build-label', `v${INFO.appVersion} · Policy 986 AED`);
    $('shell').classList.add('on');
    // The fast surfaces first. The dome's first read walks the development
    // root, which on a large one takes real time - nothing the operator can
    // already use is allowed to wait behind it.
    await Promise.allSettled([
      api.metrics().then((m) => { paintMetrics(m); bootStep('metrics'); }),
      loadTools().then(() => bootStep('tools')),
      api.dome.presets('all').then((rows) => {
        domePresets = Array.isArray(rows) ? rows : [];
        bootStep('presets');
      }),
    ]);
    buildHeroChips(); buildOrbMenu();
    await refreshAi();                       // enables the chips it can answer
    bootStep('core');
    paintOptions();
    if (shellSettings.kioskMode) await setKiosk(true);
    setInterval(refreshAi, 30000);

    // The machine reads itself once, on the deck, as soon as a model is there.
    if (shellSettings.aiAutoBrief !== false && preferredTarget) setTimeout(() => runBrief(), 900);

    // The dome paints twice: once from what can be read without a scan, so the
    // deck is complete immediately, and once in full - walking the drives, the
    // listening ports and every repository under the development root - which
    // lands when it lands and repaints the card on arrival.
    await refreshDome({ quick: true });
    bootStep('dome');
    bootClear();                             // the shell is genuinely up now
    paintOptions();
    refreshDome().then(() => { paintOptions(); scheduleDome(); });
  }

  /* Other renderer modules (the Projects view, the toolkit surfaces) open
     workspaces through this one handle instead of reaching into this IIFE. */
  window.PGShell = { openApp, closeApp, openPalette, closePalette };

  const coreBoot = boot;
  boot = async function bootWithShell() {
    // A hard ceiling, exactly as the intro has one: whatever happens to a
    // reader, the operator is never left looking at a boot screen.
    setTimeout(bootClear, 20000);
    await coreBoot();
    // renderer.js ends its boot on the software tab; the shell starts closed.
    closeApp();
    try {
      await initShell();
    } finally {
      bootClear();
    }
  };
})();
