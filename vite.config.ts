import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { basename, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clerkBuildDefines } from './scripts/clerk-config.js';

const root = dirname(fileURLToPath(import.meta.url));

// seo.config.json lists every page; scripts/prerender.mjs reads the same list.
const routes = Object.keys(JSON.parse(readFileSync(resolve(root, 'seo.config.json'), 'utf8')).pages);

// Member-only code, as paths under src/ (* matches within one path segment, ** across segments). Every chunk below is written to
// protected-assets/, which only Accepted members can load; verifyLearningSeparation fails the build if
// one of these modules (or anything under src/learning/) ends up in any other chunk. `group` chunks are
// built from exactly these modules; the others are lazily loaded chunks named after their module.
const protectedChunks: { name: string; group?: boolean; modules: string[] }[] = [
  // The dataset library is large, so it loads only on its own page.
  { name: 'learning-datasets', group: true, modules: ['pages/datasets.tsx', 'content/copy/datasets.ts', 'content/copy/dataset-entries.ts', 'learning/datasets/*.ts'] },
  { name: 'learning', group: true, modules: ['pages/events.tsx', 'pages/accepted-account.tsx', 'content/copy/events.ts', 'content/copy/accepted-account.ts'] },
  { name: 'events', modules: ['content/readers/events.tsx'] },
  // The lazy-load entry for pages/accepted-account.tsx, which itself lives in the learning chunk.
  { name: 'accepted-account', modules: [] },
  { name: 'research-document', modules: ['research-document.tsx'] },
];
const separator = String.raw`[\\/]`;
const modulePattern = (modules: string[]) => new RegExp(`src${separator}(?:${modules.map(path => path
  .replace(/[.+?^${}()|[\]\\]/g, '\\$&').split('**').map(part => part.split('/').join(separator).replaceAll('*', String.raw`[^\\/]+`)).join('.+')).join('|')})$`);
const protectedModule = modulePattern([...protectedChunks.flatMap(chunk => chunk.modules), 'learning/**']);
const protectedChunkNames = new Set(protectedChunks.map(chunk => chunk.name));

function reactShell() {
  return {
    name: 'ebs-react-shell',
    enforce: 'pre',
    transformIndexHtml: {
      order: 'pre',
      handler(html: string, ctx: { filename: string }) {
      const page = basename(ctx.filename);
      if (!routes.includes(page)) return html;
      const body = html.match(/<body([^>]*)>[\s\S]*?<\/body>/i);
      if (!body) return html;
      const shell = `<body${body[1]} data-react-page="${page}"><div id="root"></div></body>`;
      return html
        .replace(body[0], shell)
        .replace('</head>', '<script type="module" src="/src/main.tsx"></script></head>');
      }
    }
  };
}

function verifyLearningSeparation(): Plugin {
  return { name: 'verify-learning-separation', generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      // src/learning/ holds member-only content modules (such as the dataset library catalog).
      if (chunk.type === 'chunk' && chunk.moduleIds.some(id => protectedModule.test(id)) && !chunk.fileName.startsWith('protected-assets/')) {
        throw new Error('Protected learning content escaped its authenticated asset namespace.');
      }
      // Server modules hold member page content and storage code; they must never reach the browser.
      if (chunk.type === 'chunk' && chunk.moduleIds.some(id => /^(?:server|api)[\\/]/.test(relative(root, id)))) {
        throw new Error(`Server-only code was bundled into ${chunk.fileName}.`);
      }
    }
  } };
}

export default defineConfig({
  appType: 'mpa',
  define: clerkBuildDefines(process.env),
  plugins: [react(), tailwindcss(), reactShell(), verifyLearningSeparation()],
  build: {
    rolldownOptions: {
      output: {
        strictExecutionOrder: true,
        chunkFileNames: chunk => protectedChunkNames.has(chunk.name) ? 'protected-assets/[name]-[hash].js' : 'assets/[name]-[hash].js',
        // Earlier groups win when a module could match more than one.
        codeSplitting: { groups: [
          ...protectedChunks.filter(chunk => chunk.group).map((chunk, index) => (
            { name: chunk.name, test: modulePattern(chunk.modules), priority: 30 - 10 * index, includeDependenciesRecursively: false })),
          // Public: keeps the small registration-status module with its main user instead of in a chunk of
          // its own, which every page would otherwise preload as an extra request.
          { name: 'registration-eligibility', test: modulePattern(['registration-eligibility.tsx', 'registration-status.ts']), priority: 10, includeDependenciesRecursively: false },
        ] },
      },
      input: Object.fromEntries(routes.map((route) => [route, resolve(root, route)]))
    },
    outDir: 'dist',
    emptyOutDir: true
  }
});
