// Asks your graphics card how long it draws at full quality, and what each effect costs. Also what the opening waits for.
//   node tools/gpu.mjs        uses the Chrome that is installed, without a window
// The card's own clock counts, so other programs disturb it less than the time a frame takes. Run it twice, and compare two versions
// one right after the other: a busy or hot computer makes everything slower.
import { chromium } from 'playwright-core';
import { createOffice } from '../server/server.mjs';
const o = createOffice({ token: 't' }), port = await o.listen(0);
const b = await chromium.launch({ channel: process.env.CHROME ? undefined : 'chrome', executablePath: process.env.CHROME, headless: true, args: [...(process.platform === 'linux' ? ['--use-angle=gl-egl'] : []), '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
p.on('console', m => ['error','warning'].includes(m.type()) && !/stall|KHR/.test(m.text()) && console.log('!', m.text().slice(0,200)));
await p.addInitScript(() => { window.__test = { q: 3, manual: 1, dpr: 1 }; });
const c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval',{interval:1000}); await c.send('Profiler.start');
const t = Date.now();
await p.goto(`http://127.0.0.1:${port}/?demo=work`);
await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 100000 });
console.log('opened', Date.now() - t);
const { profile } = await c.send('Profiler.stop');
{ const self = {}, by = new Map(profile.nodes.map(n => [n.id, n])); profile.samples.forEach((s, i) => { const n = by.get(s), k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`; self[k] = (self[k] || 0) + profile.timeDeltas[i] / 1000; });
  console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms ${k}`).join('\n')); }
await p.waitForTimeout(1500);
console.log(await p.evaluate(async () => {
  const f = window.office, g = f.renderer.getContext(), X = g.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!X) return 'no timer';
  const run = async (n = 12) => { let sum = 0; f.frame(16); f.frame(16); const q = []; for (let i = 0; i < n; i++) { const k = g.createQuery(); g.beginQuery(X.TIME_ELAPSED_EXT, k); f.frame(16); g.endQuery(X.TIME_ELAPSED_EXT); q.push(k); await new Promise((ok) => setTimeout(ok, 5)); }
    for (const k of q) { while (!g.getQueryParameter(k, g.QUERY_RESULT_AVAILABLE)) await new Promise((ok) => setTimeout(ok, 3)); sum += g.getQueryParameter(k, g.QUERY_RESULT) / 1e6; g.deleteQuery(k); } return sum / n; };
  const sm = f.renderer.shadowMap, sr = sm.render;
  const T = { noAO: [() => (f.Q.ao = false), () => (f.Q.ao = undefined)], noFx: [() => (f.Q.fx = false), () => (f.Q.fx = true)], noFloorMirror: [() => (f.Q.mirror = false), () => (f.Q.mirror = true)], noBloom: [() => (f.bloom.enabled = false), () => (f.bloom.enabled = true)],
    noSoft: [() => (f.U.uSoft.value = 0), () => (f.U.uSoft.value = 1)], noShadowDraw: [() => (sm.render = () => {}), () => (sm.render = sr)], res70: [() => { f.Q.res = 0.7; f.size(); }, () => { f.Q.res = 1; f.size(); }], noPeople: [() => f.agents.forEach((a) => (a.p.root.visible = false)), () => f.agents.forEach((a) => (a.p.root.visible = true))] };
  const r = {}, B = []; await run(20);
  for (let k = 0; k < 2; k++) for (const [n, [on, off]] of Object.entries(T)) { const b = await run(); on(); const v = await run(); off(); B.push(b); (r[n] ||= []).push(+(v - b).toFixed(1)); }
  return JSON.stringify([f.renderer.info.programs.length, 'base ' + (B.reduce((x, y) => x + y) / B.length).toFixed(1), B.map((x) => +x.toFixed(0)).join(' '), r]);
}));
await b.close(); await o.close();
