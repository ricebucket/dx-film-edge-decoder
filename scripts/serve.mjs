#!/usr/bin/env node
// Serve site/ locally: `npm start`, then open http://localhost:8080
// (PORT=xxxx to change). No dependencies; for development only.
//
// With NO_CUSTOM_FILMS set, the page gets no custom films in place of the
// repository's (data/custom/films.csv). The browser tests run so
// (playwright.config.cjs), and bring films of their own where they need some
// (tests/e2e/helpers.cjs): a film added to the repository's cannot fail one.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, sep } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const PORT = Number(process.env.PORT) || 8080;
// The file of custom films as the build writes it for no film at all.
const NO_CUSTOM_FILMS = process.env.NO_CUSTOM_FILMS ? (await import('./build-data.mjs')).customFile([]) : null;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    // The path as requested: resolved against a base, "//other.host/" would name another host.
    const path = decodeURIComponent(new URL(`http://localhost${req.url}`).pathname);
    let file = normalize(join(ROOT, path));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = NO_CUSTOM_FILMS !== null && path === '/js/dx-data-custom.js' ? NO_CUSTOM_FILMS : await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});

server.listen(PORT, () => console.log(`Serving site/ at http://localhost:${PORT}`));
