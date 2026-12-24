#!/usr/bin/env node
'use strict';
/* ProGramerly - fetch the Electron binary after install
   Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

   Electron 45 no longer ships a package postinstall that downloads the
   runtime; its own install.js is exposed as the `install-electron` bin.
   This project's postinstall runs it once when the devDependency is present,
   so `npm install` (and CI's `npm ci`) still leave a runnable
   node_modules/electron/dist for `npm start` and the Playwright UI checks.

   Skips cleanly when electron is absent (production install) or when
   ELECTRON_SKIP_BINARY_DOWNLOAD=1 is set. electron/install.js itself exits 0
   immediately when the binary is already in place. */

const fs = require('node:fs');
const path = require('node:path');

const installer = path.join(__dirname, '..', 'node_modules', 'electron', 'install.js');
if (!fs.existsSync(installer)) process.exit(0);
if (process.env.ELECTRON_SKIP_BINARY_DOWNLOAD === '1') process.exit(0);
require(installer);
