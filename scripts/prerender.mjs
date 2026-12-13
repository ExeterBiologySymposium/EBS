import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
// seo.config.json lists every page; vite.config.ts builds the same list.
const routes = Object.keys(JSON.parse(await readFile(resolve(root, 'seo.config.json'), 'utf8')).pages);
const serverOut = resolve(root, '.vite-ssr');

await build({ root, configFile: false, plugins: [react()], build: { ssr: 'src/entry-server.tsx', outDir: serverOut, emptyOutDir: true } });
const { render } = await import(pathToFileURL(resolve(serverOut, 'entry-server.js')).href);

for (const route of routes) {
  const output = resolve(root, 'dist', route);
  if (!existsSync(output)) throw new Error(`Missing built route: ${route}`);
  const html = await readFile(output, 'utf8');
  const markup = render(route);
  // vite.config.ts (reactShell) gives every built page an empty root to fill.
  if (!html.includes('<div id="root"></div>')) throw new Error(`Missing empty root in built route: ${route}`);
  await writeFile(output, html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`));
}

await rm(serverOut, { recursive: true, force: true });
await mkdir(resolve(root, 'dist'), { recursive: true });

// Ship the generated public discovery files alongside the page output.
for (const file of ['sitemap.xml', 'robots.txt']) {
  await writeFile(resolve(root, 'dist', file), await readFile(resolve(root, file), 'utf8'));
}
