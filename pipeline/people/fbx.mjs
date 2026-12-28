// Reads Rocketbox FBX files in Node.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.document = {
  createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }),
  createElement: () => ({}),
};
const T = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
export const THREE = T;
const here = path.dirname(fileURLToPath(import.meta.url));
export const RB = path.join(process.env.ROCKETBOX || path.join(here, '../source/rocketbox'), 'Assets/'),
  SITE = process.env.OFFICE_SITE || path.join(here, '../../site');
export const PEOPLE = JSON.parse(fs.readFileSync(path.join(here, 'people.json'), 'utf8'));
export function load(p) {
  const b = fs.readFileSync(p);
  const w = console.warn;
  console.warn = () => {};
  const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  console.warn = w;
  return o;
}
