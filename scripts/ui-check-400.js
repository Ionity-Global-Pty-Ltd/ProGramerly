#!/usr/bin/env node
'use strict';
/* ProGramerly - 4.0 toolkit UI check: Git Workbench, Forge, Tasks, Toolbox, command palette
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Launches the real Electron app under Playwright on a fresh profile and a
   temporary dev root, then drives the four new workspaces end to end:

     Forge:   create a Node CLI project (files + git init + first commit)
     Git:     see the change, read the diff, stage, commit, branch, history, stash
     Tasks:   discover the package scripts and run the test task
     Toolbox: JSON, Hash, Diff, JWT and Regex
     Palette: Ctrl+P -> type -> Enter opens a workspace
     Projects: the repo row offers Git and Tasks buttons

   Run after `npm install`:  node scripts/ui-check-400.js */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');

function loadPlaywright() {
  try { return require('playwright-core'); } catch { throw new Error('playwright-core is not installed. Run: npm install --include=dev'); }
}
const { _electron: electron } = loadPlaywright();

const ROOT = path.join(__dirname, '..');
const EXE = process.platform === 'win32'
  ? path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
  : (process.platform === 'darwin'
    ? path.join(ROOT, 'node_modules', 'electron', 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron')
    : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron'));
const SHOT = path.join(ROOT, 'docs', 'screenshots', '4.0.0');

let passed = 0;
let failed = 0;
const ok = (name, detail) => { passed += 1; console.log(`  ok   ${name}${detail ? ` - ${detail}` : ''}`); };
const bad = (name, detail) => { failed += 1; console.log(`  FAIL ${name}${detail ? ` - ${detail}` : ''}`); };
const check = (cond, name, detail) => (cond ? ok(name, detail) : bad(name, detail));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function until(page, fn, timeoutMs = 30000, every = 250, arg) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    let v = false;
    try { v = await page.evaluate(fn, arg); } catch { v = false; }
    if (v) return true;
    await wait(every);
  }
  return false;
}

async function mainWindow(app, timeoutMs = 60000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    for (const w of app.windows()) {
      let url = ''; try { url = w.url(); } catch { url = ''; }
      if (url.includes('index.html')) return w;
    }
    await wait(400);
  }
  throw new Error('the shell window never appeared');
}

function gitIn(dir, args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}

async function closeAppWindow(page) {
  await page.click('#aw-close');
  await until(page, () => !document.getElementById('overlay').classList.contains('on'), 5000);
}

async function run() {
  if (!fs.existsSync(EXE)) throw new Error(`electron is not installed at ${EXE}`);
  fs.mkdirSync(SHOT, { recursive: true });
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-uicheck-400-profile-'));
  const devRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-uicheck-400-dev-'));
  const projectName = 'ui-forge-demo';
  const projectDir = path.join(fs.realpathSync.native(devRoot), projectName);

  const app = await electron.launch({
    executablePath: EXE,
    args: [ROOT, '--elevated', `--user-data-dir=${sandbox}`, '--no-sandbox'],
    cwd: ROOT,
    env: { ...process.env, PROGRAMERLY_DEV_ROOT: devRoot },
  });
  const consoleErrors = [];
  const pageErrors = [];
  const page = await mainWindow(app);
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)));
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  ok('the shell window is up', page.url().split('/').pop());

  check(await until(page, () => { const b = document.getElementById('boot'); return Boolean(b && (b.hidden || b.classList.contains('done'))); }, 45000), 'the DOME boot cleared');
  const version = await page.textContent('#appVersion');
  check(version === `v${require('../package.json').version}`, 'the top bar carries the package version', version);

  /* ------------------------------------------------------- dock and tiles */
  for (const id of ['git', 'forge', 'tasks', 'toolbox']) {
    // eslint-disable-next-line no-await-in-loop
    const dock = await page.evaluate((x) => Boolean(document.querySelector(`#dock .dock-btn[data-app="${x}"]`)), id);
    // eslint-disable-next-line no-await-in-loop
    const tile = await page.evaluate((x) => Boolean(document.querySelector(`#modules .tile[data-app="${x}"]`)), id);
    check(dock && tile, `dock button and deck tile for ${id}`, `dock=${dock} tile=${tile}`);
  }
  const modules = await page.evaluate(() => ['git', 'forge', 'tasks', 'toolbox'].map((id) => window.PGApps && typeof window.PGApps[id].mount === 'function'));
  check(modules.every(Boolean), 'all four surfaces registered on PGApps', JSON.stringify(modules));

  /* -------------------------------------------------------------- Forge */
  await page.click('.dock-btn[data-app="forge"]');
  await page.waitForSelector('#fgList .fg-item', { timeout: 15000 });
  check(await until(page, () => document.querySelectorAll('#fgList .fg-item').length >= 14, 10000), 'Forge lists the templates', String(await page.locator('#fgList .fg-item').count()));
  await page.click('#fgList .fg-item[data-tpl="node-cli"]');
  await page.waitForSelector('#fgName', { timeout: 5000 });
  await page.fill('#fgName', projectName);
  await page.fill('#fgDesc', 'Created by the 4.0 UI check.');
  await page.fill('#fgAuthor', 'UI Check');
  check(await page.isChecked('#fgGit'), 'git init + first commit is ticked by default');
  check(!(await page.isChecked('#fgInstall')), 'dependency install is opt-in (unticked by default)');
  await page.click('#fgCreate');
  check(await until(page, () => /is ready/.test(document.querySelector('#fgResult .fg-result-head')?.textContent || ''), 45000), 'Forge creates the project and reports it ready');
  check(fs.existsSync(path.join(projectDir, 'package.json')), 'package.json exists on disk');
  check(fs.existsSync(path.join(projectDir, '.git')), '.git exists on disk');
  check(gitIn(projectDir, ['log', '-1', '--format=%s']) === 'Initial commit', 'first commit exists on disk');
  check(gitIn(projectDir, ['status', '--porcelain']) === '', 'the new repository is clean');
  await page.screenshot({ path: path.join(SHOT, 'ui-400-forge.png') });
  await closeAppWindow(page);

  /* ------------------------------------------------------- Git Workbench */
  const libFile = path.join(projectDir, 'src', 'lib.js');
  fs.writeFileSync(libFile, `${fs.readFileSync(libFile, 'utf8')}// touched by the UI check\n`);
  fs.writeFileSync(path.join(projectDir, 'NOTES.md'), '# Notes\n\nAn untracked file.\n');

  await page.click('.dock-btn[data-app="git"]');
  await page.waitForSelector('#gtMain .gt-branchbar', { timeout: 20000 });
  check(await until(page, () => /ui-forge-demo/.test(document.querySelector('#gtMain .gt-repo-title')?.textContent || ''), 15000), 'Git opens the Forge-created repository', await page.textContent('#gtMain .gt-repo-title'));
  check(await until(page, () => document.querySelectorAll('#gtFiles .gt-file').length === 2, 10000), 'status lists the modified file and the untracked file', String(await page.locator('#gtFiles .gt-file').count()));
  check(await until(page, () => /ahead 0|no upstream|origin|main/.test(document.querySelector('#gtTrack')?.textContent || '')), 'branch bar shows the tracking state', await page.textContent('#gtTrack'));

  // Diff of the modified tracked file.
  await page.click('#gtFiles .gt-file[data-file="src/lib.js"]');
  check(await until(page, () => /touched by the UI check/.test(document.querySelector('#gtPane .gt-patch')?.textContent || ''), 10000), 'clicking a modified file shows its diff');
  check(await page.evaluate(() => Boolean(document.querySelector('#gtPane .gt-dline.add'))), 'the diff marks added lines');
  // Untracked file content is shown as a new file.
  await page.click('#gtFiles .gt-file[data-file="NOTES.md"]');
  check(await until(page, () => /An untracked file/.test(document.querySelector('#gtPane .gt-patch')?.textContent || ''), 10000), 'clicking an untracked file shows its content');

  // Stage both, commit.
  await page.click('#gtFiles [data-act="stageAll"]');
  check(await until(page, () => document.querySelector('#gtFiles .gt-file[data-staged="1"][data-file="src/lib.js"]') && !document.querySelector('#gtFiles .gt-file[data-staged="0"]'), 10000), 'Stage all moves both files into Staged');
  check(!(await page.isDisabled('#gtCommitBtn')), 'Commit enables once files are staged');
  await page.fill('#gtMsg', 'Track UI check changes');
  await page.click('#gtCommitBtn');
  check(await until(page, () => /Nothing staged yet/.test(document.querySelector('#gtFiles')?.textContent || '') && /No unstaged changes/.test(document.querySelector('#gtFiles')?.textContent || ''), 15000), 'commit clears the working tree');
  check(gitIn(projectDir, ['log', '-1', '--format=%s']) === 'Track UI check changes', 'commit is in git log on disk');

  // History + commit detail.
  await page.click('.gt-tabs [data-tab="history"]');
  check(await until(page, () => /Track UI check changes/.test(document.querySelector('#gtPane .gt-commit-row')?.textContent || ''), 10000), 'History lists the new commit first');
  await page.click('#gtPane .gt-commit-row');
  check(await until(page, () => /touched by the UI check/.test(document.querySelector('#gtPane .gt-patch')?.textContent || ''), 10000), 'opening a commit shows its patch');

  // Branch creation.
  await page.click('#gtNewBranchToggle');
  await page.fill('#gtNewBranch', 'feature/ui-check');
  await page.click('#gtNewBranchBtn');
  check(await until(page, () => document.querySelector('#gtBranch')?.value === 'feature/ui-check', 15000), 'a new branch is created and checked out', await page.inputValue('#gtBranch'));
  check(gitIn(projectDir, ['branch', '--show-current']) === 'feature/ui-check', 'HEAD is on the new branch on disk');

  // Stash push + pop.
  fs.writeFileSync(libFile, `${fs.readFileSync(libFile, 'utf8')}// stash me\n`);
  await page.click('.gt-tabs [data-tab="stash"]');
  await page.waitForSelector('[data-act="stash-push"]', { timeout: 5000 });
  await page.fill('#gtStashMsg', 'ui check stash');
  await page.click('[data-act="stash-push"]');
  check(await until(page, () => /ui check stash/.test(document.querySelector('#gtPane')?.textContent || ''), 15000), 'Stash push creates an entry', await page.textContent('#gtPane'));
  await page.click('#gtPane [data-stash="pop"]');
  check(await until(page, () => /No stashes/.test(document.querySelector('#gtPane')?.textContent || ''), 15000), 'Stash pop restores and removes the entry');
  check(/stash me/.test(fs.readFileSync(libFile, 'utf8')), 'the stashed change is back in the working tree');
  await page.screenshot({ path: path.join(SHOT, 'ui-400-git.png') });
  await closeAppWindow(page);

  /* ------------------------------------------------------------- Tasks */
  await page.click('.dock-btn[data-app="tasks"]');
  await page.waitForSelector('#tsRepo', { timeout: 15000 });
  check(await until(page, () => [...document.querySelectorAll('#tsRepo option')].some((o) => /ui-forge-demo/.test(o.textContent || '')), 15000), 'Tasks lists the project in the repository picker');
  const optVal = await page.evaluate(() => [...document.querySelectorAll('#tsRepo option')].find((o) => /ui-forge-demo/.test(o.textContent || ''))?.value || '');
  await page.selectOption('#tsRepo', optVal);
  check(await until(page, () => document.querySelectorAll('#tsList .ts-task').length >= 3, 20000), 'Tasks discovers the package.json scripts', String(await page.locator('#tsList .ts-task').count()));
  check(await page.evaluate(() => [...document.querySelectorAll('#tsList .ts-task')].some((b) => b.dataset.task === 'script:test')), 'the test script is among the tasks');
  await page.click('#tsList .ts-task[data-task="script:test"]');
  check(await until(page, () => /finished|exited|timed out/.test(document.querySelector('#tsRunLabel')?.textContent || ''), 40000, 400), 'running the test task finishes', await page.textContent('#tsRunLabel'));
  const runLabel = await page.textContent('#tsRunLabel');
  check(/finished/.test(runLabel), 'the task succeeded (node --test passed)', runLabel);
  check(await until(page, () => /# pass|# tests|tests 2/.test(document.querySelector('#tsConsole')?.textContent || ''), 5000), 'task output streamed into the console');
  await page.screenshot({ path: path.join(SHOT, 'ui-400-tasks.png') });
  await closeAppWindow(page);

  /* ----------------------------------------------------------- Toolbox */
  await page.click('.dock-btn[data-app="toolbox"]');
  await page.waitForSelector('#tbTabs .tb-tab', { timeout: 10000 });
  check((await page.locator('#tbTabs .tb-tab').count()) === 11, 'Toolbox offers eleven utilities', String(await page.locator('#tbTabs .tb-tab').count()));
  await page.fill('#tbIn', '{"b":1,"a":{"z":2,"y":3}}');
  await page.click('#tbRun');
  check(await until(page, () => { const o = document.getElementById('tbOut'); return o && /"b": 1/.test(o.value || ''); }, 10000), 'JSON format produces indented output', (await page.inputValue('#tbOut')).split('\n')[1]);
  check(/object/.test(await page.textContent('#tbStatus') || ''), 'JSON status names the type and size', await page.textContent('#tbStatus'));
  await page.fill('#tbIn', '{ "a": }');
  await page.click('#tbRun');
  check(await until(page, () => /line 1, column/.test(document.querySelector('#tbStatus')?.textContent || ''), 10000), 'invalid JSON reports the line and column', await page.textContent('#tbStatus'));

  await page.click('#tbTabs .tb-tab[data-tool="hash"]');
  await page.waitForSelector('#tbIn', { state: 'visible' });
  await page.fill('#tbIn', 'abc');
  await page.selectOption('#tbAlgo', 'sha256');
  await page.click('#tbRun');
  check(await until(page, () => document.getElementById('tbOut')?.value === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 10000), 'Hash computes SHA-256 of "abc"');

  await page.click('#tbTabs .tb-tab[data-tool="diff"]');
  await page.waitForSelector('#tbInA');
  await page.click('#tbRun');
  check(await until(page, () => document.querySelectorAll('#tbOut .dl.add').length === 3 && document.querySelectorAll('#tbOut .dl.del').length === 2, 10000), 'Diff shows additions and removals');

  await page.click('#tbTabs .tb-tab[data-tool="jwt"]');
  await page.waitForSelector('#tbIn');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'ui-check', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  await page.fill('#tbIn', token);
  await page.click('#tbRun');
  check(await until(page, () => /ui-check/.test(document.querySelector('#tbOut')?.textContent || '') && /NOT verified/.test(document.querySelector('#tbOut')?.textContent || ''), 10000), 'JWT decode shows the payload and the no-verification warning');

  await page.click('#tbTabs .tb-tab[data-tool="regex"]');
  await page.waitForSelector('#tbPattern');
  await page.click('#tbRun');
  check(await until(page, () => /2 matches/.test(document.querySelector('#tbStatus')?.textContent || ''), 10000), 'Regex finds every match', await page.textContent('#tbStatus'));
  await page.screenshot({ path: path.join(SHOT, 'ui-400-toolbox.png') });
  await closeAppWindow(page);

  /* --------------------------------------------------- Command palette */
  await page.keyboard.press('Control+p');
  await page.waitForSelector('#cmdk:not([hidden])', { timeout: 5000 });
  check(await page.isVisible('#cmdkInput'), 'Ctrl+P opens the command palette');
  await page.fill('#cmdkInput', 'toolbox');
  check(await until(page, () => /Toolbox/.test(document.querySelector('#cmdkList .cmdk-row.on')?.textContent || ''), 5000), 'the palette filters to Toolbox');
  await page.keyboard.press('Enter');
  check(await until(page, () => document.getElementById('overlay').classList.contains('on') && /Toolbox/.test(document.getElementById('aw-name')?.textContent || ''), 10000), 'Enter in the palette opens the workspace', await page.textContent('#aw-name'));
  await closeAppWindow(page);
  await page.keyboard.press('Control+p');
  await page.waitForSelector('#cmdk:not([hidden])');
  await page.fill('#cmdkInput', 'new project');
  check(await until(page, () => /New project/.test(document.querySelector('#cmdkList .cmdk-row.on')?.textContent || ''), 5000), 'the palette finds actions too ("new project")');
  await page.keyboard.press('Escape');
  check(await until(page, () => document.getElementById('cmdk').hidden, 3000), 'Escape closes the palette');

  /* ------------------------------------------- Projects view integration */
  await page.click('.dock-btn[data-app="projects"]');
  await page.waitForSelector('#projList .proj', { timeout: 30000 });
  check(await page.evaluate(() => Boolean(document.querySelector('#projList [data-git]'))), 'Projects rows offer a Git button');
  check(await page.evaluate(() => Boolean(document.querySelector('#projList [data-tasks]'))), 'Projects rows offer a Tasks button');
  check(await page.isVisible('#projForgeBtn'), 'Projects header offers New project (Forge)');
  await page.click('#projList [data-git]');
  check(await until(page, () => document.getElementById('overlay').classList.contains('on') && /Git Workbench/.test(document.getElementById('aw-name')?.textContent || ''), 15000), 'Git opens from a Projects row');
  await closeAppWindow(page);

  /* ----------------------------------------------------------- narrow fit */
  await page.setViewportSize({ width: 980, height: 680 }).catch(() => {});
  await page.click('.dock-btn[data-app="git"]');
  await page.waitForSelector('#gtMain .gt-branchbar', { timeout: 15000 });
  const overflow = await page.evaluate(() => {
    const win = document.getElementById('appwin').getBoundingClientRect();
    return [...document.querySelectorAll('#aw-content .tk-top, #aw-content .gt-layout, #aw-content .gt-branchbar')].filter((e) => e.getBoundingClientRect().right > win.right + 1).length;
  });
  check(overflow === 0, 'Git Workbench fits the window at 980 px', String(overflow));
  await closeAppWindow(page);
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => {});

  /* ------------------------------------------------- security hardening */
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-uicheck-outside-'));
  fs.writeFileSync(path.join(outsideDir, 'evil.js'), 'console.log("should never open");\n');
  fs.writeFileSync(path.join(outsideDir, 'note.txt'), 'not picked through the dialog\n');

  check(await page.evaluate(() => typeof window.require === 'undefined' && typeof window.process === 'undefined'), 'renderer has no require() and no process (sandbox + context isolation)');
  const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '');
  check(/object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && /frame-src 'none'/.test(csp), 'CSP locks object, base and frames', csp.slice(0, 80));

  const openHttp = await page.evaluate(() => window.programerly.openExternal('http://example.com/'));
  check(openHttp && openHttp.ok === false, 'openExternal refuses plain http');
  const openFile = await page.evaluate(() => window.programerly.openExternal('file:///C:/Windows/win.ini'));
  check(openFile && openFile.ok === false, 'openExternal refuses file:// URLs');
  const openCreds = await page.evaluate(() => window.programerly.openExternal('https://user:pass@example.com/'));
  check(openCreds && openCreds.ok === false, 'openExternal refuses URLs with embedded credentials');

  const tempBat = await page.evaluate(() => window.programerly.cloud.saveTemp({ name: 'payload.bat', base64: 'eA==' }));
  check(tempBat && tempBat.ok === false && /refused/.test(tempBat.error || ''), 'cloud saveTemp refuses scripts and executables');
  const tempPs = await page.evaluate(() => window.programerly.cloud.openExternalFile({ name: 'payload.ps1', base64: 'eA==' }));
  check(tempPs && tempPs.ok === false && /refused/.test(tempPs.error || ''), 'cloud openExternalFile refuses scripts and executables');
  const tempDoc = await page.evaluate(() => window.programerly.cloud.saveTemp({ name: '../../escape.txt', base64: 'aGVsbG8=' }));
  const tempDir = path.join(os.tmpdir(), 'programerly-files');
  const contained = Boolean(tempDoc && tempDoc.ok && tempDoc.path && fs.existsSync(tempDoc.path)
    && fs.realpathSync(path.dirname(tempDoc.path)) === fs.realpathSync(tempDir));
  check(contained, 'cloud saveTemp keeps a traversal name inside its own temp folder', tempDoc && tempDoc.path ? path.basename(tempDoc.path) : String(tempDoc && tempDoc.error));
  if (tempDoc && tempDoc.path) { try { fs.rmSync(tempDoc.path, { force: true }); } catch { /* best effort */ } }

  const openJs = await page.evaluate((p) => window.programerly.openPath(p), path.join(outsideDir, 'evil.js'));
  check(openJs && openJs.ok === false && /refused/.test(openJs.error || ''), 'openPath refuses a .js script');

  const projOutside = await page.evaluate((p) => window.programerly.projFetch(p), outsideDir);
  check(projOutside && projOutside.ok === false && /outside/.test(projOutside.error || ''), 'projFetch refuses a folder outside the dev root');
  const editorOutside = await page.evaluate((p) => window.programerly.projOpenEditor(p), outsideDir);
  check(editorOutside && editorOutside.ok === false && /outside/.test(editorOutside.error || ''), 'projOpenEditor refuses a folder outside the dev root');
  const envOutside = await page.evaluate((p) => window.programerly.envs.packages(p), outsideDir);
  check(envOutside && envOutside.ok === false && /outside/.test(envOutside.error || ''), 'environment operations refuse folders outside the dev root');
  const ocrOutside = await page.evaluate((p) => window.programerly.ocr.read({ filePath: p }), path.join(outsideDir, 'note.txt'));
  check(ocrOutside && ocrOutside.ok === false && /Pick a page/.test(ocrOutside.error || ''), 'OCR refuses a file that was not picked in the native dialog');

  await page.evaluate(() => { try { window.location.href = 'https://example.com/'; } catch { /* blocked */ } });
  await wait(700);
  check(page.url().includes('index.html'), 'navigation away from the bundled renderer is blocked', page.url().split('/').pop());

  check(!pageErrors.length, 'no uncaught renderer errors', pageErrors.slice(0, 3).join(' | ') || 'none');
  check(!consoleErrors.length, 'no console errors', consoleErrors.slice(0, 3).join(' | ') || 'none');

  await app.close();
  try { fs.rmSync(sandbox, { recursive: true, force: true }); } catch { /* best effort */ }
  try { fs.rmSync(devRoot, { recursive: true, force: true }); } catch { /* best effort */ }
  try { fs.rmSync(outsideDir, { recursive: true, force: true }); } catch { /* best effort */ }
  console.log(`\n${passed}/${passed + failed} checks passed`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => { console.error('ui-check-400 failed:', e.message); process.exit(2); });
