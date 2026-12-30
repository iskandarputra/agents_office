// Keeps the list of everybody who has contributed: site/contributors.json for About, and the pictures in README.md.
// "node tools/contributors.mjs" asks GitHub and writes both. The workflow "contributors" does that after every merge.
// Whoever is in the list stays, in the same order: the files change only when somebody new comes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  REPO = 'iskandarputra/agents_office',
  LIST = path.join(ROOT, 'site/contributors.json'),
  README = path.join(ROOT, 'README.md'),
  NOT = new Set(['claude', 'web-flow']), // a tool, and GitHub itself
  BEGIN = '<!-- contributors: written by tools/contributors.mjs -->',
  END = '<!-- /contributors -->';
/** old: the names so far. people: what GitHub says, { login, type }. */
export function merge(old, people) {
  const l = [...old],
    has = new Set(l.map((x) => x.toLowerCase()));
  for (const p of people) {
    const n = p?.login;
    if (typeof n !== 'string' || !/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(n) || p.type === 'Bot' || NOT.has(n.toLowerCase()) || has.has(n.toLowerCase())) continue;
    has.add(n.toLowerCase());
    l.push(n);
  }
  return l;
}
/** The README with these names between the two marks. */
export function write(text, names) {
  const a = text.indexOf(BEGIN),
    b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error('README.md has lost its marks for the contributors.');
  const pics = names.map((n) => `  <a href="https://github.com/${n}"><img src="https://github.com/${n}.png?size=96" width="48" height="48" alt="${n}" title="${n}"></a>`);
  return `${text.slice(0, a)}${BEGIN}\n<p>\n${pics.join('\n')}\n</p>\n${text.slice(b)}`;
}
async function ask(what) {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/${what}?per_page=100&page=${page}`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'agent-office', ...(process.env.GH_TOKEN && { authorization: `Bearer ${process.env.GH_TOKEN}` }) },
      signal: AbortSignal.timeout(20e3),
    });
    if (!r.ok) throw new Error(`GitHub said ${r.status}.`);
    const l = await r.json();
    all.push(...l);
    if (l.length < 100 || what === 'commits') break;
  }
  return all;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const old = JSON.parse(fs.readFileSync(LIST, 'utf8')),
    // GitHub's own list can be hours old. The newest commits have whoever has just been merged
    names = merge(old, [...(await ask('contributors')), ...(await ask('commits')).map((c) => c.author)]);
  fs.writeFileSync(LIST, JSON.stringify(names, null, 1) + '\n');
  fs.writeFileSync(README, write(fs.readFileSync(README, 'utf8'), names));
  console.log(names.length > old.length ? `New: ${names.slice(old.length).join(', ')}` : `Nobody new. ${names.length} in the list.`);
}
