// Runs src/**/*.test.tsx under `node --test`. Node cannot strip JSX, so each file is loaded through
// Vite's SSR transform; the node:test cases it declares register with this process's test runner.
import { globSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const files = globSync('src/**/*.test.tsx', { cwd: root }).sort();
if (!files.length) throw new Error('No src/**/*.test.tsx files found');
const vite = await createServer({ root, configLoader: 'runner', cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  for (const file of files) await vite.ssrLoadModule('/' + file);
} finally { await vite.close(); }
