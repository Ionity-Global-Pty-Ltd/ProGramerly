/* ProGramerly - site interactions: pointer depth, magnetic controls and the
   Neumathway panel. Loaded with defer after the inline page script, so the
   release lookup, theme toggle and DOME initialisation are already wired.
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------------------------------------------------------- depth engine */
  function initDepth() {
    var blocks = Array.prototype.slice.call(document.querySelectorAll('[data-tilt]'));
    if (!blocks.length || reduce || !fine) return;
    blocks.forEach(function (el) {
      var max = parseFloat(el.getAttribute('data-tilt')) || 6;
      var raf = 0, last = null;
      function paint() {
        raf = 0;
        if (!last) return;
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var x = Math.max(0, Math.min(1, (last.x - r.left) / r.width));
        var y = Math.max(0, Math.min(1, (last.y - r.top) / r.height));
        el.style.setProperty('--rx', ((0.5 - y) * max).toFixed(2) + 'deg');
        el.style.setProperty('--ry', ((x - 0.5) * max).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        el.style.setProperty('--lift', '-4px');
        el.classList.add('is-tilting');
      }
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        last = { x: e.clientX, y: e.clientY };
        if (!raf) raf = requestAnimationFrame(paint);
      }, { passive: true });
      el.addEventListener('pointerleave', function () {
        last = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--lift', '0px');
      });
    });

    // The hero headline keeps its glare tracking the pointer across the whole hero,
    // not only while the pointer is directly over the letters.
    var h1 = document.querySelector('.hero h1[data-tilt]');
    var hero = h1 && h1.closest('.hero');
    if (h1 && hero) {
      hero.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = h1.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        var y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
        h1.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        h1.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      }, { passive: true });
    }
  }

  /* ----------------------------------------------------- magnetic controls */
  function initMagnetic() {
    if (reduce || !fine) return;
    var els = Array.prototype.slice.call(document.querySelectorAll('.btn, .chip, .os-btns a, .nm-suggest button, .nm-actions a, .nm-actions button'));
    els.forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var x = (e.clientX - r.left) / r.width;
        var y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        if (el.classList.contains('btn')) {
          el.style.setProperty('--tx', ((x - 0.5) * 7).toFixed(1) + 'px');
          el.style.setProperty('--ty', ((y - 0.5) * 5 - 1.5).toFixed(1) + 'px');
        }
      }, { passive: true });
      el.addEventListener('pointerleave', function () {
        el.style.setProperty('--tx', '0px'); el.style.setProperty('--ty', '0px');
      });
    });
  }

  /* ------------------------------------------------- mobile download logic */
  function initMobilePlatform() {
    var ua = navigator.userAgent || '';
    var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    if (!mobile) return;
    var primary = document.getElementById('dlPrimary');
    var label = document.getElementById('dlPrimaryLabel');
    // A phone cannot run the desktop app: lead to the platform cards instead
    // of auto-selecting a desktop installer for the wrong OS.
    var mine = document.querySelector('.os.mine');
    if (mine) mine.classList.remove('mine');
    if (primary) { primary.setAttribute('href', '#downloads'); primary.removeAttribute('target'); }
    if (label) label.textContent = 'Desktop downloads';
    document.documentElement.classList.add('is-mobile');
  }

  /* ------------------------------------------------- Neumathway (client) */
  var PREF_COOKIE = 'pg_pref';
  var PREF_DAYS = 180;

  function readPrefs() {
    var empty = { p: '', w: {}, v: [] };
    try {
      var parts = ('; ' + document.cookie).split('; ' + PREF_COOKIE + '=');
      if (parts.length < 2) return empty;
      var raw = decodeURIComponent(parts[1].split(';')[0]);
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return empty;
      var out = { p: /^(windows|macos|linux)$/.test(obj.p || '') ? obj.p : '', w: {}, v: [] };
      if (obj.w && typeof obj.w === 'object') {
        Object.keys(obj.w).slice(0, 40).forEach(function (k) {
          if (/^[a-z0-9-]{2,40}$/.test(k) && typeof obj.w[k] === 'number' && isFinite(obj.w[k])) out.w[k] = Math.max(0, Math.min(12, obj.w[k]));
        });
      }
      if (Array.isArray(obj.v)) out.v = obj.v.filter(function (x) { return typeof x === 'string' && /^[a-z0-9-]{2,40}$/.test(x); }).slice(0, 6);
      return out;
    } catch (e) { return empty; }
  }
  function writePrefs(p) {
    try {
      var val = encodeURIComponent(JSON.stringify({ p: p.p || '', w: p.w || {}, v: p.v || [] }));
      var secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = PREF_COOKIE + '=' + val + '; Max-Age=' + (PREF_DAYS * 86400) + '; Path=/; SameSite=Lax' + secure;
    } catch (e) { /* cookies disabled - the panel still works without preferences */ }
  }
  function clearPrefs() {
    try { document.cookie = PREF_COOKIE + '=; Max-Age=0; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) { /* ignore */ }
  }
  function devicePlatform() {
    var ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return '';
    if (/Win/i.test(navigator.platform || '') || /Windows/i.test(ua)) return 'windows';
    if (/Mac/i.test(navigator.platform || '') || /Mac OS X|Macintosh/i.test(ua)) return 'macos';
    if (/Linux|X11/i.test(navigator.platform || ua)) return 'linux';
    return '';
  }

  function initNeumathway() {
    var root = document.getElementById('neumathway');
    if (!root || !window.Neumathway || !window.NEUMATHWAY_INDEX) return;
    var NM = window.Neumathway;
    var index = window.NEUMATHWAY_INDEX;
    var form = document.getElementById('nmForm');
    var input = document.getElementById('nmInput');
    var send = document.getElementById('nmSend');
    var suggest = document.getElementById('nmSuggest');
    var out = document.getElementById('nmOut');
    var answerEl = document.getElementById('nmAnswer');
    var actionsEl = document.getElementById('nmActions');
    var metaEl = document.getElementById('nmMeta');
    var current = null;

    function basePrefs() {
      var p = readPrefs();
      if (!p.p) { p.p = devicePlatform(); }
      return p;
    }

    function renderActions(result) {
      actionsEl.innerHTML = '';
      (result.actions || []).forEach(function (a) {
        var el;
        if (a.action === 'reset-prefs') {
          el = document.createElement('button');
          el.type = 'button';
          el.textContent = a.label;
          el.addEventListener('click', function () {
            clearPrefs();
            metaEl.textContent = 'Site preference cleared on this device.';
          });
        } else {
          el = document.createElement('a');
          el.href = a.href;
          el.textContent = a.label;
          if (/^https:\/\//.test(a.href)) { el.target = '_blank'; el.rel = 'noopener noreferrer'; }
          el.addEventListener('click', function () {
            var prefs = basePrefs();
            var next = NM.remember(prefs, current, a.platform || '');
            writePrefs(next);
            if (a.platform) {
              var card = document.querySelector('.os[data-os="' + a.platform + '"]');
              if (card) {
                card.classList.add('nm-flash');
                setTimeout(function () { card.classList.remove('nm-flash'); }, 1800);
                setTimeout(function () { card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }, 60);
              }
            }
            if (a.tool) {
              var tool = document.querySelector('.tool[data-tool="' + a.tool + '"]');
              if (tool) {
                tool.classList.add('open');
                setTimeout(function () { tool.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); tool.focus({ preventScroll: true }); }, 60);
              }
            }
          });
        }
        actionsEl.appendChild(el);
      });
    }

    function ask(text) {
      var q = String(text || '').trim();
      if (!q) { input.focus(); return; }
      var result = NM.query(index, q, basePrefs());
      current = result.fallback ? null : result;
      answerEl.textContent = result.answer;
      renderActions(result);
      out.classList.add('on');
      metaEl.innerHTML = '';
      var mode = document.createElement('span');
      mode.innerHTML = '<b>Neumathway</b> &middot; static index &middot; no model call';
      metaEl.appendChild(mode);
      if (!result.fallback && result.sources && result.sources.length) {
        var s = document.createElement('span');
        s.textContent = 'Sources: ' + result.sources.join(', ');
        metaEl.appendChild(s);
      }
      var reset = document.createElement('button');
      reset.type = 'button'; reset.className = 'nm-reset'; reset.textContent = 'Reset preference';
      reset.addEventListener('click', function () { clearPrefs(); metaEl.textContent = 'Site preference cleared on this device.'; });
      metaEl.appendChild(reset);
    }

    (index.suggestions || []).forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = s;
      b.addEventListener('click', function () { input.value = s; ask(s); });
      suggest.appendChild(b);
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });
    // expose for tests and the CLI docs
    window.NeumathwaySite = { ask: ask, readPrefs: readPrefs, clearPrefs: clearPrefs, devicePlatform: devicePlatform };
  }

  function boot() {
    initMobilePlatform();
    initDepth();
    initMagnetic();
    initNeumathway();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
