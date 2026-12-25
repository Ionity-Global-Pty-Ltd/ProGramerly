#!/usr/bin/env node
'use strict';
/* ProGramerly - website smoke + visual fit check across phones, tablets and desktops
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Serves docs/ on a local port, opens it in the installed Chrome via
   playwright-core, and verifies every device class:
     - no horizontal overflow, no element wider than the viewport
     - all images load; self-hosted font active
     - touch targets sized for mobile
     - every link/button has a destination / label; anchor hosts are allowed
     - pointer depth + headline glare respond on desktop, off on touch
     - Neumathway answers, action routing and the functional cookie
     - theme toggle and release fallback

   Run: node scripts/visual-check.js   (or: node scripts/site-cli.js visual)
   Screenshots + JSON report -> docs/screenshots/site/ */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

function loadPlaywright() {
  try { return require('playwright-core'); } catch { throw new Error('playwright-core is not installed. Run: npm install'); }
}

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const OUT = path.join(DOCS, 'screenshots', 'site');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};
const DEVICES = [
  { id: 'small-phone-320', label: 'Small phone (320x568)', width: 320, height: 568, dpr: 2, mobile: true, touch: true, ua: UA.android },
  { id: 'galaxy-s23', label: 'Android Galaxy S23 (360x780)', width: 360, height: 780, dpr: 3, mobile: true, touch: true, ua: UA.android },
  { id: 'iphone-se', label: 'iPhone SE (375x667)', width: 375, height: 667, dpr: 2, mobile: true, touch: true, ua: UA.iphone },
  { id: 'iphone-15-pro', label: 'iPhone 15 Pro (393x852)', width: 393, height: 852, dpr: 3, mobile: true, touch: true, ua: UA.iphone },
  { id: 'pixel-7', label: 'Android Pixel 7 (412x915)', width: 412, height: 915, dpr: 2.625, mobile: true, touch: true, ua: UA.android },
  { id: 'ipad-mini', label: 'iPad mini (744x1133)', width: 744, height: 1133, dpr: 2, mobile: true, touch: true, ua: UA.ipad },
  { id: 'ipad-pro', label: 'iPad Pro (1024x1366)', width: 1024, height: 1366, dpr: 2, mobile: false, touch: true, ua: UA.ipad },
  { id: 'laptop', label: 'Laptop (1280x800)', width: 1280, height: 800, dpr: 1, mobile: false, touch: false, ua: UA.desktop },
  { id: 'desktop', label: 'Desktop (1440x900)', width: 1440, height: 900, dpr: 1, mobile: false, touch: false, ua: UA.desktop },
  { id: 'wide', label: 'Wide desktop (1920x1080)', width: 1920, height: 1080, dpr: 1, mobile: false, touch: false, ua: UA.desktop },
];

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        let rel = decodeURIComponent((req.url || '/').split('?')[0]);
        if (rel.endsWith('/')) rel += 'index.html';
        const abs = path.resolve(DOCS, `.${rel}`);
        if (!abs.startsWith(path.resolve(DOCS))) { res.writeHead(403); res.end('forbidden'); return; }
        if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(abs).pipe(res);
      } catch { res.writeHead(500); res.end('error'); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

const ALLOWED_HOSTS = new Set(['www.ionity.co.za', 'github.com', 'mcp.ionity.co.za']);
const ALLOWED_PROTOCOLS = new Set(['mailto:', 'tel:']);

async function checkDevice(browser, url, dev) {
  const fails = [];
  const notes = [];
  const say = (cond, name, detail) => { if (!cond) fails.push(`${name}${detail ? ` - ${detail}` : ''}`); };
  const context = await browser.newContext({
    viewport: { width: dev.width, height: dev.height }, deviceScaleFactor: dev.dpr,
    isMobile: dev.mobile, hasTouch: dev.touch, locale: 'en-ZA', userAgent: dev.ua,
  });
  // Keep the run deterministic and offline: only the local docs server is reachable.
  await context.route('**/*', (route) => {
    try {
      const u = new URL(route.request().url());
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
    } catch { /* ignore */ }
    return route.abort();
  });
  const page = await context.newPage();
  // Headless Chrome reports hover:none even on a desktop viewport; emulate the
  // input capabilities each device class really has so CSS and JS see the truth.
  try {
    const cdp = await context.newCDPSession(page);
    const touch = dev.touch;
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'hover', value: touch ? 'none' : 'hover' },
        { name: 'pointer', value: touch ? 'coarse' : 'fine' },
        { name: 'any-hover', value: touch ? 'none' : 'hover' },
        { name: 'any-pointer', value: touch ? 'coarse' : 'fine' },
      ],
    });
  } catch { /* older browser: the checks still run with native media values */ }
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|github\.com|api\.github/.test(m.text())) consoleErrors.push(m.text()); });

  await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => { const b = document.getElementById('boot'); return !b || b.hidden; }).catch(() => {});
  // load every lazy image, then return to the top
  await page.evaluate(async () => {
    const imgs = [...document.images];
    imgs.forEach((i) => { i.loading = 'eager'; });
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y <= h; y += Math.max(280, innerHeight * 0.7)) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    window.scrollTo(0, 0);
    await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve())));
    await new Promise((r) => setTimeout(r, 150));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  });

  /* ----------------------------------------------------------- layout -- */
  const layout = await page.evaluate(() => {
    const vw = window.innerWidth;
    const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    const offenders = [];
    const els = document.querySelectorAll('body *');
    for (const el of els) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (el.closest('.scroller') && el.closest('.scroller').scrollWidth > el.closest('.scroller').clientWidth) continue;
      if (el.closest('.dome3d-tip')) continue;
      if (r.right > vw + 1.5 || r.left < -1.5) {
        offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
      }
    }
    const imgs = [...document.images].map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }));
    const fontOk = document.fonts ? document.fonts.check('600 16px "Plus Jakarta Sans"') : true;
    return { vw, sw, offenders: offenders.slice(0, 6), imgCount: imgs.length, badImgs: imgs.filter((i) => !i.ok), fontOk };
  });
  say(layout.sw <= layout.vw + 1, 'no horizontal overflow', `scrollWidth ${layout.sw} > viewport ${layout.vw}`);
  if (layout.offenders.length) say(false, 'elements stay inside the viewport', layout.offenders.map((o) => `${o.tag}.${o.cls} [${o.left}..${o.right}]`).join('; '));
  say(layout.badImgs.length === 0, 'all images load', layout.badImgs.map((i) => i.src).join(', '));
  say(layout.fontOk, 'self-hosted Plus Jakarta Sans is active');
  notes.push(`imgs=${layout.imgCount}`);

  /* ------------------------------------------------ interaction: links -- */
  const links = await page.evaluate((allowedHosts) => {
    const out = { badAnchors: [], emptyButtons: [], badHosts: [], hrefHash: [], allowed: [] };
    for (const a of document.querySelectorAll('a')) {
      const raw = a.getAttribute('href');
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (raw == null || raw === '' || raw === '#') { if (raw === '#') out.hrefHash.push(label || a.outerHTML.slice(0, 60)); else out.badAnchors.push(label || a.outerHTML.slice(0, 60)); continue; }
      if (/^#/.test(raw) || !/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) continue; // in-page or relative
      if (/^mailto:/i.test(raw)) { if (!/^mailto:ai@ionity\.today$/i.test(raw)) out.badHosts.push(raw); continue; }
      if (/^tel:/i.test(raw)) { if (raw !== 'tel:+27646999877') out.badHosts.push(raw); continue; }
      try {
        const u = new URL(raw, location.href);
        if (!/^https?:$/.test(u.protocol)) { out.badHosts.push(raw); continue; }
        if (!allowedHosts.includes(u.hostname)) out.badHosts.push(raw);
        else if (u.hostname === 'github.com' && !u.pathname.startsWith('/Ionity-Global-Pty-Ltd/')) out.badHosts.push(raw);
        else out.allowed.push(u.href);
      } catch { out.badHosts.push(raw); }
    }
    for (const b of document.querySelectorAll('button')) {
      const name = (b.getAttribute('aria-label') || b.textContent || b.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      if (!name) out.emptyButtons.push(b.outerHTML.slice(0, 80));
      if (b.type === 'submit' && !b.closest('form')) out.emptyButtons.push('submit outside form: ' + name);
    }
    const ids = new Set([...document.querySelectorAll('[id]')].map((e) => e.id));
    for (const a of document.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      if (id && !ids.has(id)) out.badAnchors.push('missing target #' + id);
    }
    return out;
  }, [...ALLOWED_HOSTS]);
  say(links.badAnchors.length === 0, 'every anchor resolves', links.badAnchors.slice(0, 3).join(' | '));
  say(links.hrefHash.length === 0, 'no dead href="#" links', links.hrefHash.slice(0, 3).join(' | '));
  say(links.emptyButtons.length === 0, 'every button has an accessible name', links.emptyButtons.slice(0, 3).join(' | '));
  say(links.badHosts.length === 0, 'links stay on approved destinations', links.badHosts.slice(0, 4).join(' | '));

  /* ---------------------------------------------------- Neumathway ---- */
  await page.fill('#nmInput', 'commit a branch');
  await page.click('#nmSend');
  await page.waitForFunction(() => document.getElementById('nmOut')?.classList.contains('on'));
  const nm = await page.evaluate(() => ({
    answer: document.getElementById('nmAnswer')?.textContent || '',
    actions: [...document.querySelectorAll('#nmActions a, #nmActions button')].map((a) => a.textContent.trim()),
    meta: document.getElementById('nmMeta')?.textContent || '',
  }));
  say(/Git Workbench/.test(nm.answer), 'Neumathway answers the git question from curated facts', nm.answer.slice(0, 60));
  say(nm.actions.some((x) => /Git Workbench/i.test(x)), 'Neumathway offers a matching action', nm.actions.join(', '));
  say(nm.actions.length > 0 && nm.actions.length <= 4, 'Neumathway keeps actions short', String(nm.actions.length));
  // click the Git action -> opens/focuses the tool, writes a local preference
  await page.click('#nmActions a, #nmActions button');
  const afterAction = await page.evaluate(() => {
    const tool = document.querySelector('.tool[data-tool="git"]');
    const raw = ('; ' + document.cookie).split('; pg_pref=');
    let pref = null;
    if (raw.length > 1) { try { pref = JSON.parse(decodeURIComponent(raw[1].split(';')[0])); } catch { pref = null; } }
    return { open: Boolean(tool && tool.classList.contains('open')), pref };
  });
  say(afterAction.open, 'Neumathway action opens the matching workspace card');
  say(afterAction.pref && afterAction.pref.w && afterAction.pref.w['git-workbench'] >= 1, 'action writes a functional preference weight');
  if (afterAction.pref) {
    say(Object.keys(afterAction.pref).sort().join(',') === 'p,v,w', 'preference cookie holds only p, v and w', Object.keys(afterAction.pref).join(','));
    say(!/[@]|mailto|phone|name/i.test(JSON.stringify(afterAction.pref)), 'preference cookie holds no personal data');
  }
  // greeting falls back gracefully
  await page.fill('#nmInput', 'hello there');
  await page.click('#nmSend');
  const greet = await page.textContent('#nmAnswer');
  say(/Ask me about/i.test(greet || ''), 'greeting returns the help fallback', (greet || '').slice(0, 50));

  /* ------------------------------------------------------ touch targets -- */
  if (dev.touch) {
    const small = await page.evaluate(() => {
      const sel = '.btn, .chip, .os-btns a, .pf-node, .film-sound, .nm-send, .nm-suggest button, .nm-actions a, .nm-actions button, .tool';
      const out = [];
      for (const el of document.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.height < 39.5 || (el.matches('.btn, .os-btns a, .chip, .film-sound, .nm-send, .nm-actions a, .nm-actions button') && r.height < 43.5)) {
          out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      return out.slice(0, 8);
    });
    say(small.length === 0, 'touch targets are at least 44px (40px minimum for chips)', small.join('; '));
  }

  /* ------------------------------------------------- conditional: desktop -- */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(180);
  if (!dev.touch) {
    const tilt = await page.evaluate(() => ({ count: document.querySelectorAll('[data-tilt]').length, h1: !!document.querySelector('h1[data-tilt]') }));
    say(tilt.count >= 8 && tilt.h1, 'pointer-depth blocks are wired', `count=${tilt.count}`);
    const h1 = await page.locator('h1').boundingBox();
    if (h1) {
      await page.mouse.move(h1.x + h1.width * 0.3, h1.y + h1.height * 0.4);
      await page.waitForTimeout(120);
      const g = await page.evaluate(() => ({ gx: document.querySelector('h1').style.getPropertyValue('--gx'), cls: document.querySelector('h1').classList.contains('is-tilting'), rx: document.querySelector('h1').style.getPropertyValue('--rx') }));
      say(Boolean(g.gx) && g.cls && g.rx && g.rx !== '0.00deg', 'headline follows the pointer in 3D with glare', JSON.stringify(g));
    }
    // tool block: inline tilt engine sets a perspective transform
    const tool = page.locator('.tool').first();
    await tool.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const tb = await tool.boundingBox();
    if (tb) {
      await page.mouse.move(tb.x + tb.width * 0.7, tb.y + tb.height * 0.35);
      await page.waitForTimeout(120);
      const tr = await tool.evaluate((el) => ({ t: el.style.transform || getComputedStyle(el).transform, cls: el.classList.contains('tilt'), mx: el.style.getPropertyValue('--mx') }));
      say(/perspective|matrix3d/.test(tr.t) && tr.cls, 'tool blocks tilt in 3D under the pointer', JSON.stringify(tr));
    }
    // preference-driven routing: ask how to download, expect this OS; click sets platform cookie
    await page.fill('#nmInput', 'how do I download');
    await page.click('#nmSend');
    const dl = await page.evaluate(() => ({ answer: document.getElementById('nmAnswer').textContent, actions: [...document.querySelectorAll('#nmActions a')].map((a) => a.textContent.trim()) }));
    const osWord = dev.id === 'desktop' || dev.id === 'laptop' || dev.id === 'wide' ? 'Windows' : 'Windows';
    say(new RegExp(osWord, 'i').test(dl.answer + ' ' + dl.actions.join(' ')), 'download question routes to the desktop platform', dl.actions.join(', '));
    // theme toggle
    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.click('#themeBtn');
    const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    say(before !== after, 'theme toggle switches the colour theme', `${before} -> ${after}`);
    await page.click('#themeBtn');
  } else {
    const t = await page.evaluate(() => ({ touchH1: document.querySelector('h1')?.style.getPropertyValue('--gx') || '', primary: document.getElementById('dlPrimaryLabel')?.textContent || '' }));
    say(!t.touchH1, 'no tilt transform is applied on touch devices');
    if (dev.mobile) say(/Desktop downloads/i.test(t.primary), 'phones are routed to desktop downloads, not a wrong installer', t.primary);
  }

  /* ---------------------------------------------------------- screenshots -- */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  // Keep a curated proof set in the repository; every device is still checked and in the report.
  if (['small-phone-320', 'iphone-15-pro', 'ipad-mini', 'ipad-pro', 'desktop', 'wide'].includes(dev.id)) {
    await page.screenshot({ path: path.join(OUT, `${dev.id}.png`) });
  }

  say(pageErrors.length === 0, 'no uncaught page errors', pageErrors.slice(0, 2).join(' | '));
  say(consoleErrors.length === 0, 'no console errors', consoleErrors.slice(0, 2).join(' | '));

  await context.close();
  return { id: dev.id, label: dev.label, viewport: `${dev.width}x${dev.height}`, dpr: dev.dpr, fails, notes, links: links.allowed.length };
}

async function run() {
  const { chromium } = loadPlaywright();
  const exe = chromePath();
  if (!exe) throw new Error('Chrome/Edge not found; set CHROME_PATH');
  fs.mkdirSync(OUT, { recursive: true });
  const { server, url } = await serve();
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--disable-gpu', '--hide-scrollbars', ...(process.env.CI ? ['--no-sandbox'] : [])] });
  const results = [];
  let total = 0;
  try {
    for (const dev of DEVICES) {
      // eslint-disable-next-line no-await-in-loop
      const r = await checkDevice(browser, url, dev);
      results.push(r);
      const count = r.fails.length; total += count;
      console.log(`\n${dev.label} (${dev.width}x${dev.height} @${dev.dpr}x) - ${count ? `${count} FAIL` : 'OK'} - ${r.notes.join(' ')}`);
      r.fails.forEach((f) => console.log(`   FAIL ${f}`));
    }
    // contract checks on the HTML source itself
    const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
    const contract = [
      [/<link rel="canonical" href="https:\/\/ionity\.digital\/"/.test(html), 'canonical link present'],
      [/application\/ld\+json/.test(html) && /"@type":"SoftwareApplication"/.test(html) && /"@type":"FAQPage"/.test(html), 'structured data: SoftwareApplication + FAQ'],
      [/rel="manifest" href="site\.webmanifest"/.test(html), 'web manifest linked'],
      [/data-tilt=/.test(html), 'tilt blocks present'],
      [/id="neumathway"/.test(html), 'Neumathway panel present'],
      [/Policy 986 AED/.test(html) && /License 900/.test(html) && /MIT/.test(html), 'Policy 986 AED / License 900 / MIT stated'],
      [/Building Tomorrow, Today\./.test(html) && /Proudly South African/.test(html), 'brand sign-off present'],
      [/ai@ionity\.today/.test(html) && /\+27 646 999 877/.test(html), 'contact details present'],
      [/www\.ionity\.co\.za/.test(html), 'www.ionity.co.za present'],
      [/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html) === false, 'no external font links'],
      [/href="https?:\/\/(?:www\.)?ionity\.(?:today|world|fun)|linkedin\.com|orcid\.org|fonts\.googleapis|fonts\.gstatic/.test(html) === false, 'no links to retired or external sites'],
    ];
    console.log('\nsource contract');
    let contractFails = 0;
    for (const [ok, name] of contract) { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) contractFails += 1; }
    total += contractFails;
    const report = { at: new Date().toISOString(), url: 'https://ionity.digital/', devices: results.length, failures: total, contractFails, results };
    fs.writeFileSync(path.join(OUT, 'visual-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`\n${total === 0 ? 'PASS' : 'FAIL'}: ${results.length} devices, ${total} failure(s). Report: docs/screenshots/site/visual-report.json`);
  } finally {
    await browser.close();
    server.close();
  }
  process.exit(total ? 1 : 0);
}

if (require.main === module) run().catch((e) => { console.error('visual-check failed:', e.message); process.exit(2); });
module.exports = { DEVICES };
