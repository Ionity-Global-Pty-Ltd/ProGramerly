'use strict';
/* ProGramerly - Git Workbench: a real git client for the dev root
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   PGApps.git mounts the workbench over the boxed git:* IPC calls. Every
   repository operation happens in the main process (services/git.js): this
   file only ever sends a repo path that came from the repo list, repo-relative
   file paths, branch names and commit messages. Diffs and history are
   rendered as escaped text. No inline style attributes (CSP style-src 'self'). */

(() => {
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const S = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    git: S('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M8.5 6H14a4 4 0 0 1 0 8H8.5"/>'),
    refresh: S('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    fetch: S('<path d="M12 4v11M8 11l4 4 4-4M4 20h16"/>'),
    pull: S('<path d="M12 20V9M8 13l4-4 4 4M4 4h16"/>'),
    push: S('<path d="M12 20V9M8 13l4-4 4 4M4 4h16"/>'),
    folder: S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2.4h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    code: S('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>'),
    term: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'),
    play: S('<path d="M7 4l13 8-13 8z"/>'),
    back: S('<path d="M15 5l-7 7 7 7"/>'),
    undo: S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    trash: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  };

  let lastRepo = '';

  function relTime(ms) {
    if (!ms) return '';
    const s = Math.round((Date.now() - ms) / 1000);
    const abs = Math.abs(s);
    if (abs < 60) return 'just now';
    const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (const [name, secs] of units) {
      if (abs >= secs) { const n = Math.round(s / secs); return `${Math.abs(n)} ${name}${Math.abs(n) === 1 ? '' : 's'} ago`; }
    }
    return 'just now';
  }
  function relDate(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function shortDir(p) {
    const s = String(p || '');
    const parts = s.split(/[\\/]/).filter(Boolean);
    return parts.length > 3 ? `...${'/'}${parts.slice(-2).join('/')}` : s;
  }
  function splitPath(p) {
    const parts = String(p || '').split('/');
    const file = parts.pop();
    return { file, dir: parts.join('/') };
  }

  function renderPatch(text, pseudo = false) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    if (!lines.length) return '<div class="gt-placeholder">Nothing to show.</div>';
    const html = lines.map((line) => {
      let cls = '';
      if (pseudo) cls = 'add';
      else if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('new file') || line.startsWith('deleted file') || line.startsWith('rename ') || line.startsWith('similarity ') || line.startsWith('old mode') || line.startsWith('new mode')) cls = 'meta';
      else if (line.startsWith('@@')) cls = 'hunk';
      else if (line.startsWith('+')) cls = 'add';
      else if (line.startsWith('-')) cls = 'del';
      else if (line.startsWith('\\')) cls = 'meta';
      return `<div class="gt-dline ${cls}">${esc(line) || ' '}</div>`;
    }).join('');
    return `<pre class="gt-patch">${html}</pre>`;
  }

  const gitbench = {
    async mount(host, h) {
      const api = h.api;
      const focusDir = h.focus && (typeof h.focus === 'string' ? h.focus : h.focus.dir);
      let repos = [];
      let rootDir = '';
      let gitMissing = false;
      let filter = '';
      let current = '';
      let st = null;
      let branchInfo = null;
      let logInfo = null;
      let stashList = null;
      let tab = 'diff';
      let selected = null;       // { path, staged, untracked }
      let selectedCommit = null; // { hash, patch }
      let form = '';             // '' | 'newrepo' | 'clone'
      let newBranchOpen = false;
      let busy = false;
      let seq = 0;
      let diffSeq = 0;
      let offLog = null;

      host.innerHTML = `
        <div class="tk-app gt-app">
          <div class="tk-top">
            <div class="tk-title">${I.git}<b>Git Workbench</b><span class="tk-meta" id="gtMeta">reading repositories.</span></div>
            <div class="tk-tools">
              <button class="btn ghost" data-act="newrepo">${I.plus}New repo</button>
              <button class="btn ghost" data-act="clone">${I.fetch}Clone</button>
              <button class="btn ghost" data-act="refresh" title="Rescan the dev folder">${I.refresh}Rescan</button>
            </div>
          </div>
          <div class="gt-form" id="gtForm" hidden></div>
          <div class="gt-layout">
            <aside class="gt-side">
              <input class="tk-input gt-search" id="gtSearch" type="search" placeholder="Filter repositories" autocomplete="off" />
              <div class="gt-repos" id="gtRepos"><p class="empty">Reading repositories.</p></div>
            </aside>
            <section class="gt-main" id="gtMain"></section>
          </div>
        </div>`;
      const root = host.querySelector('.gt-app');
      const $ = (sel) => root.querySelector(sel);
      const main = $('#gtMain');
      const setBusy = (b) => {
        busy = b; root.classList.toggle('busy', b);
        // The Commit button's disabled state depends on busy; repaint it as
        // soon as an action finishes so it never stays stuck disabled.
        if (!b && current && st && $('#gtCommitBtn')) paintFiles();
      };

      /* ------------------------------------------------------ repo sidebar */
      function paintSide() {
        const list = $('#gtRepos');
        const q = filter.trim().toLowerCase();
        if (gitMissing) { list.innerHTML = '<p class="empty">git is not installed or not on PATH. Install it from the Software workspace, then Rescan.</p>'; return; }
        const rows = repos.filter((r) => !q || `${r.name} ${r.branch || ''} ${r.dir}`.toLowerCase().includes(q));
        if (!rows.length) {
          list.innerHTML = repos.length ? '<p class="empty">No repository matches that filter.</p>' : '<p class="empty">No repositories under the dev folder yet.</p>';
          return;
        }
        list.innerHTML = rows.map((r) => {
          const dirty = r.dir === current && st && st.ok ? !st.clean : r.dirty;
          const changed = r.dir === current && st && st.ok ? st.files.length : (r.changes || 0) + (r.untracked || 0);
          const branch = r.dir === current && st && st.ok ? (st.detached ? 'detached' : st.branch || '?') : (r.branch || '?');
          const ahead = r.dir === current && st && st.ok ? st.ahead : r.ahead;
          const behind = r.dir === current && st && st.ok ? st.behind : r.behind;
          return `<button class="gt-repo${r.dir === current ? ' on' : ''}" data-repo="${esc(r.dir)}" title="${esc(r.dir)}">
            <span class="gt-repo-dot${dirty ? ' dirty' : ''}"></span>
            <span class="gt-repo-body"><b>${esc(r.name)}</b><small>${esc(branch)} - ${dirty ? `${changed} changed` : 'clean'}${ahead ? ` - ${ahead} up` : ''}${behind ? ` - ${behind} down` : ''}</small></span>
          </button>`;
        }).join('');
        list.querySelectorAll('.gt-repo').forEach((b) => b.addEventListener('click', () => { if (b.dataset.repo !== current) selectRepo(b.dataset.repo); }));
      }

      function paintMeta() {
        if (gitMissing) { $('#gtMeta').textContent = 'git is not installed'; return; }
        const dirty = repos.filter((r) => r.dirty).length;
        $('#gtMeta').textContent = `${repos.length} repositor${repos.length === 1 ? 'y' : 'ies'}${dirty ? ` - ${dirty} with uncommitted work` : ''}${rootDir ? ` - ${rootDir}` : ''}`;
      }

      /* ----------------------------------------------------- inline forms */
      function paintForm() {
        const box = $('#gtForm');
        if (!form) { box.hidden = true; box.innerHTML = ''; return; }
        box.hidden = false;
        if (form === 'newrepo') {
          box.innerHTML = `
            <div class="gt-form-row">
              <b>New repository</b>
              <input class="tk-input" id="gtNewName" type="text" placeholder="folder name, e.g. my-service" maxlength="64" autocomplete="off" spellcheck="false" />
              <button class="btn primary" id="gtCreateRepoBtn">${I.plus}Create repository</button>
              <button class="btn ghost" data-form="cancel">Cancel</button>
              <small id="gtFormNote">Creates an empty git repository (branch main) inside the dev folder.</small>
            </div>`;
          const go = async () => {
            if (busy) return;
            const name = $('#gtNewName').value.trim();
            const note = $('#gtFormNote');
            if (!name) { note.textContent = 'Give it a folder name.'; note.className = 'bad'; return; }
            setBusy(true);
            try {
              const res = await api.git.init({ name });
              if (!res.ok) { note.textContent = res.error || 'Could not create the repository.'; note.className = 'bad'; return; }
              form = ''; paintForm();
              h.toast(`Repository ${name} created.`, 'good');
              await loadRepos(res.dir);
            } finally { setBusy(false); }
          };
          $('#gtCreateRepoBtn').addEventListener('click', go);
          $('#gtNewName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
          box.querySelector('[data-form="cancel"]').addEventListener('click', () => { form = ''; paintForm(); });
          $('#gtNewName').focus();
        } else if (form === 'clone') {
          box.innerHTML = `
            <div class="gt-form-row">
              <b>Clone repository</b>
              <input class="tk-input gt-grow" id="gtCloneUrl" type="text" placeholder="https://github.com/owner/repo.git or git@github.com:owner/repo.git" autocomplete="off" spellcheck="false" />
              <input class="tk-input gt-clone-name" id="gtCloneName" type="text" placeholder="folder (optional)" maxlength="64" autocomplete="off" spellcheck="false" />
              <button class="btn primary" id="gtCloneBtn">${I.fetch}Clone</button>
              <button class="btn ghost" data-form="cancel">Cancel</button>
              <small id="gtFormNote">Clones into the dev folder. Only https://, ssh:// and git@ URLs are accepted.</small>
            </div>`;
          const go = async () => {
            if (busy) return;
            const url = $('#gtCloneUrl').value.trim();
            const name = $('#gtCloneName').value.trim();
            const note = $('#gtFormNote');
            if (!url) { note.textContent = 'Paste a repository URL.'; note.className = 'bad'; return; }
            setBusy(true); note.textContent = 'Cloning - this can take a while...'; note.className = '';
            try {
              const res = await api.git.clone({ url, name });
              if (!res.ok) { note.textContent = res.error || 'Clone failed.'; note.className = 'bad'; return; }
              form = ''; paintForm();
              h.toast(`Cloned into ${res.dir}.`, 'good');
              await loadRepos(res.dir);
            } finally { setBusy(false); }
          };
          $('#gtCloneBtn').addEventListener('click', go);
          $('#gtCloneUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
          box.querySelector('[data-form="cancel"]').addEventListener('click', () => { form = ''; paintForm(); });
          $('#gtCloneUrl').focus();
        }
      }

      /* --------------------------------------------------------- repo view */
      function emptyMain() {
        main.innerHTML = `
          <div class="gt-empty">
            <span class="gt-empty-glyph">${I.git}</span>
            <h3>${gitMissing ? 'git is not installed' : 'No repository open yet'}</h3>
            <p>${gitMissing ? 'Install git from the Software workspace, then press Rescan.' : 'Pick a repository on the left, create a new one, or clone from GitHub. ProGramerly works on repositories under your dev folder only.'}</p>
            <div class="gt-empty-actions">
              <button class="btn primary" data-act="newrepo">${I.plus}New repository</button>
              <button class="btn ghost" data-act="clone">${I.fetch}Clone repository</button>
              <button class="btn ghost" data-act="forge">${I.play}New project with Forge</button>
              <button class="btn ghost" data-act="devfolder">${I.folder}Open dev folder</button>
            </div>
          </div>`;
        main.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => topAction(b.dataset.act)));
      }

      function buildRepoView() {
        const name = current.split(/[\\/]/).pop();
        main.innerHTML = `
          <div class="gt-head">
            <div class="gt-repo-title"><b>${esc(name)}</b><code title="${esc(current)}">${esc(shortDir(current))}</code></div>
            <div class="gt-head-actions">
              <button class="btn ghost sm" data-act="open" title="Open folder">${I.folder}Folder</button>
              <button class="btn ghost sm" data-act="code" title="Open in VS Code">${I.code}VS Code</button>
              <button class="btn ghost sm" data-act="term" title="Open a terminal here">${I.term}Terminal</button>
              <button class="btn ghost sm" data-act="tasks" title="Open Tasks for this project">${I.play}Tasks</button>
            </div>
          </div>
          <div class="gt-branchbar">
            <span class="gt-branchpill">${I.git}<select id="gtBranch" class="gt-branchsel" title="Switch branch"></select></span>
            <span class="gt-newbranch" id="gtNewBranchWrap" hidden>
              <input class="tk-input gt-newbranch-input" id="gtNewBranch" type="text" placeholder="new-branch-name" maxlength="120" autocomplete="off" spellcheck="false" />
              <button class="btn primary sm" id="gtNewBranchBtn">Create</button>
            </span>
            <button class="btn ghost sm" data-act="newbranch" id="gtNewBranchToggle">${I.plus}Branch</button>
            <span class="gt-track" id="gtTrack"></span>
            <span class="gt-spacer"></span>
            <button class="btn ghost sm" data-act="fetch" title="git fetch --all --prune">${I.fetch}Fetch</button>
            <button class="btn ghost sm" data-act="pull" title="git pull --ff-only">${I.pull}Pull</button>
            <button class="btn ghost sm" data-act="push" title="git push">${I.push}Push</button>
          </div>
          <div class="gt-cols">
            <section class="gt-changes">
              <div class="gt-files" id="gtFiles"><p class="empty">Reading status.</p></div>
              <div class="gt-commit">
                <textarea class="tk-area gt-msg" id="gtMsg" rows="2" placeholder="Commit message (Ctrl+Enter to commit)" spellcheck="false"></textarea>
                <div class="gt-commit-row">
                  <label class="check inline"><input type="checkbox" id="gtAmend" /><span>Amend last commit</span></label>
                  <label class="check inline"><input type="checkbox" id="gtSignoff" /><span>Sign-off</span></label>
                  <span class="gt-spacer"></span>
                  <button class="btn primary" id="gtCommitBtn">${I.git}Commit</button>
                </div>
              </div>
            </section>
            <section class="gt-detail">
              <div class="gt-tabs" role="tablist">
                <button role="tab" data-tab="diff" class="on">Diff</button>
                <button role="tab" data-tab="history">History</button>
                <button role="tab" data-tab="stash">Stash</button>
              </div>
              <div class="gt-pane" id="gtPane"></div>
            </section>
          </div>`;

        main.querySelectorAll('.gt-head-actions [data-act]').forEach((b) => b.addEventListener('click', async () => {
          const what = b.dataset.act;
          if (what === 'open') return api.openPath(current);
          if (what === 'code') { const r = await api.projOpenEditor(current); if (!r.ok) h.toast(r.error || 'VS Code is not on PATH.', 'bad'); return; }
          if (what === 'term') { const r = await api.envs.terminal(current); return h.toast(r.ok ? 'Terminal opened.' : (r.error || 'No shell found.'), r.ok ? 'good' : 'bad'); }
          if (what === 'tasks') return h.openApp('tasks', { focus: current });
        }));
        const branchSel = $('#gtBranch');
        branchSel.addEventListener('change', () => checkoutBranch(branchSel.value));
        const toggle = $('#gtNewBranchToggle');
        toggle.addEventListener('click', () => { newBranchOpen = !newBranchOpen; paintNewBranch(); });
        $('#gtNewBranchBtn').addEventListener('click', createBranch);
        $('#gtNewBranch').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createBranch(); } if (e.key === 'Escape') { newBranchOpen = false; paintNewBranch(); } });
        main.querySelectorAll('.gt-branchbar [data-act="fetch"], .gt-branchbar [data-act="pull"], .gt-branchbar [data-act="push"]').forEach((b) => b.addEventListener('click', () => remoteAction(b.dataset.act)));
        main.querySelectorAll('.gt-tabs [data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; paintTabs(); paintPane(); }));
        $('#gtAmend').addEventListener('change', paintFiles);
        $('#gtCommitBtn').addEventListener('click', doCommit);
        $('#gtMsg').addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doCommit(); } });
        paintNewBranch();
      }

      function paintNewBranch() {
        const wrap = $('#gtNewBranchWrap'); if (!wrap) return;
        wrap.hidden = !newBranchOpen;
        const t = $('#gtNewBranchToggle'); if (t) t.classList.toggle('on', newBranchOpen);
        if (newBranchOpen) $('#gtNewBranch').focus();
      }

      function paintBranchBar() {
        const sel = $('#gtBranch'); if (!sel || !branchInfo || !branchInfo.ok) return;
        const locals = branchInfo.local || []; const remotes = branchInfo.remote || [];
        const opt = (b, selected) => `<option value="${esc(b.name)}"${selected ? ' selected' : ''}>${esc(b.name)}${b.gone ? ' (gone)' : ''}</option>`;
        sel.innerHTML = (branchInfo.detached ? '<option value="">(detached HEAD)</option>' : '')
          + `<optgroup label="Local branches">${locals.map((b) => opt(b, b.current)).join('') || '<option value="">(no commits yet)</option>'}</optgroup>`
          + (remotes.length ? `<optgroup label="Remote branches">${remotes.map((b) => `<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('')}</optgroup>` : '');
        const tr = $('#gtTrack');
        if (tr) {
          if (st && st.inProgress) tr.innerHTML = `<span class="gt-op">${esc(st.inProgress)} in progress</span>`;
          else if (!st || !st.branch) tr.textContent = st && st.unborn ? 'no commits yet on main' : '';
          else if (!st.upstream) tr.textContent = st.unborn ? 'no commits yet' : 'no upstream - Push will set it';
          else tr.textContent = `${st.upstream}${st.ahead ? ` - ahead ${st.ahead}` : ''}${st.behind ? ` - behind ${st.behind}` : ''}`;
        }
      }

      function fileRow(f, staged) {
        const { file, dir } = splitPath(f.path);
        const code = staged ? f.x : (f.untracked ? '?' : f.conflicted ? 'U' : f.y);
        const cls = f.conflicted ? 'u' : f.untracked ? 'q' : /^(A|R|C)$/.test(code) ? 'a' : code === 'D' ? 'd' : 'm';
        const isSel = selected && selected.path === f.path && Boolean(selected.staged) === Boolean(staged);
        const label = f.conflicted ? 'conflict' : f.untracked ? 'untracked' : staged ? 'staged' : 'changed';
        const actions = staged
          ? `<button class="btn ghost sm" data-fact="unstage" data-file="${esc(f.path)}" data-staged="1" title="Unstage">${I.undo}Unstage</button>`
          : `<button class="btn ghost sm" data-fact="stage" data-file="${esc(f.path)}" data-staged="0" title="Stage">${I.plus}Stage</button><button class="btn ghost danger sm" data-fact="discard" data-file="${esc(f.path)}" data-staged="0" title="Discard changes">${I.trash}</button>`;
        return `<div class="gt-file${isSel ? ' on' : ''}" data-file="${esc(f.path)}" data-staged="${staged ? '1' : '0'}" title="${esc(f.origPath ? `${f.origPath} -> ${f.path}` : f.path)} - ${label}">
          <span class="gt-st ${cls}" title="${label}">${esc(code.trim() || '?')}</span>
          <span class="gt-fname"><b>${esc(file)}</b>${dir ? `<small>${esc(dir)}</small>` : ''}${f.origPath ? `<small>from ${esc(f.origPath)}</small>` : ''}</span>
          <span class="gt-facts">${actions}</span>
        </div>`;
      }

      function paintFiles() {
        const hostEl = $('#gtFiles'); if (!hostEl || !st) return;
        if (!st.ok) { hostEl.innerHTML = `<p class="empty bad">${esc(st.error || 'Could not read git status.')}</p>`; return; }
        const staged = st.files.filter((f) => f.staged);
        const changed = st.files.filter((f) => !f.staged);
        const section = (title, rows, stagedFlag, allAct) => `
          <div class="gt-section-head"><b>${title}</b><span class="gt-count">${rows.length}</span>${allAct ? `<button class="btn ghost sm" data-act="${allAct}">${allAct === 'stageAll' ? 'Stage all' : 'Unstage all'}</button>` : ''}</div>
          ${rows.length ? rows.map((f) => fileRow(f, stagedFlag)).join('') : `<div class="gt-none">${stagedFlag ? 'Nothing staged yet.' : 'No unstaged changes.'}</div>`}`;
        hostEl.innerHTML = `
          <div class="gt-sec">${section('Staged', staged, true, staged.length ? 'unstageAll' : '')}</div>
          <div class="gt-sec">${section('Changes', changed, false, changed.length ? 'stageAll' : '')}</div>`;

        hostEl.querySelectorAll('.gt-file').forEach((row) => row.addEventListener('click', async (e) => {
          if (e.target.closest('[data-fact]')) return;
          const f = st.files.find((x) => x.path === row.dataset.file && Boolean(x.staged) === (row.dataset.staged === '1'));
          if (f) showDiff(f, row.dataset.staged === '1');
        }));
        hostEl.querySelectorAll('[data-act="stageAll"]').forEach((b) => b.addEventListener('click', () => fileAction('stageAll', null)));
        hostEl.querySelectorAll('[data-act="unstageAll"]').forEach((b) => b.addEventListener('click', () => fileAction('unstageAll', null)));
        hostEl.querySelectorAll('[data-fact]').forEach((b) => b.addEventListener('click', (e) => {
          e.stopPropagation();
          const path = b.dataset.file; const stagedFlag = b.dataset.staged === '1';
          if (b.dataset.fact === 'discard') {
            if (!window.confirm(`Discard changes in ${path}?\nThis cannot be undone.${stagedFlag ? '' : (st && st.files.some((x) => x.path === path && x.untracked)) ? '\nThe untracked file will be deleted.' : ''}`)) return;
            fileAction('discard', [path]);
          } else fileAction(b.dataset.fact, [path]);
        }));

        const btn = $('#gtCommitBtn');
        if (btn) {
          const amend = $('#gtAmend') && $('#gtAmend').checked;
          btn.disabled = busy || !st.ok || (!staged.length && !amend);
          btn.innerHTML = `${I.git}${amend ? 'Amend commit' : `Commit${staged.length ? ` (${staged.length})` : ''}`}`;
        }
        const msg = $('#gtMsg');
        if (msg && st && st.unborn && !msg.value) msg.placeholder = 'Initial commit message (Ctrl+Enter to commit)';
      }

      function paintTabs() {
        main.querySelectorAll('.gt-tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      }

      function paintPane() {
        const pane = $('#gtPane'); if (!pane) return;
        if (tab === 'diff') {
          if (!selected) {
            pane.innerHTML = st && st.files.length
              ? '<div class="gt-placeholder">Select a file on the left to see its diff. Stage it to review what will be committed.</div>'
              : '<div class="gt-placeholder">Working tree clean - nothing to diff. Open History to review commits, or Stash to shelve work.</div>';
          } else {
            pane.innerHTML = `<div class="gt-diffhead"><b>${esc(selected.path)}</b><span>${selected.staged ? 'staged' : 'working tree'}</span></div><div id="gtDiffBody"><div class="gt-placeholder">Reading diff.</div></div>`;
          }
          return;
        }
        if (tab === 'history') { paintHistory(); return; }
        if (tab === 'stash') { paintStash(); }
      }

      function paintHistory() {
        const pane = $('#gtPane'); if (!pane) return;
        if (selectedCommit) {
          pane.innerHTML = `
            <div class="gt-diffhead"><button class="btn ghost sm" data-act="history-back">${I.back}History</button><b>${esc(selectedCommit.hash.slice(0, 10))}</b></div>
            <div class="gt-patchwrap">${renderPatch(selectedCommit.patch)}</div>`;
          pane.querySelector('[data-act="history-back"]').addEventListener('click', () => { selectedCommit = null; paintHistory(); });
          return;
        }
        const rows = (logInfo && logInfo.ok && logInfo.commits) || [];
        if (!rows.length) { pane.innerHTML = `<div class="gt-placeholder">${logInfo && !logInfo.ok ? esc(logInfo.error || 'Could not read history.') : 'No commits yet - make the first one on the left.'}</div>`; return; }
        pane.innerHTML = `<div class="gt-history">${rows.map((c) => `
          <button class="gt-commit-row" data-commit="${esc(c.hash)}" title="Show this commit">
            <span class="gt-cavatar">${esc((c.author || '?').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase())}</span>
            <span class="gt-cbody"><b>${esc(c.subject || '(no subject)')}</b><small>${esc(c.short)} - ${esc(c.author)} - ${esc(relTime(c.at))}</small>${c.refs && c.refs.length ? `<span class="gt-refs">${c.refs.slice(0, 4).map((r) => `<i>${esc(r)}</i>`).join('')}</span>` : ''}</span>
          </button>`).join('')}</div>`;
        pane.querySelectorAll('.gt-commit-row').forEach((b) => b.addEventListener('click', async () => {
          const res = await api.git.show({ dir: current, hash: b.dataset.commit });
          if (!res.ok) { h.toast(res.error || 'Could not load the commit.', 'bad'); return; }
          selectedCommit = { hash: b.dataset.commit, patch: res.patch };
          paintHistory();
        }));
      }

      function paintStash() {
        const pane = $('#gtPane'); if (!pane) return;
        const entries = (stashList && stashList.ok && stashList.entries) || [];
        pane.innerHTML = `
          <div class="gt-stashnew"><input class="tk-input gt-grow" id="gtStashMsg" type="text" placeholder="Stash message (optional) - saves tracked and untracked changes" maxlength="200" /><button class="btn ghost sm" data-act="stash-push">${I.fetch}Stash changes</button></div>
          ${entries.length ? entries.map((e) => `
            <div class="gt-stash-row">
              <span class="gt-stash-body"><b>${esc(e.message || e.ref)}</b><small>${esc(e.ref)} - ${esc(relDate(e.at))}</small></span>
              <span class="gt-stash-acts">
                <button class="btn ghost sm" data-stash="pop" data-ref="${esc(e.ref)}">Pop</button>
                <button class="btn ghost sm" data-stash="apply" data-ref="${esc(e.ref)}">Apply</button>
                <button class="btn ghost danger sm" data-stash="drop" data-ref="${esc(e.ref)}">${I.trash}</button>
              </span>
            </div>`).join('') : '<div class="gt-placeholder">No stashes. Stash changes to shelve work without committing.</div>'}`;
        pane.querySelector('[data-act="stash-push"]').addEventListener('click', async () => {
          if (busy) return;
          const msg = ($('#gtStashMsg').value || '').trim();
          setBusy(true);
          try {
            const res = await api.git.stash({ dir: current, action: 'push', message: msg });
            if (!res.ok) { h.toast(res.error || 'Stash failed.', 'bad'); return; }
            h.toast(res.stashed ? 'Changes stashed.' : (res.output || 'Nothing to stash.'), res.stashed ? 'good' : '');
            await refreshAll();
          } finally { setBusy(false); }
        });
        pane.querySelectorAll('[data-stash]').forEach((b) => b.addEventListener('click', async () => {
          if (busy) return;
          const action = b.dataset.stash; const ref = b.dataset.ref;
          if (action === 'drop' && !window.confirm(`Drop ${ref}?\nThe stashed changes will be lost.`)) return;
          setBusy(true);
          try {
            const res = await api.git.stash({ dir: current, action, ref });
            if (!res.ok) { h.toast(res.error || `Stash ${action} failed.`, 'bad'); return; }
            h.toast(`Stash ${action} done.`, 'good');
            await refreshAll();
          } finally { setBusy(false); }
        }));
      }

      function renderSelectedDiff(text, pseudo) {
        const body = $('#gtDiffBody'); if (!body) return;
        body.innerHTML = `<div class="gt-patchwrap">${renderPatch(text, pseudo)}</div>`;
      }

      async function showDiff(f, staged) {
        const myDiff = ++diffSeq;
        selected = { path: f.path, staged, untracked: Boolean(f.untracked) };
        tab = 'diff'; paintTabs(); paintFiles(); paintPane();
        try {
          if (f.untracked) {
            const res = await api.git.file({ dir: current, file: f.path, source: 'worktree' });
            if (myDiff !== diffSeq) return;
            if (!res.ok) { renderSelectedDiff(res.error || 'Could not read the file.', false); return; }
            renderSelectedDiff(res.content, true);
            return;
          }
          const res = await api.git.diff({ dir: current, file: f.path, staged });
          if (myDiff !== diffSeq) return;
          if (!res.ok) { renderSelectedDiff(res.error || 'Could not read the diff.', false); return; }
          if (!res.diff || !res.diff.trim()) {
            const body = $('#gtDiffBody');
            if (body) body.innerHTML = `<div class="gt-placeholder">${staged ? 'No staged changes for this file. Try the unstaged copy.' : 'No unstaged changes in this file - it may only be staged. Click its staged copy above.'}</div>`;
            return;
          }
          renderSelectedDiff(res.diff, false);
        } catch (err) {
          if (myDiff === diffSeq) renderSelectedDiff(err.message || String(err), false);
        }
      }

      /* ---------------------------------------------------------- actions */
      async function refreshAll() {
        if (!current) return;
        const mine = ++seq;
        const dir = current;
        const [s, b, l, sl] = await Promise.all([
          api.git.status(dir),
          api.git.branches(dir),
          api.git.log({ dir, limit: 40 }),
          api.git.stash({ dir, action: 'list' }),
        ]);
        if (mine !== seq || dir !== current) return;
        st = s; branchInfo = b; logInfo = l; stashList = sl;
        if (selected && s && s.ok) {
          const still = s.files.some((f) => f.path === selected.path && Boolean(f.staged) === Boolean(selected.staged));
          if (!still) selected = null;
        }
        const entry = repos.find((r) => r.dir === dir);
        if (entry && s && s.ok) { entry.branch = s.branch; entry.dirty = !s.clean; entry.changes = s.unstaged; entry.untracked = s.untracked; entry.ahead = s.ahead; entry.behind = s.behind; }
        paintMeta(); paintSide(); paintBranchBar(); paintFiles(); paintPane();
      }

      async function selectRepo(dir) {
        current = dir; lastRepo = dir;
        selected = null; selectedCommit = null; tab = 'diff'; newBranchOpen = false;
        st = null; branchInfo = null; logInfo = null; stashList = null;
        paintSide();
        buildRepoView();
        await refreshAll();
      }

      async function fileAction(act, files) {
        if (busy || !current) return;
        setBusy(true);
        try {
          let res;
          if (act === 'stageAll') res = await api.git.stageAll(current);
          else if (act === 'unstageAll') {
            const list = st && st.ok ? st.files.filter((f) => f.staged).map((f) => f.path) : [];
            if (!list.length) return;
            res = await api.git.unstage({ dir: current, files: list });
          } else if (act === 'stage') res = await api.git.stage({ dir: current, files });
          else if (act === 'unstage') res = await api.git.unstage({ dir: current, files });
          else if (act === 'discard') res = await api.git.discard({ dir: current, files });
          if (!res || !res.ok) { h.toast((res && res.error) || 'Git action failed.', 'bad'); return; }
          if (act === 'discard' && selected && files && files.includes(selected.path)) { selected = null; }
          if (act === 'unstage' && selected && selected.path === files[0] && selected.staged) { /* keep selected; diff falls back */ }
          await refreshAll();
        } finally { setBusy(false); }
      }

      async function doCommit() {
        if (busy || !current) return;
        const msgEl = $('#gtMsg');
        const message = (msgEl.value || '').trim();
        if (!message) { h.toast('Write a commit message first.', 'bad'); msgEl.focus(); return; }
        const amend = $('#gtAmend').checked; const signoff = $('#gtSignoff').checked;
        setBusy(true);
        try {
          const res = await api.git.commit({ dir: current, message, amend, signoff });
          if (!res.ok) { h.toast(res.error || 'Commit failed.', 'bad'); return; }
          msgEl.value = ''; $('#gtAmend').checked = false;
          selectedCommit = null;
          h.toast(`Committed ${res.commit ? res.commit.short : ''}: ${message.split('\n')[0].slice(0, 60)}`, 'good');
          await refreshAll();
          if (tab === 'history') paintPane();
        } finally { setBusy(false); }
      }

      async function checkoutBranch(value) {
        if (busy || !current || !value) return;
        if (st && st.branch === value) return;
        const locals = (branchInfo && branchInfo.local) || [];
        const isLocal = locals.some((b) => b.name === value);
        setBusy(true);
        try {
          let res;
          if (isLocal) res = await api.git.checkout({ dir: current, name: value });
          else {
            const local = value.replace(/^[^/]+\//, '');
            res = await api.git.checkout({ dir: current, name: local, create: true, from: value, track: true });
          }
          if (!res.ok) { h.toast(res.error || 'Could not switch branch.', 'bad'); await refreshAll(); return; }
          selected = null; selectedCommit = null;
          h.toast(`Switched to ${res.branch || value}.`, 'good');
          await refreshAll();
        } finally { setBusy(false); }
      }

      async function createBranch() {
        if (busy || !current) return;
        const input = $('#gtNewBranch');
        const name = (input.value || '').trim();
        if (!name) { h.toast('Type a branch name first.', 'bad'); input.focus(); return; }
        setBusy(true);
        try {
          const res = await api.git.checkout({ dir: current, name, create: true });
          if (!res.ok) { h.toast(res.error || 'Could not create the branch.', 'bad'); return; }
          newBranchOpen = false; paintNewBranch();
          selected = null; selectedCommit = null;
          h.toast(`Created and switched to ${name}.`, 'good');
          await refreshAll();
        } finally { setBusy(false); }
      }

      async function remoteAction(what) {
        if (busy || !current) return;
        setBusy(true);
        try {
          const res = what === 'fetch' ? await api.git.fetch(current) : what === 'pull' ? await api.git.pull(current) : await api.git.push(current);
          if (!res.ok) { h.toast(res.error || `${what} failed.`, 'bad'); return; }
          const first = String(res.output || '').split(/\r?\n/).filter(Boolean)[0] || 'done';
          h.toast(`${what}: ${first.slice(0, 90)}`, 'good');
          await refreshAll();
        } finally { setBusy(false); }
      }

      function topAction(act) {
        if (act === 'newrepo') { form = 'newrepo'; paintForm(); }
        else if (act === 'clone') { form = 'clone'; paintForm(); }
        else if (act === 'refresh') loadRepos(current);
        else if (act === 'devfolder') api.openDevRoot();
        else if (act === 'forge') h.openApp('forge');
      }
      root.querySelector('.tk-tools [data-act="newrepo"]').addEventListener('click', () => topAction('newrepo'));
      root.querySelector('.tk-tools [data-act="clone"]').addEventListener('click', () => topAction('clone'));
      root.querySelector('.tk-tools [data-act="refresh"]').addEventListener('click', () => topAction('refresh'));
      $('#gtSearch').addEventListener('input', () => { filter = $('#gtSearch').value || ''; paintSide(); });

      async function loadRepos(prefer) {
        let res;
        try { res = await api.git.repos(); } catch (err) { res = { repos: [], error: err.message }; }
        repos = Array.isArray(res && res.repos) ? res.repos : [];
        rootDir = res && res.root || '';
        gitMissing = Boolean(res && res.gitMissing);
        if (prefer && !repos.some((r) => r.dir === prefer) && !gitMissing) {
          const known = await api.git.status(prefer);
          if (known && known.ok) repos.unshift({ dir: prefer, name: prefer.split(/[\\/]/).pop(), branch: known.branch, dirty: !known.clean, changes: known.unstaged, untracked: known.untracked, ahead: known.ahead, behind: known.behind });
        }
        paintMeta();
        const pick = [prefer, focusDir, current, lastRepo].find((d) => d && repos.some((r) => r.dir === d)) || (repos[0] && repos[0].dir);
        if (pick) { await selectRepo(pick); return; }
        current = ''; st = null; paintSide(); emptyMain();
      }

      offLog = api.git.onLog ? api.git.onLog(() => { /* actions refresh explicitly; log kept for future */ }) : null;
      await loadRepos(focusDir || '');
      return () => { if (offLog) { try { offLog(); } catch { /* closed */ } } };
    },
  };

  window.PGApps = window.PGApps || {};
  window.PGApps.git = gitbench;
})();
