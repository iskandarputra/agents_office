// The packed files that the page loads: what is in them as JSON, then the numbers themselves. pack.py writes the same, and
// getPack() in site/js/core.js reads them.   [length of the JSON, 4 bytes][JSON, filled up with spaces to a multiple of 8][numbers]
import fs from 'node:fs';
export function pack(about, numbers) {
  let j = Buffer.from(JSON.stringify(about));
  j = Buffer.concat([j, Buffer.alloc((8 - ((j.length + 4) % 8)) % 8, ' ')]);
  const n = Buffer.alloc(4);
  n.writeUInt32LE(j.length);
  return Buffer.concat([n, j, numbers]);
}
export const save = (file, about, numbers) => fs.writeFileSync(file, pack(about, numbers));
