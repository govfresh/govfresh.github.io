// Serve a built site over HTTP for the ramp-check accessibility audit.
// Vendored from govfresh-ui (scripts/gf-serve-site.mjs, via check-sync.js);
// fix it there, not in a site. Copied from scangov/components'
// scripts/serve-site.mjs. Built-ins only, no dependency.
//
//   npm run build, then `npm run serve:a11y` in one shell and
//   `npm run a11y` in another
//
// Usage: node scripts/gf-serve-site.mjs [dir] [port]   (defaults: _site, 8080)
// Resolves /path/ to /path/index.html and /path to /path.html like GitHub
// Pages. Binds 127.0.0.1.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] || '_site');
const port = Number(process.argv[3] || 8080);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json'
};

function fileFor(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const asked = join(root, clean);
  if (!asked.startsWith(root)) return null;
  // /about/ -> about/index.html; /about -> about, about/index.html, then
  // about.html (a folder and a page can share a name, as on GitHub Pages).
  const base = asked.replace(/[/\\]+$/, '');
  for (const file of [asked, join(asked, 'index.html'), `${base}.html`]) {
    try {
      if (statSync(file).isFile()) return file;
    } catch {
      // try the next one
    }
  }
  return null;
}

createServer((req, res) => {
  const file = fileFor(req.url || '/');
  if (!file) {
    const notFound = fileFor('/404.html');
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    if (notFound) createReadStream(notFound).pipe(res);
    else res.end('Not found');
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(file).toLowerCase()] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}/`);
});
