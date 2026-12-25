#!/usr/bin/env node
'use strict';
/* ProGramerly - render the uniform brand icon set from the official Ionity node mark
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Uses the official orbital node mark (index.ionity.co.za) over the Ionity dark
   gradient to produce every favicon, PWA and touch icon at exact device sizes.
   Run: node scripts/build-brand-icons.js  (or: node scripts/site-cli.js assets) */

const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const SVG = path.join(DOCS, 'assets', 'img', 'ionity-node-mark.svg');
const ICONS = path.join(DOCS, 'assets', 'icons');
const IMG = path.join(DOCS, 'assets', 'img');

function chromePath() {
  const c = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return c.find((p) => fs.existsSync(p)) || null;
}

async function main() {
  const { chromium } = require('playwright-core');
  const exe = chromePath();
  if (!exe) throw new Error('Chrome/Edge not found; set CHROME_PATH');
  const svg = fs.readFileSync(SVG, 'utf8').replace(/<\?xml[^>]*\?>/, '');
  fs.mkdirSync(ICONS, { recursive: true });
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--disable-gpu'] });
  const page = await browser.newPage();
  const jobs = [
    ['favicon-16.png', 16, 0.14], ['favicon-32.png', 32, 0.13], ['favicon-48.png', 48, 0.12],
    ['icon-120.png', 120, 0.12], ['icon-152.png', 152, 0.12], ['icon-167.png', 167, 0.12],
    ['apple-touch-icon.png', 180, 0.12], ['icon-192.png', 192, 0.12], ['icon-512.png', 512, 0.12],
    ['icon-maskable-512.png', 512, 0.1],
  ];
  for (const [name, size, pad] of jobs) {
    const inner = Math.round(size * (1 - pad * 2));
    const html = `<!doctype html><html><head><style>
      html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#070b10}
      .wrap{width:${size}px;height:${size}px;display:grid;place-items:center;
        background:radial-gradient(120% 120% at 25% 15%,#12304f 0%,#0b1a2b 42%,#070b10 100%)}
      svg{width:${inner}px;height:${inner}px;display:block;filter:drop-shadow(0 0 ${Math.max(1, Math.round(size * 0.02))}px rgba(0,210,255,.35))}
    </style></head><body><div class="wrap">${svg}</div></body></html>`;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(html, { waitUntil: 'load' });
    const out = path.join(ICONS, name);
    await page.screenshot({ path: out, omitBackground: false });
    if (['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].includes(name)) fs.copyFileSync(out, path.join(IMG, 'ionity-' + name));
    console.log(`  ${name} ${size}x${size}`);
  }
  await browser.close();
}

if (require.main === module) main().catch((e) => { console.error('build-brand-icons failed:', e.message); process.exit(1); });
module.exports = { chromePath };
