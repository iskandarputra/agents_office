import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tight } from '../tools/tight.mjs';
import { loose } from '../site/js/tight.js';
import { counterOf, makePreview, previewPage, servePreview } from '../tools/preview.mjs';
const page = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
test('the preview is the same page with its sign and the limits of the office program', () => {
  const h = previewPage(page);
  assert.match(h, /^<!DOCTYPE html>\s*<html lang="en" data-preview>/i);
  const p = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(p, /default-src 'self'; script-src 'self' 'sha256-/);
  assert.match(p, /connect-src 'self' data: blob:;/);
  assert.doesNotMatch(p, /https?:|frame-ancestors/);
  assert.throws(() => previewPage('<html><head>'), /begins differently/);
});
test('only a preview with a counter counts visits, and it never loads their script', () => {
  const id = '94db1cb1-74f4-4a40-ad6c-962362670409',
    code = `<script defer src="https://cloud.umami.is/script.js" data-website-id="${id}"></script>`;
  assert.equal(counterOf(code), id);
  assert.equal(counterOf(` ${id}\n`), id);
  for (const none of [undefined, '', ' ']) assert.equal(counterOf(none), null);
  for (const bad of ['hello', `${id}x`, code.replace('cloud.umami.is', 'elsewhere.example'), `"><script>${id}`]) assert.throws(() => counterOf(bad), /tracking code/, bad);
  const h = previewPage(page, id);
  assert.match(h, /<html lang="en" data-preview data-counted>/);
  assert.match(h, /connect-src 'self' https:\/\/gateway\.umami\.is data: blob:;/);
  assert.match(h, /script-src 'self' 'sha256-[^;]*;/);
  assert.doesNotMatch(h, /script-src[^;]*https:|cloud\.umami/);
  assert.doesNotMatch(previewPage(page), /counter\.js|gateway\.umami/);
});
test('the preview never replaces a folder with other files in it', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-'));
  try {
    fs.writeFileSync(path.join(d, 'mine.txt'), 'x');
    assert.throws(() => makePreview(d), /other files/);
    assert.equal(fs.readFileSync(path.join(d, 'mine.txt'), 'utf8'), 'x');
  } finally {
    fs.rmSync(d, { recursive: true });
  }
});
test('smaller pictures take the place of the big ones, but not of one that has changed since', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-')),
    light = path.join(d, 'light'),
    to = path.join(d, 'to'),
    real = (f) => fs.readFileSync(new URL(`../site/${f}`, import.meta.url)),
    mark = (f) => crypto.createHash('sha256').update(real(f)).digest('hex').slice(0, 16);
  try {
    fs.mkdirSync(path.join(light, 'tex'), { recursive: true });
    for (const f of ['tex/oak_c.webp', 'tex/oak_n.webp']) fs.writeFileSync(path.join(light, f), 'small');
    fs.writeFileSync(path.join(light, 'made-from.json'), JSON.stringify({ 'tex/oak_c.webp': mark('tex/oak_c.webp'), 'tex/oak_n.webp': 'older', 'tex/gone.webp': 'x' }));
    assert.equal(makePreview(to, null, light), 1);
    assert.equal(fs.readFileSync(path.join(to, 'tex/oak_c.webp'), 'utf8'), 'small');
    assert.deepEqual(fs.readFileSync(path.join(to, 'tex/oak_n.webp')), real('tex/oak_n.webp'));
    assert.equal(makePreview(to, null, path.join(d, 'none')), 0);
    assert.deepEqual(fs.readFileSync(path.join(to, 'tex/oak_c.webp')), real('tex/oak_c.webp'));
  } finally {
    fs.rmSync(d, { recursive: true });
  }
});
test('the preview is handed out in its subfolder, and nothing beside it', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-')),
    site = path.join(d, 'site');
  fs.mkdirSync(site);
  fs.writeFileSync(path.join(site, 'index.html'), 'hello');
  fs.writeFileSync(path.join(d, 'secret.txt'), 'no');
  const web = await servePreview(site, { under: '/office/' }),
    get = async (u) => (await fetch(new URL(u, web.url))).status;
  try {
    assert.equal(await (await fetch(web.url)).text(), 'hello');
    for (const u of ['/', '/index.html', '/office/..%2fsecret.txt', '/office/%2e%2e%2fsecret.txt', '/office/%ff', '/office/%00', '/office/none']) assert.equal(await get(u), 404, u);
  } finally {
    web.close();
    fs.rmSync(d, { recursive: true });
  }
});

test('packed files for the website come back exactly as they were, and plain ones are left alone', () => {
  const packed = (body) => {
      const j = Buffer.from('{"a":1}'), n = Buffer.alloc(4);
      n.writeUInt32LE(j.length);
      return Buffer.concat([n, j, body]);
    },
    back = (b) => Buffer.from(loose(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  const wave = Buffer.from(new Int16Array(30001).map((_, i) => 32000 * Math.sin(i / 50))),
    floats = Buffer.from(new Float32Array(9000).map((_, i) => Math.cos(i / 9) * 1e5).buffer),
    any = Buffer.from(Array.from({ length: 20011 }, (_, i) => (i * i * 31) % 251));
  for (const body of [Buffer.from(new Int16Array(30001).map((_, i) => 32000 * Math.sin(i / 50)).buffer), floats, wave, any, Buffer.alloc(0), Buffer.from([7])]) {
    const f = packed(body);
    assert.ok(back(tight(f)).equals(f), `${body.length}`);
    assert.ok(back(f).equals(f));
  }
});
test('every movement that comes later has an everyday one in its place', () => {
  const site = new URL('../site/', import.meta.url),
    clips = (f) => {
      const b = fs.readFileSync(new URL(f, site)), j = JSON.parse(b.toString('utf8', 4, 4 + b.readUInt32LE(0)));
      assert.deepEqual(Object.keys(j.m.clips), Object.keys(j.f.clips));
      return Object.keys(j.m.clips);
    },
    as = Object.fromEntries([.../STAND_IN = \{([^}]*)\}/.exec(fs.readFileSync(new URL('js/people.js', site), 'utf8'))[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => m.slice(1)));
  assert.deepEqual(Object.keys(as).sort(), clips('play.bin').sort());
  for (const x of Object.values(as)) assert.ok(clips('clips.bin').includes(x), x);
});
