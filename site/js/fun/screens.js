// What the screens show off duty: the evening's results on the board and an original little film in the meeting room.
import { TUNES } from './sound.js';
const F = (c, s, w = 500) => {
  c.font = `${w} ${s}px "Instrument Sans", system-ui, sans-serif`;
};
export function funBoard(c, f, W = 1420, H = 800) {
  c.fillStyle = '#14202b';
  c.fillRect(0, 0, W, H);
  F(c, 38, 600);
  c.fillStyle = '#f7efe0';
  c.textAlign = 'left';
  c.fillText('Off duty', 44, 66);
  F(c, 22, 500);
  c.fillStyle = '#a9b7bd';
  c.fillText('No session is running', 210, 64);
  const col = (x, w, t, k) => {
    c.fillStyle = k;
    c.fillRect(x, 100, w, 5);
    F(c, 22, 600);
    c.fillStyle = '#f7efe0';
    c.fillText(t, x, 140);
  };
  const row = (x, y, w, a, b, strong) => {
    c.fillStyle = strong ? '#294050' : '#1c2d3a';
    c.beginPath();
    c.roundRect(x, y, w, 58, 10);
    c.fill();
    F(c, 21, 600);
    c.fillStyle = '#f0f5f3';
    c.textAlign = 'left';
    c.fillText(a, x + 18, y + 37);
    c.textAlign = 'right';
    F(c, 21, 500);
    c.fillStyle = '#f0c27a';
    c.fillText(b, x + w - 18, y + 37);
    c.textAlign = 'left';
  };
  const t = f.tennis;
  col(44, 420, 'Table tennis', '#46c3a6');
  if (t.full) {
    c.fillStyle = '#1c2d3a';
    c.beginPath();
    c.roundRect(44, 162, 420, 150, 12);
    c.fill();
    c.textAlign = 'center';
    F(c, 72, 600);
    c.fillStyle = '#f7efe0';
    c.fillText(`${t.score[0]} : ${t.score[1]}`, 254, 250);
    F(c, 21, 500);
    c.fillStyle = '#a9b7bd';
    c.fillText(`${t.names[0]} and ${t.names[1]}`, 254, 290);
    c.textAlign = 'left';
  }
  const L = Object.entries(f.league).sort((a, b) => b[1].won - a[1].won || a[1].lost - b[1].lost);
  L.slice(0, 6).forEach(([n, r], i) => row(44, 332 + i * 68, 420, n, `${r.won} won, ${r.lost} lost`, i === 0));
  if (!L.length) {
    F(c, 20, 400);
    c.fillStyle = '#a9b7bd';
    c.fillText('The first match is on.', 48, 352);
  }
  col(500, 380, 'Bean Drop', '#f0a63a');
  f.best.slice(0, 6).forEach((x, i) => row(500, 162 + i * 68, 380, x.n, String(x.s), i === 0));
  if (!f.best.length) {
    F(c, 20, 400);
    c.fillStyle = '#a9b7bd';
    c.fillText('No scores yet.', 504, 190);
  }
  col(916, 460, f.album ? 'Photo of the evening' : 'On the record player', '#e2673a');
  if (f.album) c.drawImage(f.album, 916, 162, 460, 330);
  const y = f.album ? 530 : 162;
  c.fillStyle = '#1c2d3a';
  c.beginPath();
  c.roundRect(916, y, 460, 92, 10);
  c.fill();
  F(c, 24, 600);
  c.fillStyle = '#f7efe0';
  c.fillText(f.tune ? TUNES[f.tune].name : 'Nothing', 940, y + 42);
  F(c, 18, 400);
  c.fillStyle = '#a9b7bd';
  c.fillText(f.tune ? 'Now playing' : 'The record player is off', 940, y + 70);
}
// ---- the film: a tray robot goes out at night to fetch a star, in three scenes of about half a minute
const hills = (c, W, y, h, step, off, col) => {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, 720);
  for (let x = 0; x <= W; x += 32)
    c.lineTo(x, y - (Math.sin((x + off) / step) * 0.6 + Math.sin((x + off) / (step * 0.43) + 2) * 0.4) * h);
  c.lineTo(W, 720);
  c.fill();
};
const star = (c, x, y, r, a = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.46 : r,
      k = (i * Math.PI) / 5 - Math.PI / 2;
    c.lineTo(Math.cos(k) * q, Math.sin(k) * q);
  }
  c.fill();
  c.restore();
};
const hero = (c, x, y, s, t, look = 0, glow = false) => {
  c.save();
  c.translate(x, y - Math.abs(Math.sin(t * 5)) * 3 * s);
  c.scale(s, s);
  c.fillStyle = '#1b2430';
  c.fillRect(-34, -10, 68, 10);
  c.fillStyle = '#efe7d6';
  c.beginPath();
  c.roundRect(-40, -72, 80, 64, [22, 22, 12, 12]);
  c.fill();
  c.fillStyle = '#d9602f';
  c.fillRect(-40, -22, 80, 6);
  c.fillStyle = '#081013';
  c.beginPath();
  c.roundRect(-29, -58, 58, 26, 11);
  c.fill();
  c.fillStyle = '#7ff0dc';
  const b = Math.sin(t * 1.3) > 0.97 ? 1 : 6;
  c.fillRect(-15 + look * 5, -51 + (6 - b), 7, b * 2);
  c.fillRect(8 + look * 5, -51 + (6 - b), 7, b * 2);
  c.fillStyle = '#1b2430';
  c.fillRect(-4, -96, 8, 26);
  c.fillStyle = '#8d5a35';
  c.fillRect(-42, -103, 84, 8);
  if (glow) {
    c.fillStyle = '#ffd879';
    c.shadowColor = '#ffd879';
    c.shadowBlur = 30;
    star(c, 0, -124, 20, Math.sin(t) * 0.2);
  }
  c.restore();
};
export function film(c, t, T, W = 1280, H = 720) {
  const g = c.createLinearGradient(0, 0, 0, H),
    s = Math.min(2, Math.floor((t / T) * 3)),
    u = (t / T) * 3 - s,
    sky = [
      ['#0c1430', '#3a3563'],
      ['#101c3a', '#51406b'],
      ['#25406b', '#f0a878'],
    ][s];
  g.addColorStop(0, sky[0]);
  g.addColorStop(1, sky[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = s === 2 ? 'rgba(255,240,210,.35)' : '#e9e6ff';
  for (let i = 0; i < 70; i++) {
    const x = (i * 193.7) % W,
      y = (i * 91.3) % 420,
      k = 1 + (Math.sin(t * 2 + i) + 1) * 0.8;
    c.fillRect(x, y, k, k);
  }
  if (s === 0) {
    // over the hills
    c.fillStyle = '#f4ecd0';
    c.beginPath();
    c.arc(1010, 150, 54, 0, 7);
    c.fill();
    hills(c, W, 430, 70, 230, t * 14, '#2a2c56');
    hills(c, W, 520, 60, 170, t * 34, '#1f2347');
    hills(c, W, 610, 26, 210, t * 90, '#141833');
    hero(c, 420 + u * 160, 640, 1.5, t, 1);
    c.fillStyle = '#ffd879';
    star(c, 1120 - u * 260, 150 + u * 170 + Math.sin(t * 2) * 12, 18, t);
  } else if (s === 1) {
    // among the towers, with rain
    for (let i = 0; i < 16; i++) {
      const x = ((i * 113 - t * 26) % (W + 160)) + ((i * 113 - t * 26) % (W + 160) < -120 ? W + 160 : 0),
        h = 190 + ((i * 71) % 260);
      c.fillStyle = i % 2 ? '#1a1f42' : '#22264f';
      c.fillRect(x - 60, 640 - h, 96, h);
      c.fillStyle = '#e8b45d';
      for (let k = 0; k < 12; k++)
        if ((i * 7 + k * 5) % 4 === 0) c.fillRect(x - 48 + (k % 3) * 28, 660 - h + Math.floor(k / 3) * 44, 12, 18);
    }
    c.fillStyle = '#0f1430';
    c.fillRect(0, 634, W, 86);
    c.strokeStyle = 'rgba(190,210,255,.28)';
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = (i * 71.3 + t * 60) % W,
        y = (i * 53.9 + t * 620) % 650;
      c.moveTo(x, y);
      c.lineTo(x - 5, y + 22);
    }
    c.stroke();
    const j = Math.max(0, Math.sin(Math.min(1, Math.max(0, (u - 0.55) / 0.25)) * Math.PI));
    c.fillStyle = '#ffd879';
    if (u < 0.68) star(c, 860, 330 + Math.sin(t * 2) * 10, 24, t);
    hero(c, 340 + Math.min(u, 0.68) * 760, 655 - j * 190, 1.6, t, u > 0.68 ? 0 : 1, u >= 0.68);
  } else {
    // home by the sea at sunrise
    c.fillStyle = '#ffe2a8';
    c.beginPath();
    c.arc(640, 560 - u * 130, 90, 0, 7);
    c.fill();
    c.fillStyle = '#2d5f7a';
    c.fillRect(0, 520, W, 200);
    c.fillStyle = 'rgba(255,214,150,.5)';
    for (let i = 0; i < 16; i++) c.fillRect(640 - 70 - i * 9 + Math.sin(t * 2 + i) * 14, 530 + i * 11, 140 + i * 18, 3);
    c.fillStyle = '#1c3044';
    c.beginPath();
    c.moveTo(0, 720);
    c.lineTo(0, 610);
    c.quadraticCurveTo(330, 580, 620, 720);
    c.fill();
    hero(c, 230, 640, 1.7, t * 0.4, 1, true);
    if (u > 0.62) {
      c.globalAlpha = Math.min(1, (u - 0.62) * 6);
      F(c, 74, 600);
      c.fillStyle = '#fff6e2';
      c.textAlign = 'center';
      c.fillText('The End', 800, 330);
      c.textAlign = 'left';
      c.globalAlpha = 1;
    }
  }
  if (t < 4.5) {
    c.globalAlpha = Math.min(1, (4.5 - t) * 1.2);
    c.fillStyle = '#0a0f24';
    c.fillRect(0, 0, W, H);
    F(c, 78, 600);
    c.fillStyle = '#f4ecd0';
    c.textAlign = 'center';
    c.fillText('A Star for the Tray', W / 2, 350);
    F(c, 26, 500);
    c.fillText('A short film', W / 2, 404);
    c.textAlign = 'left';
    c.globalAlpha = 1;
  }
  const e = (u % 1) * (T / 3),
    k = s < 2 ? Math.max(0, 1 - (T / 3 - e) / 0.5) : 0;
  if (k > 0) {
    c.fillStyle = `rgba(6,9,20,${k})`;
    c.fillRect(0, 0, W, H);
  }
}
/** The meeting display between films. */
export function funSlide(c, f, W = 1280, H = 720) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#16353d');
  g.addColorStop(1, '#2a5a57');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.05)';
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.arc(1060, 620, 130 + i * 95, 0, 7);
    c.fill();
  }
  c.fillStyle = '#f4ecd9';
  F(c, 150, 600);
  c.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 84, 330);
  F(c, 40, 500);
  c.fillStyle = '#b9d3cc';
  c.fillText('Nobody is working right now', 92, 410);
}
