/* build.mjs — mindent egyetlen onallo HTML fajlba inline-ol.
   Hasznalat:  node tools/build.mjs
   Eredmeny:   dist/spiral.html  (nincs kulso fuggoseg, file:// -bol is fut) */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (p) => readFile(join(ROOT, p), 'utf8');

const html = await read('index.html');
const css = await read('css/app.css');
const files = ['geometry', 'params', 'render', 'exporters', 'ui', 'app'];
const js = [];
for (const f of files) js.push(await read(`js/${f}.js`));

let out = html
  .replace('<link rel="stylesheet" href="css/app.css">', `<style>\n${css}\n</style>`)
  .replace('<link rel="manifest" href="manifest.webmanifest">', '')
  .replace(/\s*<script src="js\/[a-z]+\.js"><\/script>/g, '')
  .replace('</body>', `<script>\n${js.join('\n')}\n</script>\n</body>`);

// a service worker regisztracio egyetlen fajlbol ertelmetlen
out = out.replace(
  /if \('serviceWorker' in navigator[\s\S]*?\n    }\n/,
  '// (single-file build: nincs service worker)\n'
);

await mkdir(join(ROOT, 'dist'), { recursive: true });
await writeFile(join(ROOT, 'dist', 'spiral.html'), out, 'utf8');
console.log(`dist/spiral.html — ${(out.length / 1024).toFixed(1)} KB`);
