#!/usr/bin/env node
'use strict';
/* ProGramerly - Neumathway + site contract tests (no browser, no network)
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
   Run: node scripts/test-neumathway.js */

const fs = require('node:fs');
const path = require('node:path');
const N = require('../docs/assets/neumathway.js');
const build = require('./build-neumathway.js');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
let pass = 0; let fail = 0;
const t = (name, fn) => { try { fn(); pass += 1; console.log(`  ok   ${name}`); } catch (e) { fail += 1; console.log(`  FAIL ${name} - ${e.message}`); } };
const ok = (v, m) => { if (!v) throw new Error(m || 'expected truthy'); };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || ''} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };

const index = JSON.parse(fs.readFileSync(path.join(DOCS, 'assets', 'neumathway-index.json'), 'utf8'));
const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'neumathway-source.json'), 'utf8'));
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const rebuild = build.buildIndex(source);
const answers = new Set(source.docs.map((d) => d.answer));
const ask = (q, p) => N.query(index, q, p);

console.log('\nNeumathway index');
t('index rebuilds deterministically from source (same docs, edges, rules)', () => {
  eq(rebuild.docs.length, index.docs.length); eq(rebuild.edges.length, index.edges.length); eq(rebuild.rules.length, index.rules.length);
  eq(rebuild.docs[0].vec.join(','), index.docs[0].vec.join(','));
  eq(index.name, 'Neumathway'); eq(index.dim, 192);
});
t('every fact has a normalised 192-dim vector and a curated answer', () => {
  ok(index.docs.length >= 20, `only ${index.docs.length} facts`);
  for (const d of index.docs) {
    eq(d.vec.length, 192, d.id);
    const norm = Math.sqrt(d.vec.reduce((s, x) => s + x * x, 0));
    ok(Math.abs(norm - 1) < 0.01, `${d.id} vector norm ${norm}`);
    ok(answers.has(d.answer), `${d.id} answer is not the curated one`);
    ok(/^#[a-z0-9-]+$/i.test(d.anchor), `${d.id} anchor`);
  }
});
t('graph edges and rules reference real facts', () => {
  const ids = new Set(index.docs.map((d) => d.id));
  for (const [a, b, w] of index.edges) { ok(ids.has(a) && ids.has(b), `${a}->${b}`); ok(w > 0 && w <= 1, `weight ${w}`); }
  for (const r of index.rules) { ok(r.pattern && r.intent, 'rule fields'); for (const id of [...(r.boost || []), ...(r.add || [])]) ok(ids.has(id), `${r.intent}: ${id}`); }
});
t('actions only target allowed destinations and tools', () => {
  for (const d of index.docs) for (const a of d.actions || []) {
    ok(a.label && a.href, `${d.id} action`);
    ok(/^(#|https:\/\/www\.ionity\.co\.za|https:\/\/mcp\.ionity\.co\.za|mailto:ai@ionity\.today|tel:\+27646999877)/.test(a.href), `${d.id}: ${a.href}`);
  }
});
t('anchor targets used by facts exist in index.html', () => {
  for (const a of new Set(index.docs.map((d) => d.anchor))) ok(html.includes(`id="${a.slice(1)}"`), `missing ${a}`);
});

console.log('\nRetrieval + routing');
const cases = [
  ['is it free?', 'licence', /free/i],
  ['what does it cost', 'licence', /free/i],
  ['install on mac', 'download-macos', /macOS/i],
  ['windows download', 'download-windows', /Windows/i],
  ['linux appimage or deb', 'download-linux', /Linux/i],
  ['commit and push a branch', 'git-workbench', /Git Workbench/],
  ['create a new react project', 'forge', /Forge/],
  ['run tests with npm', 'tasks', /Tasks/],
  ['json formatter', 'toolbox', /Toolbox/],
  ['does it work offline', 'aedi', /off/i],
  ['how do I contact ionity', 'contact', /ai@ionity\.today/],
  ['licence and policy', 'licence', /Policy 986 AED/],
  ['is my data private with popia', 'privacy', /POPIA|telemetry|cookie/i],
  ['how is it secured', 'security', /sandbox/i],
  ['what is wisp', 'wisp', /WISP/],
  ['fan control thermal', 'fanzi', /FANZi/],
  ['mcp agents', 'mcp', /MCP|Neumathway|mcp\.ionity/i],
  ['tell me about ionity global', 'ionity', /Ionity Global/],
  ['how do I install and start', 'installation', /Install|Download/i],
];
for (const [q, want, re] of cases) {
  t(`"${q}" -> ${want}`, () => {
    const r = ask(q);
    eq(r.docId, want); ok(re.test(r.answer), r.answer.slice(0, 80));
    ok(answers.has(r.answer), 'answer must be curated, not generated');
    ok(r.actions.length >= 1 && r.actions.length <= 4, `actions ${r.actions.length}`);
  });
}

console.log('\nSafety and fallbacks');
t('greetings and unknown questions return the help fallback', () => {
  for (const q of ['hello', 'hi there', 'thanks', 'zzzz qqqq', '???']) {
    const r = ask(q); ok(r.fallback === true, `${q} should fall back`); ok(/help with|Ask me about/i.test(r.answer), r.answer);
  }
});
t('script-like input is handled as plain text and never echoed', () => {
  const r = ask('<script>alert(1)</script> is it free');
  ok(r.ok); ok(!/<script>/i.test(r.answer)); ok(answers.has(r.answer));
});
t('empty query returns fallback and never throws', () => {
  for (const q of ['', '   ', null, undefined, 12345]) { const r = ask(q); ok(r.ok); ok(typeof r.answer === 'string' && r.answer.length > 10); }
});

console.log('\nFunctional preference (cookie shape)');
t('platform preference routes a vague download question', () => {
  eq(ask('how do I download', { p: 'macos' }).docId, 'download-macos');
  eq(ask('how do I download', { p: 'windows' }).docId, 'download-windows');
  eq(ask('how do I download', { p: 'linux' }).docId, 'download-linux');
  eq(ask('how do I download', {}).docId, 'release');
});
t('remember() returns only p, v and w and caps values', () => {
  let p = { p: 'windows', w: {}, v: [] };
  for (let i = 0; i < 30; i += 1) p = N.remember(p, { docId: 'git-workbench' }, 'macos');
  eq(Object.keys(p).sort().join(','), 'p,v,w'); eq(p.p, 'macos'); ok(p.w['git-workbench'] <= 12); ok(p.v.length <= 6); eq(p.v[0], 'git-workbench');
  const fresh = N.remember(null, { docId: 'toolbox' });
  eq(JSON.stringify(fresh), JSON.stringify({ p: '', w: { toolbox: 1 }, v: ['toolbox'] }));
});
t('preference weights nudge ranking without overriding a clear topic', () => {
  const heavy = { p: '', w: { wisp: 12 }, v: ['wisp'] };
  eq(ask('json formatter', heavy).docId, 'toolbox');
  eq(ask('commit branch', heavy).docId, 'git-workbench');
});

console.log('\nSpeed');
t('200 queries complete in under 400 ms (no model call, no network)', () => {
  const t0 = Date.now();
  for (let i = 0; i < 200; i += 1) ask(cases[i % cases.length][0], { p: 'windows' });
  const ms = Date.now() - t0;
  ok(ms < 400, `took ${ms} ms`);
  console.log(`        200 queries in ${ms} ms`);
});

console.log('\nSite contract');
t('HTML uses https://www.ionity.co.za / ai@ionity.today / +27 646 999 877 and no retired sites', () => {
  ok(html.includes('www.ionity.co.za')); ok(html.includes('ai@ionity.today')); ok(html.includes('+27 646 999 877'));
  ok(!/href="https?:\/\/(?:www\.)?ionity\.(?:today|world|fun)/.test(html));
  ok(!/linkedin\.com|orcid\.org|fonts\.googleapis|fonts\.gstatic/.test(html));
});
t('local assets referenced in index.html, manifest and Neumathway index exist', () => {
  const refs = new Set();
  for (const m of html.matchAll(/(?:href|src)="([^"#?:]+)"/g)) { const r = m[1]; if (/^(assets|site\.webmanifest)/.test(r)) refs.add(r); }
  for (const r of refs) ok(fs.existsSync(path.join(DOCS, r.replace(/^\/+/, ''))), `missing docs/${r}`);
  const man = JSON.parse(fs.readFileSync(path.join(DOCS, 'site.webmanifest'), 'utf8'));
  for (const i of man.icons) ok(fs.existsSync(path.join(DOCS, i.src)), `manifest icon ${i.src}`);
  ok(fs.existsSync(path.join(DOCS, 'assets', 'neumathway-index.js')));
  ok(fs.existsSync(path.join(DOCS, 'assets', 'fonts', 'plus-jakarta-sans-latin-var.woff2')));
});
t('head has canonical, manifest, icons, structured data and FAQ', () => {
  ok(/<link rel="canonical" href="https:\/\/ionity\.digital\/"/.test(html));
  ok(/rel="manifest" href="site\.webmanifest"/.test(html));
  ok(/assets\/icons\/favicon-32\.png/.test(html) && /assets\/icons\/apple-touch-icon\.png/.test(html));
  ok(/"@type":"SoftwareApplication"/.test(html) && /"@type":"FAQPage"/.test(html) && /"@type":"Organization"/.test(html));
});
t('visible copy carries brand, policy, licence and no placeholder clutter', () => {
  ok(/Policy 986 AED/.test(html) && /License 900/.test(html) && /MIT/.test(html));
  ok(/Building Tomorrow, Today\./.test(html) && /Proudly South African/.test(html));
  ok(!/REPLACE_WITH|lorem ipsum|TODO|Coming soon/i.test(html));
});

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
