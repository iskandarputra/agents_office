// Writes the size of everything the page loads into site/index.html, so its loading bar is right. Run after changing assets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '../site');
const size = (f) => fs.statSync(path.join(site, f)).size,
  many = (d) => fs.readdirSync(path.join(site, d)).filter((f) => f.endsWith('.webp')).length;
// the same rough sizes that room.js and people.js report for each picture, plus 6 MB for the light maps. Ten people load at the start
const total = Math.round(
  ['room.json', 'chair.json', 'clips.json', 'play.json', 'robot.json'].reduce((a, f) => a + size(f), 0) +
    many('tex') * 2e5 +
    6e6 +
    10 * 3e5 +
    (10 * fs.readdirSync(path.join(site, 'people')).filter((f) => /_(color|normal|specular|opacity)\.webp$/.test(f)).length * 1.2e5) /
      fs.readdirSync(path.join(site, 'people')).filter((f) => f.endsWith('.glb')).length,
);
const f = path.join(site, 'index.html');
fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/data-bytes="\d+"/, `data-bytes="${total}"`));
console.log(total);
