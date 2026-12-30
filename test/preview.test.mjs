import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makePreview, previewPage } from '../tools/preview.mjs';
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
