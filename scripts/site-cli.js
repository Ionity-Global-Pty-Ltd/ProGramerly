#!/usr/bin/env node
'use strict';
/* ProGramerly site CLI - one entry point for the site's build, RAG, visual and verify tasks
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

     node scripts/site-cli.js rag build
     node scripts/site-cli.js rag ask "install on mac" [--platform windows]
     node scripts/site-cli.js assets
     node scripts/site-cli.js visual
     node scripts/site-cli.js verify
     node scripts/site-cli.js help

   Every command is local. Nothing here calls a model or leaves the machine. */

const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..');

function run(script, args = []) {
  const res = spawnSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: ROOT, stdio: 'inherit' });
  process.exitCode = res.status == null ? 1 : res.status;
  return res.status === 0;
}

const [cmd, sub, ...rest] = process.argv.slice(2);

if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
  console.log(`ProGramerly site CLI
  rag build                  rebuild the static Neumathway index (vectors + graph + rules)
  rag ask "<question>"       ask the static index from the terminal (--platform windows|macos|linux)
  assets                     rebuild the uniform icon set from the official Ionity node mark
  visual                     run the 10-device smoke + visual fit test in Chrome
  verify                     run the unit/contract tests (Neumathway, index, links, assets)`);
} else if (cmd === 'rag' && sub === 'build') {
  run('build-neumathway.js');
} else if (cmd === 'rag' && sub === 'ask') {
  const q = rest.filter((x) => !x.startsWith('--')).join(' ');
  const idx = rest.indexOf('--platform');
  const platform = idx >= 0 ? rest[idx + 1] : '';
  if (!q) { console.error('usage: node scripts/site-cli.js rag ask "<question>" [--platform windows|macos|linux]'); process.exitCode = 2; }
  else {
    const N = require('../docs/assets/neumathway.js');
    const index = require('../docs/assets/neumathway-index.json');
    const res = N.query(index, q, platform ? { p: platform } : {});
    console.log(`\n${res.answer}\n`);
    if (res.actions.length) console.log('Actions: ' + res.actions.map((a) => `${a.label} (${a.href})`).join(' | '));
    console.log(`Intent: ${res.intent} | fact: ${res.docId || '-'} | confidence: ${res.confidence} | sources: ${res.sources.join(', ') || '-'}`);
  }
} else if (cmd === 'assets') {
  if (process.platform === 'win32') {
    const ps = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'build-site-assets.ps1')], { cwd: ROOT, stdio: 'inherit' });
    if (ps.status !== 0) process.exitCode = ps.status || 1;
  } else {
    console.log('build-site-assets.ps1 is Windows-only; icons can be rebuilt with build-brand-icons.js on any OS.');
  }
  if (!process.exitCode) run('build-brand-icons.js');
} else if (cmd === 'visual') {
  run('visual-check.js');
} else if (cmd === 'verify') {
  run('test-neumathway.js');
} else {
  console.error(`Unknown command: ${[cmd, sub].filter(Boolean).join(' ')}. Run with "help".`);
  process.exitCode = 2;
}
