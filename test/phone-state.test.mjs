import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

globalThis.document ??= { activeElement: null };

const source = readFileSync(new URL('../site/phone/phone.js', import.meta.url), 'utf8');
const list = { append() {} }, page = () => ({ lastElementChild: list });
const sessionSource = source.slice(source.indexOf('function session(a)'), source.indexOf('/** Sentences that'));
const lookStart = source.indexOf('let looking = false, lookAgain = false;');
const lookSource = source.slice(lookStart === -1 ? source.indexOf('async function look()') : lookStart, source.indexOf('const code ='));
const el = (tag, cls, ...children) => ({ tag, children, value: '', disabled: false, hidden: false, setAttribute() {}, contains: () => false });
const button = (label, onclick) => ({ label, onclick, disabled: false });
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

function messageFixture() {
  const pending = [], submitted = [], refreshes = [];
  const ask = (name, body) => new Promise(resolve => {
    assert.equal(name, 'say');
    submitted.push(body.text);
    pending.push(resolve);
  });
  const session = Function('el', 'button', 'ask', 'look', 'STATE', '$', 'group', sessionSource + '\nreturn session;')(
    el, button, ask, () => refreshes.push(true), { idle: 'Finished' }, page, () => 'gdone');
  const view = session({ id: 'synthetic', name: 'Example', write: true });
  const detail = view.box.children.find(x => x.tag === 'details'), t = detail.children.find(x => x.tag === 'textarea'), send = detail.children.find(x => x.label === 'Send');
  view.set({ state: 'idle', write: true });
  const type = text => { t.value = text; t.oninput?.(); };
  return { view, t, send, type, pending, submitted, refreshes };
}

test('phone preserves newer unsent text during an earlier message send', async () => {
  const { view, t, send, type, pending, submitted } = messageFixture();
  type('original draft');
  const result = send.onclick();
  assert.equal(send.disabled, true);
  type('new unsent draft');
  view.set({ state: 'idle', write: true });
  assert.equal(send.disabled, true);
  // Busy handler is guarded even if called programmatically.
  await send.onclick();
  assert.deepEqual(submitted, ['original draft']);
  pending[0]({ ok: true });
  await result;
  assert.equal(t.value, 'new unsent draft');
  assert.equal(send.disabled, false);
});

test('phone clears successfully sent unchanged draft', async () => {
  const { t, send, type, pending } = messageFixture();
  type('unchanged draft');
  const result = send.onclick();
  pending[0]({ ok: true });
  await result;
  assert.equal(t.value, '');
  assert.equal(send.disabled, false);
});

test('phone preserves an edited-and-restored draft, and honors latest writable status', async () => {
  const { view, t, send, type, pending } = messageFixture();
  type('original draft');
  const result = send.onclick();
  type('temporary change'); type('original draft');
  view.set({ state: 'idle', write: false });
  pending[0]({ ok: true });
  await result;
  assert.equal(t.value, 'original draft');
  assert.equal(send.disabled, true);
});

test('phone retains a failed draft', async () => {
  const { view, t, send, type, pending } = messageFixture();
  type('failed draft');
  const result = send.onclick();
  view.set({ state: 'idle', write: true });
  pending[0]({ error: 'Simulated connection error' });
  await result;
  assert.equal(t.value, 'failed draft');
  assert.equal(send.disabled, false);
});

test('phone coalesces overlapping refreshes without stale status replacing newer state', async () => {
  let active = 0, maxActive = 0;
  const pending = [], renders = [], nodes = { said: {}, asks: {}, list: {} };
  const shown = new Map(), rows = new Map();
  const ask = name => new Promise(resolve => {
    assert.equal(name, 'now');
    active++; maxActive = Math.max(active, maxActive);
    pending.push(result => { active--; resolve(result); });
  });
  const sync = (map, _, list) => { if (map === rows) renders.push(list.map(x => x.text)); };
  const look = Function('key', 'over', 'ask', '$', 'sync', 'shown', 'rows', 'question', 'session', 'sessionStorage', 'KEY', lookSource + '\nreturn look;')(
    'synthetic', false, ask, key => nodes[key], sync, shown, rows, () => {}, () => {}, {}, 'synthetic');
  const response = text => ({ asks: [], agents: [{ id: 'synthetic', state: 'work', text }] });
  const first = look(), second = look(), third = look();
  assert.equal(pending.length, 1);
  pending[0](response('Older status'));
  await first; await tick();
  assert.equal(pending.length, 2);
  pending[1](response('Newer status'));
  await tick(); await second; await third;
  assert.equal(maxActive, 1);
  assert.deepEqual(renders, [['Older status'], ['Newer status']]);
  assert.equal(pending.length, 2);
});
