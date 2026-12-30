// Turns recorded movements into site/clips.bin. To add one, add a line to L: name:[file, mode, frames per second].
// Lines in FUN go to site/play.bin, the movements for people who are off duty.
// Modes: loop = plays on the spot, walk = loop whose forward movement becomes a speed, trans = moves the body from one place to another.
import { THREE, RB, SITE, load } from './fbx.mjs';
import fs from 'fs';
import path from 'path';
import { save } from '../pack.mjs';
const FACE = /MotionExtraction|Jaw|Lip|Mouth|Tongue|Eye|Masseter|Caninus|Cheek|Nose|lip|Footsteps/;
const S = 'static/',
  X = 'xy/',
  Z = 'xyz/';
const L = {
  // name:[file,mode,fps,maxSeconds]
  idle: [S + 'idle_breathe_01', 'loop', 15],
  idle2: [S + 'idle_neutral_01', 'loop', 15],
  look: [S + 'idle_look_around_01', 'loop', 15],
  wait: [S + 'idle_waiting_01', 'loop', 15],
  think: [S + 'gestic_thoughtful_01', 'loop', 15],
  phone: [S + 'cell_phone_textmessage', 'loop', 15],
  drink: [S + 'drink_idle', 'loop', 15],
  sip: [S + 'drink_drinking', 'loop', 15],
  talk: [S + 'gestic_talk_neutral_01', 'loop', 15],
  talk2: [S + 'gestic_talk_relaxed_01', 'loop', 15],
  listen: [S + 'gestic_listen_neutral_01', 'loop', 15],
  nod: [S + 'gestic_listen_accept_01', 'loop', 15],
  present: [S + 'gestic_presentation_left_01', 'loop', 15],
  wave: [S + 'wave_01', 'loop', 15],
  sit: [S + 'sit_table_breathe_01', 'loop', 15],
  sitThink: [S + 'sit_table_gestic_thoughtful', 'loop', 15],
  sitTalk: [S + 'sit_table_gestic_shrug_01', 'loop', 15],
  sitLook: [S + 'sit_table_idle_look_around', 'loop', 15],
  sitFace: [S + 'sit_table_idle_touch_face', 'loop', 15],
  sofa: [S + 'sit_chair_breathe_01', 'loop', 15],
  sofa2: [S + 'sit_chair_idle_neutral_01', 'loop', 15],
  walk: [X + 'walk_neutral_01', 'walk', 30],
  walk2: [X + 'walk_neutral', 'walk', 30],
  sitDownL: [Z + 'sit_down_table_left', 'trans', 30],
  sitDownR: [Z + 'sit_down_table_right', 'trans', 30],
  standUpL: [Z + 'sit_stand_up_table_left', 'trans', 30],
  standUpR: [Z + 'sit_stand_up_table_right', 'trans', 30],
  sofaDown: [Z + 'sit_down_chair_01', 'trans', 30],
  sofaUp: [Z + 'sit_stand_up_chair_01', 'trans', 30],
};
const FUN = {
  dance: [S + 'dancing_neutral', 'loop', 24],
  dance2: [S + 'dancing_cool', 'loop', 24],
  dance3: [S + 'dancing_silly', 'loop', 24],
  cheer: [S + 'cheer_01', 'loop', 20],
  cheer2: [S + 'cheer_03', 'loop', 20],
  clap: [S + 'claphands_01', 'loop', 24],
  laugh: [S + 'gestic_laugh_low', 'loop', 15],
  laugh2: [S + 'gestic_laugh_loud', 'loop', 15],
  talkFun: [S + 'gestic_talk_excited_01', 'loop', 15],
  listenFun: [S + 'gestic_listen_excited_01', 'loop', 15],
  stretch: [S + 'idle_stretch_arms_01', 'loop', 15],
  yawn: [S + 'idle_yawn_01', 'loop', 15],
  photo: [S + 'take_picture', 'loop', 15],
  sofaYawn: [S + 'sit_chair_idle_yawn', 'loop', 15],
  sofaLook: [S + 'sit_chair_idle_look_around', 'loop', 15],
};
const V = THREE.Vector3,
  Q = THREE.Quaternion;
function build(L, file) {
  const out = {},
    all = [];
  let at = 0;
  for (const g of ['m', 'f']) {
    const chunks = [];
    let off = 0;
    const meta = { clips: {} };
    let bones = null;
    for (const [n, [f, mode, fps]] of Object.entries(L)) {
      const p = RB + 'Animations/all_animations_max_motextr_' + f.replace('/', '/' + g + '_') + '.max.fbx';
      if (!fs.existsSync(p)) {
        console.log('missing', p);
        continue;
      }
      const o = load(p);
      const c = o.animations[0];
      const dur = c.duration;
      const N = Math.max(2, Math.round(dur * fps) + 1);
      const qt = {};
      let pt;
      for (const t of c.tracks) {
        const m = t.name.match(/^(.*)\.(quaternion|position)$/);
        if (!m || FACE.test(m[1])) continue;
        if (m[2] == 'quaternion') qt[m[1]] = t.createInterpolant();
        else if (m[1] == 'Bip01') pt = t.createInterpolant();
      }
      if (!bones) {
        bones = Object.keys(qt);
        meta.bones = bones;
      }
      const rest = {};
      o.traverse((b) => {
        if (b.isBone) rest[b.name] = b.quaternion.clone();
      });
      const Qa = new Int16Array(N * bones.length * 4),
        P = new Float32Array(N * 3),
        R = new Float32Array(N * 3);
      const REST = new Q(-0.5, -0.5, -0.5, 0.5);
      let py = 0;
      const p0 = new V(),
        pE = new V();
      const sm = (i) => (i * dur) / (N - 1);
      p0.fromArray(pt.evaluate(0));
      pE.fromArray(pt.evaluate(dur));
      for (let i = 0; i < N; i++) {
        const t = sm(i);
        const pos = new V().fromArray(pt.evaluate(t));
        const q = new Q().fromArray(qt.Bip01.evaluate(t));
        let yaw = 0;
        if (mode == 'trans') {
          const d = q.clone().multiply(REST.clone().invert());
          yaw = 2 * Math.atan2(d.y, d.w);
          while (yaw - py > Math.PI) yaw -= 2 * Math.PI;
          while (yaw - py < -Math.PI) yaw += 2 * Math.PI;
          py = yaw;
          R[i * 3] = pos.x;
          R[i * 3 + 1] = pos.z;
          R[i * 3 + 2] = yaw;
          pos.x = pos.z = 0;
          q.premultiply(new Q().setFromAxisAngle(new V(0, 1, 0), -yaw));
        }
        if (mode == 'walk') {
          const k = t / dur;
          pos.x -= p0.x + (pE.x - p0.x) * k;
          pos.z -= p0.z + (pE.z - p0.z) * k;
        }
        P.set([pos.x, pos.y, pos.z], i * 3);
        bones.forEach((b, j) => {
          const v = b == 'Bip01' ? q : new Q().fromArray(qt[b] ? qt[b].evaluate(t) : rest[b].toArray());
          v.normalize();
          if (i) {
            const k = ((i - 1) * bones.length + j) * 4;
            if (v.x * Qa[k] + v.y * Qa[k + 1] + v.z * Qa[k + 2] + v.w * Qa[k + 3] < 0) v.set(-v.x, -v.y, -v.z, -v.w);
          }
          Qa.set(
            [v.x, v.y, v.z, v.w].map((x) => Math.round(x * 32767)),
            (i * bones.length + j) * 4,
          );
        });
      }
      // drop constant bones
      const keep = [],
        cons = {};
      bones.forEach((b, j) => {
        let m = 0;
        for (let i = 1; i < N; i++)
          for (let k = 0; k < 4; k++) m = Math.max(m, Math.abs(Qa[(i * bones.length + j) * 4 + k] - Qa[j * 4 + k]));
        if (m > 60) keep.push(j);
        else cons[j] = Array.from(Qa.slice(j * 4, j * 4 + 4));
      });
      const K = new Int16Array(N * keep.length * 4);
      for (let i = 0; i < N; i++)
        keep.forEach((j, a) =>
          K.set(Qa.subarray((i * bones.length + j) * 4, (i * bones.length + j) * 4 + 4), (i * keep.length + a) * 4),
        );
      const put = (a) => {
        const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
        const s = off;
        chunks.push(b);
        off += b.length;
        const pad = (4 - (off % 4)) % 4;
        if (pad) {
          chunks.push(Buffer.alloc(pad));
          off += pad;
        }
        return s;
      };
      const e = { mode, n: N, dur: +dur.toFixed(4), keep, cons, q: put(K), p: put(P) };
      if (mode == 'trans') e.r = put(R);
      if (mode == 'walk') e.speed = +((pE.z - p0.z) / dur / 100).toFixed(3);
      if (mode == 'trans') e.end = [R[(N - 1) * 3], R[(N - 1) * 3 + 1], R[(N - 1) * 3 + 2]].map((x) => +x.toFixed(2));
      meta.clips[n] = e;
      console.log(
        g,
        n,
        dur.toFixed(1),
        keep.length,
        mode == 'trans' ? e.end : '',
        e.speed || '',
        'y',
        P[1].toFixed(1),
        P[(N - 1) * 3 + 1].toFixed(1),
      );
    }
    out[g] = { ...meta, data: at }; // where its numbers start
    all.push(...chunks);
    at += off;
    console.log(g, off / 1e6, 'MB');
  }
  save(path.join(SITE, file), out, Buffer.concat(all));
}
if (!process.argv.includes('--fun')) build(L, 'clips.bin');
build(FUN, 'play.bin');
