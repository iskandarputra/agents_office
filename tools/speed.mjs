// Measures how long a frame takes at each quality level. Use --chrome to measure your own graphics card.
import { open, options } from './browser.mjs';
const o = options({ width: 1920, height: 1080, quality: 0, chrome: false });
for (const q of o.quality ? [o.quality] : [3, 2, 1]) {
  const { page, close } = await open({ width: o.width, height: o.height, real: o.chrome, test: { q, manual: 1, dpr: 1 } });
  const r = await page.evaluate(() => {
    const f = window.office,
      g = f.renderer.getContext(),
      b = new Uint8Array(4),
      wait = () => {
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b);
      };
    for (let i = 0; i < 4; i++) f.frame(16);
    wait();
    const t = performance.now();
    let n = 0;
    while (n < 120 && performance.now() - t < 6000) {
      f.frame(16);
      wait();
      n++;
    }
    const e = g.getExtension('WEBGL_debug_renderer_info');
    return {
      ms: (performance.now() - t) / n,
      on: e && g.getParameter(e.UNMASKED_RENDERER_WEBGL),
      draws: f.renderer.info.render.calls,
    };
  });
  console.log(
    `quality ${q}: ${r.ms.toFixed(1)} ms per frame, about ${Math.round(1000 / r.ms)} per second, ${o.width}×${o.height}, ${r.on}`,
  );
  await close();
}
