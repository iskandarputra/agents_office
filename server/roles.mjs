// Which role somebody has, chosen by you for each project folder in roles.json (in the office's own folder, see paths.mjs):
//
//   { "folders": { "~/work/firmware": "embedded", "~/work/boards": "electronics", "warehouse": "fleet" } }
//
// This runs inside the hook. Only the role goes to the office, never the folder. A folder that isn't listed has no role.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROLES } from '../site/js/roles.js';
export { ROLES };
export const NONE = 'none'; // takes away a role that was given before
const same = process.platform === 'win32' || process.platform === 'darwin' ? (s) => s.toLowerCase() : (s) => s;
/** A role from the list, by its short or full name, or your own words. */
export function role(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (Object.hasOwn(ROLES, s.toLowerCase())) return s.toLowerCase();
  const k = Object.keys(ROLES).find((x) => ROLES[x].toLowerCase() === s.toLowerCase());
  return k || (s.toLowerCase() === NONE ? '' : s.slice(0, 40));
}
/** The role of a folder: the longest listed path that holds it, otherwise a listed name of the folder itself. */
export function roleOf(folders, dir) {
  if (!dir || typeof dir !== 'string' || !folders || typeof folders !== 'object') return '';
  const at = path.resolve(dir);
  let best = '',
    len = -1;
  for (const [k, v] of Object.entries(folders)) {
    const f = k.trim();
    if (!f) continue;
    if (!/[\\/]/.test(f) && !f.startsWith('~')) {
      if (len < 0 && same(path.basename(at)) === same(f)) [best, len] = [role(v), 0];
      continue;
    }
    const p = path.resolve(f.replace(/^~(?=$|[\\/])/, os.homedir())),
      rel = path.relative(same(p), same(at));
    if ((rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))) && p.length > len) [best, len] = [role(v), p.length];
  }
  return best;
}
export const rolesFile = (data) => path.join(data, 'roles.json');
/** Reads roles.json. Without the file, or when it can't be read, nobody has a role. */
export function folders(data) {
  try {
    const j = JSON.parse(fs.readFileSync(rolesFile(data), 'utf8'));
    return (j && typeof j.folders === 'object' && j.folders) || {};
  } catch {
    return {};
  }
}
