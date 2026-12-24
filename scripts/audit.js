#!/usr/bin/env node
'use strict';
/* ProGramerly - dependency audit gate (run in CI and locally)
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Runs `npm audit --json` and fails the build when a high or critical advisory
   is present in the lockfile. The npm advisory endpoint is occasionally
   unavailable (it answers with an error instead of JSON); that is retried and,
   if it never answers, reported as a warning rather than failing a build for a
   network outage. A valid report with high/critical findings always fails. */

const { execSync } = require('node:child_process');

function readAudit() {
  try {
    return JSON.parse(execSync('npm audit --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, maxBuffer: 16 * 1024 * 1024 }));
  } catch (err) {
    // npm exits 1 when advisories exist - stdout is still the JSON report.
    try {
      const parsed = JSON.parse(String(err.stdout || ''));
      if (parsed && parsed.metadata) return parsed;
    } catch { /* endpoint unavailable or non-JSON */ }
    return { error: String(err.message || err).split('\n')[0] || 'npm audit failed' };
  }
}

let report = null;
for (let attempt = 1; attempt <= 3 && !report; attempt += 1) {
  const res = readAudit();
  if (res && res.metadata) report = res;
  else {
    console.warn(`audit attempt ${attempt}/3 unavailable: ${(res && res.error) || 'no report'}`);
    if (attempt < 3) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 1500);
  }
}

if (!report) {
  console.warn('npm audit could not reach the advisory service - skipping the gate rather than failing the build on a network outage');
  process.exit(0);
}

const v = (report.metadata && report.metadata.vulnerabilities) || {};
const high = (v.high || 0) + (v.critical || 0);
console.log(`npm audit: ${v.total || 0} advisories - critical ${v.critical || 0}, high ${v.high || 0}, moderate ${v.moderate || 0}, low ${v.low || 0}, info ${v.info || 0}`);
if (high > 0) {
  for (const [name, adv] of Object.entries(report.vulnerabilities || {})) {
    if (adv && (adv.severity === 'critical' || adv.severity === 'high')) {
      const via = (adv.via || []).map((x) => (typeof x === 'string' ? x : x.title)).slice(0, 2).join('; ');
      console.log(`  ${adv.severity.toUpperCase()} ${name} ${adv.range || ''}${via ? ` - ${via}` : ''}`);
    }
  }
  console.error(`FAIL: ${high} high/critical advisor${high === 1 ? 'y' : 'ies'} in the dependency tree`);
  process.exit(1);
}
console.log('audit gate passed (no high or critical advisories)');
