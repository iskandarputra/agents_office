import test from 'node:test';
import assert from 'node:assert/strict';
import { imageBounds, EvidenceStore, FILE_LIMIT } from '../site/js/evidence.js';
const png = (w, h, type = 'image/png') => {
  const b = Buffer.alloc(33);
  b.set([137,80,78,71,13,10,26,10]);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return new Blob([b], { type });
};
const jpeg = Uint8Array.from([255,216,255,224,0,4,0,0,255,192,0,8,8,0,12,0,20,1]);
const picture = (w = 20, h = 12) => ({ width:w, height:h, closed:false, close() { this.closed = true; } });
const scope = () => {
  const desk = {}, a = {}, r = new Map([[a, { id:'one', first:1, desk }]]);
  return { desk, a, r, locate: (x) => r.get(x) };
};
test('shared images read bounded PNG and JPEG dimensions, not SVG or arbitrary data', async () => {
  assert.deepEqual(imageBounds(new Uint8Array(await png(20,12).arrayBuffer())), { width:20, height:12, type:'image/png' });
  assert.deepEqual(imageBounds(jpeg), { width:20, height:12, type:'image/jpeg' });
  assert.equal(imageBounds(jpeg.slice(0,10)), null);
  assert.equal(imageBounds(new TextEncoder().encode('<svg width="20" height="12"></svg>')), null);
});
test('shared images reject bad headers, MIME, byte size and decoded size before retaining anything', async () => {
  const { a, locate } = scope();
  let calls = 0, decoded = picture(4097, 1);
  const s = new EvidenceStore(locate, () => {}, async () => (calls++, decoded));
  await assert.rejects(s.put(a, new Blob([Buffer.alloc(FILE_LIMIT + 1)]), 'label'), /6 MiB/);
  await assert.rejects(s.put(a, png(20,12,'image/svg+xml'), 'label'), /PNG or JPEG/);
  await assert.rejects(s.put(a, png(4097,1), 'label'), /4096 pixels/);
  await assert.rejects(s.put(a, png(4096,4096), 'label'), /8 megapixels/);
  assert.equal(calls, 0);
  await assert.rejects(s.put(a, png(20,12), 'label'), /too large/);
  assert.equal(calls, 1); assert.equal(decoded.closed,true); assert.equal(s.get(a),null);
});
test('only the exact active session and reserved desk get a shared image; replacing or leaving closes pixels', async () => {
  const { a, r, desk, locate } = scope();
  let b = picture();
  const s = new EvidenceStore(locate, () => {}, async () => b);
  await s.put(a, png(20,12), 'a  shared   image');
  assert.equal(s.get(a).label, 'a shared image');
  assert.equal(s.get({}),null);
  const old = b; b = picture();
  await s.put(a,png(20,12),'replacement');
  assert.equal(old.closed, true);
  const other = {};
  r.set(other,{ id:'two',first:2,desk });
  assert.equal(s.get(other),null);
  r.set(a,{ id:'one',first:1,desk:{} });
  assert.equal(s.get(a),null);
  s.prune();
  assert.equal(b.closed,true); assert.equal(s.get(a),null);
});
test('clearing/locking/presenting invalidates in-flight decodes, including a revived session', async () => {
  const { a, locate } = scope();
  const b = picture();
  let finish, started;
  const start = new Promise((r) => started = r);
  const s = new EvidenceStore(locate, () => {}, () => (started(), new Promise(r => finish = r)));
  const pending = s.put(a,png(20,12),'label');
  await start; s.all(); finish(b);
  await assert.rejects(pending,/session or desk/);
  assert.equal(b.closed,true); assert.equal(s.get(a),null);
});
test('separate sessions cannot exceed the memory budget and global clear releases all remaining bitmaps', async () => {
  const r = new Map(), a = {}, b = {}, c = {}, x = picture(2000,4000), y = picture(2000,4000);
  [a,b,c].forEach((a,i)=>r.set(a,{id:String(i),first:i,desk:{}}));
  const images = [x,y]; let calls = 0;
  const s = new EvidenceStore((a)=>r.get(a), () => {}, async () => (calls++,images.shift()));
  await s.put(a,png(2000,4000),'one'); await s.put(b,png(2000,4000),'two');
  await assert.rejects(s.put(c,png(1,1),'three'), /Remove another/);
  assert.equal(calls,2); s.all(); assert.equal(x.closed&&y.closed,true);
  assert.equal(s.get(a),null); assert.equal(s.get(b),null);
});
