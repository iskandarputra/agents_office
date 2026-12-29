// Makes the pictures for the installers, pack/icon*.png, from site/icon.svg. Run it after changing that file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './browser.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  svg = `data:image/svg+xml,${encodeURIComponent(fs.readFileSync(path.join(root, 'site/icon.svg'), 'utf8'))}`,
  b = await start(false),
  p = await b.newPage();
for (const [n, f] of [[512, 'icon.png'], [256, 'icon-256.png']]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<body style="margin:0"><img src="${svg}" width="${n}" height="${n}" style="display:block">`);
  await p.locator('img').evaluate((i) => i.decode());
  await p.screenshot({ path: path.join(root, 'pack', f), omitBackground: true });
}
await b.close();
