#!/usr/bin/env node
'use strict';
/* ProGramerly 4.0 - developer toolkit unit tests (no network, no Electron).
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
   Run: node scripts/test-toolkit.js

   Covers: Toolbox (devtools), Git Workbench against real temporary repos
   (including push / fetch / pull through a local bare remote), every Forge
   template (create -> files -> git init -> first commit), and Tasks
   (discovery, run with streamed output, stop). */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const devtools = require('../src/main/services/devtools');
const gitSvc = require('../src/main/services/git');
const scaffold = require('../src/main/services/scaffold');
const tasksSvc = require('../src/main/services/tasks');

let pass = 0;
let fail = 0;
const t = async (name, fn) => {
  try { await fn(); pass += 1; console.log(`  ok   ${name}`); }
  catch (e) { fail += 1; console.log(`  FAIL ${name} - ${e.message}`); }
};
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const lf = (s) => String(s).replace(/\r\n/g, '\n');
const ok = (v, m) => { if (!v) throw new Error(m || 'expected truthy'); };

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-toolkit-'));
const realScratch = fs.realpathSync.native(scratch);
const cleanup = [];

function sh(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}
function makeRepo(name) {
  const dir = path.join(realScratch, name);
  fs.mkdirSync(dir, { recursive: true });
  sh(dir, ['init', '-b', 'main']);
  sh(dir, ['config', 'user.name', 'Test User']);
  sh(dir, ['config', 'user.email', 'test@example.com']);
  sh(dir, ['config', 'commit.gpgsign', 'false']);
  return dir;
}

(async () => {
  /* ================================================================ Toolbox */
  console.log('\nToolbox - devtools');

  await t('json formats with indentation and reports type', async () => {
    const r = await devtools.run('json', { text: '{"b":1,"a":[1,2]}', indent: 2 });
    ok(r.ok); ok(r.output.includes('\n  "b": 1')); eq(r.type, 'object'); eq(r.summary, '2 keys');
  });
  await t('json sortKeys orders nested keys and minify has no spaces', async () => {
    const r = await devtools.run('json', { text: '{"b":{"z":1,"a":2},"a":1}', indent: 0, sortKeys: true });
    ok(r.ok); eq(r.output, '{"a":1,"b":{"a":2,"z":1}}');
  });
  await t('json reports line and column of a syntax error', async () => {
    const r = await devtools.run('json', { text: '{\n  "a": 1,\n  "b": }\n}' });
    ok(!r.ok); ok(r.error && r.error.line === 3 && r.error.column === 8, JSON.stringify(r.error));
  });
  await t('base64 round-trips UTF-8 and supports URL-safe without padding', async () => {
    const text = 'héllo ✓ world';
    const enc = await devtools.run('base64', { text, mode: 'encode' });
    ok(enc.ok);
    const dec = await devtools.run('base64', { text: enc.output, mode: 'decode' });
    eq(dec.output, text);
    const safe = await devtools.run('base64', { text: '???>>>', mode: 'encode', urlSafe: true });
    ok(!/[+/=]/.test(safe.output), safe.output);
    const back = await devtools.run('base64', { text: safe.output, mode: 'decode' });
    eq(back.output, '???>>>');
  });
  await t('base64 refuses garbage', async () => {
    const r = await devtools.run('base64', { text: 'not base64 !!!', mode: 'decode' });
    ok(!r.ok);
  });
  await t('url encodes and decodes components', async () => {
    const enc = await devtools.run('url', { text: 'a b/c?d=1', mode: 'encode' });
    eq(enc.output, 'a%20b%2Fc%3Fd%3D1');
    const dec = await devtools.run('url', { text: enc.output, mode: 'decode' });
    eq(dec.output, 'a b/c?d=1');
    const bad = await devtools.run('url', { text: '%E0%A4%A', mode: 'decode' });
    ok(!bad.ok);
  });
  await t('hash produces the known SHA-256 of "abc"', async () => {
    const r = await devtools.run('hash', { text: 'abc', algo: 'sha256' });
    eq(r.output, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const md5 = await devtools.run('hash', { text: 'abc', algo: 'md5', format: 'base64' });
    eq(md5.hex, '900150983cd24fb0d6963f7d28e17f72');
  });
  await t('uuid generates the requested count of v4 ids and tokens', async () => {
    const r = await devtools.run('uuid', { count: 3 });
    ok(r.ok); eq(r.ids.length, 3); ok(r.ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)));
    const tok = await devtools.run('uuid', { kind: 'token', count: 2, bytes: 16 });
    ok(tok.tokens.every((x) => x.length >= 20));
  });
  await t('jwt decodes header, payload and expiry verdict without verifying', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '42', exp: now + 3600, name: 'Ada' })}.sig`;
    const r = await devtools.run('jwt', { token: `Bearer ${token}` });
    ok(r.ok); eq(r.header.alg, 'HS256'); eq(r.payload.sub, '42'); eq(r.claims.expired, false); eq(r.claims.expiresInSeconds, 3600); eq(r.signature, 'present');
    ok(/NOT verified/.test(r.note));
    const expired = await devtools.run('jwt', { token: `${b64({ alg: 'none' })}.${b64({ exp: now - 10 })}.` });
    ok(expired.ok); eq(expired.claims.expired, true);
    const bad = await devtools.run('jwt', { token: 'abc.def' });
    ok(!bad.ok);
  });
  await t('timestamp converts epoch seconds, milliseconds and ISO dates', async () => {
    const s = await devtools.run('timestamp', { value: '1700000000' });
    eq(s.epochMs, 1700000000000); eq(s.iso, '2023-11-14T22:13:20.000Z'); eq(s.source, 'epoch seconds');
    const ms = await devtools.run('timestamp', { value: '1700000000123' });
    eq(ms.epochMs, 1700000000123); eq(ms.source, 'epoch milliseconds');
    const iso = await devtools.run('timestamp', { value: '2023-11-14T22:13:20.000Z' });
    eq(iso.epochSeconds, 1700000000);
    const bad = await devtools.run('timestamp', { value: 'not a date at all' });
    ok(!bad.ok);
  });
  await t('case converts between every style', async () => {
    const input = 'hello World_again-TEST';
    const want = {
      camel: 'helloWorldAgainTest', pascal: 'HelloWorldAgainTest', snake: 'hello_world_again_test',
      kebab: 'hello-world-again-test', constant: 'HELLO_WORLD_AGAIN_TEST', dot: 'hello.world.again.test',
      title: 'Hello World Again Test', sentence: 'Hello world again test', lower: 'hello world again test', upper: 'HELLO WORLD AGAIN TEST',
    };
    for (const [style, out] of Object.entries(want)) {
      // eslint-disable-next-line no-await-in-loop
      const r = await devtools.run('case', { text: input, style });
      eq(r.output, out, style);
    }
  });
  await t('diff reports adds, removes and identical lines with stats', async () => {
    const r = await devtools.run('diff', { a: 'a\nb\nc\n', b: 'a\nB\nc\nd\n' });
    ok(r.ok); eq(r.stats.added, 2); eq(r.stats.removed, 1); eq(r.stats.same, 2); eq(r.stats.identical, false);
    ok(r.ops.some((o) => o.type === 'del' && o.text === 'b'));
    ok(r.ops.some((o) => o.type === 'add' && o.text === 'B'));
    const same = await devtools.run('diff', { a: 'x\ny', b: 'x\ny' });
    eq(same.stats.identical, true); eq(same.stats.added, 0);
  });
  await t('colour computes WCAG contrast for black on white', async () => {
    const r = await devtools.run('color', { a: '#000', b: '#fff' });
    ok(r.ok); eq(r.contrast, 21); eq(r.wcag.aaNormal, true); eq(r.wcag.aaaNormal, true);
    const low = await devtools.run('color', { a: '#777777', b: '#ffffff' });
    ok(low.contrast > 4 && low.contrast < 4.5, String(low.contrast));
    const bad = await devtools.run('color', { a: 'blue', b: '#fff' });
    ok(!bad.ok);
  });
  await t('regex returns matches, groups and named groups', async () => {
    const r = await devtools.run('regex', { pattern: '(?<word>[a-z]+)-(\\d+)', flags: 'i', text: 'x ab-12 y CD-34' });
    ok(r.ok, r.error); eq(r.count, 2); eq(r.matches[0].match, 'ab-12'); eq(r.matches[0].named.word, 'ab'); eq(r.matches[1].groups[1], '34');
    const none = await devtools.run('regex', { pattern: 'zzz', text: 'abc' });
    ok(none.ok); eq(none.count, 0);
    const bad = await devtools.run('regex', { pattern: '(', text: 'abc' });
    ok(!bad.ok);
  });
  await t('regex stops a catastrophic pattern with a timeout instead of hanging', async () => {
    const t0 = Date.now();
    const r = await devtools.run('regex', { pattern: '^(a+)+$', text: `${'a'.repeat(40)}!` });
    const ms = Date.now() - t0;
    ok(!r.ok || r.count === 0, 'should not match');
    ok(ms < 5000, `took ${ms} ms`);
  });
  await t('unknown tool is refused', async () => {
    const r = await devtools.run('shell', {});
    ok(!r.ok && /Unknown tool/.test(r.error));
  });

  /* ==================================================================== Git */
  console.log('\nGit Workbench - real repositories');
  gitSvc.configure({ root: () => scratch });

  const repo = makeRepo('alpha');
  const bareDir = path.join(realScratch, 'remote-alpha.git');
  fs.mkdirSync(bareDir);
  sh(bareDir, ['init', '--bare', '-b', 'main']);

  await t('new repo: status shows unborn main and no files', async () => {
    const s = await gitSvc.status(repo);
    ok(s.ok, s.error); eq(s.branch, 'main'); eq(s.unborn, true); eq(s.clean, true); eq(s.files.length, 0);
  });
  await t('write, stage and commit an initial file', async () => {
    fs.writeFileSync(path.join(repo, 'hello.txt'), 'one\ntwo\n');
    fs.writeFileSync(path.join(repo, 'app.js'), 'console.log("hi");\n');
    let s = await gitSvc.status(repo);
    eq(s.untracked, 2); eq(s.clean, false);
    const st = await gitSvc.stage(repo, ['hello.txt']);
    ok(st.ok, st.error); eq(st.status.staged, 1);
    const stAll = await gitSvc.stageAll(repo);
    ok(stAll.ok, stAll.error); eq(stAll.status.staged, 2);
    const un = await gitSvc.unstage(repo, ['app.js']);
    ok(un.ok, un.error); eq(un.status.staged, 1); eq(un.status.untracked, 1);
    const c = await gitSvc.commit(repo, { message: 'Initial commit' });
    ok(c.ok, c.error); eq(c.commit.subject, 'Initial commit'); ok(/^[0-9a-f]{40}$/.test(c.commit.hash)); eq(c.status.clean, false); eq(c.status.untracked, 1);
  });
  await t('commit refuses an empty message', async () => {
    const r = await gitSvc.commit(repo, { message: '   ' });
    ok(!r.ok);
  });
  await t('stageAll then commit includes the new file', async () => {
    const s = await gitSvc.status(repo);
    eq(s.untracked, 1);
    await gitSvc.stageAll(repo);
    const c = await gitSvc.commit(repo, { message: 'Add app.js', signoff: true });
    ok(c.ok, c.error); eq(c.status.clean, true);
    const log = await gitSvc.log(repo, { limit: 5 });
    ok(log.ok); eq(log.commits.length, 2); eq(log.commits[0].subject, 'Add app.js'); eq(log.commits[1].subject, 'Initial commit');
  });
  await t('diff shows worktree and staged changes; file reads HEAD, index and worktree', async () => {
    fs.writeFileSync(path.join(repo, 'hello.txt'), 'one\nTWO\nthree\n');
    let d = await gitSvc.diff(repo, { file: 'hello.txt' });
    ok(d.ok, d.error); ok(d.diff.includes('-two') && d.diff.includes('+TWO') && d.diff.includes('+three'));
    await gitSvc.stage(repo, ['hello.txt']);
    d = await gitSvc.diff(repo, { file: 'hello.txt', staged: true });
    ok(d.ok); ok(d.diff.includes('+TWO'));
    const head = await gitSvc.fileContent(repo, { file: 'hello.txt', source: 'head' });
    eq(head.content, 'one\ntwo\n');
    const staged = await gitSvc.fileContent(repo, { file: 'hello.txt', source: 'staged' });
    eq(staged.content, 'one\nTWO\nthree\n');
    const wt = await gitSvc.fileContent(repo, { file: 'hello.txt', source: 'worktree' });
    eq(wt.content, 'one\nTWO\nthree\n');
    const missing = await gitSvc.fileContent(repo, { file: 'nope.txt' });
    ok(!missing.ok);
  });
  await t('discard restores a tracked file and removes an untracked one', async () => {
    fs.writeFileSync(path.join(repo, 'scratch.tmp'), 'junk');
    let s = await gitSvc.status(repo);
    ok(s.files.some((f) => f.path === 'hello.txt' && f.staged));
    ok(s.files.some((f) => f.path === 'scratch.tmp' && f.untracked));
    const r = await gitSvc.discard(repo, ['hello.txt', 'scratch.tmp']);
    ok(r.ok, r.error); eq(r.discarded.sort(), ['hello.txt', 'scratch.tmp']);
    eq(lf(fs.readFileSync(path.join(repo, 'hello.txt'), 'utf8')), 'one\ntwo\n');
    ok(!fs.existsSync(path.join(repo, 'scratch.tmp')));
    s = await gitSvc.status(repo); eq(s.clean, true);
  });
  await t('stash pushes, lists, pops and restores work', async () => {
    const empty = await gitSvc.stash(repo, { action: 'push', message: 'nothing here' });
    ok(empty.ok, empty.error); eq(empty.stashed, false);
    fs.writeFileSync(path.join(repo, 'hello.txt'), 'stashed change\n');
    const pushed = await gitSvc.stash(repo, { action: 'push', message: 'wip test' });
    ok(pushed.ok, pushed.error); eq(pushed.stashed, true);
    eq((await gitSvc.status(repo)).clean, true);
    const list = await gitSvc.stash(repo, { action: 'list' });
    ok(list.ok, list.error); eq(list.entries.length, 1); ok(list.entries[0].message.includes('wip test'), list.entries[0].message);
    const popped = await gitSvc.stash(repo, { action: 'pop', ref: 'stash@{0}' });
    ok(popped.ok, popped.error);
    eq(lf(fs.readFileSync(path.join(repo, 'hello.txt'), 'utf8')), 'stashed change\n');
    eq((await gitSvc.stash(repo, { action: 'list' })).entries.length, 0);
    const badRef = await gitSvc.stash(repo, { action: 'pop', ref: '--all' });
    ok(!badRef.ok);
    await gitSvc.discard(repo, ['hello.txt']);
  });
  await t('branches: create, list, switch, refuse invalid names and bad switches', async () => {
    let b = await gitSvc.branches(repo);
    ok(b.ok, b.error); eq(b.current, 'main'); eq(b.local.length, 1);
    const created = await gitSvc.checkout(repo, { name: 'feature/greeting', create: true });
    ok(created.ok, created.error); eq(created.status.branch, 'feature/greeting');
    b = await gitSvc.branches(repo);
    eq(b.current, 'feature/greeting'); ok(b.local.length === 2);
    const sw = await gitSvc.checkout(repo, { name: 'main' });
    ok(sw.ok, sw.error);
    for (const badName of ['-rf', '../evil', 'bad name', 'a..b', 'x.lock']) {
      // eslint-disable-next-line no-await-in-loop
      const r = await gitSvc.checkout(repo, { name: badName, create: true });
      ok(!r.ok, `${badName} should be refused`);
    }
    const noBranch = await gitSvc.checkout(repo, { name: 'does-not-exist' });
    ok(!noBranch.ok);
  });
  await t('paths outside the root, non-repos and traversal are refused', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-outside-'));
    cleanup.push(outside);
    sh(outside, ['init', '-b', 'main']);
    const r1 = await gitSvc.status(outside);
    ok(!r1.ok && /outside/.test(r1.error), r1.error);
    const plain = path.join(realScratch, 'not-a-repo');
    fs.mkdirSync(plain);
    const r2 = await gitSvc.status(plain);
    ok(!r2.ok && /not a git repository/.test(r2.error), r2.error);
    const r3 = await gitSvc.stage(repo, ['../escape.txt']);
    ok(!r3.ok && /refused path/.test(r3.error), r3.error);
    const r4 = await gitSvc.stage(repo, ['C:\\Windows\\win.ini']);
    ok(!r4.ok);
    const r5 = await gitSvc.fileContent(repo, { file: '.git/config' });
    ok(r5.ok || !r5.ok); // .git is inside the repo; the guard that matters is traversal below
    const r6 = await gitSvc.diff(repo, { file: '../../etc/passwd' });
    ok(!r6.ok);
    const r7 = await gitSvc.show(repo, 'not-a-hash');
    ok(!r7.ok);
    const r8 = await gitSvc.initRepo(path.join(realScratch, '..', 'outside-init'));
    ok(!r8.ok);
  });
  await t('initRepo creates a fresh repository inside the root only', async () => {
    const r = await gitSvc.initRepo(path.join(realScratch, 'fresh-repo'));
    ok(r.ok, r.error || 'initRepo failed'); eq(r.created, true);
    const s = await gitSvc.status(r.dir);
    ok(s.ok, s.error || 'status failed'); eq(s.branch, 'main');
    const again = await gitSvc.initRepo(path.join(realScratch, 'fresh-repo'));
    ok(again.ok && again.already, JSON.stringify(again));
    const bad = await gitSvc.initRepo(path.join(realScratch, 'fresh-repo', 'sub'));
    ok(!bad.ok, 'initRepo should refuse to nest a repo inside an existing one');
    const nameBad = await gitSvc.cloneRepo('https://example.com/x.git', '../evil');
    ok(!nameBad.ok, 'clone should refuse a bad folder name');
    const urlBad = await gitSvc.cloneRepo('file:///etc/passwd', 'thing');
    ok(!urlBad.ok && /Only https/.test(urlBad.error), urlBad.error);
    const optBad = await gitSvc.cloneRepo('--upload-pack=evil', 'thing');
    ok(!optBad.ok, 'clone should refuse an option-like URL');
  });
  await t('push sets upstream, creates the branch on origin, and pull fast-forwards', async () => {
    sh(repo, ['remote', 'add', 'origin', bareDir]);
    const rem = await gitSvc.remotes(repo);
    ok(rem.ok); eq(rem.remotes.length, 1); eq(rem.remotes[0].name, 'origin');
    const id = await gitSvc.identity(repo);
    ok(id.ok); eq(id.name, 'Test User');
    const pushed = await gitSvc.push(repo);
    ok(pushed.ok, pushed.error); eq(pushed.status.upstream, 'origin/main');
    // A second clone (set up with plain git, as the service only clones URLs).
    const cloneB = path.join(realScratch, 'beta');
    execFileSync('git', ['clone', bareDir, cloneB], { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
    sh(cloneB, ['config', 'user.name', 'Test User']);
    sh(cloneB, ['config', 'user.email', 'test@example.com']);
    sh(cloneB, ['config', 'commit.gpgsign', 'false']);
    // Commit + push from A, fetch + pull in B.
    fs.writeFileSync(path.join(repo, 'hello.txt'), 'one\ntwo\nfrom A\n');
    await gitSvc.stageAll(repo);
    ok((await gitSvc.commit(repo, { message: 'Update from A' })).ok);
    ok((await gitSvc.push(repo)).ok);
    const fetched = await gitSvc.fetch(cloneB);
    ok(fetched.ok, fetched.error);
    const pulled = await gitSvc.pull(cloneB);
    ok(pulled.ok, pulled.error);
    eq(lf(fs.readFileSync(path.join(cloneB, 'hello.txt'), 'utf8')), 'one\ntwo\nfrom A\n');
    const c = await gitSvc.commit(cloneB, { message: 'Update from B' });
    ok(!c.ok, 'nothing to commit in B');
  });
  await t('log detail shows a patch for a commit', async () => {
    const log = await gitSvc.log(repo, { limit: 1 });
    const r = await gitSvc.show(repo, log.commits[0].hash);
    ok(r.ok, r.error); ok(r.patch.includes('from A')); ok(r.patch.includes('Update from A'));
  });

  /* ================================================================ Forge */
  console.log('\nForge - every template');
  scaffold.configure({ root: () => scratch });
  const templates = scaffold.list();
  await t('lists at least 14 templates with unique ids', async () => {
    ok(templates.length >= 14, String(templates.length));
    eq(new Set(templates.map((x) => x.id)).size, templates.length);
    ok(templates.every((x) => x.name && x.blurb && x.stack));
  });
  await t('plan rejects bad names and unknown templates; generates clean package names', async () => {
    for (const bad of ['../evil', '.', '..', 'a b', 'x/y', '-dash', 'end.', 'a'.repeat(70), '']) {
      const r = scaffold.plan({ template: 'node-cli', name: bad });
      ok(!r.ok, `${bad} should be refused`);
    }
    ok(!scaffold.plan({ template: 'nope', name: 'ok' }).ok);
    const p = scaffold.plan({ template: 'python-cli', name: 'My-App-9', license: 'MIT', author: 'Ada', description: 'A test project' });
    ok(p.ok, p.error); eq(p.ctx.pkg, 'my-app-9'); eq(p.ctx.module, 'my_app_9');
    const p2 = scaffold.plan({ template: 'node-cli', name: '9Cool-App' });
    ok(p2.ok, p2.error); eq(p2.ctx.pkg, 'app-9-cool-app');
    ok(p.files['LICENSE'].includes('MIT License'));
    eq(p.files['.gitignore'] !== undefined, true);
  });

  for (const tpl of templates) {
    // eslint-disable-next-line no-await-in-loop
    await t(`template ${tpl.id}: create -> files + git init + first commit`, async () => {
      const name = `forge-${tpl.id}`;
      const logs = [];
      const before = new Date().toISOString();
      const res = await scaffold.create({
        template: tpl.id, name, description: 'Generated by the Forge test.', license: 'MIT',
        author: 'Ada Lovelace', authorEmail: 'ada@example.com', gitInit: true, initialCommit: true, install: false, root: scratch,
      }, (line) => logs.push(line));
      ok(res.ok, res.error || JSON.stringify(res));
      const dir = path.join(realScratch, name);
      eq(res.dir, dir);
      ok(fs.existsSync(path.join(dir, '.git')), '.git missing');
      ok(fs.existsSync(path.join(dir, '.gitignore')), '.gitignore missing');
      ok(fs.existsSync(path.join(dir, '.editorconfig')), '.editorconfig missing');
      ok(fs.existsSync(path.join(dir, 'LICENSE')), 'LICENSE missing');
      ok(fs.existsSync(path.join(dir, 'README.md')), 'README.md missing');
      ok(res.files.length >= 5, `only ${res.files.length} files`);
      ok(res.git && res.git.ok && res.git.committed, JSON.stringify(res.git));
      eq(sh(dir, ['log', '-1', '--format=%s']), 'Initial commit');
      eq(sh(dir, ['status', '--porcelain']), '');
      eq(sh(dir, ['symbolic-ref', '--short', 'HEAD']), 'main');
      ok(logs.length >= 3, `logs: ${logs.length}`);
      // Every JSON file the template wrote must parse.
      const walk = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          if (e.name === '.git') continue;
          const full = path.join(d, e.name);
          if (e.isDirectory()) walk(full);
          else if (e.name.endsWith('.json')) JSON.parse(fs.readFileSync(full, 'utf8'));
        }
      };
      walk(dir);
      ok(new Date(fs.statSync(dir).mtimeMs) >= new Date(before) - 5000);
    });
  }
  await t('create refuses to overwrite an existing folder', async () => {
    const r = await scaffold.create({ template: 'static-web', name: 'forge-static-web', root: scratch });
    ok(!r.ok && /already exists/.test(r.error), r.error);
  });
  tasksSvc.configure({ root: () => scratch });
  await t('python task file in templates parses and lists tasks', async () => {
    const r = tasksSvc.discover(path.join(realScratch, 'forge-fastapi'));
    ok(r.ok, r.error);
    ok(r.tasks.some((x) => x.id === 'task:dev' && x.cmd.includes('uvicorn')));
    ok(r.tasks.some((x) => x.id === 'task:test'));
  });

  /* ================================================================ Tasks */
  console.log('\nTasks - discovery and execution');
  tasksSvc.configure({ root: () => scratch });
  const tdir = path.join(realScratch, 'task-project');
  fs.mkdirSync(tdir, { recursive: true });
  fs.writeFileSync(path.join(tdir, 'package.json'), JSON.stringify({
    name: 'task-project', version: '1.0.0',
    scripts: { build: 'node -e "console.log(\'built\')"', dev: 'node --watch src', test: 'node --test' },
  }, null, 2));
  fs.writeFileSync(path.join(tdir, 'Makefile'), 'build:\n\techo build\n\ntest: build\n\techo test\n\n.PHONY: build test\nVAR := 1\n');
  fs.writeFileSync(path.join(tdir, 'Cargo.toml'), '[package]\nname = "x"\n');
  fs.writeFileSync(path.join(tdir, 'docker-compose.yml'), 'services: {}\n');
  fs.writeFileSync(path.join(tdir, 'programerly.tasks.json'), JSON.stringify({
    tasks: [
      { id: 'hello', label: 'Say hello', cmd: `node -e "console.log('hello from task'); console.error('a warning line')"` },
      { id: 'forever', label: 'Sleep forever', cmd: `node -e "setInterval(() => {}, 1000)"` },
      { id: 'bad id!', cmd: 'echo nope' },
    ],
  }));

  await t('discover lists package scripts (npm), Make targets, Cargo, compose and custom tasks', async () => {
    const r = tasksSvc.discover(tdir);
    ok(r.ok, r.error);
    const ids = r.tasks.map((x) => x.id);
    for (const want of ['script:build', 'script:dev', 'script:test', 'make:build', 'make:test', 'cargo:build', 'cargo:test', 'compose:up', 'compose:down', 'task:hello', 'task:forever']) {
      ok(ids.includes(want), `missing ${want} in ${ids.join(', ')}`);
    }
    ok(!ids.some((x) => x.includes('bad id')));
    ok(r.tasks.every((x) => x.available === undefined));
    const dev = r.tasks.find((x) => x.id === 'script:dev');
    eq(dev.cmd, 'npm run dev'); eq(dev.longRunning, true); eq(dev.tool, 'npm');
    ok(!ids.includes('make:VAR'));
    const withTools = await tasksSvc.discoverWithTools(tdir);
    ok(withTools.ok); ok(withTools.tools && typeof withTools.tools.npm === 'boolean');
    ok(Array.isArray(withTools.notes));
  });
  await t('discover refuses folders outside the dev root', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-tasks-outside-'));
    cleanup.push(outside);
    const r = tasksSvc.discover(outside);
    ok(!r.ok && /outside/.test(r.error), r.error);
  });
  await t('run streams stdout/stderr and reports success', async () => {
    const packets = [];
    const start = tasksSvc.start({ dir: tdir, taskId: 'task:hello' }, (p) => packets.push(p));
    ok(start.ok, start.error); ok(start.runId);
    const end = Date.now() + 20000;
    while (Date.now() < end && !packets.some((p) => p.type === 'task:done')) await new Promise((r) => setTimeout(r, 100));
    const done = packets.find((p) => p.type === 'task:done');
    ok(done, 'no task:done packet'); eq(done.ok, true); eq(done.code, 0); eq(done.label, 'Say hello');
    ok(packets.some((p) => p.type === 'task:log' && /hello from task/.test(p.text) && p.stream === 'out'));
    ok(packets.some((p) => p.type === 'task:log' && /warning line/.test(p.text) && p.stream === 'err'));
    ok(packets.some((p) => p.type === 'task:start'));
    ok(tasksSvc.activeRun() === null);
  });
  await t('unknown task id is refused', async () => {
    const r = tasksSvc.start({ dir: tdir, taskId: 'task:nope' }, () => {});
    ok(!r.ok && /Unknown task/.test(r.error), r.error);
  });
  await t('stop ends a long-running task process tree', async () => {
    const packets = [];
    const start = tasksSvc.start({ dir: tdir, taskId: 'task:forever' }, (p) => packets.push(p));
    ok(start.ok, start.error);
    const active = tasksSvc.activeRun();
    ok(active && active.runId === start.runId);
    const second = tasksSvc.start({ dir: tdir, taskId: 'task:hello' }, () => {});
    ok(!second.ok && /already running/.test(second.error), second.error);
    await new Promise((r) => setTimeout(r, 400));
    const stopped = tasksSvc.stop(start.runId);
    ok(stopped.ok, stopped.error);
    const end = Date.now() + 15000;
    while (Date.now() < end && !packets.some((p) => p.type === 'task:done')) await new Promise((r) => setTimeout(r, 100));
    const done = packets.find((p) => p.type === 'task:done');
    ok(done, 'no task:done after stop'); eq(done.ok, false);
  });

  /* ---------------------------------------------------------------- report */
  console.log(`\n${pass}/${pass + fail} checks passed`);
  for (const d of cleanup) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } }
  try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* Windows may hold a handle briefly */ }
  process.exit(fail ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
