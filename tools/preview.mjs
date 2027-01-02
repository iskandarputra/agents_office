// Makes the preview: the page of the office as plain files, for a website where people can look around without installing anything.
// It always shows the demo and never asks for an office program (PREVIEW in site/js/office.js). Any file server will do, in a subfolder too.
//   node tools/preview.mjs [folder]     default: tools/out/preview. The folder must be empty, or an earlier preview
//   npm run preview                     makes it and opens it in your browser (--open)
// PREVIEW_COUNTER, Umami's tracking code or the website's id in it, makes the page count its visits, see counter.js.
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { tight } from './tight.mjs';
import { policyOf } from '../server/server.mjs';
import { openWeb } from '../server/window.mjs';
const SITE = fileURLToPath(new URL('../site/', import.meta.url)),
  LIGHT = fileURLToPath(new URL('./light/', import.meta.url)), // smaller pictures, made by pipeline/preview_pictures.py
  MARK = '.agent-office-preview',
  COUNTS = 'https://gateway.umami.is', // where cloud.umami.is/script.js sends to

  TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css', '.webp': 'image/webp' };
/** The website's id in what Umami gives to copy, or null for no counter. Only the id is used, never their script. */
export function counterOf(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const id = t.match(/^(?:<script\b[^>]*\bdata-website-id=["'])?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?=["']|$)/i)?.[1],
    src = t.match(/\bsrc=["']([^"']*)/)?.[1];
  if (!id || (src && src !== 'https://cloud.umami.is/script.js')) throw new Error('PREVIEW_COUNTER must be the tracking code from cloud.umami.is, or the website’s id in it.');
  return id.toLowerCase();
}
/** The page with its sign that it's the preview, and the same limits the office program would send with it. */
export function previewPage(html, counter = null) {
  if (!html.includes('<html lang="en">') || !html.includes('<head>')) throw new Error('site/index.html begins differently now: change tools/preview.mjs too.');
  // a page can't set this one by itself, and browsers complain about it
  let policy = policyOf(html).replace(/; frame-ancestors [^;]*/, '');
  if (counter) policy = policy.replace("connect-src 'self'", `connect-src 'self' ${COUNTS}`);
  const count = counter ? `\n<script src="counter.js" data-site="${counter}" data-to="${COUNTS}/api/send" async></script>` : '';
  return html.replace('<html lang="en">', `<html lang="en" data-preview${counter ? ' data-counted' : ''}>`).replace('<head>', () => `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">\n<meta name="referrer" content="no-referrer">${count}`);
}
/** Puts the smaller pictures in place of the big ones. Returns how many. One whose big picture has changed since is left out. */
function lighten(to, from) {
  const list = path.join(from, 'made-from.json');
  if (!fs.existsSync(list)) return 0;
  let n = 0;
  for (const [f, mark] of Object.entries(JSON.parse(fs.readFileSync(list, 'utf8')))) {
    const big = path.join(to, f);
    if (!fs.existsSync(big) || crypto.createHash('sha256').update(fs.readFileSync(big)).digest('hex').slice(0, 16) !== mark) continue;
    fs.copyFileSync(path.join(from, f), big);
    n++;
  }
  return n;
}
/** Returns how many pictures are smaller ones. */
export function makePreview(to, counter = null, light = LIGHT) {
  if (fs.existsSync(to) && fs.readdirSync(to).length && !fs.existsSync(path.join(to, MARK))) throw new Error(`${to} has other files in it. Choose an empty folder.`);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  // the pages for a phone and for plugins need the office program
  fs.cpSync(SITE, to, { recursive: true, filter: (f) => !['phone', 'plugin'].includes(path.relative(SITE, f)) });
  fs.writeFileSync(path.join(to, 'index.html'), previewPage(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), counter));
  for (const f of ['room.bin', 'clips.bin', 'play.bin']) fs.writeFileSync(path.join(to, f), tight(fs.readFileSync(path.join(SITE, f)))); // robot.bin gets no smaller
  if (counter) fs.copyFileSync(new URL('./counter.js', import.meta.url), path.join(to, 'counter.js'));
  fs.writeFileSync(path.join(to, MARK), '');
  fs.writeFileSync(path.join(to, '.nojekyll'), ''); // GitHub Pages leaves files alone then
  return lighten(to, light);
}
/** Hands out the folder as a website would, compressed like GitHub Pages does it, only on this computer. under: a subfolder, as GitHub Pages has one. seen(what was asked, size) is for the checks. */
export async function servePreview(dir, { port = 0, under = '/', seen = () => {} } = {}) {
  const packed = new Map(); // file: [when it changed, compressed]
  const web = http.createServer((q, r) => {
    let f = '';
    const u = q.url.split('?')[0];
    try {
      if (u.startsWith(under)) f = path.join(dir, decodeURIComponent(u.slice(under.length)) || 'index.html');
    } catch {
      // not an address
    }
    const file = f.startsWith(dir + path.sep) && q.method === 'GET' && !f.includes('\0') && fs.statSync(f, { throwIfNoEntry: false });
    if (!file || !file.isFile()) return seen(`${q.method} ${u}`, 0), r.writeHead(404).end();
    if (/\.(html|m?js|json|svg|css|bin|glb)$/.test(f) && /\bgzip\b/.test(q.headers['accept-encoding'] || '')) {
      if (packed.get(f)?.[0] !== file.mtimeMs) packed.set(f, [file.mtimeMs, zlib.gzipSync(fs.readFileSync(f))]);
      const z = packed.get(f)[1];
      seen(`${q.method} ${u}`, z.length);
      return r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'content-length': z.length, 'content-encoding': 'gzip', 'cache-control': 'no-cache' }).end(z);
    }
    seen(`${q.method} ${u}`, file.size);
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'content-length': file.size, 'cache-control': 'no-cache' });
    fs.createReadStream(f).on('error', () => r.destroy()).pipe(r);
  });
  await new Promise((ok, no) => web.once('error', no).listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${web.address().port}${under}`, close: () => (web.close(), web.closeAllConnections()) };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    to = path.resolve(args.find((x) => !x.startsWith('--')) || fileURLToPath(new URL('./out/preview', import.meta.url)));
  try {
    const counter = counterOf(process.env.PREVIEW_COUNTER);
    const light = makePreview(to, counter);
    const size = fs.readdirSync(to, { recursive: true, withFileTypes: true }).reduce((n, f) => n + (f.isFile() ? fs.statSync(path.join(f.parentPath, f.name)).size : 0), 0);
    console.log(`The preview is in ${to}, ${Math.round(size / 1e6)} MB. ${counter ? 'It counts visits.' : 'It counts no visits.'}`);
    console.log(light ? `${light} pictures are the smaller ones.` : 'All pictures are the big ones, which can be too much for a phone. For smaller ones run first: python pipeline/preview_pictures.py');
    if (args.includes('--open')) {
      const { url } = await servePreview(to, { port: 4320 }).catch(() => servePreview(to)); // 4320 can be taken
      console.log(`\nLook at it here: ${url}\nCtrl+C ends it.`);
      openWeb(url);
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
