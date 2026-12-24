'use strict';
/**
 * ProGramerly - Git Workbench backend
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
 *
 * A real git client for the repositories under the developer root. Every
 * call runs `git` through execFile with an argument array - no shell is
 * involved, so a branch name, commit message or file path can never be read
 * as a command. Before any operation the repository is resolved and must sit
 * inside the configured root (the dev root) and be a genuine git worktree.
 * File arguments are repo-relative, normalised, and refused on traversal.
 *
 * Destructive actions are limited to `discard`, which the renderer confirms
 * file by file; nothing here ever forces a push.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const IS_WIN = process.platform === 'win32';
const MAX_BUFFER = 4 * 1024 * 1024;
const MAX_FILES = 500;

let ctx = { root: () => path.join(require('node:os').homedir(), 'Development') };
function configure(c) { ctx = { ...ctx, ...(c || {}) }; }

function real(p) {
  try { return fs.realpathSync.native(p); } catch { return path.resolve(p); }
}

function root() {
  const r = ctx.root();
  return real(typeof r === 'function' ? r() : r);
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function git(args, opts = {}) {
  const { cwd = root(), timeoutMs = 30000, maxBuffer = MAX_BUFFER } = opts;
  return new Promise((resolve) => {
    let child;
    try {
      child = execFile('git', args, {
        cwd,
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        maxBuffer,
        windowsHide: true,
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat', GIT_OPTIONAL_LOCKS: '0' },
      }, (err, stdout, stderr) => {
        if (!err) { resolve({ code: 0, stdout: String(stdout || ''), stderr: String(stderr || '') }); return; }
        if (err.code === 'ENOENT') { resolve({ code: 127, stdout: '', stderr: 'git is not installed or not on PATH' }); return; }
        const code = typeof err.code === 'number' ? err.code : (err.killed ? 124 : 1);
        resolve({
          code,
          stdout: String(stdout || ''),
          stderr: String(stderr || '') || (err.killed ? 'timed out' : (err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? 'output was too large' : err.message)),
        });
      });
    } catch (err) {
      resolve({ code: 127, stdout: '', stderr: err.message });
      return;
    }
    void child;
  });
}

const clean = (s) => String(s || '').trim().replace(/\r/g, '');
function failure(r, fallback = 'git failed') {
  const text = clean(r.stderr) || clean(r.stdout) || fallback;
  return { ok: false, error: text.split(/\r?\n/).slice(0, 8).join('\n'), code: r.code };
}

/** Validate a repository path: inside the dev root and a real git worktree. */
async function guardRepo(dir) {
  if (typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'no repository given' };
  const base = root();
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs)) return { ok: false, error: 'that folder does not exist' };
  let stat;
  try { stat = fs.statSync(abs); } catch { return { ok: false, error: 'that folder cannot be read' }; }
  if (!stat.isDirectory()) return { ok: false, error: 'that path is not a folder' };
  const baseReal = real(base);
  const dirReal = real(abs);
  if (!inside(baseReal, dirReal) || dirReal === baseReal) {
    return { ok: false, error: 'that folder is outside the development root ProGramerly manages' };
  }
  if (!fs.existsSync(path.join(dirReal, '.git'))) return { ok: false, error: 'that folder is not a git repository' };
  const top = await git(['-C', dirReal, 'rev-parse', '--show-toplevel']);
  if (top.code !== 0) return { ok: false, error: 'that folder is not a git repository' };
  const topReal = real(clean(top.stdout));
  if (topReal !== dirReal && topReal.toLowerCase() !== dirReal.toLowerCase()) {
    return { ok: false, error: 'that folder is inside another repository - open the repository root instead' };
  }
  return { ok: true, dir: dirReal };
}

/** Repo-relative file path, normalised; refuses absolute paths, drives and traversal. */
function safeRel(dir, file) {
  if (typeof file !== 'string' || !file.trim() || file.includes('\0')) return null;
  if (path.isAbsolute(file) || /^[A-Za-z]:/.test(file)) return null;
  const norm = file.replace(/\\/g, '/').replace(/^\.\//, '');
  const parts = norm.split('/');
  if (parts.some((p) => p === '..' || p === '')) return null;
  const abs = path.resolve(dir, norm);
  if (!inside(dir, abs) || abs === dir) return null;
  return { rel: norm, abs };
}

function safeFiles(dir, files) {
  if (!Array.isArray(files) || !files.length) return { ok: false, error: 'no files given' };
  if (files.length > MAX_FILES) return { ok: false, error: `too many files at once (max ${MAX_FILES})` };
  const out = [];
  for (const f of files) {
    const r = safeRel(dir, f);
    if (!r) return { ok: false, error: `refused path: ${String(f).slice(0, 120)}` };
    out.push(r);
  }
  return { ok: true, files: out };
}

function validBranch(name, { allowSlash = true } = {}) {
  if (typeof name !== 'string' || !name || name.length > 200) return false;
  if (name.startsWith('-') || name.includes('..') || name.includes('@{') || name.endsWith('.lock') || name.endsWith('/') || name.endsWith('.')) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) return false;
  if (!allowSlash && name.includes('/')) return false;
  return true;
}

async function branchNameOk(dir, name) {
  if (!validBranch(name)) return false;
  const r = await git(['-C', dir, 'check-ref-format', '--branch', name]);
  return r.code === 0;
}

function gitDir(dir) {
  const g = path.join(dir, '.git');
  try {
    if (fs.statSync(g).isFile()) {
      const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(g, 'utf8'));
      if (m) return path.resolve(dir, m[1].trim());
    }
  } catch { /* fall through */ }
  return g;
}

/* ---------------------------------------------------------------- status -- */

function parseStatus(out) {
  const tokens = String(out || '').split('\0');
  let branch = ''; let upstream = ''; let ahead = 0; let behind = 0; let detached = false; let unborn = false;
  const files = [];
  let i = 0;
  if (tokens[i] && tokens[i].startsWith('## ')) {
    const head = tokens[i].slice(3);
    i += 1;
    if (/^No commits yet on /.test(head)) { unborn = true; branch = head.replace(/^No commits yet on /, '').trim(); }
    else if (/^HEAD \(no branch\)/.test(head)) { detached = true; }
    else {
      const m = /^(.+?)(?:\.\.\.(\S+))?(?:\s+\[([^\]]+)\])?$/.exec(head);
      if (m) {
        branch = m[1];
        upstream = m[2] || '';
        const flags = m[3] || '';
        ahead = Number((flags.match(/ahead (\d+)/) || [])[1] || 0);
        behind = Number((flags.match(/behind (\d+)/) || [])[1] || 0);
      } else branch = head;
    }
  }
  const LABEL = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', U: 'conflict', T: 'typechange', '?': 'untracked' };
  for (; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!t || t.length < 4) continue;
    const x = t[0]; const y = t[1];
    if (x === '!' && y === '!') continue;
    const filePath = t.slice(3);
    let origPath = '';
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') { origPath = tokens[i + 1] || ''; i += 1; }
    const untracked = x === '?' && y === '?';
    const conflicted = x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D');
    files.push({
      path: filePath,
      origPath,
      x, y,
      untracked,
      conflicted,
      staged: !untracked && x !== ' ' && x !== '?',
      unstaged: !untracked && y !== ' ' && y !== '?',
      code: `${x}${y}`,
      label: conflicted ? 'conflict' : untracked ? 'untracked' : LABEL[x !== ' ' ? x : y] || 'changed',
    });
  }
  return { branch, upstream, ahead, behind, detached, unborn, files };
}

function operation(dir, gd) {
  for (const [name, label] of [['MERGE_HEAD', 'merge'], ['rebase-merge', 'rebase'], ['rebase-apply', 'rebase'], ['CHERRY_PICK_HEAD', 'cherry-pick'], ['REVERT_HEAD', 'revert'], ['BISECT_LOG', 'bisect']]) {
    if (fs.existsSync(path.join(gd, name))) return label;
  }
  void dir;
  return '';
}

async function status(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const r = await git(['-C', g.dir, 'status', '--porcelain=v1', '-z', '--branch', '--untracked-files=all']);
  if (r.code !== 0) return failure(r);
  const parsed = parseStatus(r.stdout);
  const staged = parsed.files.filter((f) => f.staged).length;
  const unstaged = parsed.files.filter((f) => f.unstaged).length;
  const untracked = parsed.files.filter((f) => f.untracked).length;
  return {
    ok: true, dir: g.dir, name: path.basename(g.dir), ...parsed, staged, unstaged, untracked,
    clean: parsed.files.length === 0,
    inProgress: operation(g.dir, gitDir(g.dir)),
  };
}

/* ------------------------------------------------------------------ read -- */

async function diff(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const file = req.file ? safeRel(g.dir, req.file) : null;
  if (req.file && !file) return { ok: false, error: 'refused path' };
  const context = Math.max(0, Math.min(20, Math.trunc(Number(req.context)) || 3));
  const args = ['-C', g.dir, 'diff', '--no-color', '--no-ext-diff', `--unified=${context}`, ...(req.staged ? ['--cached'] : [])];
  if (file) args.push('--', file.rel);
  const r = await git(args, { maxBuffer: 8 * 1024 * 1024 });
  if (r.code !== 0) return failure(r);
  return { ok: true, diff: r.stdout, staged: Boolean(req.staged), file: file ? file.rel : null, empty: !r.stdout.trim(), dir: g.dir };
}

async function fileContent(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const file = safeRel(g.dir, req.file);
  if (!file) return { ok: false, error: 'refused path' };
  const source = ['worktree', 'staged', 'head'].includes(req.source) ? req.source : 'worktree';
  const cap = 512 * 1024;
  try {
    let buf;
    if (source === 'worktree') {
      const st = fs.lstatSync(file.abs);
      if (st.isSymbolicLink()) return { ok: true, file: file.rel, source, content: fs.readlinkSync(file.abs), size: st.size, note: 'symbolic link' };
      if (!st.isFile()) return { ok: false, error: 'not a regular file' };
      if (st.size > cap) return { ok: false, error: 'file is larger than 512 KB - open it in the editor' };
      buf = fs.readFileSync(file.abs);
    } else {
      const spec = source === 'staged' ? `:${file.rel}` : `HEAD:${file.rel}`;
      const r = await git(['-C', g.dir, 'show', spec], { maxBuffer: cap * 2 });
      if (r.code !== 0) return failure(r, source === 'staged' ? 'file is not in the index' : 'file is not in HEAD');
      buf = Buffer.from(r.stdout, 'utf8');
    }
    const binary = buf.includes(0);
    return { ok: true, file: file.rel, source, size: buf.length, binary, content: binary ? '' : buf.toString('utf8'), note: binary ? 'binary file' : undefined };
  } catch (err) {
    return { ok: false, error: err.code === 'ENOENT' ? 'file does not exist in the working tree' : err.message };
  }
}

/* ---------------------------------------------------------------- write -- */

async function stage(dir, files) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const f = safeFiles(g.dir, files);
  if (!f.ok) return f;
  const r = await git(['-C', g.dir, 'add', '--', ...f.files.map((x) => x.rel)]);
  return r.code === 0 ? { ok: true, staged: f.files.map((x) => x.rel), status: await status(g.dir) } : failure(r);
}

async function stageAll(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const r = await git(['-C', g.dir, 'add', '-A', '--', '.']);
  return r.code === 0 ? { ok: true, status: await status(g.dir) } : failure(r);
}

async function unstage(dir, files) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const f = safeFiles(g.dir, files);
  if (!f.ok) return f;
  const paths = f.files.map((x) => x.rel);
  const head = await git(['-C', g.dir, 'rev-parse', '--verify', '--quiet', 'HEAD']);
  const r = head.code === 0
    ? await git(['-C', g.dir, 'restore', '--staged', '--', ...paths])
    : await git(['-C', g.dir, 'rm', '--cached', '-r', '-q', '--ignore-unmatch', '--', ...paths]);
  return r.code === 0 ? { ok: true, unstaged: paths, status: await status(g.dir) } : failure(r);
}

async function discard(dir, files) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const f = safeFiles(g.dir, files);
  if (!f.ok) return f;
  const st = await status(g.dir);
  if (!st.ok) return st;
  const byPath = new Map(st.files.map((x) => [x.path, x]));
  const head = await git(['-C', g.dir, 'rev-parse', '--verify', '--quiet', 'HEAD']);
  const hasHead = head.code === 0;
  const done = [];
  const errors = [];
  for (const item of f.files) {
    const entry = byPath.get(item.rel);
    // eslint-disable-next-line no-await-in-loop
    try {
      if (entry && entry.untracked) {
        fs.rmSync(item.abs, { force: true });
        done.push(item.rel);
      } else if (hasHead) {
        // eslint-disable-next-line no-await-in-loop
        const r = await git(['-C', g.dir, 'restore', '--source=HEAD', '--staged', '--worktree', '--', item.rel]);
        if (r.code === 0) done.push(item.rel); else errors.push(`${item.rel}: ${clean(r.stderr) || 'git restore failed'}`);
      } else if (entry && entry.staged) {
        // Unborn branch: the file is only in the index. Unstage and remove it from the tree.
        // eslint-disable-next-line no-await-in-loop
        const r = await git(['-C', g.dir, 'rm', '--cached', '-q', '--', item.rel]);
        if (r.code === 0) { fs.rmSync(item.abs, { force: true }); done.push(item.rel); }
        else errors.push(`${item.rel}: ${clean(r.stderr) || 'git rm --cached failed'}`);
      } else {
        errors.push(`${item.rel}: no committed version to restore to`);
      }
    } catch (err) {
      errors.push(`${item.rel}: ${err.message}`);
    }
  }
  return { ok: errors.length === 0, discarded: done, errors, error: errors.length ? errors.join('\n') : undefined, status: await status(g.dir) };
}

async function commit(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const message = String(req.message == null ? '' : req.message).replace(/\r\n/g, '\n').trim();
  if (!message) return { ok: false, error: 'Write a commit message first.' };
  if (message.length > 20000) return { ok: false, error: 'Commit message is too long (max 20,000 characters).' };
  // A fresh machine (or CI runner) often has no git user.name / user.email.
  // Like Forge, fall back to the operator profile configured in ProGramerly
  // for whichever of the two git itself cannot find.
  const identityArgs = [];
  try {
    const [who, mail] = await Promise.all([
      git(['-C', g.dir, 'config', 'user.name']),
      git(['-C', g.dir, 'config', 'user.email']),
    ]);
    const hasName = who.code === 0 && clean(who.stdout);
    const hasMail = mail.code === 0 && clean(mail.stdout);
    if (!hasName || !hasMail) {
      const fallback = typeof ctx.identity === 'function' ? ctx.identity() : null;
      if (fallback && fallback.name && fallback.email) {
        if (!hasName) identityArgs.push('-c', `user.name=${String(fallback.name).replace(/[\r\n]/g, ' ').slice(0, 120)}`);
        if (!hasMail) identityArgs.push('-c', `user.email=${String(fallback.email).replace(/[\r\n<>]/g, '').slice(0, 160)}`);
      }
    }
  } catch { /* fall through to git's own error message */ }
  const args = ['-C', g.dir, ...identityArgs, 'commit', '-m', message];
  if (req.amend) args.push('--amend');
  if (req.signoff) args.push('--signoff');
  const r = await git(args, { timeoutMs: 120000, maxBuffer: 2 * 1024 * 1024 });
  if (r.code !== 0) {
    const text = `${clean(r.stderr)}\n${clean(r.stdout)}`.trim();
    return { ok: false, error: text || 'git commit failed', code: r.code };
  }
  const last = await git(['-C', g.dir, 'log', '-1', '--format=%H%x1f%h%x1f%an%x1f%at%x1f%s']);
  let info = null;
  if (last.code === 0) {
    const [hash, short, author, at, subject] = clean(last.stdout).split('\x1f');
    info = { hash, short, author, at: Number(at) * 1000, subject };
  }
  return { ok: true, commit: info, summary: clean(r.stdout).split(/\r?\n/)[0], status: await status(g.dir) };
}

/* ------------------------------------------------------------- branches -- */

async function branches(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const fmt = '%(refname:short)%00%(HEAD)%00%(objectname:short)%00%(upstream:short)%00%(upstream:track)%00%(subject)%00%(committerdate:unix)';
  const [heads, remotes] = await Promise.all([
    git(['-C', g.dir, 'for-each-ref', `--format=${fmt}`, 'refs/heads']),
    git(['-C', g.dir, 'for-each-ref', `--format=${fmt}`, 'refs/remotes']),
  ]);
  if (heads.code !== 0) return failure(heads);
  const parse = (out) => {
    const rows = [];
    for (const line of out.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [name, head, hash, upstream, track, subject, at] = line.split('\0');
      rows.push({
        name, hash: hash || '', upstream: upstream || '', subject: subject || '', at: (Number(at) || 0) * 1000,
        current: head === '*', gone: /gone/i.test(track || ''),
        ahead: Number((/ahead (\d+)/.exec(track || '') || [])[1] || 0),
        behind: Number((/behind (\d+)/.exec(track || '') || [])[1] || 0),
      });
    }
    return rows;
  };
  const local = parse(heads.stdout);
  const remote = remotes.code === 0 ? parse(remotes.stdout).filter((b) => !b.name.endsWith('/HEAD')) : [];
  const current = (local.find((b) => b.current) || {}).name || '';
  return { ok: true, current, local, remote, detached: !current };
}

async function checkout(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const name = String(req.name || '').trim();
  if (!(await branchNameOk(g.dir, name))) return { ok: false, error: `"${name}" is not a valid branch name` };
  let args;
  if (req.create) {
    let from = '';
    if (req.from) {
      from = String(req.from).trim();
      const isHash = /^[0-9a-fA-F]{4,40}$/.test(from);
      if (!isHash && !validBranch(from)) return { ok: false, error: 'invalid starting point' };
      if (from.startsWith('-')) return { ok: false, error: 'invalid starting point' };
    }
    args = ['-C', g.dir, 'switch'];
    if (req.track) args.push('--track');
    args.push('-c', name);
    if (from) args.push(from);
  } else {
    args = ['-C', g.dir, 'switch', name];
  }
  const r = await git(args, { timeoutMs: 60000 });
  if (r.code !== 0) return failure(r);
  return { ok: true, branch: name, output: clean(r.stdout + '\n' + r.stderr), status: await status(g.dir) };
}

/* --------------------------------------------------------------- remote -- */

async function fetch(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const r = await git(['-C', g.dir, 'fetch', '--all', '--prune'], { timeoutMs: 180000, maxBuffer: 2 * 1024 * 1024 });
  if (r.code !== 0) return failure(r, 'fetch failed - no remote, or no credentials for it');
  return { ok: true, output: clean(r.stderr) || clean(r.stdout) || 'up to date', status: await status(g.dir) };
}

async function pull(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const r = await git(['-C', g.dir, 'pull', '--ff-only'], { timeoutMs: 180000, maxBuffer: 2 * 1024 * 1024 });
  if (r.code !== 0) {
    const text = `${clean(r.stderr)}\n${clean(r.stdout)}`.trim();
    const hint = /not possible to fast-forward|diverg|Not possible/i.test(text)
      ? '\nThe branch has diverged from its upstream. Pull with rebase or merge in a terminal, then try again - ProGramerly only fast-forwards.' : '';
    return { ok: false, error: `${text || 'git pull failed'}${hint}`, code: r.code };
  }
  return { ok: true, output: clean(r.stdout) || clean(r.stderr) || 'already up to date', status: await status(g.dir) };
}

async function push(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const br = await git(['-C', g.dir, 'symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (br.code !== 0) return { ok: false, error: 'HEAD is detached - switch to a branch before pushing.' };
  const branch = clean(br.stdout);
  if (!(await branchNameOk(g.dir, branch))) return { ok: false, error: 'the current branch name cannot be pushed safely' };
  const up = await git(['-C', g.dir, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
  let args;
  if (up.code === 0 && clean(up.stdout)) {
    args = ['-C', g.dir, 'push'];
  } else {
    const remotes = await git(['-C', g.dir, 'remote']);
    const list = clean(remotes.stdout).split(/\r?\n/).filter(Boolean);
    if (!list.length) return { ok: false, error: 'This repository has no remote yet. Add one with `git remote add origin <url>`.' };
    const remote = list.includes('origin') ? 'origin' : list[0];
    args = ['-C', g.dir, 'push', '-u', remote, branch];
  }
  const r = await git(args, { timeoutMs: 180000, maxBuffer: 2 * 1024 * 1024 });
  if (r.code !== 0) return failure(r);
  return { ok: true, output: clean(r.stderr) || clean(r.stdout) || 'pushed', status: await status(g.dir) };
}

/* -------------------------------------------------------------- history -- */

async function log(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const limit = Math.max(1, Math.min(200, Math.trunc(Number(req.limit)) || 30));
  const r = await git(['-C', g.dir, 'log', `-n`, String(limit), '--format=%H%x1f%h%x1f%an%x1f%ae%x1f%at%x1f%s%x1f%D']);
  if (r.code !== 0) {
    if (/does not have any commits yet|unknown revision|bad default revision/i.test(r.stderr)) return { ok: true, commits: [], empty: true, dir: g.dir };
    return failure(r);
  }
  const commits = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [hash, short, author, email, at, subject, refs] = line.split('\x1f');
    if (!hash) continue;
    commits.push({
      hash, short, author, email, at: Number(at) * 1000, subject: subject || '',
      refs: (refs || '').split(',').map((s) => s.trim()).filter(Boolean),
    });
  }
  return { ok: true, commits, dir: g.dir };
}

async function show(dir, hash) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const h = String(hash || '').trim();
  if (!/^[0-9a-fA-F]{4,40}$/.test(h)) return { ok: false, error: 'invalid commit hash' };
  const r = await git(['-C', g.dir, 'show', '--no-color', '--stat', '--patch', '--format=fuller', h], { maxBuffer: 2 * 1024 * 1024 });
  if (r.code !== 0) return failure(r);
  return { ok: true, hash: h, patch: r.stdout, truncated: r.stdout.length >= 2 * 1024 * 1024 - 1024 };
}

/* ----------------------------------------------------------------- stash -- */

async function stash(dir, req = {}) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const action = String(req.action || 'list');
  if (action === 'list') {
    const r = await git(['-C', g.dir, 'stash', 'list', '--format=%gd%x1f%ct%x1f%gs']);
    if (r.code !== 0) return failure(r);
    const entries = [];
    for (const line of r.stdout.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [ref, at, msg] = line.split('\x1f');
      entries.push({ ref, at: Number(at) * 1000, message: msg || '' });
    }
    return { ok: true, entries };
  }
  if (action === 'push') {
    const msg = String(req.message || '').trim().slice(0, 200) || 'WIP';
    const r = await git(['-C', g.dir, 'stash', 'push', '--include-untracked', '-m', msg], { timeoutMs: 60000 });
    if (r.code !== 0) return failure(r);
    const text = `${r.stdout}\n${r.stderr}`;
    if (/No local changes to save/i.test(text)) return { ok: true, stashed: false, output: 'Nothing to stash - the working tree is clean.' };
    return { ok: true, stashed: true, output: clean(r.stdout), status: await status(g.dir) };
  }
  if (['pop', 'apply', 'drop'].includes(action)) {
    const ref = String(req.ref || 'stash@{0}');
    if (!/^stash@\{\d+\}$/.test(ref)) return { ok: false, error: 'invalid stash reference' };
    const r = await git(['-C', g.dir, 'stash', action, ref], { timeoutMs: 60000 });
    if (r.code !== 0) return failure(r);
    return { ok: true, output: clean(r.stdout + '\n' + r.stderr), status: await status(g.dir) };
  }
  return { ok: false, error: `unknown stash action "${action}"` };
}

/* --------------------------------------------------------------- remotes -- */

async function remotes(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const r = await git(['-C', g.dir, 'remote', '-v']);
  if (r.code !== 0) return failure(r);
  const map = new Map();
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^(\S+)\s+(.+?)\s+\((fetch|push)\)$/.exec(line.trim());
    if (!m) continue;
    const row = map.get(m[1]) || { name: m[1], fetch: '', push: '' };
    row[m[3]] = m[2];
    map.set(m[1], row);
  }
  return { ok: true, remotes: [...map.values()] };
}

async function identity(dir) {
  const g = await guardRepo(dir);
  if (!g.ok) return g;
  const [n, e] = await Promise.all([
    git(['-C', g.dir, 'config', 'user.name']),
    git(['-C', g.dir, 'config', 'user.email']),
  ]);
  return { ok: true, name: clean(n.stdout), email: clean(e.stdout) };
}

/* ------------------------------------------------------------- repo maker -- */

function safeFolderName(name) {
  const n = String(name || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(n)) return null;
  if (n === '.' || n === '..' || n.endsWith('.')) return null;
  return n;
}

async function initRepo(dir) {
  if (typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'no folder given' };
  const base = root();
  let abs = path.resolve(dir);
  // Resolve the deepest existing ancestor so a short (8.3) path and its long
  // form compare as the same folder on Windows.
  const insideReal = (() => {
    const tail = [];
    let probe = abs;
    while (!fs.existsSync(probe) && path.dirname(probe) !== probe) { tail.unshift(path.basename(probe)); probe = path.dirname(probe); }
    return path.join(real(probe), ...tail);
  })();
  abs = insideReal;
  if (!inside(base, abs) || abs === base) return { ok: false, error: 'the folder must be inside the development root' };
  // Never nest a repository inside another one by accident.
  for (let p = path.dirname(abs); inside(base, p) && p !== base; p = path.dirname(p)) {
    if (fs.existsSync(path.join(p, '.git'))) return { ok: false, error: 'that folder is inside another repository - pick a folder outside it' };
  }
  if (fs.existsSync(abs)) {
    try {
      if (!fs.statSync(abs).isDirectory()) return { ok: false, error: 'a file with that name already exists' };
      if (fs.readdirSync(abs).length && !fs.existsSync(path.join(abs, '.git'))) return { ok: false, error: 'that folder already exists and is not empty' };
    } catch (err) { return { ok: false, error: err.message }; }
    if (fs.existsSync(path.join(abs, '.git'))) return { ok: true, dir: abs, already: true };
  }
  fs.mkdirSync(abs, { recursive: true });
  let r = await git(['-C', abs, 'init', '-b', 'main']);
  if (r.code !== 0 && !fs.existsSync(path.join(abs, '.git'))) r = await git(['-C', abs, 'init']);
  if (r.code !== 0) return failure(r);
  return { ok: true, dir: abs, created: true };
}

async function cloneRepo(url, name) {
  const u = String(url || '').trim();
  if (!u || u.length > 500 || /\s/.test(u) || u.startsWith('-')) return { ok: false, error: 'Enter a repository URL (https://... or git@host:owner/repo.git).' };
  if (!/^(https?:\/\/[^\s]+|ssh:\/\/[^\s]+|git@[A-Za-z0-9._-]+:[^\s]+)$/.test(u)) {
    return { ok: false, error: 'Only https://, ssh:// and git@host:owner/repo URLs can be cloned from here.' };
  }
  const folder = safeFolderName(name || (u.replace(/\.git$/i, '').split(/[/:]/).pop() || ''));
  if (!folder) return { ok: false, error: 'Give the destination folder a simple name (letters, digits, . _ -).' };
  const base = root();
  fs.mkdirSync(base, { recursive: true });
  const dest = path.join(base, folder);
  if (fs.existsSync(dest)) return { ok: false, error: `${folder} already exists under the development root` };
  if (!inside(real(base), path.resolve(dest))) return { ok: false, error: 'destination is outside the development root' };
  const r = await git(['clone', '--', u, dest], { timeoutMs: 300000, maxBuffer: 2 * 1024 * 1024, cwd: base });
  if (r.code !== 0) {
    try { if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true }); } catch { /* best effort */ }
    return failure(r, 'git clone failed');
  }
  return { ok: true, dir: dest, name: folder, status: await status(dest) };
}

module.exports = {
  configure, root, inside, safeRel, validBranch, parseStatus, safeFolderName,
  status, diff, fileContent, stage, stageAll, unstage, discard, commit,
  branches, checkout, fetch, pull, push, log, show, stash, remotes, identity,
  initRepo, cloneRepo, _git: git,
};
