// Live pictures: monitors, the task board, the meeting display, the whiteboard and the prints.
import { nearest } from './usage.js';
import * as THREE from 'three';
import { patch, cube6 } from './core.js';
import { STATE } from './sim.js';
import { funBoard, film, funSlide, funDesk } from './fun/screens.js';

const TW = 512,
  TH = 304,
  R = Math.random;
const F = (c, s, w = 500) => {
  c.font = `${w} ${s}px "Instrument Sans", system-ui, sans-serif`;
};
const mono = (c, s) => {
  c.font = `${s}px ui-monospace, Menlo, Consolas, monospace`;
};
const rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function code(c, t, k, dark = true) {
  c.fillStyle = dark ? '#14191f' : '#fbfbf9';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = dark ? '#1b2229' : '#eceeed';
  c.fillRect(0, 0, 96, TH);
  c.fillRect(0, 0, TW, 20);
  const r = rnd(k * 99 + 7);
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i === 3 ? '#2c6e63' : dark ? '#4a5661' : '#b9c0c2';
    c.fillRect(10 + (r() > 0.5 ? 8 : 0), 32 + i * 17, 34 + r() * 36, 5);
  }
  const pal = dark
      ? ['#7fb6d9', '#c9d2d8', '#e0a872', '#8fc79a', '#c79ad0', '#65727d']
      : ['#2466a5', '#333', '#a85a18', '#2d7a45', '#7a4a9a', '#99a'],
    off = Math.floor(t * 0.9),
    typed = (t * 9) % 40;
  for (let i = 0; i < 17; i++) {
    const q = rnd((i + off) * 31 + k * 7 + 3);
    let x = 122 + Math.floor(q() * 4) * 12;
    const y = 32 + i * 15.6,
      n = q() < 0.12 ? 0 : 2 + q() * 5;
    c.fillStyle = dark ? '#3a4650' : '#c4cacc';
    c.fillRect(104, y, 8, 5);
    for (let j = 0; j < n; j++) {
      const w = 14 + q() * 58;
      if (i === 16 && x > 130 + typed * 6) break;
      c.fillStyle = pal[Math.floor(q() * 6)];
      c.fillRect(x, y, w, 6);
      x += w + 7;
    }
    if (i === 16 && t % 1 < 0.55) {
      c.fillStyle = '#fff';
      c.fillRect(x, y - 3, 2, 12);
    }
  }
}
function term(c, t, k) {
  c.fillStyle = '#0d1113';
  c.fillRect(0, 0, TW, TH);
  mono(c, 12);
  const off = Math.floor(t * 2.6),
    names = [
      'invoice.total',
      'invoice.refund',
      'auth.login',
      'auth.expired',
      'queue.retry',
      'queue.order',
      'search.rank',
      'search.empty',
      'export.csv',
      'webhook.sign',
    ];
  for (let i = 0; i < 18; i++) {
    const n = i + off,
      bad = n % 37 === 11;
    c.fillStyle = bad ? '#e0705f' : '#5fbf8b';
    c.fillText(bad ? 'FAIL' : 'PASS', 14, 22 + i * 16);
    c.fillStyle = '#aab6b8';
    c.fillText(`${names[n % 10]}  ${((n * 7) % 90) + 4} ms`, 58, 22 + i * 16);
  }
  c.fillStyle = '#1c2426';
  c.fillRect(300, 14, 196, 70);
  F(c, 26, 600);
  c.fillStyle = '#e8efee';
  c.fillText(`${(off * 3) % 214}/214`, 314, 50);
  c.fillStyle = '#2f8f6b';
  c.fillRect(314, 62, (168 * ((off * 3) % 214)) / 214, 6);
}
function dash(c, t, k) {
  c.fillStyle = '#fafaf8';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = '#12433e';
  c.fillRect(0, 0, TW, 26);
  const r = rnd(k * 17 + 5);
  for (let i = 0; i < 3; i++) {
    const x = 16 + i * 164;
    c.fillStyle = '#eceeea';
    c.fillRect(x, 40, 152, 62);
    F(c, 24, 600);
    c.fillStyle = '#17211f';
    c.fillText(
      [
        `${(41.2 + Math.sin(t * 0.3 + i) * 0.6).toFixed(1)}k`,
        `${(98.9 + Math.sin(t * 0.2) * 0.2).toFixed(1)}%`,
        `${Math.round(212 + Math.sin(t * 0.4) * 9)} ms`,
      ][i],
      x + 12,
      78,
    );
    c.fillStyle = '#9aa7a4';
    c.fillRect(x + 12, 52, 60, 5);
  }
  c.strokeStyle = '#1b7f72';
  c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const y = 210 - Math.sin((i + t * 1.5) * 0.22) * 22 - Math.sin((i + t) * 0.09 + k) * 26;
    i ? c.lineTo(16 + i * 5, y) : c.moveTo(16, y);
  }
  c.stroke();
  for (let i = 0; i < 9; i++) {
    const h = 30 + r() * 90 + Math.sin(t * 0.5 + i) * 6;
    c.fillStyle = i === 6 ? '#e07b00' : '#b9cfca';
    c.fillRect(338 + i * 18, 286 - h, 12, h);
  }
}
function doc(c, t, k) {
  c.fillStyle = '#e9ebea';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = '#fff';
  c.fillRect(76, 14, 360, TH);
  const r = rnd(k * 41 + 9);
  c.fillStyle = '#1b2422';
  c.fillRect(106, 38, 190, 13);
  const n = Math.floor(t * 1.4) % 60;
  for (let i = 0; i < 14; i++) {
    if (i === 5) {
      c.fillStyle = '#34413e';
      c.fillRect(106, 72 + i * 15, 120, 8);
      continue;
    }
    c.fillStyle = '#b4bcba';
    const w = i === 13 ? 40 + n * 3.5 : 300 - r() * 70;
    c.fillRect(106, 72 + i * 15, w, 5);
  }
}
function design(c, t, k) {
  c.fillStyle = '#d8dad8';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 70, TH);
  c.fillRect(TW - 84, 0, 84, TH);
  const cols = ['#1b7f72', '#e2b04a', '#d8694a', '#27474b'];
  for (let i = 0; i < 3; i++) {
    const x = 92 + i * 108;
    c.fillStyle = '#fff';
    c.fillRect(x, 48, 94, 200);
    c.fillStyle = cols[(i + k) % 4];
    c.fillRect(x, 48, 94, 70);
    c.beginPath();
    c.fillStyle = cols[(i + k + 1) % 4];
    c.arc(x + 47, 83, 20 + Math.sin(t + i) * 2, 0, 7);
    c.fill();
    c.fillStyle = '#c3cac8';
    c.fillRect(x + 10, 134, 60, 6);
    c.fillRect(x + 10, 148, 74, 4);
    c.fillRect(x + 10, 158, 50, 4);
    c.fillStyle = '#17211f';
    c.fillRect(x + 10, 220, 74, 16);
  }
  const i = Math.floor(t / 4) % 3;
  c.strokeStyle = '#2f7de0';
  c.lineWidth = 2;
  c.strokeRect(90 + i * 108, 46, 98, 204);
}
const KIND = [
  [doc, dash],
  [code, term],
  [design, code],
  [term, code],
  [design, design],
  [dash, term],
  [(c, t, k) => code(c, t, k, false), doc],
  [dash, code],
];

// ---- pictures for three of the roles: made up in the demo, and only a picture in the live office
function firmware(c, t, k) {
  code(c, t, k);
  // below the code: what the board says over its cable
  c.fillStyle = '#0b1012';
  c.fillRect(96, 206, TW - 96, TH - 206);
  c.fillStyle = '#26313a';
  c.fillRect(96, 206, TW - 96, 2);
  mono(c, 12);
  const S = ['boot: clock 170 MHz', 'can0: up, 1 Mbit', 'motor: loop 20 kHz ok', 'imu: 1.0 g, offset saved', 'adc: 4 channels ready', 'motor: current limit 12 A', 'watchdog: fed', 'log: 0 lost frames'],
    n = Math.floor(t * 0.8);
  for (let i = 0; i < 6; i++) {
    const j = n + i;
    c.fillStyle = '#5b7078';
    c.fillText(`${(j * 1.25).toFixed(2).padStart(8, ' ')}`, 106, 224 + i * 14.5);
    c.fillStyle = j % 5 === 1 ? '#8fd6a6' : '#b9c7cc';
    c.fillText(S[(j * 3) % S.length], 178, 224 + i * 14.5);
  }
}
function debug(c, t) {
  // registers, a signal and where the program has stopped
  c.fillStyle = '#12171b';
  c.fillRect(0, 0, TW, TH);
  mono(c, 13);
  const n = Math.floor(t / 2.5);
  for (let i = 0; i < 12; i++) {
    const r = rnd(i * 31 + (i % 4 === n % 4 ? n : 0));
    c.fillStyle = '#6d7f89';
    c.fillText(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'sp', 'lr', 'pc', 'psr'][i], 18, 36 + i * 21);
    c.fillStyle = i % 4 === n % 4 ? '#f0c445' : '#c9d5da';
    c.fillText('0x' + Math.floor(r() * 2 ** 32).toString(16).padStart(8, '0'), 54, 36 + i * 21);
  }
  c.strokeStyle = '#26313a';
  c.strokeRect(176.5, 18.5, 318, 262);
  ['#7fd1f0', '#f0c445', '#8fd6a6', '#e58f8f'].forEach((col, j) => {
    c.strokeStyle = col;
    c.lineWidth = 1.6;
    c.beginPath();
    let on = 0;
    for (let x = 0; x < 316; x += 4) {
      const v = (Math.sin((Math.floor((x + t * 26) / (9 + j * 7)) * (j + 3) * 12.9898) % 628) * 43758.5) % 1 > 0 ? 1 : 0,
        y = 74 + j * 60 - v * 32;
      if (!x) c.moveTo(178, y);
      else {
        if (v !== on) c.lineTo(178 + x, 74 + j * 60 - on * 32);
        c.lineTo(178 + x, y);
      }
      on = v;
    }
    c.stroke();
  });
  c.lineWidth = 1;
}
function schematic(c, t, k) {
  c.fillStyle = '#f4f3ec';
  c.fillRect(0, 0, TW, TH);
  c.strokeStyle = '#e2e0d4';
  c.beginPath();
  for (let x = 0; x < TW; x += 16) c.moveTo(x + 0.5, 0), c.lineTo(x + 0.5, TH);
  for (let y = 0; y < TH; y += 16) c.moveTo(0, y + 0.5), c.lineTo(TW, y + 0.5);
  c.stroke();
  const wire = (...p) => {
    c.strokeStyle = '#2f7a4e';
    c.lineWidth = 2;
    c.beginPath();
    p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  const chip = (x, y, w, h, name, pins) => {
    c.fillStyle = '#fdf6d8';
    c.strokeStyle = '#8e3a2e';
    c.lineWidth = 2;
    c.fillRect(x, y, w, h);
    c.strokeRect(x, y, w, h);
    c.fillStyle = '#4a3a30';
    F(c, 13, 600);
    c.fillText(name, x + 10, y + h / 2 + 4);
    c.strokeStyle = '#8e3a2e';
    c.beginPath();
    for (let i = 0; i < pins; i++) {
      const q = y + 16 + i * 16;
      c.moveTo(x, q), c.lineTo(x - 14, q);
      c.moveTo(x + w, q), c.lineTo(x + w + 14, q);
    }
    c.stroke();
  };
  chip(208, 80, 112, 144, 'MCU', 8);
  chip(48, 96, 80, 64, 'SENSOR', 3);
  chip(400, 112, 72, 80, 'DRIVER', 4);
  wire([142, 112], [194, 112]);
  wire([142, 128], [168, 128], [168, 144], [194, 144]);
  wire([334, 128], [386, 128]);
  wire([334, 144], [360, 144], [360, 160], [386, 160]);
  wire([80, 272], [272, 272], [272, 240]);
  c.strokeStyle = '#8e3a2e';
  c.lineWidth = 2;
  for (const [x, y] of [[80, 208], [112, 208], [352, 240], [448, 240]]) {
    c.strokeRect(x - 5, y, 10, 26);
    c.beginPath();
    c.moveTo(x, y - 12), c.lineTo(x, y), c.moveTo(x, y + 26), c.lineTo(x, y + 40);
    c.moveTo(x - 9, y + 40), c.lineTo(x + 9, y + 40);
    c.stroke();
  }
  // the wire that is being drawn
  const e = Math.min(1, (t % 9) / 5);
  wire([486, 128], [486 + 12 * Math.min(1, e * 3), 128], [498, 128 + 130 * Math.max(0, e - 0.33) * 1.5]);
}
function pcb(c, t) {
  c.fillStyle = '#0c1210';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = '#123527';
  c.beginPath();
  c.roundRect(56, 28, 400, 248, 12);
  c.fill();
  const r = rnd(41),
    done = Math.floor(t * 0.9) % 34;
  for (let i = 0; i < 26 + done * 0.5; i++) {
    c.strokeStyle = i % 3 ? '#c8553d' : '#4c79c9';
    c.lineWidth = i % 5 ? 2.4 : 5;
    let x = 80 + r() * 350,
      y = 46 + r() * 210;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 3; j++) {
      const d = 14 + r() * 46,
        a = (Math.floor(r() * 8) * Math.PI) / 4;
      x = Math.min(446, Math.max(66, x + Math.cos(a) * d));
      y = Math.min(266, Math.max(38, y + Math.sin(a) * d));
      c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = '#d8b45a';
    c.beginPath();
    c.arc(x, y, 4, 0, 7);
    c.fill();
  }
  c.fillStyle = '#d8b45a';
  for (let i = 0; i < 10; i++) for (const s of [0, 1]) c.fillRect(204 + i * 10, 106 + s * 84, 5, 14), c.fillRect(196 + s * 104, 120 + i * 7, 12, 3.5);
  c.strokeStyle = '#e9efe9';
  c.lineWidth = 1.5;
  c.strokeRect(210, 122, 84, 66);
  for (const [x, y] of [[72, 44], [440, 44], [72, 260], [440, 260]]) {
    c.fillStyle = '#d8b45a';
    c.beginPath();
    c.arc(x, y, 9, 0, 7);
    c.fill();
    c.fillStyle = '#0c1210';
    c.beginPath();
    c.arc(x, y, 5, 0, 7);
    c.fill();
  }
}
function fleetLog(c, t) {
  // batteries over the day, and what the robots did
  c.fillStyle = '#10201f';
  c.fillRect(0, 0, TW, TH);
  F(c, 18, 600);
  c.fillStyle = '#e6efec';
  c.fillText('Battery today', 24, 34);
  F(c, 13, 500);
  c.fillStyle = '#d9a75b';
  c.fillText('Simulated', TW - 88, 33);
  c.strokeStyle = 'rgba(160,200,190,.16)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 4; i++) c.moveTo(24, 56 + i * 32), c.lineTo(TW - 24, 56 + i * 32);
  c.stroke();
  [['#ffb45c', 150, 40], ['#63d2c2', 205, 90]].forEach(([col, T, o]) => {
    c.strokeStyle = col;
    c.lineWidth = 2.5;
    c.beginPath();
    for (let x = 0; x <= TW - 48; x += 4) {
      const p = ((x + o + t * 1.5) % T) / T,
        v = p < 0.76 ? 0.92 - p * 0.92 : 0.22 + (p - 0.76) * 2.9;
      x ? c.lineTo(24 + x, 154 - v * 98) : c.moveTo(24, 154 - v * 98);
    }
    c.stroke();
  });
  F(c, 14, 500);
  const L = ['Coffee robot: cup delivered', 'Tray robot: round finished', 'Coffee robot: cup collected', 'Coffee robot: way blocked, new route', 'Tray robot: charging', 'Coffee robot: back at the charger'],
    n = Math.floor(t / 6);
  for (let i = 0; i < 5; i++) {
    const s = L[(n + 5 - i) % L.length];
    c.fillStyle = s[0] === 'C' ? '#ffb45c' : '#63d2c2';
    c.beginPath();
    c.arc(31, 188 + i * 24, 4.5, 0, 7);
    c.fill();
    c.fillStyle = i ? '#a9bfba' : '#e6efec';
    c.fillText(s, 46, 193 + i * 24);
  }
}
const FOR = { embedded: [firmware, debug], electronics: [schematic, pcb] };
/** The picture for somebody with one of these roles, or nothing. */
const ofJob = (job, m, fleet) => (job === 'fleet' ? (m ? fleetLog : fleet) : Object.hasOwn(FOR, job) ? FOR[job][m] : null);

// ---- live office: a picture of the kind of work, never its content
function shell(c, t, k) {
  c.fillStyle = '#0d1113';
  c.fillRect(0, 0, TW, TH);
  const off = Math.floor(t * 2.2);
  for (let i = 0; i < 17; i++) {
    const q = rnd((i + off) * 53 + k * 11 + 3),
      top = 44 + i * 15;
    if (top > TH - 8) break;
    c.fillStyle = q() < 0.16 ? '#4fb58a' : '#5d6b6e';
    let x = 16;
    const n = 1 + Math.floor(q() * 4);
    for (let j = 0; j < n; j++) {
      const w = 20 + q() * 90;
      c.fillRect(x, top, w, 6);
      x += w + 8;
    }
  }
}
function page(c, t, k) {
  c.fillStyle = '#e4e7e6';
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = '#fff';
  c.fillRect(26, 40, TW - 52, TH);
  const y0 = -((t * 9) % 300);
  for (let i = 0; i < 44; i++) {
    const y = y0 + 60 + i * 16;
    if (y < 42 || y > TH) continue;
    const q = rnd((i % 19) * 37 + k * 5 + 1),
      v = q();
    if (i % 19 === 4) {
      c.fillStyle = '#c9d6d2';
      c.fillRect(50, y - 4, 180, 14);
      continue;
    }
    c.fillStyle = i % 9 === 0 ? '#34413e' : '#b6bfbc';
    c.fillRect(50, y, i % 9 === 0 ? 150 : 250 + v * 150, 6);
  }
}
function calm(c, t, k, name, sub) {
  const g = c.createLinearGradient(0, 0, TW, TH);
  g.addColorStop(0, '#173c3a');
  g.addColorStop(1, '#0f2524');
  c.fillStyle = g;
  c.fillRect(0, 0, TW, TH);
  c.fillStyle = 'rgba(240,154,46,.16)';
  c.beginPath();
  c.arc(TW * 0.8, TH * (0.9 + Math.sin(t * 0.1) * 0.02), 130, 0, 7);
  c.fill();
  if (!name) return;
  F(c, 34, 600);
  c.fillStyle = '#eef4f2';
  c.fillText(fit(c, name, TW - 60), 30, 150);
  F(c, 20, 500);
  c.fillStyle = '#9fbab5';
  c.fillText(fit(c, sub, TW - 60), 30, 184);
}
const fit = (c, s, w) => {
  s = String(s || '');
  if (c.measureText(s).width <= w) return s;
  while (s.length > 1 && c.measureText(s + '…').width > w) s = s.slice(0, -1);
  return s + '…';
};
function bar(c, text, col) {
  c.fillStyle = '#12201f';
  c.fillRect(0, 0, TW, 32);
  c.fillStyle = col;
  c.beginPath();
  c.arc(18, 16, 6, 0, 7);
  c.fill();
  F(c, 17, 600);
  c.fillStyle = '#eef4f2';
  c.fillText(fit(c, text, TW - 50), 34, 22);
}
function real(c, t, k, a, second, own) {
  if (!a) {
    c.fillStyle = '#050606';
    c.fillRect(0, 0, TW, TH);
    return;
  }
  const d = a.d,
    on = d.state === 'work';
  if (second) {
    if (on && own) return own(c, t * 0.4, k);
    on && d.kind === 'edit' ? page(c, t * 0.2, k) : on ? code(c, t * 0.12, k) : calm(c, t, k);
    return;
  }
  if (d.state === 'need') {
    c.fillStyle = '#3a2308';
    c.fillRect(0, 0, TW, TH);
    F(c, 44, 600);
    c.fillStyle = '#ffb45c';
    c.fillText('Needs you', 30, 150);
    F(c, 21, 500);
    c.fillStyle = '#f3dcc0';
    c.fillText(fit(c, d.text, TW - 60), 30, 188);
    return;
  }
  if (!on && d.state !== 'think') return calm(c, t, k, d.name, d.text);
  (({ edit: own, run: shell, read: page, web: page, plan: page, delegate: page, other: shell })[d.kind] || own || code)(
    c,
    on ? t : t * 0.05,
    k,
  );
  bar(c, d.text, STATE[a.state][1]);
}

export class Screens {
  constructor(room, scene) {
    this.t = 0;
    this.n = 0;
    const L = room.layout;
    this.tiles = [];
    const cv = (this.cv = document.createElement('canvas'));
    cv.width = TW * 4;
    cv.height = TH * 4;
    this.c = cv.getContext('2d');
    this.map = new THREE.CanvasTexture(cv);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    const glass = (map, e) =>
        new THREE.MeshStandardMaterial({
          color: 0x050607,
          roughness: 0.22,
          emissive: 0xffffff,
          emissiveMap: map,
          emissiveIntensity: e,
          envMapIntensity: 0.55,
        }),
      dm = (this.dm = glass(this.map, 1.15));
    let k = 0;
    const pos = [],
      nor = [],
      uv = [],
      idx = [];
    for (const s of L.screens)
      if (s.desk !== undefined) {
        const seat = L.seats[s.desk],
          c = Math.cos(seat.rz),
          n = Math.sin(seat.rz),
          tile = k++,
          col = tile % 4,
          row = Math.floor(tile / 4);
        this.tiles.push([s.desk, +s.id.split('_')[1], col, row]);
        const a = s.rz,
          P = (u, v) => {
            const lx = s.loc[0] + u * Math.cos(a),
              ly = s.loc[1] + u * Math.sin(a);
            return [seat.origin[0] + lx * c - ly * n, s.loc[2] + v, -(seat.origin[1] + lx * n + ly * c)];
          },
          w = s.s[0] / 2,
          h = s.s[1] / 2,
          b = pos.length / 3,
          nx = Math.sin(a),
          ny = -Math.cos(a);
        for (const [u, v, uu, vv] of [
          [-w, -h, 0, 0],
          [w, -h, 1, 0],
          [w, h, 1, 1],
          [-w, h, 0, 1],
        ]) {
          pos.push(...P(u, v));
          nor.push(nx * c - ny * n, 0, -(nx * n + ny * c));
          uv.push((col + 0.004 + uu * 0.992) / 4, 1 - (row + 1 - (0.005 + vv * 0.99)) / 4);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    // open laptops
    const lap = (m, tile, ry) => {
      const b = pos.length / 3,
        v = new THREE.Vector3(),
        n = new THREE.Vector3(0, 0, 1).transformDirection(m),
        c = tile % 4,
        r = Math.floor(tile / 4);
      for (const [u, w, a, q] of [
        [-0.147, -0.097, 0, 0],
        [0.147, -0.097, 1, 0],
        [0.147, 0.097, 1, 1],
        [-0.147, 0.097, 0, 1],
      ]) {
        v.set(u, w, 0.0042).applyMatrix4(m);
        pos.push(v.x, v.z, -v.y);
        nor.push(n.x, n.z, -n.y);
        uv.push((c + 0.004 + a * 0.992) / 4, 1 - (r + 1 - (0.005 + q * 0.99)) / 4);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const Mx = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z),
      Rz = (a) => new THREE.Matrix4().makeRotationZ(a),
      Rx = (a) => new THREE.Matrix4().makeRotationX(a);
    [2, 5, 7].forEach((d, i) => {
      const q = L.seats[d];
      lap(
        Mx(q.origin[0], q.origin[1], 0)
          .multiply(Rz(q.rz))
          .multiply(Mx(-0.61, 0.53, 0.87))
          .multiply(Rz(0.35))
          .multiply(Rx((74 * Math.PI) / 180)),
        this.tiles.findIndex((x) => x[0] === d && x[1] === 0),
      );
    });
    lap(
      Mx(2.79, 9.38, 0.85)
        .multiply(Rz(Math.PI / 2))
        .multiply(Rx(((90 - 16) * Math.PI) / 180)),
      1,
    );
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    scene.add(new THREE.Mesh(g, dm));
    this.tiles.forEach((_, i) => this.tile(i));
    const wall = (id, w, h, e) => {
      const s = L.screens.find((x) => x.id === id),
        q = document.createElement('canvas');
      q.width = w;
      q.height = h;
      const t = new THREE.CanvasTexture(q);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(...s.s), e ? glass(t, e) : null);
      m.position.set(s.p[0], s.p[2], -s.p[1]);
      m.rotation.y = Math.atan2(s.n[0], -s.n[1]);
      scene.add(m);
      return { c: q.getContext('2d'), t, m, s };
    };
    this.board = wall('board', 1420, 800, 1.0);
    this.meet = wall('meet', 1280, 720, 1.0);
    this.white = wall('white', 1170, 595, 0);
    this.lit = [];
    const print = (o, map, rough, p) => {
      const ac = cube6();
      o.material = patch(new THREE.MeshStandardMaterial({ map, roughness: rough }), 'p', { ac });
      o.receiveShadow = true;
      this.lit.push([o, ac]);
    };
    this.sketch(this.white.c);
    print(this.white.m, this.white.t, 0.25);
    L.art.forEach((a, i) => {
      const q = document.createElement('canvas');
      q.width = 520;
      q.height = 720;
      this.art(q.getContext('2d'), i);
      const t = new THREE.CanvasTexture(q);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(...a.s));
      m.position.set(a.p[0], a.p[2], -a.p[1]);
      m.rotation.y = Math.PI / 2;
      scene.add(m);
      print(m, t, 0.6);
    });
    // clock hands
    const h = new THREE.MeshBasicMaterial({ color: 0x15181a }),
      hand = (l, w) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).translate(0, l / 2 - 0.01, 0), h);
        m.position.set(9.9, 2.72, -10.949);
        scene.add(m);
        return m;
      };
    this.hh = hand(0.085, 0.009);
    this.mh = hand(0.125, 0.006);
  }
  light(pr) {
    for (const [o, ac] of this.lit) pr.sample(o.position.x + (o.position.x < 9 ? 0.3 : -0.3), o.position.y, o.position.z, ac);
  }
  tile(i) {
    const [d, m, col, row] = this.tiles[i],
      c = this.c,
      job = this.sim?.agents.find((a) => (this.live ? a.home === this.live.seats[d] : a.desk === d))?.job,
      own = ofJob(job, m, (x) => this.gear && x.drawImage(this.gear.map.c.canvas, 0, this.live ? 32 : 5, TW, this.live ? TH - 32 : 294));
    c.save();
    c.translate(col * TW, row * TH);
    c.beginPath();
    c.rect(0, 0, TW, TH);
    c.clip();
    const s = this.live?.seats[d].who;
    if (s?.pc && s.off && s.seat === this.live.seats[d]) funDesk(c, s.pc, this.live.fun.clock - s.pc.t0, m > 0, this.live.fun);
    else
    this.live
      ? real(
          c,
          this.t + d * 13,
          d * 2 + m + 1,
          this.live.agents.find((a) => a.home === this.live.seats[d] && (a.seat === a.home || a.state !== 'rest')),
          m > 0,
          own,
        )
      : (own || KIND[d][m])(c, this.t + d * 13, d * 2 + m + 1);
    c.restore();
  }
  // every number and name on these two comes from the feed
  liveBoard(sim) {
    if (!sim.stats.agents.length && sim.fun && sim.fun.mode !== 'off') {
      funBoard(this.board.c, sim.fun);
      this.board.t.needsUpdate = true;
      return;
    }
    const c = this.board.c,
      W = 1420,
      H = 800,
      all = sim.stats.agents;
    c.fillStyle = '#10201f';
    c.fillRect(0, 0, W, H);
    F(c, 38, 600);
    c.fillStyle = '#eef4f2';
    c.fillText('Right now', 44, 66);
    [
      ['Needs you', (a) => a.state === 'need', '#e07b00'],
      ['Working', (a) => ['work', 'think', 'quiet'].includes(a.state), '#2fa37d'],
      ['Idle', (a) => ['idle', 'failed'].includes(a.state), '#8a78c9'],
    ].forEach(([t, f, col], i) => {
      const x = 44 + i * 450,
        l = all.filter(f),
        max = l.length > 7 ? 6 : 7;
      F(c, 22, 600);
      c.fillStyle = col;
      c.fillRect(x, 100, 420, 5);
      c.fillStyle = '#dbe6e3';
      c.fillText(l.length ? `${t} (${l.length})` : t, x, 140);
      l.slice(0, max).forEach((a, j) => {
        const y = 162 + j * 88;
        c.fillStyle = '#1b302e';
        c.beginPath();
        c.roundRect(x, y, 420, 76, 10);
        c.fill();
        if (a.parent) {
          c.fillStyle = col;
          c.fillRect(x, y + 14, 4, 48);
        }
        F(c, 20, 600);
        c.fillStyle = '#f0f5f3';
        c.fillText(fit(c, a.name, 380), x + 18, y + 31);
        F(c, 17, 400);
        c.fillStyle = '#9fb5b1';
        c.fillText(fit(c, a.text, 384), x + 18, y + 57);
      });
      if (l.length > max) {
        F(c, 19, 500);
        c.fillStyle = '#9fb5b1';
        c.fillText(`and ${l.length - max} more`, x + 4, 162 + max * 88 + 34);
      }
    });
    this.board.t.needsUpdate = true;
  }
  liveMeet(sim) {
    const c = this.meet.c,
      W = 1280,
      H = 720,
      all = sim.stats.agents,
      off = sim.fun && sim.fun.mode !== 'off',
      sum = (k) => all.reduce((n, a) => n + a[k], 0);
    if (off && sim.fun.film) return; // the film draws itself, see update()
    if (off && !all.length) {
      funSlide(c, sim.fun);
      this.meet.t.needsUpdate = true;
      return;
    }
    c.fillStyle = '#f7f7f4';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#12433e';
    c.fillRect(0, 0, 26, H);
    F(c, 52, 600);
    c.fillStyle = '#16211f';
    c.fillText(all.length ? 'Everyone in the office' : 'Nobody is here yet', 80, 110);
    if (!all.length) {
      this.meet.t.needsUpdate = true;
      return;
    }
    F(c, 25, 500);
    c.fillStyle = '#5c6a67';
    c.fillText(
      `${sum('tools')} steps taken, ${sum('errors')} failed, by ${all.filter((a) => !a.parent).length} sessions and ${all.filter((a) => a.parent).length} helpers`,
      82,
      156,
    );
    const by = {},
      near = nearest();
    near?.windows.slice(0, 2).forEach((w, i) => {
      const y = 566 + i * 62;
      F(c, 24, 500);
      c.fillStyle = '#5c6a67';
      c.fillText(`${w.name === 'Week' ? 'Weekly' : w.name === '5 hours' ? '5-hour' : 'Spend'} limit`, 82, y);
      c.fillStyle = '#dfe4e1';
      c.fillRect(260, y - 17, 760, 18);
      c.fillStyle = w.used >= 90 ? '#c96a00' : '#12433e';
      c.fillRect(260, y - 17, 7.6 * w.used, 18);
      c.fillStyle = '#2b3836';
      c.fillText(`${Math.round(w.used)}% used`, 1044, y);
    });
    for (const a of all) by[a.project || 'No folder'] = (by[a.project || 'No folder'] || 0) + a.tools;
    const rows = Object.entries(by)
        .sort((a, b) => b[1] - a[1])
        .slice(0, near ? 3 : 5),
      mx = Math.max(1, rows[0][1]);
    rows.forEach(([n, v], i) => {
      const y = 238 + i * 92;
      F(c, 28, 500);
      c.fillStyle = '#2b3836';
      c.fillText(fit(c, n, 860), 82, y);
      c.fillText(String(v), 1090, y + 32);
      c.fillStyle = '#dfe4e1';
      c.fillRect(82, y + 14, 980, 20);
      c.fillStyle = '#1b7f72';
      c.fillRect(82, y + 14, (980 * v) / mx, 20);
    });
    this.meet.t.needsUpdate = true;
  }
  drawBoard(sim) {
    if (this.live) return this.liveBoard(sim);
    const c = this.board.c,
      W = 1420,
      H = 800;
    c.fillStyle = '#10201f';
    c.fillRect(0, 0, W, H);
    F(c, 38, 600);
    c.fillStyle = '#eef4f2';
    c.fillText('Today', 44, 66);
    F(c, 20, 500);
    c.fillStyle = '#8fa8a4';
    c.fillText('Sample data', 170, 64);
    const cols = [
      ['Needs you', (a) => a.state === 'need', '#e07b00'],
      ['Working', (a) => ['work', 'think', 'walk'].includes(a.state), '#2fa37d'],
      ['Meetings and breaks', (a) => ['meet', 'talk', 'rest'].includes(a.state), '#8a78c9'],
    ];
    cols.forEach(([t, f, col], i) => {
      const x = 44 + i * 450;
      F(c, 22, 600);
      c.fillStyle = col;
      c.fillRect(x, 100, 420, 5);
      c.fillStyle = '#dbe6e3';
      c.fillText(t, x, 140);
      sim.agents
        .filter(f)
        .slice(0, 7)
        .forEach((a, j) => {
          const y = 162 + j * 88;
          c.fillStyle = '#1b302e';
          c.beginPath();
          c.roundRect(x, y, 420, 76, 10);
          c.fill();
          F(c, 20, 600);
          c.fillStyle = '#f0f5f3';
          c.fillText(a.name, x + 18, y + 31);
          F(c, 17, 400);
          c.fillStyle = '#9fb5b1';
          c.fillText(a.task, x + 18, y + 57, 384);
          c.fillStyle = '#2b4542';
          c.fillRect(x + 270, y + 22, 130, 6);
          c.fillStyle = col;
          c.fillRect(x + 270, y + 22, 130 * a.prog, 6);
        });
    });
    this.board.t.needsUpdate = true;
  }
  drawMeet(sim) {
    if (this.live) return this.liveMeet(sim);
    const c = this.meet.c,
      t = this.t,
      W = 1280,
      H = 720;
    c.fillStyle = '#f7f7f4';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#12433e';
    c.fillRect(0, 0, 26, H);
    F(c, 52, 600);
    c.fillStyle = '#16211f';
    c.fillText(sim.topic || 'Release 2.4 plan', 80, 110);
    F(c, 24, 500);
    c.fillStyle = '#7d8a87';
    c.fillText('Sample slide', 82, 152);
    const rows = [
      ['Queue retries', 0.92],
      ['Settings screen', 0.64],
      ['Billing tests', 0.78],
      ['Docs', 0.41],
    ];
    rows.forEach(([n, v], i) => {
      const y = 226 + i * 104;
      F(c, 28, 500);
      c.fillStyle = '#2b3836';
      c.fillText(n, 82, y);
      c.fillStyle = '#dfe4e1';
      c.fillRect(82, y + 18, 560, 20);
      c.fillStyle = i === 3 ? '#e07b00' : '#1b7f72';
      c.fillRect(82, y + 18, 560 * Math.min(1, v + Math.sin(t * 0.1) * 0.01), 20);
    });
    c.strokeStyle = '#1b7f72';
    c.lineWidth = 7;
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const y = 560 - i * 7 - Math.sin(i * 0.5 + (sim.topicN || 0)) * 26;
      i ? c.lineTo(740 + i * 11.5, y) : c.moveTo(740, y);
    }
    c.stroke();
    c.fillStyle = '#aeb8b5';
    c.fillRect(736, 600, 470, 3);
    this.meet.t.needsUpdate = true;
  }
  sketch(c) {
    c.fillStyle = '#f1f1ee';
    c.fillRect(0, 0, 1170, 595);
    c.lineCap = 'round';
    const j = () => (R() - 0.5) * 3,
      line = (p, col, w = 4) => {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        p.forEach(([x, y], i) => (i ? c.lineTo(x + j(), y + j()) : c.moveTo(x, y)));
        c.stroke();
      },
      box = (x, y, w, h, col) =>
        line(
          [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
            [x, y - 2],
          ],
          col,
        ),
      note = (x, y, n, col) => {
        for (let i = 0; i < n; i++) {
          const p = [];
          for (let k = 0; k < 14; k++) p.push([x + k * 9, y + i * 26 + Math.sin(k * 2.1 + i) * 5]);
          line(p.slice(0, 8 + R() * 6), col, 3);
        }
      };
    box(80, 90, 210, 110, '#22282c');
    box(430, 70, 230, 120, '#22282c');
    box(430, 330, 230, 120, '#22282c');
    box(820, 200, 240, 130, '#1d4f9e');
    note(105, 125, 3, '#22282c');
    note(460, 105, 3, '#22282c');
    note(460, 365, 3, '#22282c');
    note(850, 240, 3, '#1d4f9e');
    for (const p of [
      [
        [292, 145],
        [425, 132],
      ],
      [
        [545, 192],
        [545, 326],
      ],
      [
        [662, 130],
        [815, 240],
      ],
      [
        [662, 390],
        [815, 300],
      ],
    ])
      line(p, '#b8372c', 4);
    c.fillStyle = 'rgba(60,70,80,.05)';
    c.fillRect(150, 420, 220, 90);
    note(110, 430, 4, '#1c7a4a');
  }
  art(c, i) {
    c.fillStyle = '#ece8df';
    c.fillRect(0, 0, 520, 720);
    const S = (col, f) => {
      c.fillStyle = col;
      c.beginPath();
      f();
      c.fill();
    };
    if (i === 0) {
      S('#1f4a4c', () => c.arc(260, 470, 170, Math.PI, 0));
      S('#c9653f', () => c.arc(330, 250, 92, 0, 7));
      S('#dcb35a', () => c.rect(90, 470, 340, 60));
      S('#2b2f31', () => c.rect(90, 548, 340, 14));
    }
    if (i === 1)
      for (let k = 0; k < 7; k++)
        S(['#1f4a4c', '#3f7472', '#8fae9f', '#dcb35a', '#cf8a4e', '#c9653f', '#7d3a2b'][k], () => {
          c.moveTo(70, 140 + k * 66);
          c.bezierCurveTo(180, 80 + k * 66, 320, 230 + k * 60, 450, 130 + k * 66);
          c.lineTo(450, 196 + k * 66);
          c.bezierCurveTo(320, 296 + k * 60, 180, 146 + k * 66, 70, 206 + k * 66);
        });
    if (i === 2) {
      S('#c9653f', () => {
        c.moveTo(110, 590);
        c.lineTo(260, 150);
        c.lineTo(410, 590);
      });
      S('#ece8df', () => {
        c.moveTo(190, 590);
        c.lineTo(260, 380);
        c.lineTo(330, 590);
      });
      S('#1f4a4c', () => c.arc(130, 190, 46, 0, 7));
    }
    const im = c.getImageData(0, 0, 520, 720);
    for (let k = 0; k < im.data.length; k += 4) {
      const n = (R() - 0.5) * 12;
      im.data[k] += n;
      im.data[k + 1] += n;
      im.data[k + 2] += n;
    }
    c.putImageData(im, 0, 0);
  }
  update(dt, sim) {
    this.gear = sim.gear;
    if (this.sim !== sim) {
      this.sim = sim;
      this.tiles.forEach((_, i) => this.tile(i));
      this.map.needsUpdate = true;
    }
    if (sim.demo && this.live) {
      this.live = null; // the demo went back to its working day
      this.tiles.forEach((_, i) => this.tile(i));
      this.map.needsUpdate = true;
    }
    if (!sim.demo && this.live !== sim) {
      this.live = sim;
      this.tiles.forEach((_, i) => this.tile(i));
      this.map.needsUpdate = true;
      for (const s of sim.seats)
        if (s.laptop) {
          const m = s.laptop.userData.screen.material,
            q = (this.lap ??= {});
          q.c ??= document.createElement('canvas');
          q.c.width = TW;
          q.c.height = TH;
          q.x ??= q.c.getContext('2d');
          q.t ??= new THREE.CanvasTexture(q.c);
          q.t.colorSpace = THREE.SRGBColorSpace;
          m.emissiveMap = q.t;
        }
      if (this.lap) {
        code(this.lap.x, 3, 5);
        this.lap.t.needsUpdate = true;
      }
    }
    this.t += dt;
    this.acc = (this.acc || 0) + dt;
    const show = sim.fun?.film;
    if (show && (this.reel = (this.reel || 0) + dt) > 0.1 && sim.fun.seen(2.7, -10.9, 14)) {
      this.reel = 0;
      film(this.meet.c, show.t, show.T);
      this.meet.t.needsUpdate = true;
    }
    if (this.acc < 0.11) return;
    this.acc = 0;
    this.n++;
    this.tile(this.n % this.tiles.length);
    this.tile((this.n + 7) % this.tiles.length);
    // a game or a video near the camera moves properly
    const near = sim.fun && this.tiles.findIndex(([d, m]) => !m && sim.seats[d].who?.pc && sim.fun.seen(sim.seats[d].x, sim.seats[d].z, 3.6));
    if (near >= 0) this.tile(near), (this.map.needsUpdate = true);
    if (this.n % 3 === 0) this.map.needsUpdate = true;
    if (this.n % 9 === 1) this.drawBoard(sim);
    if (this.n % 22 === 2) this.drawMeet(sim);
    const d = new Date(),
      m = d.getMinutes() + d.getSeconds() / 60;
    this.mh.rotation.z = (-m / 60) * 2 * Math.PI;
    this.hh.rotation.z = (-((d.getHours() % 12) + m / 60) / 12) * 2 * Math.PI;
  }
}
