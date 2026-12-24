'use strict';
/**
 * ProGramerly - Tasks: discover and run the commands a project already defines
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
 *
 * Discovery is a read of the conventions a repository already carries:
 * package.json scripts, Makefile targets, Cargo.toml, go.mod, Docker compose
 * files and an optional programerly.tasks.json. Execution is resolved in the
 * main process by task id - the renderer never sends a command line - and runs
 * through the shared runner, so output streams line by line and Stop ends the
 * whole process tree.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { run, has, killTree } = require('../installer/runner');

let ctx = { root: () => path.join(os.homedir(), 'Development') };
function configure(c) { ctx = { ...ctx, ...(c || {}) }; }

function root() {
  const r = ctx.root();
  return path.resolve(typeof r === 'function' ? r() : r);
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function guardDir(dir) {
  if (typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'no project folder given' };
  const abs = path.resolve(dir);
  const base = root();
  let realBase = base; let realAbs = abs;
  try { realBase = fs.realpathSync.native(base); } catch { /* root may not exist yet */ }
  try { realAbs = fs.realpathSync.native(abs); } catch { return { ok: false, error: 'that project folder does not exist' }; }
  if (!inside(realBase, realAbs) || realAbs === realBase) return { ok: false, error: 'that folder is outside the development root ProGramerly manages' };
  try { if (!fs.statSync(realAbs).isDirectory()) return { ok: false, error: 'that path is not a folder' }; } catch { return { ok: false, error: 'that folder cannot be read' }; }
  return { ok: true, dir: realAbs };
}

const TASK_FILE = 'programerly.tasks.json';
const SAFE_SCRIPT = /^[A-Za-z0-9:._@/-]+$/;
const COMPOSE_FILES = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'];

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function packageManager(dir) {
  if (fs.existsSync(path.join(dir, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(dir, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(dir, 'bun.lockb')) || fs.existsSync(path.join(dir, 'bun.lock'))) return 'bun';
  return 'npm';
}

function maxLen(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

/** Pure read of the project's task files. Returns a stable, de-duplicated list. */
function discover(dir) {
  const g = guardDir(dir);
  if (!g.ok) return { ...g, tasks: [] };
  const d = g.dir;
  const tasks = [];
  const seen = new Set();
  const notes = [];
  const add = (t) => {
    if (!t || !t.id || seen.has(t.id)) return;
    seen.add(t.id);
    tasks.push({
      id: t.id, label: maxLen(t.label || t.id, 80), source: t.source || '', group: t.group || t.source || 'Project',
      cmd: t.cmd, desc: maxLen(t.desc || t.cmd, 160), tool: t.tool || '', longRunning: Boolean(t.longRunning),
    });
  };

  /* ------------------------------------------------------- package.json */
  const pkgFile = path.join(d, 'package.json');
  if (fs.existsSync(pkgFile)) {
    const pkg = readJson(pkgFile);
    if (!pkg) notes.push('package.json is not valid JSON');
    else {
      const pm = packageManager(d);
      for (const [name, script] of Object.entries(pkg.scripts || {})) {
        if (!SAFE_SCRIPT.test(name) || typeof script !== 'string') continue;
        add({
          id: `script:${name}`, label: name, source: 'package.json', group: `${pkg.name || 'package'} scripts`,
          cmd: `${pm} run ${name}`, desc: script, tool: pm,
          longRunning: /^(dev|start|serve|watch|preview)$/i.test(name) || /\b(watch|serve|--watch)\b/i.test(script),
        });
      }
      if (!Object.keys(pkg.scripts || {}).length) notes.push('package.json has no scripts');
    }
  }

  /* ---------------------------------------------- programerly.tasks.json */
  const customFile = path.join(d, TASK_FILE);
  if (fs.existsSync(customFile)) {
    const data = readJson(customFile);
    const rows = Array.isArray(data) ? data : (data && Array.isArray(data.tasks) ? data.tasks : null);
    if (!rows) notes.push(`${TASK_FILE} must be { "tasks": [ { "id", "label", "cmd" } ] }`);
    else {
      for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const id = String(row.id || '').trim();
        const cmd = String(row.cmd || '').trim();
        if (!/^[A-Za-z0-9:._-]{1,60}$/.test(id) || !cmd || cmd.length > 2000) { notes.push(`skipped an invalid task in ${TASK_FILE}`); continue; }
        add({
          id: `task:${id}`, label: row.label || id, source: TASK_FILE, group: 'Project tasks',
          cmd, desc: row.desc || cmd, tool: row.tool ? String(row.tool) : '',
          longRunning: row.longRunning === true || /\b(--reload|serve|dev|watch|logs -f)\b/i.test(cmd),
        });
      }
    }
  }

  /* ----------------------------------------------------------- Makefile */
  for (const mf of ['Makefile', 'makefile', 'GNUmakefile']) {
    const file = path.join(d, mf);
    if (!fs.existsSync(file)) continue;
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const targets = [];
    let inDefine = false;
    for (const raw of text.split(/\r?\n/)) {
      if (/^\s*define\s+/.test(raw)) { inDefine = true; continue; }
      if (/^\s*endef\b/.test(raw)) { inDefine = false; continue; }
      if (inDefine || raw.startsWith('\t') || raw.startsWith('#')) continue;
      const m = /^([A-Za-z0-9_][A-Za-z0-9_.-]*)\s*:(?!=)/.exec(raw);
      if (!m) continue;
      const name = m[1];
      if (name.startsWith('.') || name.includes('%') || targets.includes(name)) continue;
      targets.push(name);
    }
    for (const name of targets.slice(0, 60)) {
      add({ id: `make:${name}`, label: `make ${name}`, source: mf, group: `${mf} targets`, cmd: `make ${name}`, tool: 'make', desc: `${mf} target "${name}"` });
    }
    break;
  }

  /* ------------------------------------------------------------- Cargo */
  if (fs.existsSync(path.join(d, 'Cargo.toml'))) {
    add({ id: 'cargo:build', label: 'Build', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo build', tool: 'cargo', desc: 'cargo build' });
    add({ id: 'cargo:run', label: 'Run', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo run', tool: 'cargo', desc: 'cargo run', longRunning: true });
    add({ id: 'cargo:test', label: 'Test', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo test', tool: 'cargo', desc: 'cargo test' });
    add({ id: 'cargo:check', label: 'Check', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo check', tool: 'cargo', desc: 'cargo check' });
    add({ id: 'cargo:clippy', label: 'Clippy', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo clippy -- -D warnings', tool: 'cargo', desc: 'cargo clippy -- -D warnings' });
    add({ id: 'cargo:fmt', label: 'Format', source: 'Cargo.toml', group: 'Cargo', cmd: 'cargo fmt', tool: 'cargo', desc: 'cargo fmt' });
  }

  /* ---------------------------------------------------------------- Go */
  if (fs.existsSync(path.join(d, 'go.mod'))) {
    add({ id: 'go:build', label: 'Build', source: 'go.mod', group: 'Go', cmd: 'go build ./...', tool: 'go', desc: 'go build ./...' });
    add({ id: 'go:test', label: 'Test', source: 'go.mod', group: 'Go', cmd: 'go test ./...', tool: 'go', desc: 'go test ./...' });
    add({ id: 'go:run', label: 'Run', source: 'go.mod', group: 'Go', cmd: 'go run .', tool: 'go', desc: 'go run .', longRunning: true });
    add({ id: 'go:vet', label: 'Vet', source: 'go.mod', group: 'Go', cmd: 'go vet ./...', tool: 'go', desc: 'go vet ./...' });
    add({ id: 'go:fmt', label: 'Format', source: 'go.mod', group: 'Go', cmd: 'gofmt -w .', tool: 'gofmt', desc: 'gofmt -w .' });
  }

  /* ------------------------------------------------------------ Compose */
  const compose = COMPOSE_FILES.find((f) => fs.existsSync(path.join(d, f)));
  if (compose) {
    add({ id: 'compose:up', label: 'Up', source: compose, group: 'Docker compose', cmd: 'docker compose up -d', tool: 'docker', desc: 'docker compose up -d' });
    add({ id: 'compose:ps', label: 'Status', source: compose, group: 'Docker compose', cmd: 'docker compose ps', tool: 'docker', desc: 'docker compose ps' });
    add({ id: 'compose:logs', label: 'Logs', source: compose, group: 'Docker compose', cmd: 'docker compose logs -f --tail=100', tool: 'docker', desc: 'docker compose logs -f --tail=100', longRunning: true });
    add({ id: 'compose:restart', label: 'Restart', source: compose, group: 'Docker compose', cmd: 'docker compose restart', tool: 'docker', desc: 'docker compose restart' });
    add({ id: 'compose:down', label: 'Down', source: compose, group: 'Docker compose', cmd: 'docker compose down', tool: 'docker', desc: 'docker compose down' });
  }

  const pkg = readJson(pkgFile);
  return {
    ok: true, dir: d, name: path.basename(d),
    project: pkg && typeof pkg === 'object' ? { name: pkg.name || path.basename(d), version: pkg.version || '', description: pkg.description || '' } : null,
    tasks, notes, at: Date.now(),
  };
}

/* ---------------------------------------------------------- availability -- */

const toolCache = new Map();
async function toolAvailable(tool) {
  if (!tool) return true;
  const now = Date.now();
  const hit = toolCache.get(tool);
  if (hit && now - hit.at < 30000) return hit.ok;
  // runner.has only accepts [\w.+-]+ - every tool name here fits.
  const ok = await has(tool);
  toolCache.set(tool, { ok, at: now });
  return ok;
}

async function discoverWithTools(dir) {
  const res = discover(dir);
  if (!res.ok) return res;
  const tools = [...new Set(res.tasks.map((t) => t.tool).filter(Boolean))];
  const flags = {};
  await Promise.all(tools.map(async (t) => { flags[t] = await toolAvailable(t); }));
  res.tools = flags;
  res.tasks = res.tasks.map((t) => ({ ...t, available: t.tool ? Boolean(flags[t.tool]) : true }));
  return res;
}

/* ---------------------------------------------------------------- running -- */

let active = null;   // { runId, child, dir, taskId, label, started, done }
let seq = 0;

function start(req = {}, emit = () => {}) {
  const g = guardDir(req.dir);
  if (!g.ok) return g;
  const taskId = String(req.taskId || '');
  const found = discover(g.dir);
  const task = (found.tasks || []).find((t) => t.id === taskId);
  if (!task) return { ok: false, error: `Unknown task "${taskId}" for this project` };
  if (active && !active.done) return { ok: false, error: `"${active.label}" is already running - stop it first.` };
  seq += 1;
  const runId = `t${Date.now().toString(36)}-${seq}`;
  const started = Date.now();
  const entry = { runId, child: null, dir: g.dir, taskId: task.id, label: task.label, started, done: false, cmd: task.cmd };
  active = entry;
  emit({ type: 'task:start', runId, dir: g.dir, taskId: task.id, label: task.label, cmd: task.cmd, started });
  const done = (r) => {
    entry.done = true;
    emit({
      type: 'task:done', runId, dir: g.dir, taskId: task.id, label: task.label, started,
      ok: r.code === 0 && !r.timedOut, code: r.code, timedOut: Boolean(r.timedOut), ms: Date.now() - started,
    });
  };
  try {
    run(task.cmd, {
      cwd: g.dir,
      timeoutMs: 30 * 60 * 1000,
      onSpawn: (child) => { entry.child = child; },
      onLine: (text, stream) => {
        if (emit) emit({ type: 'task:log', runId, dir: g.dir, taskId: task.id, text, stream });
      },
    }).then(done).catch((err) => {
      emit({ type: 'task:log', runId, dir: g.dir, taskId: task.id, text: `task failed to start: ${err.message || err}`, stream: 'err' });
      done({ code: 1, timedOut: false });
    });
  } catch (err) {
    entry.done = true;
    return { ok: false, error: err.message };
  }
  return { ok: true, runId, task: { id: task.id, label: task.label, cmd: task.cmd } };
}

function stop(runId) {
  if (!active || active.done) return { ok: false, error: 'no task is running' };
  if (runId && runId !== active.runId) return { ok: false, error: 'that task is not the one running' };
  if (active.child && active.child.exitCode === null) killTree(active.child);
  return { ok: true, runId: active.runId };
}

function activeRun() {
  if (!active || active.done) return null;
  return { runId: active.runId, dir: active.dir, taskId: active.taskId, label: active.label, started: active.started, cmd: active.cmd };
}

module.exports = { configure, discover, discoverWithTools, start, stop, activeRun, guardDir, SAFE_SCRIPT, TASK_FILE };
