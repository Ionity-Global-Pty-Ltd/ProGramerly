'use strict';
/**
 * ProGramerly - Toolbox: offline developer utilities
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
 *
 * Every function is pure and takes/returns plain JSON so it can be unit
 * tested without Electron and called from the renderer through one boxed
 * IPC channel (devtools:run). Nothing here touches the network or the disk.
 *
 * Limits are deliberate: a paste box is not a data pipeline, and the regex
 * tester runs in a worker thread with a hard timeout so a catastrophic
 * backtracking pattern can never freeze the main process.
 */

const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');

const MAX_TEXT = 2 * 1024 * 1024;        // 2 MB per text box
const MAX_LINES = 2000;                  // per side for the line diff
const MAX_DIFF_CELLS = 4_000_000;        // LCS table budget
const MAX_REGEX_TEXT = 200 * 1024;
const MAX_REGEX_PATTERN = 4000;
const REGEX_TIMEOUT_MS = 750;

const fail = (error) => ({ ok: false, error: String(error || 'failed') });
const asText = (v) => (v == null ? '' : String(v));

function withinLimit(text, max = MAX_TEXT) {
  return Buffer.byteLength(text, 'utf8') <= max;
}

/* ------------------------------------------------------------------ JSON -- */

function sortValue(v) {
  if (Array.isArray(v)) return v.map(sortValue);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortValue(v[k]);
    return out;
  }
  return v;
}

function locateJsonError(message, text) {
  // Old V8: "Unexpected token } in JSON at position 12". New V8 (Node 20+)
  // drops the position from the message entirely, so a small recursive-descent
  // scanner finds the first syntax error and turns its offset into line/column.
  const scanned = scanJsonError(text);
  if (scanned) return scanned;
  let line = null;
  let column = null;
  let pos = null;
  const lc = /line (\d+) column (\d+)/i.exec(message);
  if (lc) { line = Number(lc[1]); column = Number(lc[2]); }
  const pm = /position (\d+)/i.exec(message);
  if (pm) {
    pos = Number(pm[1]);
    if (line == null) {
      const before = text.slice(0, pos);
      const lines = before.split('\n');
      line = lines.length;
      column = lines[lines.length - 1].length + 1;
    }
  }
  return { message: message.replace(/ in JSON at position \d+.*$/i, ''), line, column, position: pos };
}

/** First JSON syntax error with line/column, or null when the text is valid. */
function scanJsonError(text) {
  let i = 0;
  const n = text.length;
  const at = (msg, pos) => {
    const before = text.slice(0, pos);
    const lines = before.split('\n');
    return { message: msg, position: pos, line: lines.length, column: lines[lines.length - 1].length + 1 };
  };
  const ws = () => { while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i += 1; };
  const fail = (msg) => { throw at(msg, Math.min(i, n)); };
  const str = () => {
    if (text[i] !== '"') fail('Expected a string in double quotes');
    i += 1;
    while (i < n) {
      const ch = text[i];
      if (ch === '"') { i += 1; return; }
      if (ch === '\\') {
        const next = text[i + 1];
        if (next === undefined) fail('Unterminated escape in string');
        if (next === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail('Invalid unicode escape in string');
          i += 6; continue;
        }
        if (!'"\\/bfnrt'.includes(next)) fail('Invalid escape character in string');
        i += 2; continue;
      }
      if (ch < ' ') fail('Bad control character in string');
      i += 1;
    }
    fail('Unterminated string');
  };
  const num = () => {
    const digit = () => text[i] >= '0' && text[i] <= '9';
    if (text[i] === '-') i += 1;
    if (text[i] === '0') i += 1;
    else if (digit()) { while (digit()) i += 1; }
    else fail('Invalid number');
    if (text[i] === '.') { i += 1; if (!digit()) fail('Invalid number'); while (digit()) i += 1; }
    if (text[i] === 'e' || text[i] === 'E') { i += 1; if (text[i] === '+' || text[i] === '-') i += 1; if (!digit()) fail('Invalid number'); while (digit()) i += 1; }
  };
  const value = (depth) => {
    if (depth > 512) fail('JSON is nested too deeply');
    ws();
    const ch = text[i];
    if (ch === undefined) fail('Unexpected end of JSON input');
    if (ch === '{') {
      i += 1; ws();
      if (text[i] === '}') { i += 1; return; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail('Expected a property name in double quotes');
        str(); ws();
        if (text[i] !== ':') fail("Expected ':' after property name");
        i += 1; value(depth + 1); ws();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === '}') { i += 1; return; }
        fail("Expected ',' or '}' after property value");
      }
    }
    if (ch === '[') {
      i += 1; ws();
      if (text[i] === ']') { i += 1; return; }
      for (;;) {
        value(depth + 1); ws();
        if (text[i] === ',') { i += 1; continue; }
        if (text[i] === ']') { i += 1; return; }
        fail("Expected ',' or ']' after array element");
      }
    }
    if (ch === '"') return str();
    if (ch === '-' || (ch >= '0' && ch <= '9')) return num();
    if (text.startsWith('true', i)) { i += 4; return; }
    if (text.startsWith('false', i)) { i += 5; return; }
    if (text.startsWith('null', i)) { i += 4; return; }
    return fail(`Unexpected token '${ch}'`);
  };
  try {
    value(0); ws();
    if (i < n) fail('Unexpected data after the JSON value');
    return null;
  } catch (err) {
    return err && typeof err === 'object' && 'position' in err ? err : null;
  }
}

function json(input = {}) {
  const text = asText(input.text);
  if (!withinLimit(text)) return fail(`JSON text is larger than ${Math.round(MAX_TEXT / 1024 / 1024)} MB`);
  if (!text.trim()) return fail('Nothing to format - paste some JSON.');
  let value;
  try {
    value = JSON.parse(text);
  } catch (err) {
    return { ok: false, error: locateJsonError(err.message, text), stage: 'parse' };
  }
  const indent = Math.max(0, Math.min(8, Number(input.indent) || 0));
  const shaped = input.sortKeys ? sortValue(value) : value;
  let output;
  try {
    output = JSON.stringify(shaped, null, indent);
  } catch (err) {
    return fail(`Could not serialise: ${err.message}`);
  }
  if (output === undefined) output = 'null';
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const keys = value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value).length : 0;
  const size = Array.isArray(value) ? value.length : 0;
  return {
    ok: true,
    output,
    type: kind,
    summary: kind === 'array' ? `${size} item${size === 1 ? '' : 's'}` : kind === 'object' ? `${keys} key${keys === 1 ? '' : 's'}` : kind,
    bytes: Buffer.byteLength(output, 'utf8'),
  };
}

/* ---------------------------------------------------------------- Base64 -- */

function base64(input = {}) {
  const text = asText(input.text);
  if (!withinLimit(text)) return fail('Text is too large for Base64');
  const mode = input.mode === 'decode' ? 'decode' : 'encode';
  if (mode === 'encode') {
    let out = Buffer.from(text, 'utf8').toString('base64');
    if (input.urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return { ok: true, output: out, mode, bytesIn: Buffer.byteLength(text, 'utf8'), bytesOut: out.length };
  }
  const clean = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) return fail('Nothing to decode - paste Base64 text.');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) return fail('That is not valid Base64.');
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, '=');
  const buf = Buffer.from(padded, 'base64');
  if (buf.toString('base64') !== padded) {
    // Tolerate non-canonical trailing bits only when the text is clearly binary; still refuse garbage.
    if (/[^A-Za-z0-9+/=]/.test(clean)) return fail('That is not valid Base64.');
  }
  let out = buf.toString('utf8');
  const binary = out.includes('\uFFFD');
  if (binary) out = buf.toString('hex');
  return { ok: true, output: out, mode, bytesIn: buf.length, binary, note: binary ? 'Decoded bytes are not UTF-8, showing hex.' : undefined };
}

/* ------------------------------------------------------------------- URL -- */

function url(input = {}) {
  const text = asText(input.text);
  if (!withinLimit(text)) return fail('Text is too large for URL encoding');
  const mode = input.mode === 'decode' ? 'decode' : 'encode';
  const full = Boolean(input.full);
  try {
    const output = mode === 'encode'
      ? (full ? encodeURI(text) : encodeURIComponent(text))
      : (full ? decodeURI(text) : decodeURIComponent(text));
    return { ok: true, output, mode, scope: full ? 'full URI' : 'component' };
  } catch (err) {
    return fail(`Malformed percent-encoding: ${err.message}`);
  }
}

/* ------------------------------------------------------------------ Hash -- */

const HASH_ALGOS = ['sha256', 'sha512', 'sha1', 'md5', 'sha3-256', 'sha3-512'];

function hash(input = {}) {
  const text = asText(input.text);
  if (!withinLimit(text)) return fail('Text is too large to hash in one go');
  const algo = HASH_ALGOS.includes(input.algo) ? input.algo : 'sha256';
  const digest = crypto.createHash(algo).update(text, 'utf8').digest();
  const format = input.format === 'base64' ? 'base64' : 'hex';
  return {
    ok: true,
    algo,
    format,
    output: digest.toString(format),
    hex: digest.toString('hex'),
    base64: digest.toString('base64'),
    bytes: Buffer.byteLength(text, 'utf8'),
  };
}

/* ------------------------------------------------------------------ UUID -- */

function uuid(input = {}) {
  const count = Math.max(1, Math.min(100, Math.trunc(Number(input.count) || 1)));
  const bytes = Math.max(8, Math.min(64, Math.trunc(Number(input.bytes) || 24)));
  const upper = Boolean(input.uppercase);
  if (input.kind === 'token') {
    const tokens = Array.from({ length: count }, () => crypto.randomBytes(bytes).toString('base64url'));
    return { ok: true, kind: 'token', output: tokens.join('\n'), tokens, bytes };
  }
  const ids = Array.from({ length: count }, () => {
    const v = crypto.randomUUID();
    return upper ? v.toUpperCase() : v;
  });
  return { ok: true, kind: 'uuid', version: 'v4', output: ids.join('\n'), ids };
}

/* ------------------------------------------------------------------- JWT -- */

function decodePart(part) {
  if (!part) throw new Error('segment is empty');
  const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
  const buf = Buffer.from(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='), 'base64');
  return JSON.parse(buf.toString('utf8'));
}

function dateClaim(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const d = new Date(v * 1000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function jwt(input = {}) {
  const token = asText(input.token).trim().replace(/^Bearer\s+/i, '');
  if (!token) return fail('Paste a JWT - three Base64URL segments separated by dots.');
  if (token.length > 64 * 1024) return fail('That is too long to be a JWT.');
  const parts = token.split('.');
  if (parts.length < 2 || parts.length > 3) return fail(`A JWT has 3 segments; this one has ${parts.length}.`);
  let header; let payload;
  try { header = decodePart(parts[0]); } catch (err) { return fail(`Header is not Base64URL JSON: ${err.message}`); }
  try { payload = decodePart(parts[1]); } catch (err) { return fail(`Payload is not Base64URL JSON: ${err.message}`); }
  const now = Math.floor(Date.now() / 1000);
  const claims = {};
  for (const k of ['exp', 'iat', 'nbf', 'auth_time']) {
    if (payload && payload[k] !== undefined) claims[k] = { epoch: payload[k], iso: dateClaim(payload[k]) };
  }
  if (claims.exp) claims.expired = claims.exp.epoch <= now;
  if (claims.exp) claims.expiresInSeconds = claims.exp.epoch - now;
  if (claims.nbf) claims.notBefore = claims.nbf.epoch > now;
  const alg = header && header.alg ? String(header.alg) : 'unknown';
  return {
    ok: true,
    header,
    payload,
    signature: parts.length === 3 && parts[2] ? 'present' : 'missing',
    claims,
    note: 'Decoded only. The signature was NOT verified - never trust a token because it decoded.',
    alg,
  };
}

/* -------------------------------------------------------------- Timestamp -- */

function timestamp(input = {}) {
  const raw = asText(input.value).trim();
  let ms;
  let source;
  if (!raw) {
    ms = Date.now();
    source = 'now';
  } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (String(Math.trunc(Math.abs(n))).length <= 10) { ms = n * 1000; source = 'epoch seconds'; }
    else { ms = n; source = 'epoch milliseconds'; }
  } else {
    ms = Date.parse(raw);
    source = 'date string';
  }
  if (!Number.isFinite(ms)) return fail('Not an epoch number or a date this machine can parse.');
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return fail('That date is outside the representable range.');
  const delta = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(delta);
  const unit = abs < 60 ? ['second', abs] : abs < 3600 ? ['minute', Math.round(abs / 60)] : abs < 86400 ? ['hour', Math.round(abs / 3600)]
    : abs < 2592000 ? ['day', Math.round(abs / 86400)] : abs < 31536000 ? ['month', Math.round(abs / 2592000)] : ['year', Math.round(abs / 31536000)];
  const relative = delta === 0 ? 'now' : `${unit[1]} ${unit[0]}${unit[1] === 1 ? '' : 's'} ${delta < 0 ? 'ago' : 'from now'}`;
  return {
    ok: true,
    source,
    epochMs: ms,
    epochSeconds: Math.floor(ms / 1000),
    iso: d.toISOString(),
    utc: d.toUTCString(),
    local: d.toLocaleString(),
    dateOnly: d.toISOString().slice(0, 10),
    timeOnly: d.toISOString().slice(11, 19),
    relative,
    relativeSeconds: delta,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
}

/* ------------------------------------------------------------------ Case -- */

function splitWords(text) {
  return asText(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function caseConvert(input = {}) {
  const words = splitWords(input.text);
  const style = asText(input.style) || 'camel';
  if (!words.length) return { ok: true, output: '', words, style };
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  const low = words.map((w) => w.toLowerCase());
  const map = {
    camel: () => low[0] + low.slice(1).map(cap).join(''),
    pascal: () => low.map(cap).join(''),
    snake: () => low.join('_'),
    kebab: () => low.join('-'),
    constant: () => low.join('_').toUpperCase(),
    dot: () => low.join('.'),
    title: () => low.map(cap).join(' '),
    sentence: () => [cap(words[0]), ...low.slice(1)].join(' '),
    lower: () => low.join(' '),
    upper: () => low.join(' ').toUpperCase(),
  };
  if (!map[style]) return fail(`Unknown case style "${style}"`);
  return { ok: true, output: map[style](), words, style, count: words.length };
}

/* ------------------------------------------------------------------ Diff -- */

function splitLines(text) {
  const s = asText(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!s) return [];
  const lines = s.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();   // trailing newline is not a line
  return lines;
}

function diff(input = {}) {
  const a = splitLines(input.a);
  const b = splitLines(input.b);
  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    return fail(`Keep each side under ${MAX_LINES} lines (got ${a.length} and ${b.length}).`);
  }
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length; let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA -= 1; endB -= 1; }
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const ops = [];
  for (let i = 0; i < start; i += 1) ops.push({ type: 'same', a: i + 1, b: i + 1, text: a[i] });
  const n = midA.length; const m = midB.length;
  if (n * m > MAX_DIFF_CELLS) {
    // Too big for a full table: trim common affixes (done) and report the middle as replaced.
    for (let i = 0; i < n; i += 1) ops.push({ type: 'del', a: start + i + 1, text: midA[i] });
    for (let j = 0; j < m; j += 1) ops.push({ type: 'add', b: start + j + 1, text: midB[j] });
  } else if (n === 0) {
    for (let j = 0; j < m; j += 1) ops.push({ type: 'add', b: start + j + 1, text: midB[j] });
  } else if (m === 0) {
    for (let i = 0; i < n; i += 1) ops.push({ type: 'del', a: start + i + 1, text: midA[i] });
  } else {
    const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i * w + j] = midA[i] === midB[j] ? dp[(i + 1) * w + (j + 1)] + 1
          : Math.max(dp[(i + 1) * w + j], dp[i * w + (j + 1)]);
      }
    }
    let i = 0; let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) { ops.push({ type: 'same', a: start + i + 1, b: start + j + 1, text: midA[i] }); i += 1; j += 1; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + (j + 1)]) { ops.push({ type: 'del', a: start + i + 1, text: midA[i] }); i += 1; }
      else { ops.push({ type: 'add', b: start + j + 1, text: midB[j] }); j += 1; }
    }
    while (i < n) { ops.push({ type: 'del', a: start + i + 1, text: midA[i] }); i += 1; }
    while (j < m) { ops.push({ type: 'add', b: start + j + 1, text: midB[j] }); j += 1; }
  }
  for (let k = 0; k < a.length - endA; k += 1) {
    ops.push({ type: 'same', a: endA + k + 1, b: endB + k + 1, text: a[endA + k] });
  }
  const added = ops.filter((o) => o.type === 'add').length;
  const removed = ops.filter((o) => o.type === 'del').length;
  const same = ops.filter((o) => o.type === 'same').length;
  return {
    ok: true, ops, stats: { added, removed, same, linesA: a.length, linesB: b.length, identical: added === 0 && removed === 0 },
  };
}

/* ----------------------------------------------------------------- Color -- */

function parseHex(value) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(asText(value).trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), hex: `#${h.toLowerCase()}` };
}

function luminance({ r, g, b }) {
  const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(l1, l2) {
  const hi = Math.max(l1, l2); const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255; const gn = g / 255; const bn = b / 255;
  const max = Math.max(rn, gn, bn); const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0; let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function color(input = {}) {
  const a = parseHex(input.a || '#00c6ff');
  const b = parseHex(input.b || '#0b1218');
  if (!a) return fail('First colour is not hex - use #rgb or #rrggbb.');
  if (!b) return fail('Second colour is not hex - use #rgb or #rrggbb.');
  const la = luminance(a); const lb = luminance(b);
  const ratio = contrastRatio(la, lb);
  const fmt = (c, l) => ({
    hex: c.hex, rgb: `rgb(${c.r}, ${c.g}, ${c.b})`, hsl: (() => { const s = rgbToHsl(c); return `hsl(${s.h}, ${s.s}%, ${s.l}%)`; })(),
    luminance: Math.round(l * 10000) / 10000,
  });
  const onWhite = contrastRatio(la, 1);
  const onBlack = contrastRatio(la, 0);
  return {
    ok: true,
    a: { ...fmt(a, la), onWhite: Math.round(onWhite * 100) / 100, onBlack: Math.round(onBlack * 100) / 100, textOnWhite: onWhite >= 4.5, textOnBlack: onBlack >= 4.5 },
    b: fmt(b, lb),
    contrast: Math.round(ratio * 100) / 100,
    wcag: { aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5 },
  };
}

/* ----------------------------------------------------------------- Regex -- */

const REGEX_WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
try {
  const { pattern, flags, text } = workerData;
  const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
  const matches = [];
  let m;
  let guard = 0;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === '') re.lastIndex += 1;
    matches.push({ match: m[0], index: m.index, end: m.index + m[0].length, groups: m.slice(1).map((g) => g === undefined ? null : g), named: m.groups || null });
    if (++guard >= 5000) { parentPort.postMessage({ ok: false, error: 'Stopped after 5000 matches.' }); process.exit(0); }
    if (re.lastIndex > text.length) break;
  }
  parentPort.postMessage({ ok: true, matches, count: matches.length });
} catch (err) {
  parentPort.postMessage({ ok: false, error: err.message });
}`;

function regex(input = {}) {
  const pattern = asText(input.pattern);
  const text = asText(input.text);
  if (!pattern) return Promise.resolve(fail('Enter a pattern.'));
  if (pattern.length > MAX_REGEX_PATTERN) return Promise.resolve(fail(`Pattern is longer than ${MAX_REGEX_PATTERN} characters.`));
  if (text.length > MAX_REGEX_TEXT) return Promise.resolve(fail(`Test text is larger than ${Math.round(MAX_REGEX_TEXT / 1024)} KB.`));
  const flagsRaw = asText(input.flags).replace(/[^gimsuy]/g, '');
  const flags = [...new Set(flagsRaw.split(''))].filter((f) => f !== 'g' && f !== 'y').join('');
  try {
    // Syntax check on this thread first so a bad pattern reports immediately.
    // eslint-disable-next-line no-new
    new RegExp(pattern, flags);
  } catch (err) {
    return Promise.resolve(fail(err.message));
  }
  return new Promise((resolve) => {
    let settled = false;
    let worker;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { worker.terminate(); } catch { /* already gone */ }
      resolve(res);
    };
    const timer = setTimeout(() => finish(fail(`Pattern took longer than ${REGEX_TIMEOUT_MS} ms - possible catastrophic backtracking.`)), REGEX_TIMEOUT_MS);
    try {
      worker = new Worker(REGEX_WORKER, { eval: true, workerData: { pattern, flags, text } });
      worker.on('message', (msg) => finish(msg && typeof msg === 'object' ? msg : fail('worker returned nothing')));
      worker.on('error', (err) => finish(fail(err.message)));
      worker.on('exit', (code) => { if (!settled && code !== 0) finish(fail(`regex worker exited ${code}`)); });
    } catch (err) {
      finish(fail(err.message));
    }
  });
}

/* -------------------------------------------------------------- dispatch -- */

const TOOLS = ['json', 'base64', 'url', 'hash', 'uuid', 'jwt', 'timestamp', 'case', 'diff', 'color', 'regex'];

async function run(tool, input) {
  const name = asText(tool);
  if (!TOOLS.includes(name)) return fail(`Unknown tool "${name}"`);
  try {
    switch (name) {
      case 'json': return json(input || {});
      case 'base64': return base64(input || {});
      case 'url': return url(input || {});
      case 'hash': return hash(input || {});
      case 'uuid': return uuid(input || {});
      case 'jwt': return jwt(input || {});
      case 'timestamp': return timestamp(input || {});
      case 'case': return caseConvert(input || {});
      case 'diff': return diff(input || {});
      case 'color': return color(input || {});
      case 'regex': return await regex(input || {});
      default: return fail(`Unknown tool "${name}"`);
    }
  } catch (err) {
    return fail(err.message);
  }
}

module.exports = {
  TOOLS, run, json, base64, url, hash, uuid, jwt, timestamp, caseConvert, diff, color, regex,
  splitWords, locateJsonError, scanJsonError, splitLines, contrastRatio, luminance, parseHex, HASH_ALGOS,
};
