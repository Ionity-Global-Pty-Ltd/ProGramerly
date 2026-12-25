#!/usr/bin/env node
'use strict';
/* ProGramerly - stage the uniform web brand asset pack for the Ionity asset repository
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Collects the device-sized icons, official Ionity marks, the ProGramerly social
   card, the web manifest and a machine-readable ASSET-MANIFEST.json into
   dist/programerly-web-assets/ so the same pack can be committed to
   Ionity-Global-Pty-Ltd/Ionity-assets-2027-foward (brand/products/programerly/).
   Run: node scripts/asset-pack.js */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const ASSETS = path.join(DOCS, 'assets');
const OUT = path.join(ROOT, 'dist', 'programerly-web-assets');

const ICONS = [
  ['icons/favicon-16.png', 16, 'Favicon, browser tab (low DPI)', '1x'],
  ['icons/favicon-32.png', 32, 'Favicon, browser tab / taskbar (standard)', '1x-2x'],
  ['icons/favicon-48.png', 48, 'Favicon, Windows desktop shortcut', '1.5x'],
  ['icons/icon-120.png', 120, 'iPhone home screen (legacy 2x)', '2x'],
  ['icons/icon-152.png', 152, 'iPad / iPad mini home screen', '2x'],
  ['icons/icon-167.png', 167, 'iPad Pro home screen', '2x'],
  ['icons/apple-touch-icon.png', 180, 'iPhone home screen / Safari touch icon', '3x'],
  ['icons/icon-192.png', 192, 'PWA manifest icon (Android, Chrome)', '2x'],
  ['icons/icon-512.png', 512, 'PWA manifest icon, splash, store listing', 'any'],
  ['icons/icon-maskable-512.png', 512, 'PWA maskable icon (safe zone: central 80%)', 'maskable'],
];

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return { width: 0, height: 0 };
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const icons = [];
  for (const [rel, size, use, density] of ICONS) {
    const src = path.join(ASSETS, rel);
    if (!fs.existsSync(src)) throw new Error(`missing icon ${rel} - run node scripts/build-brand-icons.js first`);
    copy(src, path.join(OUT, rel));
    const dim = pngSize(src);
    if (dim.width !== size || dim.height !== size) throw new Error(`${rel} is ${dim.width}x${dim.height}, expected ${size}`);
    icons.push({ file: rel, width: dim.width, height: dim.height, purpose: use, density, bytes: fs.statSync(src).size });
  }
  const logos = [];
  for (const [from, to, use] of [
    ['img/ionity-node-mark.svg', 'logos/ionity-node-mark.svg', 'Official orbital node mark - app icon source and topbar mark'],
    ['ionity-official.png', 'logos/ionity-wordmark.png', 'Official IONITY wordmark (dark backgrounds, footer, corner mark)'],
    ['ionity-official-glow.png', 'logos/ionity-wordmark-glow.png', 'Official IONITY wordmark with glow'],
    ['img/ionity-social-card.png', 'logos/ionity-social-card.png', 'Ionity Global social card 1200x630 (master brand reference)'],
  ]) {
    const src = from.startsWith('img/') ? path.join(ASSETS, from) : path.join(ASSETS, from);
    if (!fs.existsSync(src)) throw new Error(`missing logo ${from}`);
    copy(src, path.join(OUT, to));
    const size = /\.png$/i.test(to) ? pngSize(src) : { width: null, height: null };
    logos.push({ file: to, width: size.width, height: size.height, purpose: use, bytes: fs.statSync(src).size });
  }
  copy(path.join(ASSETS, 'og', 'programerly-card.png'), path.join(OUT, 'og', 'programerly-card.png'));
  const og = { file: 'og/programerly-card.png', ...pngSize(path.join(OUT, 'og', 'programerly-card.png')), purpose: 'Open Graph / Twitter card 1200x630', bytes: fs.statSync(path.join(OUT, 'og', 'programerly-card.png')).size };
  copy(path.join(DOCS, 'site.webmanifest'), path.join(OUT, 'site.webmanifest'));

  const manifest = {
    $schema: 'https://ionity.co.za/schemas/asset-pack.v1.json',
    name: 'ProGramerly web brand pack',
    version: '1.0.0',
    product: 'ProGramerly',
    owner: 'Ionity Global (Pty) Ltd',
    policy: 'Policy 986 AED',
    website: 'https://www.ionity.co.za/',
    productPage: 'https://ionity.digital/',
    contact: 'ai@ionity.today',
    phone: '+27 646 999 877',
    updated: '2026-12-25',
    license: {
      brand: 'Ionity brand assets (name, logos, node mark) remain the exclusive property of Ionity Global (Pty) Ltd. Use is licensed for Ionity products and approved partner material only.',
      product: 'CC BY-NC-SA 4.0 under Policy 986 AED; commercial use covered by the AED 900 Hardware and Software licence.',
      code: 'MIT where stated; third-party components keep their own licences (for example MIT).',
    },
    textureSource: 'Official Ionity orbital node mark (index.ionity.co.za) rendered over the Ionity dark gradient #070b10 -> #0b1a2b.',
    icons,
    logos,
    social: og,
    manifest: { file: 'site.webmanifest', note: 'PWA manifest; start_url /, theme #0b1218, maskable icon included.' },
    deviceMap: {
      cssTokens: { '--ico-xs': '16px', '--ico-sm': '20px', '--ico-md': '26px (24px <=760px)', '--ico-lg': '34px', '--ico-xl': '44px', '--tap': '44px' },
      viewports: [
        { device: 'Small phone', css: '320x568', dpr: 2, icon: 'favicon-32 / apple-touch-icon' },
        { device: 'Android (Galaxy S23, Pixel 7)', css: '360x780 - 412x915', dpr: 2.6-3, icon: 'icon-192 / maskable-512' },
        { device: 'iPhone SE / 15 Pro', css: '375x667 - 393x852', dpr: 2-3, icon: 'icon-120 / apple-touch-icon' },
        { device: 'iPad mini / Pro', css: '744x1133 - 1024x1366', dpr: 2, icon: 'icon-152 / icon-167' },
        { device: 'Laptop / desktop', css: '1280x800 - 1920x1080+', dpr: 1-2, icon: 'favicon-32 / icon-512' },
      ],
      breakpoints: { phone: '<=760px', smallPhone: '<=480px / <=360px', tablet: '761-1180px', desktop: '>1180px' },
      iconFitment: 'All icons use the same mark with 10-14% padding; maskable uses 10% padding inside the central safe zone. UI glyphs share --ico-md across tool, OS and flow surfaces.',
    },
    files: [...icons.map((i) => i.file), ...logos.map((l) => l.file), og.file, 'site.webmanifest', 'ASSET-MANIFEST.json', 'README.md', 'LICENSE.md'],
  };

  const readme = `# ProGramerly web brand pack

Owner: **Ionity Global (Pty) Ltd** | Policy 986 AED | License 900 | All rights reserved | Building Tomorrow, Today. Proudly South African.

Uniform icon, mark and social-card set used by the ProGramerly site (https://ionity.digital/) and desktop product surfaces.

## Contents

- \`icons/\` - favicons (16/32/48), iOS touch icons (120/152/167/180), PWA icons (192/512) and a maskable 512 with safe-zone padding.
- \`logos/\` - official Ionity orbital node mark (SVG) and official IONITY wordmark (standard and glow), plus the Ionity global social card.
- \`og/programerly-card.png\` - 1200x630 ProGramerly social card.
- \`site.webmanifest\` - PWA manifest.
- \`ASSET-MANIFEST.json\` - machine-readable sizes, purposes, density mapping, device viewports and licence terms.

## Icon source

The orbital node mark from index.ionity.co.za is rendered over the Ionity dark gradient (#070b10 to #0b1a2b). Do not recolour or stretch the mark; keep at least 12% clear padding on standard icons and 10% inside the central safe zone for maskable icons.

## Usage map

| Surface | File | Size |
| --- | --- | --- |
| Browser tab | \`icons/favicon-16.png\`, \`icons/favicon-32.png\` | 16, 32 |
| Windows shortcut | \`icons/favicon-48.png\` | 48 |
| iPhone home screen | \`icons/icon-120.png\`, \`icons/apple-touch-icon.png\` | 120, 180 |
| iPad / iPad Pro | \`icons/icon-152.png\`, \`icons/icon-167.png\` | 152, 167 |
| Android / PWA | \`icons/icon-192.png\`, \`icons/icon-512.png\` | 192, 512 |
| Maskable PWA | \`icons/icon-maskable-512.png\` | 512 |
| Social share | \`og/programerly-card.png\` | 1200x630 |
| Topbar / app mark | \`logos/ionity-node-mark.svg\` | scalable |
| Wordmark | \`logos/ionity-wordmark.png\` | 480x144 |

## Licence

- Brand assets: exclusive property of Ionity Global (Pty) Ltd; licensed for Ionity products and approved partner material only.
- ProGramerly is released under CC BY-NC-SA 4.0 under Policy 986 AED; commercial use is covered by the AED 900 Hardware and Software licence (ai@ionity.today).
- Third-party components keep their own licences, for example MIT.
`;
  const license = `ProGramerly web brand pack - licence

Copyright (c) 2018-2026 Ionity Global (Pty) Ltd (formerly Antwerp Designs). All rights reserved. TM.
Governance: Policy 986 AED. Expansion: License 900.

Brand assets (the Ionity name, orbital node mark, wordmark, social card and ProGramerly
mark): exclusive property of Ionity Global (Pty) Ltd. Licensed for use in Ionity products
and approved partner material only; they may not be reused in third-party work without
written permission from ai@ionity.today.

Product artwork and documentation: Creative Commons Attribution-NonCommercial-ShareAlike
4.0 International (CC BY-NC-SA 4.0), governed by Policy 986 AED, with the AED 900 Hardware
and Software licence available for commercial use via ai@ionity.today.

Code samples and scripts: MIT where stated. Third-party components keep their own licences.

Contact: ai@ionity.today | +27 646 999 877 | https://www.ionity.co.za/
Building Tomorrow, Today. Proudly South African.
`;
  fs.writeFileSync(path.join(OUT, 'ASSET-MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT, 'README.md'), readme, 'utf8');
  fs.writeFileSync(path.join(OUT, 'LICENSE.md'), license, 'utf8');
  return { out: OUT, files: manifest.files.length, manifest };
}

if (require.main === module) {
  const res = build();
  console.log(`Asset pack staged: ${res.files} files -> ${path.relative(ROOT, res.out)}`);
}
module.exports = { build, OUT };
