'use strict';
/**
 * ProGramerly - Forge: project scaffolding
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
 *
 * Create a real project from a curated template, inside the development root,
 * with no network required. Templates are plain functions returning a map of
 * relative path -> UTF-8 content, so the same plan can be inspected, tested
 * and written. Creating a project can initialise git, make the first commit
 * and (for Node stacks, opt-in) install dependencies.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { run } = require('../installer/runner');

let ctx = { root: () => path.join(os.homedir(), 'Development') };
function configure(c) { ctx = { ...ctx, ...(c || {}) }; }

const L = (...lines) => `${lines.join('\n')}\n`;

/* ------------------------------------------------------------ name helpers -- */

function kebab(name) {
  return String(name || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'app';
}

function pkgName(name) {
  const k = kebab(name);
  return /^[a-z]/.test(k) ? k : `app-${k}`;
}

function pyModule(name) {
  const m = kebab(name).replace(/-/g, '_').replace(/[^a-z0-9_]/g, '');
  return /^[a-z_]/.test(m) ? m : `app_${m || 'main'}`;
}

function titleOf(name) {
  return String(name || 'app').replace(/[-_.]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

function safeName(name) {
  const n = String(name || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(n)) return null;
  if (n === '.' || n === '..' || n.endsWith('.')) return null;
  return n;
}

function buildContext(spec = {}) {
  const name = String(spec.name || 'app').trim();
  const description = String(spec.description || '').trim().slice(0, 240) || 'A project scaffolded with ProGramerly Forge.';
  const author = String(spec.author || '').trim().slice(0, 120) || 'Developer';
  const authorEmail = String(spec.authorEmail || '').trim().slice(0, 160);
  return {
    name, pkg: pkgName(name), module: pyModule(name), title: titleOf(name), description, author, authorEmail,
    year: new Date().getFullYear(),
    mit: spec.license === 'MIT',
  };
}

function mitLicense(c) {
  const who = c.authorEmail ? `${c.author} <${c.authorEmail}>` : c.author;
  return L(
    `MIT License`,
    '',
    `Copyright (c) ${c.year} ${who}`,
    '',
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'of this software and associated documentation files (the "Software"), to deal',
    'in the Software without restriction, including without limitation the rights',
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell',
    'copies of the Software, and to permit persons to whom the Software is',
    'furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all',
    'copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,',
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE',
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER',
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,',
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE',
    'SOFTWARE.',
  );
}

function editorConfig() {
  return L(
    'root = true',
    '',
    '[*]',
    'charset = utf-8',
    'end_of_line = lf',
    'insert_final_newline = true',
    'indent_style = space',
    'indent_size = 2',
    'trim_trailing_whitespace = true',
    '',
    '[*.{py,go}]',
    'indent_size = 4',
    '',
    '[Makefile]',
    'indent_style = tab',
  );
}

function common(c, gitignore) {
  return {
    '.gitignore': L(...(gitignore || [])),
    '.editorconfig': editorConfig(),
    ...(c.mit ? { LICENSE: mitLicense(c) } : {}),
  };
}

/* ================================================================ templates */

const TEMPLATES = [
  /* ------------------------------------------------------------ Node CLI */
  {
    id: 'node-cli', name: 'Node CLI', stack: 'Node.js', installable: true,
    blurb: 'ESM command-line app with a library module and node:test suite.',
    tags: ['node', 'cli', 'esm'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, type: 'module',
          bin: { [c.pkg]: './src/cli.js' }, files: ['src'],
          scripts: { start: 'node src/cli.js', test: 'node --test', lint: 'node --check src/cli.js && node --check src/lib.js' },
          engines: { node: '>=18' }, license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
        }, null, 2)}\n`,
        'src/cli.js': L(
          '#!/usr/bin/env node',
          "import { greet } from './lib.js';",
          '',
          'const args = process.argv.slice(2);',
          "if (args.includes('--help') || args.includes('-h')) {",
          `  console.log(${JSON.stringify(`${c.pkg} - ${c.description}`)});`,
          "  console.log('\\nUsage: " + c.pkg + " [name]');",
          '  process.exit(0);',
          '}',
          "const name = args[0] || 'developer';",
          'console.log(greet(name));',
        ),
        'src/lib.js': L(
          'export function greet(name = \'developer\') {',
          `  return \`Hello, \${name}! ${c.title} is ready.\`;`,
          '}',
        ),
        'test/lib.test.js': L(
          "import test from 'node:test';",
          "import assert from 'node:assert/strict';",
          "import { greet } from '../src/lib.js';",
          '',
          "test('greet uses the name it is given', () => {",
          "  assert.match(greet('Ada'), /^Hello, Ada!/);",
          '});',
          '',
          "test('greet defaults to developer', () => {",
          "  assert.match(greet(), /Hello, developer!/);",
          '});',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '## Run', '', '```bash', 'npm start -- Ada', 'npm test', '```'),
        ...common(c, ['node_modules/', 'dist/', '.env', '*.log', '.DS_Store']),
      };
    },
  },

  /* --------------------------------------------------------- TypeScript node */
  {
    id: 'node-ts', name: 'TypeScript Node', stack: 'TypeScript', installable: true,
    blurb: 'Strict TypeScript service with build, dev, start and test scripts.',
    tags: ['node', 'typescript', 'tsc'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, type: 'module',
          scripts: { build: 'tsc -p tsconfig.json', start: 'node dist/src/index.js', dev: 'tsx src/index.ts', test: 'npm run build && node --test dist/test', typecheck: 'tsc --noEmit' },
          engines: { node: '>=18' }, license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
          devDependencies: { '@types/node': '^22.10.0', tsx: '^4.19.2', typescript: '^5.7.2' },
        }, null, 2)}\n`,
        'tsconfig.json': `${JSON.stringify({
          compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', outDir: 'dist', rootDir: '.', strict: true, esModuleInterop: true, skipLibCheck: true, sourceMap: true, declaration: true },
          include: ['src/**/*.ts', 'test/**/*.ts'],
        }, null, 2)}\n`,
        'src/index.ts': L(
          "import { pathToFileURL } from 'node:url';",
          '',
          'export function add(a: number, b: number): number {',
          '  return a + b;',
          '}',
          '',
          'export function main(argv: string[] = process.argv.slice(2)): void {',
          `  const name = argv[0] ?? 'developer';`,
          `  console.log(\`Hello, \${name}! ${c.title} is ready.\`);`,
          '}',
          '',
          'if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {',
          '  main();',
          '}',
        ),
        'test/index.test.ts': L(
          "import test from 'node:test';",
          "import assert from 'node:assert/strict';",
          "import { add } from '../src/index.js';",
          '',
          "test('add sums two numbers', () => {",
          '  assert.equal(add(2, 3), 5);',
          '});',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '## Run', '', '```bash', 'npm install', 'npm run dev -- Ada', 'npm test', 'npm run build', '```'),
        ...common(c, ['node_modules/', 'dist/', '.env', '*.log', '.DS_Store']),
      };
    },
  },

  /* ------------------------------------------------------------ Express API */
  {
    id: 'express-api', name: 'Express API', stack: 'Node.js', installable: true,
    blurb: 'REST API with health check, JSON routes and an HTTP test suite.',
    tags: ['node', 'express', 'api', 'rest'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, type: 'module', private: true,
          scripts: { start: 'node src/server.js', dev: 'node --watch src/server.js', test: 'node --test' },
          engines: { node: '>=18' }, license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
          dependencies: { express: '^4.21.2' },
        }, null, 2)}\n`,
        'src/app.js': L(
          "import express from 'express';",
          '',
          'export function createApp() {',
          '  const app = express();',
          '  app.use(express.json());',
          '',
          "  const items = [{ id: 1, name: 'First item' }];",
          '  let nextId = 2;',
          '',
          "  app.get('/health', (_req, res) => res.json({ ok: true, service: " + JSON.stringify(c.pkg) + " }));",
          "  app.get('/api/items', (_req, res) => res.json(items));",
          "  app.post('/api/items', (req, res) => {",
          "    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';",
          "    if (!name) return res.status(400).json({ error: 'name is required' });",
          '    const item = { id: nextId++, name };',
          '    items.push(item);',
          '    return res.status(201).json(item);',
          '  });',
          "  app.use((_req, res) => res.status(404).json({ error: 'not found' }));",
          '  return app;',
          '}',
        ),
        'src/server.js': L(
          "import { createApp } from './app.js';",
          '',
          'const port = Number(process.env.PORT) || 3000;',
          'const app = createApp();',
          'app.listen(port, () => {',
          `  console.log(\`${c.pkg} listening on http://localhost:\${port}\`);`,
          '});',
        ),
        'test/app.test.js': L(
          "import test from 'node:test';",
          "import assert from 'node:assert/strict';",
          "import { createApp } from '../src/app.js';",
          '',
          'async function withServer(fn) {',
          '  const server = createApp().listen(0);',
          '  await new Promise((resolve) => server.once(\'listening\', resolve));',
          '  const { port } = server.address();',
          '  try { return await fn(`http://127.0.0.1:${port}`); } finally { await new Promise((resolve) => server.close(resolve)); }',
          '}',
          '',
          "test('health responds ok', async () => {",
          '  await withServer(async (base) => {',
          "    const res = await fetch(`${base}/health`);",
          '    assert.equal(res.status, 200);',
          '    assert.equal((await res.json()).ok, true);',
          '  });',
          '});',
          '',
          "test('items can be created and listed', async () => {",
          '  await withServer(async (base) => {',
          "    const created = await fetch(`${base}/api/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Widget' }) });",
          '    assert.equal(created.status, 201);',
          "    const list = await (await fetch(`${base}/api/items`)).json();",
          "    assert.ok(list.some((i) => i.name === 'Widget'));",
          '  });',
          '});',
        ),
        '.env.example': L('PORT=3000'),
        'README.md': L(`# ${c.title}`, '', c.description, '', '## Run', '', '```bash', 'npm install', 'npm run dev', '# GET http://localhost:3000/health', 'npm test', '```', '', 'Endpoints: `GET /health`, `GET /api/items`, `POST /api/items` with `{ "name": "..." }`.'),
        ...common(c, ['node_modules/', '.env', '*.log', '.DS_Store']),
      };
    },
  },

  /* ------------------------------------------------------------ Vite React */
  {
    id: 'vite-react-ts', name: 'Vite + React + TS', stack: 'React', installable: true,
    blurb: 'Modern React single-page app with Vite and TypeScript.',
    tags: ['react', 'vite', 'typescript', 'web', 'spa'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, type: 'module', private: true,
          scripts: { dev: 'vite', build: 'tsc --noEmit && vite build', preview: 'vite preview', test: 'tsc --noEmit' },
          license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
          dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' },
          devDependencies: { '@types/react': '^18.3.12', '@types/react-dom': '^18.3.1', '@vitejs/plugin-react': '^4.3.4', typescript: '^5.7.2', vite: '^6.0.0' },
        }, null, 2)}\n`,
        'index.html': L(
          '<!doctype html>',
          '<html lang="en">',
          '  <head>',
          '    <meta charset="UTF-8" />',
          '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
          `    <title>${c.title}</title>`,
          '  </head>',
          '  <body>',
          '    <div id="root"></div>',
          '    <script type="module" src="/src/main.tsx"></script>',
          '  </body>',
          '</html>',
        ),
        'vite.config.ts': L(
          "import { defineConfig } from 'vite';",
          "import react from '@vitejs/plugin-react';",
          '',
          'export default defineConfig({ plugins: [react()] });',
        ),
        'tsconfig.json': `${JSON.stringify({
          compilerOptions: { target: 'ES2020', useDefineForClassFields: true, lib: ['ES2020', 'DOM', 'DOM.Iterable'], module: 'ESNext', skipLibCheck: true, moduleResolution: 'bundler', allowImportingTsExtensions: true, isolatedModules: true, moduleDetection: 'force', noEmit: true, jsx: 'react-jsx', strict: true },
          include: ['src'],
        }, null, 2)}\n`,
        'src/main.tsx': L(
          "import React from 'react';",
          "import ReactDOM from 'react-dom/client';",
          "import App from './App';",
          "import './styles.css';",
          '',
          "ReactDOM.createRoot(document.getElementById('root')!).render(",
          '  <React.StrictMode>',
          '    <App />',
          '  </React.StrictMode>,',
          ');',
        ),
        'src/App.tsx': L(
          "import { useState } from 'react';",
          '',
          'export default function App() {',
          '  const [count, setCount] = useState(0);',
          '  return (',
          '    <main className="app">',
          `      <h1>${c.title}</h1>`,
          `      <p>${c.description}</p>`,
          '      <button type="button" onClick={() => setCount((n) => n + 1)}>',
          '        Count is {count}',
          '      </button>',
          '    </main>',
          '  );',
          '}',
        ),
        'src/styles.css': L(
          ':root { color-scheme: dark; font-family: system-ui, sans-serif; }',
          'body { margin: 0; background: #0b1218; color: #e9f1f6; }',
          '.app { min-height: 100vh; display: grid; place-content: center; gap: 12px; text-align: center; padding: 24px; }',
          'h1 { margin: 0; font-size: clamp(28px, 5vw, 48px); }',
          'p { margin: 0; color: #9db0bd; }',
          'button { justify-self: center; padding: 10px 18px; border-radius: 999px; border: 1px solid #00c8f0; background: rgba(0,200,240,.12); color: inherit; cursor: pointer; }',
        ),
        'src/vite-env.d.ts': L('/// <reference types="vite/client" />'),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'npm install', 'npm run dev', 'npm run build', '```'),
        ...common(c, ['node_modules/', 'dist/', '.env', '*.log', '.DS_Store']),
      };
    },
  },

  /* --------------------------------------------------------------- Next.js */
  {
    id: 'next-ts', name: 'Next.js', stack: 'Next.js', installable: true,
    blurb: 'Next.js App Router with TypeScript and a starter page.',
    tags: ['next', 'react', 'typescript', 'web', 'ssr'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, private: true,
          scripts: { dev: 'next dev', build: 'next build', start: 'next start', test: 'next build' },
          license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
          dependencies: { next: '^15.1.0', react: '^19.0.0', 'react-dom': '^19.0.0' },
          devDependencies: { '@types/node': '^22.10.0', '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', typescript: '^5.7.2' },
        }, null, 2)}\n`,
        'next.config.mjs': L('/** @type {import(\'next\').NextConfig} */', 'const nextConfig = { reactStrictMode: true };', '', 'export default nextConfig;'),
        'tsconfig.json': `${JSON.stringify({
          compilerOptions: { target: 'ES2017', lib: ['dom', 'dom.iterable', 'esnext'], allowJs: true, skipLibCheck: true, strict: true, noEmit: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler', resolveJsonModule: true, isolatedModules: true, jsx: 'preserve', incremental: true, plugins: [{ name: 'next' }], paths: { '@/*': ['./*'] } },
          include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'], exclude: ['node_modules'],
        }, null, 2)}\n`,
        'next-env.d.ts': L('/// <reference types="next" />', '/// <reference types="next/image-types/global" />', '', '// Generated by Next.js. Keep it in source control.'),
        'app/layout.tsx': L(
          "import type { Metadata } from 'next';",
          "import './globals.css';",
          '',
          `export const metadata: Metadata = { title: ${JSON.stringify(c.title)}, description: ${JSON.stringify(c.description)} };`,
          '',
          'export default function RootLayout({ children }: { children: React.ReactNode }) {',
          '  return (',
          '    <html lang="en">',
          '      <body>{children}</body>',
          '    </html>',
          '  );',
          '}',
        ),
        'app/page.tsx': L(
          'export default function Home() {',
          '  return (',
          '    <main>',
          `      <h1>${c.title}</h1>`,
          `      <p>${c.description}</p>`,
          '    </main>',
          '  );',
          '}',
        ),
        'app/globals.css': L(
          ':root { color-scheme: dark; }',
          'body { margin: 0; font-family: system-ui, sans-serif; background: #0b1218; color: #e9f1f6; }',
          'main { min-height: 100vh; display: grid; place-content: center; gap: 10px; text-align: center; padding: 24px; }',
          'p { color: #9db0bd; margin: 0; }',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'npm install', 'npm run dev', '# http://localhost:3000', 'npm run build', '```'),
        ...common(c, ['node_modules/', '.next/', 'out/', '.env*.local', '*.log', '.DS_Store']),
      };
    },
  },

  /* --------------------------------------------------------------- Electron */
  {
    id: 'electron', name: 'Electron app', stack: 'Electron', installable: true,
    blurb: 'Secure Electron desktop app with contextIsolation and a preload bridge.',
    tags: ['electron', 'desktop', 'node'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, version: '0.1.0', description: c.description, main: 'src/main.js', private: true,
          scripts: { start: 'electron .', test: 'node --test' },
          license: c.mit ? 'MIT' : 'UNLICENSED', author: c.author,
          devDependencies: { electron: '^33.2.0' },
        }, null, 2)}\n`,
        'src/main.js': L(
          "const { app, BrowserWindow, ipcMain } = require('electron');",
          "const path = require('node:path');",
          '',
          'function createWindow() {',
          '  const win = new BrowserWindow({',
          '    width: 1000, height: 700, backgroundColor: \'#0b1218\',',
          '    webPreferences: { preload: path.join(__dirname, \'preload.js\'), contextIsolation: true, nodeIntegration: false, sandbox: true },',
          '  });',
          '  win.loadFile(path.join(__dirname, \'index.html\'));',
          '}',
          '',
          "ipcMain.handle('app:ping', () => ({ ok: true, at: Date.now() }));",
          '',
          "app.whenReady().then(() => {",
          '  createWindow();',
          "  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });",
          '});',
          '',
          "app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });",
        ),
        'src/preload.js': L(
          "const { contextBridge, ipcRenderer } = require('electron');",
          '',
          "contextBridge.exposeInMainWorld('api', {",
          "  ping: () => ipcRenderer.invoke('app:ping'),",
          '  versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },',
          '});',
        ),
        'src/index.html': L(
          '<!doctype html>',
          '<html lang="en">',
          '<head>',
          '  <meta charset="utf-8" />',
          '  <meta http-equiv="Content-Security-Policy" content="default-src \'self\'; style-src \'self\'" />',
          `  <title>${c.title}</title>`,
          '  <link rel="stylesheet" href="styles.css" />',
          '</head>',
          '<body>',
          `  <h1>${c.title}</h1>`,
          `  <p>${c.description}</p>`,
          '  <button id="ping" type="button">Ping main process</button>',
          '  <pre id="out"></pre>',
          '  <script src="renderer.js"></script>',
          '</body>',
          '</html>',
        ),
        'src/renderer.js': L(
          "const out = document.getElementById('out');",
          "document.getElementById('ping').addEventListener('click', async () => {",
          "  const res = await window.api.ping();",
          "  out.textContent = JSON.stringify({ ...res, versions: window.api.versions }, null, 2);",
          '});',
        ),
        'src/styles.css': L(
          'body { font-family: system-ui, sans-serif; background: #0b1218; color: #e9f1f6; padding: 32px; }',
          'button { padding: 10px 16px; border-radius: 999px; border: 1px solid #00c8f0; background: rgba(0,200,240,.12); color: inherit; cursor: pointer; }',
          'pre { margin-top: 16px; color: #9db0bd; }',
        ),
        'test/ping.test.js': L(
          "const test = require('node:test');",
          "const assert = require('node:assert/strict');",
          '',
          "test('package entry points at the main process', () => {",
          "  const pkg = require('../package.json');",
          "  assert.equal(pkg.main, 'src/main.js');",
          '});',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'npm install', 'npm start', 'npm test', '```', '', 'The renderer has no Node access: everything goes through the preload bridge in `src/preload.js`.'),
        ...common(c, ['node_modules/', 'dist/', 'out/', '.env', '*.log', '.DS_Store']),
      };
    },
  },

  /* -------------------------------------------------------- VS Code extension */
  {
    id: 'vscode-ext', name: 'VS Code extension', stack: 'TypeScript', installable: true,
    blurb: 'VS Code extension in TypeScript with a command and status bar item.',
    tags: ['vscode', 'extension', 'typescript'],
    files(c) {
      return {
        'package.json': `${JSON.stringify({
          name: c.pkg, displayName: c.title, description: c.description, version: '0.1.0', publisher: 'your-publisher',
          engines: { vscode: '^1.90.0' }, categories: ['Other'],
          activationEvents: [`onCommand:${c.pkg}.hello`],
          main: './out/extension.js',
          contributes: { commands: [{ command: `${c.pkg}.hello`, title: `${c.title}: Say hello` }] },
          scripts: { compile: 'tsc -p ./', watch: 'tsc -watch -p ./', test: 'npm run compile' },
          devDependencies: { '@types/node': '^22.10.0', '@types/vscode': '^1.90.0', typescript: '^5.7.2' },
          license: c.mit ? 'MIT' : 'UNLICENSED',
        }, null, 2)}\n`,
        'tsconfig.json': `${JSON.stringify({
          compilerOptions: { module: 'commonjs', target: 'ES2022', outDir: 'out', lib: ['ES2022'], sourceMap: true, rootDir: 'src', strict: true, skipLibCheck: true },
          exclude: ['node_modules', '.vscode-test'],
        }, null, 2)}\n`,
        'src/extension.ts': L(
          "import * as vscode from 'vscode';",
          '',
          'export function activate(context: vscode.ExtensionContext) {',
          "  const command = vscode.commands.registerCommand('" + c.pkg + ".hello', () => {",
          `    void vscode.window.showInformationMessage('${c.title}: hello from your extension.');`,
          '  });',
          "  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);",
          `  status.text = '${c.title}';`,
          "  status.command = '" + c.pkg + ".hello';",
          '  status.show();',
          '  context.subscriptions.push(command, status);',
          '}',
          '',
          'export function deactivate() {}',
        ),
        '.vscodeignore': L('.vscode/**', 'src/**', 'node_modules/**', 'tsconfig.json', '**/*.map'),
        'README.md': L(`# ${c.title}`, '', c.description, '', '## Develop', '', '```bash', 'npm install', 'npm run compile', '# Press F5 in VS Code to launch the Extension Development Host', '```'),
        ...common(c, ['node_modules/', 'out/', '*.vsix', '.env', '*.log']),
      };
    },
  },

  /* ------------------------------------------------------------ Static web */
  {
    id: 'static-web', name: 'Static web', stack: 'HTML / CSS / JS', installable: false,
    blurb: 'Zero-build web page with semantic HTML, modern CSS and vanilla JS.',
    tags: ['web', 'html', 'css', 'javascript'],
    files(c) {
      return {
        'index.html': L(
          '<!doctype html>',
          '<html lang="en">',
          '<head>',
          '  <meta charset="utf-8" />',
          '  <meta name="viewport" content="width=device-width, initial-scale=1" />',
          `  <title>${c.title}</title>`,
          '  <link rel="stylesheet" href="styles.css" />',
          '</head>',
          '<body>',
          '  <main>',
          `    <h1>${c.title}</h1>`,
          `    <p>${c.description}</p>`,
          '    <button id="counter" type="button">Clicked 0 times</button>',
          '  </main>',
          '  <script src="app.js"></script>',
          '</body>',
          '</html>',
        ),
        'styles.css': L(
          ':root { color-scheme: dark; font-family: system-ui, sans-serif; }',
          'body { margin: 0; background: #0b1218; color: #e9f1f6; }',
          'main { min-height: 100vh; display: grid; place-content: center; gap: 12px; text-align: center; padding: 24px; }',
          'h1 { margin: 0; font-size: clamp(28px, 6vw, 56px); }',
          'p { margin: 0; color: #9db0bd; }',
          'button { justify-self: center; padding: 10px 18px; border-radius: 999px; border: 1px solid #00c8f0; background: rgba(0,200,240,.12); color: inherit; cursor: pointer; }',
        ),
        'app.js': L(
          'let clicks = 0;',
          "const button = document.getElementById('counter');",
          "button.addEventListener('click', () => {",
          '  clicks += 1;',
          '  button.textContent = `Clicked ${clicks} time${clicks === 1 ? \'\' : \'s\'}`;',
          '});',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', 'Open `index.html` in a browser, or serve the folder:', '', '```bash', 'npx serve .', '```'),
        ...common(c, ['node_modules/', '.DS_Store']),
      };
    },
  },

  /* ------------------------------------------------------------ Python CLI */
  {
    id: 'python-cli', name: 'Python CLI', stack: 'Python', installable: false,
    blurb: 'Installable Python package with src layout, argparse CLI and pytest.',
    tags: ['python', 'cli', 'pytest'],
    files(c) {
      return {
        'pyproject.toml': L(
          '[build-system]',
          'requires = ["setuptools>=68"]',
          'build-backend = "setuptools.build_meta"',
          '',
          '[project]',
          `name = ${JSON.stringify(c.pkg)}`,
          'version = "0.1.0"',
          `description = ${JSON.stringify(c.description)}`,
          'requires-python = ">=3.10"',
          `authors = [{ name = ${JSON.stringify(c.author)} }]`,
          'dependencies = []',
          '',
          '[project.optional-dependencies]',
          'dev = ["pytest>=8"]',
          '',
          '[project.scripts]',
          `${c.pkg} = "${c.module}.cli:main"`,
          '',
          '[tool.setuptools.packages.find]',
          'where = ["src"]',
        ),
        [`src/${c.module}/__init__.py`]: L(`"""${c.title} - ${c.description}"""`, '', '__version__ = "0.1.0"', '', 'from .core import greet', '', '__all__ = ["greet", "__version__"]'),
        [`src/${c.module}/core.py`]: L(
          'def greet(name: str = "developer") -> str:',
          `    return f"Hello, {name}! ${c.title} is ready."`,
        ),
        [`src/${c.module}/cli.py`]: L(
          'import argparse',
          '',
          'from . import __version__',
          'from .core import greet',
          '',
          '',
          'def main(argv: list[str] | None = None) -> int:',
          `    parser = argparse.ArgumentParser(prog="${c.pkg}", description=${JSON.stringify(c.description)})`,
          '    parser.add_argument("name", nargs="?", default="developer", help="who to greet")',
          '    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")',
          '    args = parser.parse_args(argv)',
          '    print(greet(args.name))',
          '    return 0',
          '',
          '',
          'if __name__ == "__main__":',
          '    raise SystemExit(main())',
        ),
        'tests/test_core.py': L(
          'from ' + c.module + ' import greet',
          '',
          '',
          'def test_greet():',
          '    assert greet("Ada").startswith("Hello, Ada!")',
          '',
          '',
          'def test_default_name():',
          '    assert "developer" in greet()',
        ),
        'programerly.tasks.json': `${JSON.stringify({
          tasks: [
            { id: 'test', label: 'Run tests', cmd: 'python -m pytest -q', desc: 'pytest' },
            { id: 'run', label: 'Run CLI', cmd: `python -m ${c.module}.cli Ada`, desc: 'greet Ada' },
          ],
        }, null, 2)}\n`,
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'python -m venv .venv', '# Windows: .venv\\Scripts\\activate   macOS/Linux: source .venv/bin/activate', 'pip install -e ".[dev]"', `${c.pkg} Ada`, 'pytest', '```'),
        ...common(c, ['__pycache__/', '*.py[cod]', '.venv/', 'venv/', 'dist/', 'build/', '*.egg-info/', '.pytest_cache/', '.env']),
      };
    },
  },

  /* ---------------------------------------------------------------- FastAPI */
  {
    id: 'fastapi', name: 'FastAPI', stack: 'Python', installable: false,
    blurb: 'FastAPI service with health and items routes and a TestClient suite.',
    tags: ['python', 'fastapi', 'api', 'rest'],
    files(c) {
      return {
        'pyproject.toml': L(
          '[project]',
          `name = ${JSON.stringify(c.pkg)}`,
          'version = "0.1.0"',
          `description = ${JSON.stringify(c.description)}`,
          'requires-python = ">=3.10"',
          `authors = [{ name = ${JSON.stringify(c.author)} }]`,
          'dependencies = ["fastapi>=0.115", "uvicorn[standard]>=0.32"]',
          '',
          '[project.optional-dependencies]',
          'dev = ["pytest>=8", "httpx>=0.27"]',
          '',
          '[tool.pytest.ini_options]',
          'pythonpath = ["."]',
        ),
        'requirements.txt': L('fastapi>=0.115', 'uvicorn[standard]>=0.32', '', '# dev', 'pytest>=8', 'httpx>=0.27'),
        'app/__init__.py': L(''),
        'app/main.py': L(
          'from fastapi import FastAPI, HTTPException',
          'from pydantic import BaseModel, Field',
          '',
          `app = FastAPI(title=${JSON.stringify(c.title)}, description=${JSON.stringify(c.description)}, version="0.1.0")`,
          '',
          '',
          'class ItemIn(BaseModel):',
          '    name: str = Field(min_length=1, max_length=120)',
          '',
          '',
          'class Item(ItemIn):',
          '    id: int',
          '',
          '',
          'ITEMS: list[Item] = [Item(id=1, name="First item")]',
          '',
          '',
          '@app.get("/health")',
          'def health() -> dict:',
          `    return {"ok": True, "service": ${JSON.stringify(c.pkg)}}`,
          '',
          '',
          '@app.get("/api/items", response_model=list[Item])',
          'def list_items() -> list[Item]:',
          '    return ITEMS',
          '',
          '',
          '@app.post("/api/items", response_model=Item, status_code=201)',
          'def create_item(payload: ItemIn) -> Item:',
          '    item = Item(id=len(ITEMS) + 1, name=payload.name)',
          '    ITEMS.append(item)',
          '    return item',
          '',
          '',
          '@app.get("/api/items/{item_id}", response_model=Item)',
          'def get_item(item_id: int) -> Item:',
          '    for item in ITEMS:',
          '        if item.id == item_id:',
          '            return item',
          '    raise HTTPException(status_code=404, detail="item not found")',
        ),
        'tests/test_app.py': L(
          'from fastapi.testclient import TestClient',
          '',
          'from app.main import app',
          '',
          'client = TestClient(app)',
          '',
          '',
          'def test_health():',
          '    res = client.get("/health")',
          '    assert res.status_code == 200',
          '    assert res.json()["ok"] is True',
          '',
          '',
          'def test_create_item():',
          '    res = client.post("/api/items", json={"name": "Widget"})',
          '    assert res.status_code == 201',
          '    created = res.json()',
          '    assert client.get(f"/api/items/{created[\'id\']}").json()["name"] == "Widget"',
        ),
        'programerly.tasks.json': `${JSON.stringify({
          tasks: [
            { id: 'dev', label: 'Dev server (reload)', cmd: 'python -m uvicorn app.main:app --reload --port 8000', desc: 'http://localhost:8000/docs' },
            { id: 'test', label: 'Run tests', cmd: 'python -m pytest -q', desc: 'pytest' },
          ],
        }, null, 2)}\n`,
        '.env.example': L('PORT=8000'),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'python -m venv .venv', '# Windows: .venv\\Scripts\\activate   macOS/Linux: source .venv/bin/activate', 'pip install -e ".[dev]"', 'uvicorn app.main:app --reload', '# http://localhost:8000/docs', 'pytest', '```'),
        ...common(c, ['__pycache__/', '*.py[cod]', '.venv/', 'venv/', '.pytest_cache/', '*.egg-info/', '.env']),
      };
    },
  },

  /* ------------------------------------------------------------------ Flask */
  {
    id: 'flask', name: 'Flask', stack: 'Python', installable: false,
    blurb: 'Flask app factory with JSON routes and a pytest suite.',
    tags: ['python', 'flask', 'api', 'web'],
    files(c) {
      return {
        'pyproject.toml': L(
          '[project]',
          `name = ${JSON.stringify(c.pkg)}`,
          'version = "0.1.0"',
          `description = ${JSON.stringify(c.description)}`,
          'requires-python = ">=3.10"',
          `authors = [{ name = ${JSON.stringify(c.author)} }]`,
          'dependencies = ["flask>=3.0"]',
          '',
          '[project.optional-dependencies]',
          'dev = ["pytest>=8"]',
          '',
          '[tool.pytest.ini_options]',
          'pythonpath = ["."]',
        ),
        'requirements.txt': L('flask>=3.0', '', '# dev', 'pytest>=8'),
        'app/__init__.py': L(
          'from flask import Flask, jsonify, request',
          '',
          '',
          'def create_app() -> Flask:',
          '    app = Flask(__name__)',
          '    items = [{"id": 1, "name": "First item"}]',
          '',
          '    @app.get("/health")',
          '    def health():',
          `        return jsonify(ok=True, service=${JSON.stringify(c.pkg)})`,
          '',
          '    @app.get("/api/items")',
          '    def list_items():',
          '        return jsonify(items)',
          '',
          '    @app.post("/api/items")',
          '    def create_item():',
          '        data = request.get_json(silent=True) or {}',
          "        name = str(data.get('name', '')).strip()",
          '        if not name:',
          '            return jsonify(error="name is required"), 400',
          '        item = {"id": len(items) + 1, "name": name}',
          '        items.append(item)',
          '        return jsonify(item), 201',
          '',
          '    return app',
        ),
        'run.py': L(
          "from app import create_app",
          '',
          'app = create_app()',
          '',
          'if __name__ == "__main__":',
          '    app.run(host="127.0.0.1", port=5000, debug=True)',
        ),
        'tests/test_app.py': L(
          'from app import create_app',
          '',
          '',
          'def test_health():',
          '    client = create_app().test_client()',
          '    res = client.get("/health")',
          '    assert res.status_code == 200',
          '    assert res.get_json()["ok"] is True',
          '',
          '',
          'def test_create_item():',
          '    client = create_app().test_client()',
          '    res = client.post("/api/items", json={"name": "Widget"})',
          '    assert res.status_code == 201',
          '    assert res.get_json()["name"] == "Widget"',
        ),
        'programerly.tasks.json': `${JSON.stringify({
          tasks: [
            { id: 'dev', label: 'Dev server', cmd: 'python run.py', desc: 'http://localhost:5000' },
            { id: 'test', label: 'Run tests', cmd: 'python -m pytest -q', desc: 'pytest' },
          ],
        }, null, 2)}\n`,
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'python -m venv .venv', '# Windows: .venv\\Scripts\\activate   macOS/Linux: source .venv/bin/activate', 'pip install -e ".[dev]"', 'python run.py', 'pytest', '```'),
        ...common(c, ['__pycache__/', '*.py[cod]', '.venv/', 'venv/', '.pytest_cache/', '*.egg-info/', '.env']),
      };
    },
  },

  /* -------------------------------------------------------------------- Go */
  {
    id: 'go-cli', name: 'Go CLI', stack: 'Go', installable: false,
    blurb: 'Go module with a main package, an internal library and tests.',
    tags: ['go', 'cli'],
    files(c) {
      return {
        'go.mod': L(`module ${c.pkg}`, '', 'go 1.22'),
        'main.go': L(
          'package main',
          '',
          'import (',
          '	"fmt"',
          '	"os"',
          '',
          `	"${c.pkg}/internal/greet"`,
          ')',
          '',
          'func main() {',
          '	name := "developer"',
          '	if len(os.Args) > 1 {',
          '		name = os.Args[1]',
          '	}',
          '	fmt.Println(greet.Hello(name))',
          '}',
        ),
        'internal/greet/greet.go': L(
          'package greet',
          '',
          'import "fmt"',
          '',
          'func Hello(name string) string {',
          `	return fmt.Sprintf("Hello, %s! ${c.title} is ready.", name)`,
          '}',
        ),
        'internal/greet/greet_test.go': L(
          'package greet',
          '',
          'import (',
          '	"strings"',
          '	"testing"',
          ')',
          '',
          'func TestHello(t *testing.T) {',
          '	got := Hello("Ada")',
          '	if !strings.HasPrefix(got, "Hello, Ada!") {',
          '		t.Fatalf("unexpected greeting: %q", got)',
          '	}',
          '}',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'go run . Ada', 'go test ./...', 'go build ./...', '```'),
        ...common(c, ['bin/', 'dist/', '*.exe', '.env', '*.log']),
      };
    },
  },

  /* ------------------------------------------------------------------ Rust */
  {
    id: 'rust-cli', name: 'Rust CLI', stack: 'Rust', installable: false,
    blurb: 'Cargo binary crate with a unit test and argument parsing.',
    tags: ['rust', 'cargo', 'cli'],
    files(c) {
      return {
        'Cargo.toml': L(
          '[package]',
          `name = ${JSON.stringify(c.pkg)}`,
          'version = "0.1.0"',
          'edition = "2021"',
          `description = ${JSON.stringify(c.description)}`,
          `authors = [${JSON.stringify(c.author)}]`,
          `license = ${JSON.stringify(c.mit ? 'MIT' : 'UNLICENSED')}`,
          '',
          '[dependencies]',
        ),
        'src/main.rs': L(
          'fn greet(name: &str) -> String {',
          `    format!("Hello, {}! ${c.title} is ready.", name)`,
          '}',
          '',
          'fn main() {',
          '    let name = std::env::args().nth(1).unwrap_or_else(|| "developer".to_string());',
          '    println!("{}", greet(&name));',
          '}',
          '',
          '#[cfg(test)]',
          'mod tests {',
          '    use super::*;',
          '',
          '    #[test]',
          '    fn greets_by_name() {',
          '        assert!(greet("Ada").starts_with("Hello, Ada!"));',
          '    }',
          '}',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'cargo run -- Ada', 'cargo test', 'cargo build --release', '```'),
        ...common(c, ['target/', '.env', '*.log']),
      };
    },
  },

  /* ------------------------------------------------------------- C++ / CMake */
  {
    id: 'cpp-cmake', name: 'C++ / CMake', stack: 'C++', installable: false,
    blurb: 'C++20 CMake project split into a library header and an executable.',
    tags: ['c++', 'cmake', 'native'],
    files(c) {
      return {
        'CMakeLists.txt': L(
          'cmake_minimum_required(VERSION 3.16)',
          `project(${c.pkg} VERSION 0.1.0 LANGUAGES CXX)`,
          '',
          'set(CMAKE_CXX_STANDARD 20)',
          'set(CMAKE_CXX_STANDARD_REQUIRED ON)',
          'set(CMAKE_CXX_EXTENSIONS OFF)',
          '',
          'add_library(greet src/greet.cpp)',
          'target_include_directories(greet PUBLIC include)',
          '',
          `add_executable(${c.pkg} src/main.cpp)`,
          `target_link_libraries(${c.pkg} PRIVATE greet)`,
        ),
        'include/greet.hpp': L(
          '#pragma once',
          '',
          '#include <string>',
          '',
          'namespace greet {',
          'std::string hello(const std::string& name);',
          '}',
        ),
        'src/greet.cpp': L(
          '#include "greet.hpp"',
          '',
          'namespace greet {',
          'std::string hello(const std::string& name) {',
          `    return "Hello, " + name + "! ${c.title} is ready.";`,
          '}',
          '}',
        ),
        'src/main.cpp': L(
          '#include "greet.hpp"',
          '',
          '#include <iostream>',
          '#include <string>',
          '',
          'int main(int argc, char** argv) {',
          '    std::string name = argc > 1 ? argv[1] : "developer";',
          '    std::cout << greet::hello(name) << \'\\n\';',
          '    return 0;',
          '}',
        ),
        'README.md': L(`# ${c.title}`, '', c.description, '', '```bash', 'cmake -S . -B build', 'cmake --build build', '# Windows: build\\Debug\\' + c.pkg + '.exe   macOS/Linux: ./build/' + c.pkg + ' Ada', '```'),
        ...common(c, ['build/', 'cmake-build-*/', '*.obj', '*.o', '*.exe', '.vs/', '.idea/']),
      };
    },
  },
];

function list() {
  return TEMPLATES.map((t) => ({ id: t.id, name: t.name, stack: t.stack, blurb: t.blurb, tags: t.tags.slice(), installable: Boolean(t.installable) }));
}

function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || null;
}

function plan(spec = {}) {
  const template = getTemplate(String(spec.template || ''));
  if (!template) return { ok: false, error: `Unknown template "${spec.template}"` };
  const name = safeName(spec.name);
  if (!name) return { ok: false, error: 'Project name must start with a letter or digit and use only letters, digits, dots, dashes or underscores (max 64).' };
  const c = buildContext({ ...spec, name });
  const files = template.files(c);
  return { ok: true, template, name, ctx: c, files, paths: Object.keys(files).map((p) => (p.startsWith('.') ? p.slice(1) : p)) };
}

function execGit(args, cwd, timeoutMs = 30000) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, timeout: timeoutMs, windowsHide: true, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) => {
      if (!err) { resolve({ code: 0, stdout: String(stdout || ''), stderr: String(stderr || '') }); return; }
      resolve({ code: err.code === 'ENOENT' ? 127 : (typeof err.code === 'number' ? err.code : 1), stdout: String(stdout || ''), stderr: String(stderr || '') || err.message });
    });
  });
}

async function create(spec = {}, log = () => {}) {
  const p = plan(spec);
  if (!p.ok) return p;
  const root = path.resolve(spec.root || (typeof ctx.root === 'function' ? ctx.root() : ctx.root));
  try { fs.mkdirSync(root, { recursive: true }); } catch (err) { return { ok: false, error: `Cannot create the development root: ${err.message}` }; }
  // Use the real (long on Windows) path so every caller sees one canonical folder.
  let rootReal;
  try { rootReal = fs.realpathSync.native(root); } catch { rootReal = root; }
  const dir = path.join(rootReal, p.name);
  if (fs.existsSync(dir)) return { ok: false, error: `${p.name} already exists in ${rootReal}` };

  log(`Forging ${p.template.name} project "${p.name}" in ${dir}`);
  fs.mkdirSync(dir, { recursive: false });
  const written = [];
  try {
    for (const [rel, content] of Object.entries(p.files)) {
      const abs = path.resolve(dir, rel);
      const relCheck = path.relative(dir, abs);
      if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) throw new Error(`template path escaped the project: ${rel}`);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
      written.push(rel);
    }
    log(`Wrote ${written.length} files`);
  } catch (err) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    return { ok: false, error: `Could not write the project: ${err.message}` };
  }

  const result = {
    ok: true, dir, name: p.name, template: p.template.id, templateName: p.template.name,
    files: written, git: null, install: null, nextSteps: [],
  };

  /* ------------------------------------------------------------------ git */
  if (spec.gitInit !== false) {
    const init = await execGit(['init', '-b', 'main'], dir);
    const init2 = init.code !== 0 && !fs.existsSync(path.join(dir, '.git')) ? await execGit(['init'], dir) : init;
    if (init2.code !== 0) {
      result.git = { ok: false, stage: 'init', error: (init2.stderr || init2.stdout || 'git init failed').trim() };
      log(`git init failed: ${result.git.error}`);
    } else {
      result.git = { ok: true, initialised: true, committed: false };
      log('Initialised git repository (main)');
      if (spec.initialCommit !== false) {
        const add = await execGit(['add', '-A'], dir);
        if (add.code !== 0) {
          result.git.error = (add.stderr || 'git add failed').trim();
        } else {
          let who = await execGit(['config', 'user.name'], dir);
          let mail = await execGit(['config', 'user.email'], dir);
          const identityArgs = [];
          if (!who.stdout.trim() || !mail.stdout.trim()) {
            const c = p.ctx;
            identityArgs.push('-c', `user.name=${c.author}`, '-c', `user.email=${c.authorEmail || `${c.pkg}@localhost`}`);
          }
          const commit = await execGit([...identityArgs, 'commit', '-m', 'Initial commit'], dir);
          if (commit.code === 0) {
            result.git.committed = true;
            result.git.message = 'Initial commit';
            log('Committed: Initial commit');
          } else {
            result.git.error = (commit.stderr || commit.stdout || 'git commit failed').trim().split(/\r?\n/).slice(0, 4).join(' ');
            log(`git commit failed: ${result.git.error}`);
          }
        }
      }
    }
  }

  /* -------------------------------------------------------------- install */
  if (spec.install && p.template.installable) {
    log('Installing dependencies (npm install)...');
    const r = await run('npm install', { cwd: dir, timeoutMs: 10 * 60 * 1000, onLine: (line) => log(`  ${line}`) });
    result.install = { ok: r.code === 0, code: r.code, tool: 'npm' };
    if (r.code !== 0) result.install.error = String(r.output || '').trim().split(/\r?\n/).slice(-3).join(' ');
    log(r.code === 0 ? 'Dependencies installed' : `Dependency install failed (exit ${r.code}) - the project is still created`);
  } else if (spec.install && !p.template.installable) {
    result.install = { ok: false, skipped: true, note: 'This template has no dependency install step.' };
  }

  result.nextSteps = [];
  if (result.git && result.git.committed) result.nextSteps.push('git log -1');
  result.nextSteps.push(`cd ${p.name}`);
  if (p.template.installable && !(result.install && result.install.ok)) result.nextSteps.push('npm install');
  if (p.template.id === 'python-cli') result.nextSteps.push('pip install -e ".[dev]"', `${p.ctx.pkg} Ada`);
  if (p.template.id === 'fastapi' || p.template.id === 'flask') result.nextSteps.push('pip install -e ".[dev]"');
  if (p.template.id === 'rust-cli') result.nextSteps.push('cargo run');
  if (p.template.id === 'go-cli') result.nextSteps.push('go run .');
  if (p.template.id === 'cpp-cmake') result.nextSteps.push('cmake -S . -B build && cmake --build build');
  if (p.template.id === 'vite-react-ts' || p.template.id === 'next-ts' || p.template.id === 'electron') result.nextSteps.push('npm run dev');
  if (p.template.id === 'node-cli') result.nextSteps.push('npm start');
  if (p.template.id === 'node-ts' || p.template.id === 'express-api') result.nextSteps.push('npm run dev');
  if (p.template.id === 'static-web') result.nextSteps.push('open index.html');
  return result;
}

module.exports = {
  configure, list, getTemplate, plan, create, safeName, kebab, pkgName, pyModule, titleOf, buildContext,
  TEMPLATES,
};
