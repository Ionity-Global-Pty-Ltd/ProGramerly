'use strict';
/* ProGramerly - Tasks: run the commands a project already defines
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   PGApps.tasks lists the tasks discovered by src/main/services/tasks.js for
   the selected project (package scripts, Make targets, Cargo, Go, compose,
   programerly.tasks.json) and runs one by id. Output streams line by line
   over task:log; Stop ends the whole process tree. The renderer never sends
   a command line - only a task id. */

(() => {
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const S = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    play: S('<path d="M7 4l13 8-13 8z"/>'),
    stop: S('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    refresh: S('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
    folder: S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2.4h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    code: S('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>'),
    term: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'),
    trash: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    task: S('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9h6M8 13h6M8 17h3"/><path d="M16 8l4 2.5-4 2.5z"/>'),
  };

  let lastDir = '';
  const fmtMs = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
  };

  const tasks = {
    async mount(host, h) {
      const api = h.api;
      let repos = [];
      let dir = '';
      let data = null;
      let running = null;     // { runId, dir, taskId, label, cmd, started, done }
      let timer = null;
      let seq = 0;
      let offs = [];

      host.innerHTML = `
        <div class="tk-app ts-app">
          <div class="tk-top">
            <div class="tk-title">${I.task}<b>Tasks</b><span class="tk-meta" id="tsMeta">reading projects.</span></div>
            <div class="tk-tools">
              <button class="btn ghost" data-act="devfolder">${I.folder}Dev folder</button>
              <button class="btn ghost" data-act="refresh">${I.refresh}Rescan</button>
            </div>
          </div>
          <div class="ts-layout">
            <aside class="ts-side">
              <label class="ts-repolabel"><span>Project</span><select class="tk-select" id="tsRepo"></select></label>
              <div class="ts-repo-actions">
                <button class="btn ghost" data-act="open" title="Open the folder">${I.folder}</button>
                <button class="btn ghost" data-act="code" title="Open in VS Code">${I.code}</button>
                <button class="btn ghost" data-act="term" title="Open a terminal here">${I.term}</button>
                <button class="btn ghost" data-act="git" title="Open in Git Workbench">Git</button>
              </div>
              <div class="ts-list" id="tsList"><p class="empty">Reading tasks.</p></div>
            </aside>
            <section class="ts-main">
              <div class="ts-runhead">
                <div class="ts-run-info"><b id="tsRunLabel">No task running</b><code id="tsRunCmd"></code></div>
                <div class="ts-run-actions">
                  <span class="ts-elapsed" id="tsElapsed"></span>
                  <button class="btn ghost" id="tsClearBtn">${I.trash}Clear</button>
                  <button class="btn ghost danger" id="tsStopBtn" hidden>${I.stop}Stop</button>
                </div>
              </div>
              <div class="console ts-console" id="tsConsole"></div>
            </section>
          </div>
        </div>`;
      const root = host.querySelector('.ts-app');
      const $ = (sel) => root.querySelector(sel);
      const con = $('#tsConsole');

      function conLine(text, cls = '') {
        const stick = con.scrollHeight - con.scrollTop - con.clientHeight < 60;
        const d = document.createElement('div');
        d.className = `l ${cls}`;
        d.textContent = text;
        con.appendChild(d);
        while (con.children.length > 1200) con.removeChild(con.firstChild);
        if (stick) con.scrollTop = con.scrollHeight;
      }

      function resetConsole(hint) {
        con.innerHTML = '';
        if (hint) {
          const d = document.createElement('div');
          d.className = 'ts-hint';
          d.textContent = hint;
          con.appendChild(d);
        }
      }

      function paintRunHead() {
        const label = $('#tsRunLabel'); const cmd = $('#tsRunCmd'); const stop = $('#tsStopBtn'); const el = $('#tsElapsed');
        if (!running) {
          label.textContent = 'No task running'; label.className = '';
          cmd.textContent = ''; stop.hidden = true; el.textContent = '';
          return;
        }
        label.textContent = running.done ? `${running.label} - ${running.ok ? 'finished' : 'stopped or failed'}` : `Running: ${running.label}`;
        label.className = running.done ? (running.ok ? 'ok' : 'bad') : 'running';
        cmd.textContent = running.cmd || '';
        stop.hidden = Boolean(running.done);
        if (timer) { clearInterval(timer); timer = null; }
        const tick = () => {
          if (!running) return;
          const ms = (running.ended || Date.now()) - running.started;
          el.textContent = running.done ? `${fmtMs(ms)}${running.code != null ? ` - exit ${running.code}` : ''}${running.timedOut ? ' - timed out' : ''}` : `running ${fmtMs(ms)}`;
        };
        tick();
        if (!running.done) timer = setInterval(tick, 500);
      }

      function matches(packet) {
        if (!packet || !running) return false;
        if (packet.runId && running.runId && packet.runId === running.runId) return true;
        return packet.dir === running.dir && packet.taskId === running.taskId;
      }

      function attachRunning(r) {
        running = { ...r, done: Boolean(r.done), ended: r.done ? Date.now() : 0 };
        paintRunHead();
      }

      function paintTasks() {
        const list = $('#tsList');
        const meta = $('#tsMeta');
        if (!data) { list.innerHTML = '<p class="empty">Reading tasks.</p>'; return; }
        if (!data.ok) { list.innerHTML = `<p class="empty bad">${esc(data.error || 'Could not read this project.')}</p>`; return; }
        const rows = data.tasks || [];
        meta.textContent = `${data.name} - ${rows.length} task${rows.length === 1 ? '' : 's'}${data.notes && data.notes.length ? ` - ${data.notes.length} note${data.notes.length === 1 ? '' : 's'}` : ''}`;
        if (!rows.length) {
          list.innerHTML = `<p class="empty">No tasks found in ${esc(data.name)}. ProGramerly looks at package.json scripts, Makefile targets, Cargo.toml, go.mod, compose files and programerly.tasks.json.</p>${(data.notes || []).map((n) => `<p class="empty">${esc(n)}</p>`).join('')}`;
          return;
        }
        const groups = [];
        const byGroup = new Map();
        for (const t of rows) {
          if (!byGroup.has(t.group)) { const g = { name: t.group, rows: [] }; byGroup.set(t.group, g); groups.push(g); }
          byGroup.get(t.group).rows.push(t);
        }
        list.innerHTML = groups.map((g) => `
          <div class="ts-group"><div class="ts-group-head"><b>${esc(g.name)}</b><span>${g.rows.length}</span></div>
            ${g.rows.map((t) => `
              <button class="ts-task${t.available ? '' : ' off'}${running && !running.done && running.dir === data.dir && running.taskId === t.id ? ' on' : ''}" data-task="${esc(t.id)}" ${t.available ? '' : 'disabled'} title="${esc(t.cmd)}${t.available ? '' : ` - needs ${t.tool}`}">
                <span class="ts-task-ico">${t.longRunning ? I.play : I.task}</span>
                <span class="ts-task-body"><b>${esc(t.label)}</b><small>${esc(t.available ? (t.longRunning ? `long-running - ${t.desc}` : t.desc) : `needs ${t.tool} on PATH`)}</small></span>
                <span class="ts-runlabel">Run</span>
              </button>`).join('')}
          </div>`).join('');
        list.querySelectorAll('.ts-task').forEach((b) => b.addEventListener('click', () => {
          const t = rows.find((x) => x.id === b.dataset.task);
          if (t) runTask(t);
        }));
        if (data.notes && data.notes.length) {
          const n = document.createElement('div');
          n.className = 'ts-notes';
          n.innerHTML = data.notes.map((x) => `<small>${esc(x)}</small>`).join('');
          list.appendChild(n);
        }
      }

      async function loadTasks(keep) {
        const my = ++seq;
        if (!dir) {
          data = null;
          $('#tsList').innerHTML = '<p class="empty">No project selected. Create one with Forge, or put a repository under the dev folder and press Rescan.</p>';
          $('#tsMeta').textContent = 'no project'; return;
        }
        if (!keep) $('#tsList').innerHTML = '<p class="empty">Reading tasks.</p>';
        try {
          const res = await api.tasks.discover(dir);
          if (my !== seq) return;
          data = res;
          paintTasks();
        } catch (err) {
          if (my !== seq) return;
          data = { ok: false, error: err.message || String(err) };
          paintTasks();
        }
      }

      async function runTask(t) {
        if (running && !running.done) { h.toast(`"${running.label}" is still running - stop it first.`, 'bad'); return; }
        if (!t.available) { h.toast(`${t.label} needs ${t.tool} on PATH - install it from Software.`, 'bad'); return; }
        resetConsole(null);
        const res = await api.tasks.run({ dir, taskId: t.id });
        if (!res || !res.ok) {
          const msg = (res && res.error) || 'Could not start the task.';
          conLine(msg, 'err');
          h.toast(msg, 'bad');
          return;
        }
        attachRunning({ runId: res.runId, dir, taskId: t.id, label: t.label, cmd: t.cmd, started: Date.now(), done: false });
        paintTasks();
      }

      function stopTask() {
        if (!running || running.done) return;
        const res = api.tasks.stop(running.runId);
        Promise.resolve(res).then((r) => { if (!r || !r.ok) h.toast((r && r.error) || 'Could not stop the task.', 'bad'); });
      }

      /* --------------------------------------------------- event stream */
      offs.push(api.tasks.onStart((p) => {
        if (!p) return;
        if (running && running.runId === p.runId) return;
        attachRunning({ runId: p.runId, dir: p.dir, taskId: p.taskId, label: p.label, cmd: p.cmd, started: p.started || Date.now(), done: false });
      }));
      offs.push(api.tasks.onLog((p) => {
        if (!p || !matches(p)) return;
        conLine(p.text, p.stream === 'err' ? 'err' : '');
      }));
      offs.push(api.tasks.onDone((p) => {
        if (!p || !matches(p)) return;
        running.done = true; running.ok = Boolean(p.ok); running.code = p.code; running.timedOut = Boolean(p.timedOut); running.ended = Date.now();
        if (running.started == null) running.started = p.started || running.ended;
        conLine('', '');
        conLine(p.ok ? `Task finished in ${fmtMs(p.ms || (running.ended - running.started))}.` : `Task ${p.timedOut ? 'timed out' : 'exited'} with code ${p.code} after ${fmtMs(p.ms || (running.ended - running.started))}.`, p.ok ? 'ok' : 'warn');
        paintRunHead();
        paintTasks();
        h.toast(p.ok ? `${p.label} finished.` : `${p.label} failed (exit ${p.code}).`, p.ok ? 'good' : 'bad');
      }));

      /* ------------------------------------------------------ repo list */
      async function loadRepos(prefer) {
        let res;
        try { res = await api.git.repos(); } catch (err) { res = { repos: [], error: err.message }; }
        repos = Array.isArray(res && res.repos) ? res.repos : [];
        if (res && res.gitMissing) {
          $('#tsList').innerHTML = '<p class="empty">git is not installed - install it from Software. Projects and tasks still work from existing folders.</p>';
        }
        const preferDir = prefer || '';
        if (preferDir && !repos.some((r) => r.dir === preferDir) && !(res && res.gitMissing)) repos = [{ dir: preferDir, name: preferDir.split(/[\\/]/).pop(), branch: '', dirty: false }, ...repos];
        const sel = $('#tsRepo');
        if (!repos.length) {
          sel.innerHTML = '<option value="">No repositories under the dev folder</option>';
          dir = ''; lastDir = ''; data = null;
          paintTasks(); $('#tsMeta').textContent = 'no projects yet';
          if (!$('#tsList').innerHTML) $('#tsList').innerHTML = '<p class="empty">Nothing under the dev folder yet. Create a project with Forge, then Rescan.</p>';
          return;
        }
        const pick = [preferDir, lastDir].find((d) => d && repos.some((r) => r.dir === d)) || repos[0].dir;
        sel.innerHTML = repos.map((r) => `<option value="${esc(r.dir)}"${r.dir === pick ? ' selected' : ''}>${esc(r.name)}${r.branch ? ` (${esc(r.branch)})` : ''}${r.dirty ? ' *' : ''}</option>`).join('');
        dir = pick; lastDir = pick;
        await loadTasks();
      }

      $('#tsRepo').addEventListener('change', async () => {
        dir = $('#tsRepo').value; lastDir = dir;
        if (running && !running.done) conLine(`--- switched to ${(repos.find((r) => r.dir === dir) || {}).name || dir} (the running task keeps going) ---`, 'head');
        await loadTasks();
      });
      $('#tsClearBtn').addEventListener('click', () => { if (!running || running.done) resetConsole('Pick a task on the left and press Run.'); else resetConsole(null); });
      $('#tsStopBtn').addEventListener('click', stopTask);
      root.querySelector('[data-act="refresh"]').addEventListener('click', () => loadRepos(dir));
      root.querySelector('[data-act="devfolder"]').addEventListener('click', () => api.openDevRoot());
      root.querySelector('.ts-repo-actions [data-act="open"]').addEventListener('click', () => { if (dir) api.openPath(dir); });
      root.querySelector('.ts-repo-actions [data-act="code"]').addEventListener('click', async () => { if (!dir) return; const r = await api.projOpenEditor(dir); if (!r.ok) h.toast(r.error || 'VS Code is not on PATH.', 'bad'); });
      root.querySelector('.ts-repo-actions [data-act="term"]').addEventListener('click', async () => { if (!dir) return; const r = await api.envs.terminal(dir); h.toast(r.ok ? 'Terminal opened.' : (r.error || 'No shell found.'), r.ok ? 'good' : 'bad'); });
      root.querySelector('.ts-repo-actions [data-act="git"]').addEventListener('click', () => { if (dir) h.openApp('git', { focus: dir }); });

      resetConsole('Pick a task on the left and press Run. Output streams here line by line; Stop ends the whole process tree.');
      const focusDir = h.focus && (typeof h.focus === 'string' ? h.focus : h.focus.dir);
      await loadRepos(focusDir || '');
      // Resume a task that is already running (e.g. the window was closed and reopened).
      try {
        const active = await api.tasks.active();
        if (active) {
          running = { ...active, done: false, started: active.started || Date.now() };
          conLine(`Attached to the running task: ${active.label}  (${active.cmd || ''})`, 'head');
          paintRunHead(); paintTasks();
        }
      } catch { /* none */ }

      return () => {
        if (timer) clearInterval(timer);
        for (const off of offs) { try { off(); } catch { /* closed */ } }
        offs = [];
      };
    },
  };

  window.PGApps = window.PGApps || {};
  window.PGApps.tasks = tasks;
})();
