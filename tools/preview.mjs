// Makes the preview: the page of the office as plain files, for a website where people can look around without installing anything.
// It always shows the demo and never asks for an office program (PREVIEW in site/js/office.js). Any file server will do, in a subfolder too.
//   node tools/preview.mjs [folder]     default: tools/out/preview. The folder must be empty, or an earlier preview
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { policyOf } from '../server/server.mjs';
const SITE = fileURLToPath(new URL('../site/', import.meta.url)),
  MARK = '.agent-office-preview';
/** The page with its sign that it's the preview, and the same limits the office program would send with it. */
export function previewPage(html) {
  if (!html.includes('<html lang="en">') || !html.includes('<head>')) throw new Error('site/index.html begins differently now: change tools/preview.mjs too.');
  // a page can't set this one by itself, and browsers complain about it
  const policy = policyOf(html).replace(/; frame-ancestors [^;]*/, '');
  return html.replace('<html lang="en">', '<html lang="en" data-preview>').replace('<head>', () => `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">\n<meta name="referrer" content="no-referrer">`);
}
export function makePreview(to) {
  if (fs.existsSync(to) && fs.readdirSync(to).length && !fs.existsSync(path.join(to, MARK))) throw new Error(`${to} has other files in it. Choose an empty folder.`);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  // the pages for a phone and for plugins need the office program
  fs.cpSync(SITE, to, { recursive: true, filter: (f) => !['phone', 'plugin'].includes(path.relative(SITE, f)) });
  fs.writeFileSync(path.join(to, 'index.html'), previewPage(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8')));
  fs.writeFileSync(path.join(to, MARK), '');
  fs.writeFileSync(path.join(to, '.nojekyll'), ''); // GitHub Pages leaves files alone then
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const to = path.resolve(process.argv[2] || fileURLToPath(new URL('./out/preview', import.meta.url)));
  try {
    makePreview(to);
    const size = fs.readdirSync(to, { recursive: true, withFileTypes: true }).reduce((n, f) => n + (f.isFile() ? fs.statSync(path.join(f.parentPath, f.name)).size : 0), 0);
    console.log(`The preview is in ${to}, ${Math.round(size / 1e6)} MB.`);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
