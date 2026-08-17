/* Fejlesztoi statikus szerver + /__save vegpont.
   A lap POST-tal fel tud tolteni egy renderelt kepet a .preview mappaba,
   igy az eredmeny fajlkent ellenorizheto. */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.argv[2] || 5173);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json'
};

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/__save') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try {
      const { name, data } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const safe = String(name).replace(/[^a-zA-Z0-9._-]/g, '_');
      await mkdir(join(ROOT, '.preview'), { recursive: true });
      await writeFile(join(ROOT, '.preview', safe), Buffer.from(data, 'base64'));
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('ok ' + safe);
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
    return;
  }

  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const file = join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, ''));
  try {
    const buf = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, () => console.log('dev server on http://localhost:' + PORT));
