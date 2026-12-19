import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { handle } from '../src/api.ts';

const mime = {
  'index.html': 'text/html;charset=utf-8',
  'app.js': 'text/javascript',
  'app.css': 'text/css',
};
const files = new URL('../dist/', import.meta.url);

export function createLab() {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'"
    );
    try {
      const path = (req.url || '/').split('?')[0];
      if (path === '/api/lab') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          return fail(405);
        }
        if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
          return fail(415);
        if (Number(req.headers['content-length']) > 32768) {
          req.resume();
          return fail(413);
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32768) return fail(413);
          chunks.push(chunk);
        }
        const result = handle(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        res.setHeader('Content-Type', 'application/json;charset=utf-8');
        return res.end(JSON.stringify(result));
      }
      const f = path === '/' ? 'index.html' : path.slice(1);
      if (!['GET', 'HEAD'].includes(req.method) || !Object.hasOwn(mime, f)) return fail(404);
      res.setHeader('Content-Type', mime[f]);
      res.end(await readFile(new URL(f, files)));
    } catch {
      fail(400);
    }
    function fail(code) {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end('{"error":"Request refused"}');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('./build.mjs');
  const listener = createLab();
  listener.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () =>
    console.log('Ready on http://127.0.0.1:' + listener.address().port)
  );
}
