'use strict';
/* ProGramerly - Toolbox: the everyday developer utilities, offline
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   PGApps.toolbox mounts eleven small tools over one boxed IPC call
   (devtools:run -> src/main/services/devtools.js): JSON, Base64, URL, Hash,
   UUID / tokens, JWT, Timestamp, Case, Diff, Regex and Colour. Everything is
   computed on this machine; nothing leaves it. No inline style attributes -
   this renderer runs under style-src 'self'. */

(() => {
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const S = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    box: S('<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'),
    copy: S('<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h9"/>'),
    play: S('<path d="M7 4l13 8-13 8z"/>'),
    clear: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    swap: S('<path d="M7 7h11l-3-3M17 17H6l3 3"/>'),
  };

  const TOOLS = [
    { id: 'json', name: 'JSON', hint: 'Format, minify, validate', glyph: '{ }' },
    { id: 'base64', name: 'Base64', hint: 'Encode and decode UTF-8', glyph: 'b64' },
    { id: 'url', name: 'URL', hint: 'Percent-encode and decode', glyph: '%' },
    { id: 'hash', name: 'Hash', hint: 'SHA-256, SHA-512, SHA-1, MD5', glyph: '#' },
    { id: 'uuid', name: 'UUID & tokens', hint: 'UUID v4 and random tokens', glyph: 'id' },
    { id: 'jwt', name: 'JWT', hint: 'Decode header, payload, expiry', glyph: 'jwt' },
    { id: 'timestamp', name: 'Timestamp', hint: 'Epoch, ISO, local, relative', glyph: 'ts' },
    { id: 'case', name: 'Case', hint: 'camel, snake, kebab, CONSTANT', glyph: 'Aa' },
    { id: 'diff', name: 'Diff', hint: 'Line-by-line text comparison', glyph: '+/-' },
    { id: 'regex', name: 'Regex', hint: 'Test with groups and timeout', glyph: '.*' },
    { id: 'color', name: 'Colour', hint: 'Hex, RGB, HSL, WCAG contrast', glyph: '#' },
  ];

  /* Inputs survive tab switches and re-opens for the length of the session. */
  const store = {
    json: { text: '{\n  "name": "progamerly",\n  "version": "4.0.0",\n  "toolkit": ["git", "forge", "tasks", "toolbox"]\n}', indent: '2', sort: false },
    base64: { text: 'Hello, developer!', mode: 'encode', urlSafe: false },
    url: { text: 'https://example.com/a b?q=hello world&x=1', mode: 'encode', full: false },
    hash: { text: 'hello', algo: 'sha256', format: 'hex' },
    uuid: { kind: 'uuid', count: '1', bytes: '24', upper: false },
    jwt: { token: '' },
    timestamp: { value: '' },
    case: { text: 'helloWorldAgain', style: 'snake' },
    diff: { a: 'const greeting = "hello";\nconsole.log(greeting);', b: 'const greeting = "hello world";\nconsole.info(greeting);\nexport {};' },
    regex: { pattern: '(?<word>[a-z]+)-(\\d+)', flags: 'gi', text: 'item-12 and SKU-345 and none' },
    color: { a: '#00c6ff', b: '#0b1218' },
  };
  const results = {};

  async function copyText(text) {
    const s = String(text == null ? '' : text);
    try { await navigator.clipboard.writeText(s); return true; }
    catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = s; ta.setAttribute('readonly', '');
        ta.className = 'tb-clip-proxy';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch { return false; }
    }
  }

  const outBox = (id, value, extra = '') => `<div class="tb-outwrap"><textarea class="tk-area tb-mono" id="${id}" readonly spellcheck="false" placeholder="Result appears here.">${esc(value || '')}</textarea><button class="btn ghost" data-copy="${id}" title="Copy result">${I.copy}Copy</button>${extra}</div>`;

  function panelFor(tool) {
    const s = store[tool];
    switch (tool) {
      case 'json':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Indent</span><select class="tk-select" id="tbIndent"><option value="2"${s.indent === '2' ? ' selected' : ''}>2 spaces</option><option value="4"${s.indent === '4' ? ' selected' : ''}>4 spaces</option><option value="0"${s.indent === '0' ? ' selected' : ''}>minified</option></select></label>
            <label class="check inline"><input type="checkbox" id="tbSort"${s.sort ? ' checked' : ''} /><span>Sort keys</span></label>
            <span class="tb-spacer"></span>
            <button class="btn ghost" data-act="clear">${I.clear}Clear</button>
            <button class="btn primary" id="tbRun">${I.play}Format</button>
          </div>
          <textarea class="tk-area tb-mono tb-in" id="tbIn" spellcheck="false" placeholder="Paste JSON here.">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.json ? results.json.output : '')}`;
      case 'base64':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Mode</span><select class="tk-select" id="tbMode"><option value="encode"${s.mode === 'encode' ? ' selected' : ''}>Encode</option><option value="decode"${s.mode === 'decode' ? ' selected' : ''}>Decode</option></select></label>
            <label class="check inline"><input type="checkbox" id="tbUrlSafe"${s.urlSafe ? ' checked' : ''} /><span>URL-safe (no padding)</span></label>
            <span class="tb-spacer"></span>
            <button class="btn primary" id="tbRun">${I.play}Run</button>
          </div>
          <textarea class="tk-area tb-mono tb-in" id="tbIn" spellcheck="false" placeholder="Text or Base64.">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.base64 ? results.base64.output : '')}`;
      case 'url':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Mode</span><select class="tk-select" id="tbMode"><option value="encode"${s.mode === 'encode' ? ' selected' : ''}>Encode</option><option value="decode"${s.mode === 'decode' ? ' selected' : ''}>Decode</option></select></label>
            <label class="check inline"><input type="checkbox" id="tbFull"${s.full ? ' checked' : ''} /><span>Full URI (keep :/?#&amp;=)</span></label>
            <span class="tb-spacer"></span>
            <button class="btn primary" id="tbRun">${I.play}Run</button>
          </div>
          <textarea class="tk-area tb-mono tb-in" id="tbIn" spellcheck="false" placeholder="Text or encoded URL.">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.url ? results.url.output : '')}`;
      case 'hash':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Algorithm</span><select class="tk-select" id="tbAlgo">${['sha256', 'sha512', 'sha1', 'md5', 'sha3-256', 'sha3-512'].map((a) => `<option value="${a}"${s.algo === a ? ' selected' : ''}>${a.toUpperCase()}</option>`).join('')}</select></label>
            <label class="tb-opt"><span>Format</span><select class="tk-select" id="tbFormat"><option value="hex"${s.format === 'hex' ? ' selected' : ''}>hex</option><option value="base64"${s.format === 'base64' ? ' selected' : ''}>base64</option></select></label>
            <span class="tb-spacer"></span>
            <button class="btn primary" id="tbRun">${I.play}Hash</button>
          </div>
          <textarea class="tk-area tb-mono tb-in" id="tbIn" spellcheck="false" placeholder="Text to hash.">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.hash ? results.hash.output : '', '<button class="btn ghost" data-copy-other="hex" title="Copy hex">hex</button><button class="btn ghost" data-copy-other="base64" title="Copy base64">b64</button>')}`;
      case 'uuid':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Kind</span><select class="tk-select" id="tbKind"><option value="uuid"${s.kind === 'uuid' ? ' selected' : ''}>UUID v4</option><option value="token"${s.kind === 'token' ? ' selected' : ''}>Random token</option></select></label>
            <label class="tb-opt"><span>Count</span><input class="tk-input tb-num" id="tbCount" type="number" min="1" max="100" value="${esc(s.count)}" /></label>
            <label class="tb-opt" id="tbBytesWrap"${s.kind === 'token' ? '' : ' hidden'}><span>Bytes</span><input class="tk-input tb-num" id="tbBytes" type="number" min="8" max="64" value="${esc(s.bytes)}" /></label>
            <label class="check inline" id="tbUpperWrap"${s.kind === 'uuid' ? '' : ' hidden'}><input type="checkbox" id="tbUpper"${s.upper ? ' checked' : ''} /><span>Uppercase</span></label>
            <span class="tb-spacer"></span>
            <button class="btn primary" id="tbRun">${I.play}Generate</button>
          </div>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.uuid ? results.uuid.output : '')}`;
      case 'jwt':
        return `
          <div class="tb-row"><span class="tb-note">Decoding only - the signature is never verified here. Never trust a token just because it decoded.</span><span class="tb-spacer"></span><button class="btn ghost" data-act="clear">${I.clear}Clear</button><button class="btn primary" id="tbRun">${I.play}Decode</button></div>
          <textarea class="tk-area tb-mono tb-in tb-in-sm" id="tbIn" spellcheck="false" placeholder="Paste a JWT (with or without the Bearer prefix).">${esc(s.token)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          <div class="tb-result" id="tbOut"></div>`;
      case 'timestamp':
        return `
          <div class="tb-row">
            <input class="tk-input tb-grow" id="tbIn" type="text" value="${esc(s.value)}" placeholder="Epoch seconds, milliseconds or a date - leave empty for now" />
            <button class="btn ghost" data-act="now">Now</button>
            <button class="btn primary" id="tbRun">${I.play}Convert</button>
          </div>
          <div class="tb-status" id="tbStatus"></div>
          <div class="tb-result" id="tbOut"></div>`;
      case 'case':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Style</span><select class="tk-select" id="tbStyle">${['camel', 'pascal', 'snake', 'kebab', 'constant', 'dot', 'title', 'sentence', 'lower', 'upper'].map((x) => `<option value="${x}"${s.style === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
            <span class="tb-spacer"></span>
            <button class="btn primary" id="tbRun">${I.play}Convert</button>
          </div>
          <textarea class="tk-area tb-mono tb-in tb-in-sm" id="tbIn" spellcheck="false" placeholder="Paste an identifier or phrase.">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          ${outBox('tbOut', results.case ? results.case.output : '')}`;
      case 'diff':
        return `
          <div class="tb-row"><span class="tb-note">Line-by-line comparison (LCS). Up to 2000 lines per side.</span><span class="tb-spacer"></span><button class="btn ghost" data-act="swap">${I.swap}Swap</button><button class="btn primary" id="tbRun">${I.play}Compare</button></div>
          <div class="tb-two">
            <textarea class="tk-area tb-mono tb-in tb-in-sm" id="tbInA" spellcheck="false" placeholder="Original text">${esc(s.a)}</textarea>
            <textarea class="tk-area tb-mono tb-in tb-in-sm" id="tbInB" spellcheck="false" placeholder="Changed text">${esc(s.b)}</textarea>
          </div>
          <div class="tb-status" id="tbStatus"></div>
          <div class="tb-result tb-diff" id="tbOut"></div>`;
      case 'regex':
        return `
          <div class="tb-row">
            <span class="tb-slash">/</span><input class="tk-input tb-grow tb-mono" id="tbPattern" type="text" value="${esc(s.pattern)}" placeholder="pattern" spellcheck="false" /><span class="tb-slash">/</span>
            <input class="tk-input tb-flags tb-mono" id="tbFlags" type="text" value="${esc(s.flags)}" placeholder="gi" spellcheck="false" />
            <button class="btn primary" id="tbRun">${I.play}Test</button>
          </div>
          <textarea class="tk-area tb-mono tb-in tb-in-sm" id="tbIn" spellcheck="false" placeholder="Test text">${esc(s.text)}</textarea>
          <div class="tb-status" id="tbStatus"></div>
          <div class="tb-result" id="tbOut"></div>`;
      case 'color':
        return `
          <div class="tb-row">
            <label class="tb-opt"><span>Foreground</span><span class="tb-colorpair"><input type="color" id="tbPickA" value="${esc(s.a)}" /><input class="tk-input tb-mono tb-hex" id="tbInA" type="text" value="${esc(s.a)}" /></span></label>
            <label class="tb-opt"><span>Background</span><span class="tb-colorpair"><input type="color" id="tbPickB" value="${esc(s.b)}" /><input class="tk-input tb-mono tb-hex" id="tbInB" type="text" value="${esc(s.b)}" /></span></label>
            <span class="tb-spacer"></span>
            <button class="btn ghost" data-act="swap">${I.swap}Swap</button>
            <button class="btn primary" id="tbRun">${I.play}Check</button>
          </div>
          <div class="tb-status" id="tbStatus"></div>
          <div class="tb-result" id="tbOut"></div>`;
      default:
        return '<p class="empty">Unknown tool.</p>';
    }
  }

  function renderResult(tool, r) {
    if (!r) return '';
    if (!r.ok) return `<div class="tb-err"><b>${esc(r.error && r.error.message ? r.error.message : r.error || 'Failed')}</b>${r.error && r.error.line ? `<small>Line ${esc(r.error.line)}, column ${esc(r.error.column)}</small>` : ''}</div>`;
    switch (tool) {
      case 'jwt': {
        const claims = r.claims || {};
        const rows = [];
        for (const k of ['exp', 'iat', 'nbf', 'auth_time']) {
          if (claims[k]) rows.push(`<div><span>${k}</span><b>${esc(claims[k].iso || claims[k].epoch)}</b><small>${esc(claims[k].epoch)}</small></div>`);
        }
        if (claims.expired !== undefined) rows.push(`<div><span>status</span><b class="${claims.expired ? 'bad' : 'good'}">${claims.expired ? `expired ${Math.abs(claims.expiresInSeconds)}s ago` : `valid for ${claims.expiresInSeconds}s`}</b></div>`);
        if (claims.notBefore) rows.push('<div><span>nbf</span><b class="bad">not valid yet</b></div>');
        return `<div class="tb-two">
          <div><h4>Header <small>alg ${esc(r.alg)}</small></h4><pre class="tb-pre">${esc(JSON.stringify(r.header, null, 2))}</pre></div>
          <div><h4>Payload</h4><pre class="tb-pre">${esc(JSON.stringify(r.payload, null, 2))}</pre></div>
        </div>
        ${rows.length ? `<div class="tb-kv">${rows.join('')}</div>` : ''}
        <p class="tb-warn">${esc(r.note)} Signature: ${esc(r.signature)}.</p>`;
      }
      case 'timestamp': {
        const rows = [['ISO 8601 (UTC)', r.iso], ['UTC', r.utc], ['Local', `${r.local} (${r.timezone})`], ['Epoch seconds', String(r.epochSeconds)], ['Epoch milliseconds', String(r.epochMs)], ['Date', r.dateOnly], ['Time (UTC)', r.timeOnly], ['Relative', r.relative]];
        return `<div class="tb-kv">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
      }
      case 'diff':
        if (r.stats.identical) return `<div class="tb-ok">The two texts are identical (${r.stats.linesA} lines).</div>`;
        return `<div class="tb-diffstats"><span class="add">+${r.stats.added}</span><span class="del">-${r.stats.removed}</span><span>${r.stats.same} unchanged</span></div>
          <div class="tb-diffview">${r.ops.map((o) => `<div class="dl ${o.type}"><i>${o.type === 'add' ? '+' : o.type === 'del' ? '-' : ' '}</i><span>${esc(o.text)}</span></div>`).join('')}</div>`;
      case 'regex':
        if (!r.count) return '<div class="tb-ok">No matches.</div>';
        return `<div class="tb-matchcount">${r.count} match${r.count === 1 ? '' : 'es'}</div>${r.matches.map((m, idx) => `<div class="tb-match"><div class="tb-match-head"><b>#${idx + 1}</b><code>${esc(m.match)}</code><small>index ${esc(m.index)} - ${esc(m.end)}</small></div>${m.groups.length ? `<div class="tb-groups">${m.groups.map((g, gi) => `<span>$${gi + 1} <i>${esc(g == null ? 'undefined' : g)}</i></span>`).join('')}</div>` : ''}${m.named ? `<div class="tb-groups">${Object.entries(m.named).map(([k, v]) => `<span>${esc(k)} <i>${esc(v == null ? 'undefined' : v)}</i></span>`).join('')}</div>` : ''}</div>`).join('')}`;
      case 'color': {
        const row = (label, c) => `<div class="tb-colrow"><span class="tb-swatch" data-hex="${esc(c.hex)}"></span><div><b>${esc(label)}</b><code>${esc(c.hex)}</code><small>${esc(c.rgb)} - ${esc(c.hsl)} - luminance ${esc(c.luminance)}</small></div></div>`;
        return `<div class="tb-colcompare">
          ${row('Foreground', r.a)}${row('Background', r.b)}
          <div class="tb-contrast"><b>${esc(r.contrast)} : 1</b><span>${r.wcag.aaNormal ? 'AA normal text pass' : r.wcag.aaLarge ? 'AA large text only' : 'Fails WCAG AA'}</span></div>
          <div class="tb-badges"><span class="${r.wcag.aaNormal ? 'ok' : 'no'}">AA normal 4.5</span><span class="${r.wcag.aaLarge ? 'ok' : 'no'}">AA large 3.0</span><span class="${r.wcag.aaaNormal ? 'ok' : 'no'}">AAA normal 7.0</span><span class="${r.wcag.aaaLarge ? 'ok' : 'no'}">AAA large 4.5</span></div>
          <p class="tb-note">Foreground on white: ${esc(r.a.onWhite)}:1 - on black: ${esc(r.a.onBlack)}:1</p>
        </div>`;
      }
      default:
        return '';
    }
  }

  const toolbox = {
    async mount(host, h) {
      const api = h.api;
      const focus = h.focus && (typeof h.focus === 'string' ? h.focus : h.focus.tool);
      let tool = TOOLS.some((x) => x.id === focus) ? focus : 'json';

      host.innerHTML = `
        <div class="tk-app tb-app">
          <div class="tk-top">
            <div class="tk-title">${I.box}<b>Toolbox</b><span class="tk-meta">${TOOLS.length} everyday utilities - computed on this machine, offline</span></div>
            <div class="tk-tools"><button class="btn ghost" data-act="copyOut" title="Copy the current result">${I.copy}Copy result</button></div>
          </div>
          <div class="tb-tabs" id="tbTabs" role="tablist">${TOOLS.map((x) => `<button role="tab" class="tb-tab${x.id === tool ? ' on' : ''}" data-tool="${x.id}"><span class="tb-glyph">${esc(x.glyph)}</span><b>${esc(x.name)}</b><small>${esc(x.hint)}</small></button>`).join('')}</div>
          <div class="tb-body" id="tbBody"></div>
        </div>`;
      const root = host.querySelector('.tb-app');
      const $ = (sel) => root.querySelector(sel);

      function setStatus(text, kind = '') {
        const el = $('#tbStatus');
        if (!el) return;
        el.textContent = text || '';
        el.className = `tb-status ${kind}`;
      }

      function wire() {
        const s = store[tool];
        const body = $('#tbBody');
        body.innerHTML = panelFor(tool);
        const syncPickers = () => {
          if (tool !== 'color') return;
          const a = $('#tbPickA'); const b = $('#tbPickB'); const ia = $('#tbInA'); const ib = $('#tbInB');
          if (a && ia && /^#[0-9a-f]{6}$/i.test(ia.value)) a.value = ia.value;
          if (b && ib && /^#[0-9a-f]{6}$/i.test(ib.value)) b.value = ib.value;
        };
        const run = $('#tbRun');
        if (run) run.addEventListener('click', () => execute());
        const input = $('#tbIn');
        if (input && tool !== 'timestamp') input.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && run) { e.preventDefault(); execute(); } });
        root.querySelectorAll('.tb-body [data-copy]').forEach((b) => b.addEventListener('click', async () => {
          const el = root.querySelector(`#${b.dataset.copy}`);
          const text = el && 'value' in el ? el.value : (el ? el.textContent : '');
          if (!text) { h.toast('Nothing to copy yet.', ''); return; }
          const ok = await copyText(text);
          h.toast(ok ? 'Copied to the clipboard.' : 'Could not reach the clipboard.', ok ? 'good' : 'bad');
        }));
        root.querySelectorAll('.tb-body [data-act]').forEach((b) => b.addEventListener('click', () => {
          const act = b.dataset.act;
          if (act === 'clear') {
            if (tool === 'jwt') store.jwt.token = ''; else store[tool].text = '';
            results[tool] = null; wire(); return;
          }
          if (act === 'swap') {
            if (tool === 'diff') { const a = $('#tbInA').value; $('#tbInA').value = $('#tbInB').value; $('#tbInB').value = a; }
            if (tool === 'color') { const a = $('#tbInA').value; $('#tbInA').value = $('#tbInB').value; $('#tbInB').value = a; syncPickers(); }
            return;
          }
          if (act === 'now') { $('#tbIn').value = ''; store.timestamp.value = ''; execute(); }
        }));
        root.querySelectorAll('.tb-body [data-copy-other]').forEach((b) => b.addEventListener('click', async () => {
          const r = results.hash;
          if (!r || !r.ok) return;
          const ok = await copyText(r[b.dataset.copyOther]);
          h.toast(ok ? `Copied ${b.dataset.copyOther}.` : 'Could not reach the clipboard.', ok ? 'good' : 'bad');
        }));
        if (tool === 'uuid') {
          const kind = $('#tbKind');
          kind.addEventListener('change', () => {
            const token = kind.value === 'token';
            $('#tbBytesWrap').hidden = !token;
            $('#tbUpperWrap').hidden = token;
          });
        }
        if (tool === 'color') {
          $('#tbPickA').addEventListener('input', () => { $('#tbInA').value = $('#tbPickA').value; execute(); });
          $('#tbPickB').addEventListener('input', () => { $('#tbInB').value = $('#tbPickB').value; execute(); });
          root.querySelectorAll('.tb-body .tb-swatch').forEach((el) => { el.style.background = el.dataset.hex; });
        }
      }

      function readInputs() {
        const s = store[tool];
        const val = (id) => { const el = root.querySelector(`#${id}`); return el ? el.value : undefined; };
        const checked = (id) => { const el = root.querySelector(`#${id}`); return el ? el.checked : undefined; };
        switch (tool) {
          case 'json': s.text = val('tbIn'); s.indent = val('tbIndent'); s.sort = checked('tbSort'); break;
          case 'base64': s.text = val('tbIn'); s.mode = val('tbMode'); s.urlSafe = checked('tbUrlSafe'); break;
          case 'url': s.text = val('tbIn'); s.mode = val('tbMode'); s.full = checked('tbFull'); break;
          case 'hash': s.text = val('tbIn'); s.algo = val('tbAlgo'); s.format = val('tbFormat'); break;
          case 'uuid': s.kind = val('tbKind'); s.count = val('tbCount'); s.bytes = val('tbBytes'); s.upper = checked('tbUpper'); break;
          case 'jwt': s.token = val('tbIn'); break;
          case 'timestamp': s.value = val('tbIn'); break;
          case 'case': s.text = val('tbIn'); s.style = val('tbStyle'); break;
          case 'diff': s.a = val('tbInA'); s.b = val('tbInB'); break;
          case 'regex': s.pattern = val('tbPattern'); s.flags = val('tbFlags'); s.text = val('tbIn'); break;
          case 'color': s.a = val('tbInA'); s.b = val('tbInB'); break;
          default: break;
        }
        return s;
      }

      function requestFor(s) {
        switch (tool) {
          case 'json': return { text: s.text, indent: Number(s.indent), sortKeys: Boolean(s.sort) };
          case 'base64': return { text: s.text, mode: s.mode, urlSafe: Boolean(s.urlSafe) };
          case 'url': return { text: s.text, mode: s.mode, full: Boolean(s.full) };
          case 'hash': return { text: s.text, algo: s.algo, format: s.format };
          case 'uuid': return { kind: s.kind, count: Number(s.count), bytes: Number(s.bytes), uppercase: Boolean(s.upper) };
          case 'jwt': return { token: s.token };
          case 'timestamp': return { value: s.value };
          case 'case': return { text: s.text, style: s.style };
          case 'diff': return { a: s.a, b: s.b };
          case 'regex': return { pattern: s.pattern, flags: s.flags, text: s.text };
          case 'color': return { a: s.a, b: s.b };
          default: return {};
        }
      }

      async function execute() {
        const s = readInputs();
        const body = $('#tbBody');
        const run = $('#tbRun');
        if (run) run.disabled = true;
        setStatus('Working...');
        try {
          const r = await api.devtools.run(tool, requestFor(s));
          results[tool] = r;
          const textOut = ['json', 'base64', 'url', 'hash', 'uuid', 'case'].includes(tool);
          if (textOut) {
            const out = $('#tbOut');
            if (out) out.value = r.ok ? r.output : '';
            let status = '';
            if (r.ok) {
              if (tool === 'json') status = `${r.type} - ${r.summary} - ${r.bytes} bytes`;
              else if (tool === 'hash') status = `${r.algo} - ${r.bytes} bytes`;
              else if (tool === 'uuid') status = `${r.kind === 'token' ? `${r.bytes} random bytes` : 'RFC 4122 version 4'} - ${(r.ids || r.tokens).length} generated`;
              else if (tool === 'base64') status = `${r.bytesIn} bytes in, ${r.bytesOut} characters out${r.note ? ` - ${r.note}` : ''}`;
              else if (tool === 'url') status = `${r.mode} - ${r.scope}`;
              else if (tool === 'case') status = `${r.count} word${r.count === 1 ? '' : 's'} -> ${r.style}`;
            }
            if (!r.ok) status = r.error && r.error.message ? `${r.error.message}${r.error.line ? ` (line ${r.error.line}, column ${r.error.column})` : ''}` : (r.error || 'Failed');
            setStatus(status, r.ok ? 'good' : 'bad');
          } else {
            const out = $('#tbOut');
            if (out) {
              out.innerHTML = renderResult(tool, r);
              out.className = `tb-result${tool === 'diff' ? ' tb-diff' : ''}`;
              out.querySelectorAll('.tb-swatch').forEach((el) => { el.style.background = el.dataset.hex; });
              out.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
                const el = root.querySelector(`#${b.dataset.copy}`);
                const ok = await copyText(el ? el.value : '');
                h.toast(ok ? 'Copied to the clipboard.' : 'Could not reach the clipboard.', ok ? 'good' : 'bad');
              }));
            }
            setStatus(r.ok ? (tool === 'regex' ? `${r.count} match${r.count === 1 ? '' : 'es'}` : tool === 'diff' && !r.stats.identical ? `+${r.stats.added} -${r.stats.removed}` : '') : '', r.ok ? 'good' : 'bad');
          }
        } catch (err) {
          setStatus(err.message || String(err), 'bad');
        } finally {
          if (run) run.disabled = false;
        }
      }

      root.querySelectorAll('.tb-tab').forEach((b) => b.addEventListener('click', () => {
        if (tool === b.dataset.tool) return;
        try { readInputs(); } catch { /* ignore */ }
        tool = b.dataset.tool;
        root.querySelectorAll('.tb-tab').forEach((x) => x.classList.toggle('on', x.dataset.tool === tool));
        wire();
        // Re-show the last result for this tool, if any.
        const r = results[tool];
        if (r) {
          if (['json', 'base64', 'url', 'hash', 'uuid', 'case'].includes(tool)) { const out = $('#tbOut'); if (out) out.value = r.ok ? r.output : ''; }
          else { const out = $('#tbOut'); if (out) { out.innerHTML = renderResult(tool, r); out.querySelectorAll('.tb-swatch').forEach((el) => { el.style.background = el.dataset.hex; }); } }
        }
      }));

      root.querySelector('[data-act="copyOut"]').addEventListener('click', async () => {
        const out = $('#tbOut');
        let text = '';
        if (out) text = 'value' in out ? out.value : (out.textContent || '');
        if (tool === 'jwt' && results.jwt && results.jwt.ok) text = JSON.stringify({ header: results.jwt.header, payload: results.jwt.payload }, null, 2);
        if (!text) { h.toast('Run something first - there is no result yet.', ''); return; }
        const ok = await copyText(text);
        h.toast(ok ? 'Copied to the clipboard.' : 'Could not reach the clipboard.', ok ? 'good' : 'bad');
      });

      wire();
      if (results[tool]) {
        const r = results[tool];
        if (['json', 'base64', 'url', 'hash', 'uuid', 'case'].includes(tool)) { $('#tbOut').value = r.ok ? r.output : ''; }
        else { $('#tbOut').innerHTML = renderResult(tool, r); root.querySelectorAll('.tb-body .tb-swatch').forEach((el) => { el.style.background = el.dataset.hex; }); }
      }
    },
  };

  window.PGApps = window.PGApps || {};
  window.PGApps.toolbox = toolbox;
})();
