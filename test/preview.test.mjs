import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makePreview, previewPage, servePreview } from '../tools/preview.mjs';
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
