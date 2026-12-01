#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'minitool');
const DIST_DIR = path.join(ROOT, 'minitool-dist');
const ZIP_PATH = path.join(ROOT, 'al-brooks-price-action-minitool.zip');

// 1. Clean output directory and previous ZIP (never update stale zip entries)
if (existsSync(DIST_DIR)) {
  rmSync(DIST_DIR, { recursive: true, force: true });
}
if (existsSync(ZIP_PATH)) {
  rmSync(ZIP_PATH, { force: true });
}
mkdirSync(path.join(DIST_DIR, 'assets'), { recursive: true });

// 2. Bundle TypeScript entry into a single classic ES2017/Chrome 61 IIFE script (no type="module", no sourcemap)
await esbuild.build({
  entryPoints: [path.join(SRC_DIR, 'app.ts')],
  outfile: path.join(DIST_DIR, 'assets', 'app.js'),
  bundle: true,
  format: 'iife',
  target: ['es2017', 'chrome61'],
  minify: true,
  sourcemap: false,
  charset: 'utf8',
  legalComments: 'none',
});

// 3. Copy root index.html and Chrome 61 CSS
cpSync(path.join(SRC_DIR, 'index.html'), path.join(DIST_DIR, 'index.html'));
cpSync(path.join(SRC_DIR, 'style.css'), path.join(DIST_DIR, 'assets', 'style.css'));

// 4. Create ZIP compressing the CONTENTS of minitool-dist/ (so index.html is at ZIP root)
execFileSync('python3', [
  '-c',
  `
import os, zipfile
dist = ${JSON.stringify(DIST_DIR)}
out = ${JSON.stringify(ZIP_PATH)}
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(dist):
        dirs.sort()
        files.sort()
        for f in files:
            if f == '.DS_Store' or f.endswith('.map'):
                continue
            full = os.path.join(root, f)
            rel = os.path.relpath(full, dist).replace('\\\\', '/')
            zf.write(full, rel)
print('ZIP_CREATED:', out, os.path.getsize(out))
`,
], { stdio: 'inherit' });

const zipBytes = statSync(ZIP_PATH).size;
console.log(`Built minitool ZIP: ${ZIP_PATH} (${(zipBytes / 1024).toFixed(1)} KB)`);
