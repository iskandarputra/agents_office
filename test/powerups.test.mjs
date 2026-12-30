import test from 'node:test';
import assert from 'node:assert/strict';
import { fuzzyMatch } from '../site/js/palette.js';
import { ActivityFeed, formatDuration, toMarkdown } from '../site/js/activity.js';
import { formatClock, todayKey } from '../site/js/focus.js';
import { togglePin, makeRecipeLabel, quoted } from '../site/js/terminal.js';
import { totalDelta } from '../site/js/session.js';
import { filterBoard } from '../site/js/board.js';

test('command palette fuzzy matcher ranks exact, prefix, substring, and subsequence cleanly', () => {
  assert.ok(fuzzyMatch('', 'anything') > 0);
  assert.ok(fuzzyMatch('desks', 'Desks') > fuzzyMatch('desk', 'Desks'));
  assert.ok(fuzzyMatch('desk', 'Desks') > fuzzyMatch('esk', 'Desks'));
  assert.ok(fuzzyMatch('nt', 'New task') > 0);
  assert.equal(fuzzyMatch('zzz', 'Overview'), -1);
  assert.equal(fuzzyMatch('rain', 'firmware Reading uart.c working', false), -1); // not letters from all over a long text
});

test('activity duration and focus clock formatters handle boundaries', () => {
  assert.equal(formatDuration(0), '0s');
  assert.equal(formatDuration(18_400), '18s');
  assert.equal(formatDuration(135_000), '2m');
  assert.equal(formatDuration(3600_000), '1h');
  assert.equal(formatDuration(4320_000), '1h 12m');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatClock(1500), '25:00');
});

test('pinned folders toggle cleanly with a cap of 8 and recipe labels stay compact', () => {
  let pins = togglePin([], '~/app');
  assert.deepEqual(pins, ['~/app']);
  pins = togglePin(pins, '~/api');
  assert.deepEqual(pins, ['~/api', '~/app']);
  pins = togglePin(pins, '~/app');
  assert.deepEqual(pins, ['~/api']);
  const many = Array.from({ length: 10 }, (_, i) => `~/p${i}`);
  assert.equal(togglePin(many, '~/new').length, 8);
  assert.equal(togglePin(many, '~/new')[0], '~/new');
  assert.equal(makeRecipeLabel('Review the uncommitted changes and run tests'), 'Review the uncommitted');
  assert.equal(makeRecipeLabel('   '), 'Custom recipe');
});

test('activity feed markdown export formats summary stats and timeline cleanly', () => {
  const md = toMarkdown(
    [{ ts: Date.UTC(2026, 0, 1, 9, 15), name: 'shop-api', detail: 'Finished turn in 2m' }],
    { doneCount: 4, avgWaitMs: 18_000, sprintsToday: 2 },
  );
  assert.match(md, /Finished: \*\*4\*\*/);
  assert.match(md, /waited for an answer, on average: \*\*18s\*\*/);
  assert.match(md, /Focus times today: \*\*2\*\*/);
  assert.match(md, /`shop-api` — Finished turn in 2m/);
});

test('git changes totalDelta sums only selected files and filterBoard filters by tab and search', () => {
  assert.deepEqual(
    totalDelta([
      { on: true, plus: 14, minus: 3 },
      { on: false, plus: 99, minus: 10 },
      { on: true, plus: 6, minus: 2 },
    ]),
    { plus: 20, minus: 5 },
  );
  const tasks = [
    { state: 'todo', text: 'Fix login header', folder: 'website', name: 'Claude Code' },
    { state: 'run', text: 'Refactor cart', folder: 'shop-api', name: 'Codex' },
    { state: 'done', text: 'Add unit tests', folder: 'shop-api', name: 'Claude Code' },
  ];
  assert.equal(filterBoard(tasks, 'all', '').length, 3);
  assert.equal(filterBoard(tasks, 'todo', '').length, 1);
  assert.equal(filterBoard(tasks, 'run', '').length, 1);
  assert.equal(filterBoard(tasks, 'done', '').length, 1);
  assert.equal(filterBoard(tasks, 'all', 'shop-api').length, 2);
  assert.equal(filterBoard(tasks, 'done', 'unit').length, 1);
});

test('a dropped folder is typed so that its name can start nothing', () => {
  assert.equal(quoted('/home/you/app-1.2'), '/home/you/app-1.2');
  assert.equal(quoted('/home/you/Größe'), '/home/you/Größe');
  for (const x of ['a;rm b', 'a&b', 'a(b)', 'a*', 'a|b', '$(x)', '`x`', 'a b', '!!', '<x']) assert.equal(quoted(`/${x}`), `'/${x}'`);
  assert.equal(quoted("/it's"), "'/it'\\''s'");
});

test('the focus timer counts your own day', () => {
  assert.equal(todayKey(new Date(2026, 11, 31, 0, 30)), '2026-12-31');
  assert.equal(todayKey(new Date(2026, 11, 31, 23, 30)), '2026-12-31');
});

test('the activity feed: a helper that finishes is not a finished session, and the wait for an answer counts', () => {
  globalThis.document ??= { getElementById: () => null, querySelectorAll: () => [] };
  const done = [],
    f = new ActivityFeed({ onDone: (a, ms) => done.push([a.id, ms]) }),
    a = (id, state, since, parent) => ({ id, name: id, state, since, parent });
  f.take([a('s', 'work', 1000), a('h', 'work', 1000, 's')], 1000);
  f.take([a('s', 'need', 5000), a('h', 'idle', 5000, 's')], 5000);
  assert.deepEqual([f.doneCount, f.waitingNow, done.length], [0, 1, 0]);
  f.take([a('s', 'work', 25000)], 25000);
  f.take([a('s', 'idle', 31000)], 31000);
  assert.deepEqual([f.doneCount, f.waitSamples, done.length], [1, [20000], 1]);
  assert.deepEqual(f.items.map((x) => x.kind), ['done', 'need']);
});
