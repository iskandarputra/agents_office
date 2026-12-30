// Opens the office in a browser for the other tools. It starts its own office on a free port, with its own empty data.
//
// Which browser: CHROME=/path/to/chrome, or --chrome for the Chrome installed on this computer, with a window. With neither, it
// uses the installed Chrome without a window, on the graphics card. When there's none, or with SOFT=1, it uses a headless Chromium
// that draws on the processor (Linux on x64 only): right for looks and behaviour, but it takes about 4 cores and says nothing about speed.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOffice } from '../server/server.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(here, 'out');
fs.mkdirSync(OUT, { recursive: true });

// "--name value" and "--flag" from the command line
export function options(defaults) {
  const o = { ...defaults },
    a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--'))
      throw new Error(
        `Don't know what "${a[i]}" is. Options: ${Object.keys(o)
          .map((k) => '--' + k)
          .join(' ')}`,
      );
    const k = a[i].slice(2);
    if (!(k in o))
      throw new Error(
        `There's no --${k}. Options: ${Object.keys(o)
          .map((k) => '--' + k)
          .join(' ')}`,
      );
    o[k] = typeof o[k] === 'boolean' ? true : typeof o[k] === 'number' ? +a[++i] : a[++i];
  }
  return o;
}
/** The installed Chrome without a window, drawing on the graphics card. Null when there's no Chrome or no card. */
async function card() {
  const b = await chromium
    .launch({ channel: 'chrome', headless: true, args: [...(process.platform === 'linux' ? ['--use-angle=gl-egl'] : []), '--ignore-gpu-blocklist', '--enable-gpu'] })
    .catch(() => null);
  if (!b) return null;
  const p = await b.newPage(),
    who = await p
      .evaluate(() => {
        const g = document.createElement('canvas').getContext('webgl2'),
          x = g?.getExtension('WEBGL_debug_renderer_info');
        return g ? String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : '';
      })
      .catch(() => '');
  await p.close();
  if (who && !/swiftshader|llvmpipe|software|basic render/i.test(who)) return b;
  await b.close();
  return null;
}
export async function start(real) {
  if (real)
    return chromium.launch({
      channel: process.env.CHROME ? undefined : 'chrome',
      executablePath: process.env.CHROME,
      headless: false,
    });
  if (process.env.CHROME)
    return chromium.launch({
      executablePath: process.env.CHROME,
      args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
  if (!process.env.SOFT) {
    const b = await card();
    if (b) return b;
  }
  const { default: small } = await import('@sparticuz/chromium');
  return chromium.launch({
    executablePath: await small.executablePath(),
    args: [
      '--use-angle=swiftshader',
      '--use-gl=angle',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage',
    ],
  });
}
// day: what the demo shows, 'work' or 'off'. calm: a person who asked for less motion.
// server: more options for createOffice(). test: values the page reads from window.__test (see site/js/main.js). live: false opens the demo.
export async function open({
  live = false,
  day = 'work',
  calm = false,
  test = {},
  width = 1280,
  height = 720,
  dark = false,
  real = false,
  server = {},
} = {}) {
  const office = createOffice({ token: 'test', site: process.env.OFFICE_SITE, ...server }),
    port = await office.listen(0),
    browser = await start(real);
  const page = await (
      await browser.newContext({
        viewport: { width, height },
        colorScheme: dark ? 'dark' : 'light',
        reducedMotion: calm ? 'reduce' : 'no-preference',
      })
    ).newPage(),
    errors = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message|KHR_parallel/.test(m.text()))
      errors.push((m.text() + (m.location()?.url ? ' ' + m.location().url : '')).slice(0, 400));
  });
  page.on('pageerror', (e) => errors.push(`${e.message} ${e.stack || ''}`.slice(0, 500)));
  await page.addInitScript((t) => {
    window.__test = t;
  }, test);
  await page.goto(`http://127.0.0.1:${port}/${live ? '' : '?demo=' + day}`);
  await page.waitForFunction(
    () => document.body.classList.contains('ready') || /could not|couldn.t/i.test(document.getElementById('msg').textContent),
    null,
    { timeout: 240000 },
  );
  if (!(await page.evaluate(() => document.body.classList.contains('ready'))))
    throw new Error(`The office didn't open: ${await page.textContent('#msg')} ${errors.join(' | ')}`);
  await page.waitForTimeout(1900); // the opening picture fades out
  return {
    page,
    office,
    errors,
    port,
    close: async () => {
      await browser.close();
      await office.close();
    },
  };
}
// With test.manual the page draws only when told to. This moves its clock on by some seconds, then draws once.
export async function step(page, seconds) {
  await page.evaluate((s) => {
    for (let i = 0; i < s * 20; i++) office.frame(50, false, true);
    office.frame(16, true);
    office.renderer.getContext().finish();
  }, seconds);
  await page.waitForTimeout(120);
}
