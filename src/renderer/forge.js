'use strict';
/* ProGramerly - Forge: start a project from a curated template
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   PGApps.forge lists the templates from src/main/services/scaffold.js, takes
   a name, description and options, and creates the project inside the dev
   root - files, git init, first commit and (opt-in) dependency install. The
   renderer only ever sends the template id and plain fields; the main process
   validates the name, the destination and every template path. */

(() => {
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const S = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    forge: S('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/><path d="M12 3v5M9.5 5.5h5"/>'),
    folder: S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2.4h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    refresh: S('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    code: S('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>'),
    git: S('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M8.5 6H14a4 4 0 0 1 0 8H8.5"/>'),
    play: S('<path d="M7 4l13 8-13 8z"/>'),
    term: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'),
    open: S('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  };

  const BADGE = {
    'node-cli': ['JS', 'badge-js'], 'node-ts': ['TS', 'badge-ts'], 'express-api': ['JS', 'badge-js'],
    'vite-react-ts': ['RE', 'badge-web'], 'next-ts': ['NX', 'badge-web'], electron: ['EL', 'badge-el'],
    'vscode-ext': ['VS', 'badge-ts'], 'static-web': ['HT', 'badge-html'], 'python-cli': ['PY', 'badge-py'],
    fastapi: ['FA', 'badge-py'], flask: ['FL', 'badge-py'], 'go-cli': ['GO', 'badge-go'],
    'rust-cli': ['RS', 'badge-rs'], 'cpp-cmake': ['C++', 'badge-cpp'],
  };

  const forge = {
    async mount(host, h) {
      const api = h.api;
      let templates = [];
      let selectedId = (h.focus && typeof h.focus === 'object' && h.focus.template) || (typeof h.focus === 'string' ? h.focus : null);
      let lastResult = null;
      let busy = false;
      let authorDefault = '';
      const logLines = [];
      let offLog = null;

      host.innerHTML = `
        <div class="tk-app fg-app">
          <div class="tk-top">
            <div class="tk-title">${I.forge}<b>Forge</b><span class="tk-meta" id="fgMeta">reading templates.</span></div>
            <div class="tk-tools">
              <button class="btn ghost" data-act="devfolder">${I.folder}Dev folder</button>
              <button class="btn ghost" data-act="git">${I.git}Git Workbench</button>
            </div>
          </div>
          <div class="fg-layout">
            <aside class="fg-side">
              <input class="tk-input fg-search" id="fgSearch" type="search" placeholder="Filter templates - react, python, api, cli" autocomplete="off" />
              <div class="fg-list" id="fgList"><p class="empty">Reading templates.</p></div>
            </aside>
            <section class="fg-main" id="fgMain"></section>
          </div>
        </div>`;
      const root = host.querySelector('.fg-app');
      const $ = (sel) => root.querySelector(sel);

      const badge = (id) => { const b = BADGE[id] || ['PG', 'badge-js']; return `<span class="fg-badge ${b[1]}">${esc(b[0])}</span>`; };
      const template = () => templates.find((t) => t.id === selectedId) || null;

      function paintList() {
        const q = ($('#fgSearch').value || '').trim().toLowerCase();
        const rows = templates.filter((t) => !q || `${t.name} ${t.stack} ${t.blurb} ${t.tags.join(' ')}`.toLowerCase().includes(q));
        $('#fgList').innerHTML = rows.length ? rows.map((t) => `
          <button class="fg-item${t.id === selectedId ? ' on' : ''}" data-tpl="${esc(t.id)}">
            ${badge(t.id)}
            <span class="fg-item-body"><b>${esc(t.name)}</b><small>${esc(t.stack)}</small><p>${esc(t.blurb)}</p></span>
          </button>`).join('') : '<p class="empty">No template matches that filter.</p>';
        root.querySelectorAll('.fg-item').forEach((b) => b.addEventListener('click', () => {
          if (busy) return;
          selectedId = b.dataset.tpl;
          paintList(); paintMain();
        }));
        $('#fgMeta').textContent = `${templates.length} templates - offline, nothing fetched`;
      }

      function paintMain() {
        const main = $('#fgMain');
        const t = template();
        if (!t) {
          main.innerHTML = `
            <div class="fg-empty">
              <span class="fg-empty-glyph">${I.forge}</span>
              <h3>Start from a real project, not a blank folder</h3>
              <p>Pick a template on the left. Forge writes the files, initialises git with a first commit, and can install dependencies for Node stacks. Everything happens inside your dev folder, on this machine.</p>
              <ul class="fg-points">
                <li><b>14 templates</b> - Node, TypeScript, React, Next.js, Express, Electron, VS Code extension, static web, Python, FastAPI, Flask, Go, Rust and C++/CMake.</li>
                <li><b>Clean by construction</b> - checked names, strict TS where it applies, tests that run with the toolchain the template names.</li>
                <li><b>Ready for the rest of the toolkit</b> - after creating, open it straight in Git Workbench or Tasks.</li>
              </ul>
            </div>`;
          return;
        }
        const currentName = ($('#fgName') && $('#fgName').value) || '';
        const currentDesc = ($('#fgDesc') && $('#fgDesc').value) || '';
        const currentAuthor = $('#fgAuthor') ? $('#fgAuthor').value : authorDefault;
        const opt = (id, label, sub, checked, disabled) => `<label class="fg-opt${disabled ? ' off' : ''}"><input type="checkbox" id="${id}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''} /><span><b>${esc(label)}</b><small>${esc(sub)}</small></span></label>`;
        main.innerHTML = `
          <div class="fg-head">
            ${badge(t.id)}
            <div><h3>${esc(t.name)}</h3><p>${esc(t.blurb)}</p></div>
            <span class="fg-stack">${esc(t.stack)}</span>
          </div>
          <div class="fg-form">
            <label class="fg-field wide"><span>Project name <i>folder name inside your dev root</i></span><input class="tk-input" id="fgName" type="text" value="${esc(currentName)}" placeholder="e.g. my-${esc(t.id)}" maxlength="64" autocomplete="off" spellcheck="false" /></label>
            <label class="fg-field wide"><span>Description <i>goes into package metadata and the README</i></span><input class="tk-input" id="fgDesc" type="text" value="${esc(currentDesc)}" placeholder="What does this project do?" maxlength="240" autocomplete="off" /></label>
            <label class="fg-field"><span>Author</span><input class="tk-input" id="fgAuthor" type="text" value="${esc(currentAuthor)}" placeholder="Your name" maxlength="120" autocomplete="off" /></label>
            <div class="fg-options">
              ${opt('fgGit', 'Initialise git + first commit', 'git init -b main, add all, commit "Initial commit"', true, false)}
              ${opt('fgMit', 'MIT licence', 'adds a LICENSE file with your name', false, false)}
              ${opt('fgInstall', 'Install dependencies', t.installable ? 'npm install in the new folder (needs network)' : 'this template has no npm dependencies', false, !t.installable)}
            </div>
          </div>
          <div class="fg-actions">
            <button class="btn primary" id="fgCreate">${I.plus}Create ${esc(t.name)} project</button>
            <small id="fgNote"></small>
          </div>
          <div id="fgResult"></div>
          <div class="fg-console-wrap" id="fgConsoleWrap" hidden>
            <div class="fg-console-head"><b>Forge log</b><button class="btn ghost" data-act="clear-log">Clear</button></div>
            <div class="console short fg-console" id="fgConsole"></div>
          </div>`;

        $('#fgCreate').addEventListener('click', create);
        root.querySelectorAll('.fg-main [data-act="clear-log"]').forEach((b) => b.addEventListener('click', () => { logLines.length = 0; paintLog(); }));
        $('#fgName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
        if (lastResult && lastResult.ok) paintResult(lastResult);
        paintLog();
      }

      function pushLog(text, level = 'info') {
        logLines.push({ text: String(text), level });
        if (logLines.length > 300) logLines.shift();
        paintLog();
      }

      function paintLog() {
        const con = $('#fgConsole'); const wrap = $('#fgConsoleWrap');
        if (!con || !wrap) return;
        wrap.hidden = logLines.length === 0;
        con.innerHTML = '';
        logLines.forEach((l) => {
          const d = document.createElement('div');
          d.className = `l ${l.level || ''}`;
          d.textContent = l.text;
          con.appendChild(d);
        });
        con.scrollTop = con.scrollHeight;
      }

      function paintResult(res) {
        const box = $('#fgResult'); if (!box) return;
        if (!res.ok) {
          box.innerHTML = `<div class="fg-result bad"><b>Nothing was created</b><p>${esc(res.error || 'Forge failed.')}</p></div>`;
          return;
        }
        const git = res.git ? (res.git.committed ? `<span class="fg-ok">${I.check}git: main, initial commit</span>` : res.git.ok ? `<span class="fg-warn">git initialised, no commit (${esc(res.git.error || 'no identity')})</span>` : `<span class="fg-warn">git not initialised: ${esc(res.git.error || 'git unavailable')}</span>`) : '<span class="fg-warn">git skipped</span>';
        const inst = res.install ? (res.install.ok ? `<span class="fg-ok">${I.check}dependencies installed</span>` : res.install.skipped ? `<span>${esc(res.install.note || 'no install step')}</span>` : `<span class="fg-warn">install failed - run npm install yourself</span>`) : '';
        box.innerHTML = `
          <div class="fg-result">
            <div class="fg-result-head"><span class="fg-ok">${I.check}<b>${esc(res.name)}</b> is ready</span><code title="${esc(res.dir)}">${esc(res.dir)}</code></div>
            <div class="fg-result-meta"><span>${esc(res.templateName)}</span><span>${res.files.length} files</span>${git}${inst}</div>
            <details class="fg-files"><summary>Files written (${res.files.length})</summary><div class="fg-filelist">${res.files.map((f) => `<code>${esc(f)}</code>`).join('')}</div></details>
            ${res.nextSteps && res.nextSteps.length ? `<div class="fg-next"><b>Next steps</b>${res.nextSteps.map((s) => `<code>${esc(s)}</code>`).join('')}</div>` : ''}
            <div class="fg-result-actions">
              <button class="btn" data-do="open">${I.folder}Open folder</button>
              <button class="btn ghost" data-do="code">${I.code}VS Code</button>
              <button class="btn ghost" data-do="git">${I.git}Git Workbench</button>
              <button class="btn ghost" data-do="tasks">${I.play}Tasks</button>
              <button class="btn ghost" data-do="term">${I.term}Terminal</button>
            </div>
          </div>`;
        box.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', async () => {
          const what = b.dataset.do;
          if (what === 'open') return api.openPath(res.dir);
          if (what === 'code') { const r = await api.projOpenEditor(res.dir); if (!r.ok) h.toast(r.error || 'VS Code is not on PATH.', 'bad'); return; }
          if (what === 'git') return h.openApp('git', { focus: res.dir });
          if (what === 'tasks') return h.openApp('tasks', { focus: res.dir });
          if (what === 'term') { const r = await api.envs.terminal(res.dir); return h.toast(r.ok ? 'Terminal opened.' : (r.error || 'No shell found.'), r.ok ? 'good' : 'bad'); }
        }));
      }

      async function create() {
        if (busy) return;
        const t = template(); if (!t) return;
        const name = ($('#fgName').value || '').trim();
        const note = $('#fgNote');
        if (!name) { note.textContent = 'Give the project a name.'; note.className = 'bad'; $('#fgName').focus(); return; }
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name) || name.endsWith('.')) { note.textContent = 'Use letters, digits, dots, dashes or underscores; start with a letter or digit.'; note.className = 'bad'; $('#fgName').focus(); return; }
        busy = true;
        logLines.length = 0;
        const btn = $('#fgCreate'); btn.disabled = true; btn.textContent = 'Creating...';
        note.textContent = 'Writing files inside the dev folder.'; note.className = '';
        const spec = {
          template: t.id, name,
          description: ($('#fgDesc').value || '').trim(),
          author: ($('#fgAuthor').value || '').trim(),
          license: $('#fgMit').checked ? 'MIT' : '',
          gitInit: $('#fgGit').checked,
          initialCommit: $('#fgGit').checked,
          install: Boolean($('#fgInstall') && !$('#fgInstall').disabled && $('#fgInstall').checked),
        };
        try {
          const res = await api.forge.create(spec);
          lastResult = res;
          if (res.ok) {
            note.textContent = `${res.name} created with ${res.files.length} files.`; note.className = 'good';
            h.toast(`${res.name} is ready${res.dir ? ` at ${res.dir}` : ''}.`, 'good');
            paintResult(res);
          } else {
            note.textContent = res.error || 'Forge failed.'; note.className = 'bad';
            h.toast(res.error || 'Forge failed.', 'bad');
            paintResult({ ok: false, error: res.error });
          }
        } catch (err) {
          note.textContent = err.message || String(err); note.className = 'bad';
          h.toast(err.message || String(err), 'bad');
        } finally {
          busy = false;
          const b = $('#fgCreate');
          if (b && template()) { b.disabled = false; b.innerHTML = `${I.plus}Create ${esc(template().name)} project`; }
        }
      }

      async function load() {
        try {
          const [list, st] = await Promise.all([
            api.forge.templates(),
            api.getSettings ? api.getSettings() : Promise.resolve({}),
          ]);
          templates = Array.isArray(list) ? list : [];
          const prof = (st && st.profile) || {};
          authorDefault = prof.name || (st && st.publish && st.publish.authorName) || '';
          if (selectedId && !templates.some((t) => t.id === selectedId)) selectedId = null;
          if (!selectedId && templates.length) selectedId = 'node-cli';
          paintList(); paintMain();
        } catch (err) {
          $('#fgList').innerHTML = `<p class="empty bad">${esc(err.message || err)}</p>`;
        }
      }

      root.querySelector('[data-act="devfolder"]').addEventListener('click', () => api.openDevRoot());
      root.querySelector('[data-act="git"]').addEventListener('click', () => h.openApp('git'));
      $('#fgSearch').addEventListener('input', paintList);

      offLog = api.forge.onLog ? api.forge.onLog((p) => { if (p && p.text) pushLog(p.text, p.level); }) : null;
      await load();
      return () => { if (offLog) { try { offLog(); } catch { /* closed */ } } };
    },
  };

  window.PGApps = window.PGApps || {};
  window.PGApps.forge = forge;
})();
