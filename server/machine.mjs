// How busy this computer is. Only measured while a page asks. What can't be read is left out, never shown as 0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
const run = (cmd, args) => new Promise((ok) => execFile(cmd, args, { encoding: 'utf8', timeout: 4000, windowsHide: true }, (e, out) => ok(e ? '' : out)));
const read = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return '';
  }
};
const pct = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(100, Math.round(x))) : null);
/** Linux counts memory that it would give back at once as used, so it says itself how much is available. */
export const memLinux = (t) => Number(/^MemAvailable:\s+(\d+) kB/m.exec(t)?.[1]) * 1024 || null;
export function memMac(t) {
  const size = Number(/page size of (\d+)/.exec(t)?.[1]),
    n = (k) => Number(new RegExp(`^Pages ${k}:\\s+(\\d+)`, 'm').exec(t)?.[1]) || 0;
  return size ? size * (n('free') + n('inactive') + n('speculative') + n('purgeable')) : null;
}
export function gpuNvidia(t) {
  const [name, used, m, all] = (t.split('\n')[0] || '').split(',').map((x) => x.trim());
  return name && /^\d+$/.test(used) ? { name, used: pct(+used), ...(+all ? { mem: { used: +m * 2 ** 20, total: +all * 2 ** 20 } } : {}) } : null;
}
export function gpuMac(t) {
  const n = /"Device Utilization %"\s*=\s*(\d+)/.exec(t)?.[1];
  return n === undefined ? null : { name: /"model"\s*=\s*"([^"]+)"/.exec(t)?.[1] || '', used: pct(+n) };
}
function gpuLinux(dir = '/sys/class/drm') {
  let best = null;
  try {
    for (const c of fs.readdirSync(dir).filter((x) => /^card\d+$/.test(x))) {
      const at = (f) => read(path.join(dir, c, 'device', f)).trim(),
        busy = at('gpu_busy_percent'),
        total = +at('mem_info_vram_total');
      if (!/^\d+$/.test(busy) || (best && best.total >= total)) continue;
      best = { total, name: 'AMD', used: pct(+busy) };
      // a chip without memory of its own only has a small piece set aside, and that number would mislead
      if (total >= 2 ** 31) best.mem = { used: +at('mem_info_vram_used'), total };
    }
  } catch {
    // no such folder
  }
  if (best) delete best.total;
  return best;
}
export class Machine {
  constructor({ cpus = os.cpus, platform = process.platform, ask = run } = {}) {
    Object.assign(this, { cpus, platform, ask });
    this.was = null;
    this.cpu = null;
    this.gpu = null;
    this.next = 0; // when to ask for the graphics card again
    this.free = null;
  }
  /** Between two looks at the processor's clocks. */
  load(now) {
    if (this.was && now - this.was.at < 1000) return;
    let idle = 0,
      all = 0;
    for (const { times: t } of this.cpus()) {
      idle += t.idle;
      all += t.user + t.nice + t.sys + t.idle + t.irq;
    }
    if (this.was && now - this.was.at < 20e3 && all > this.was.all) this.cpu = pct(100 * (1 - (idle - this.was.idle) / (all - this.was.all)));
    else this.cpu = null;
    this.was = { at: now, idle, all };
  }
  async look(now) {
    if (now < this.next) return;
    this.next = now + 4000;
    if (this.platform === 'darwin') this.free = memMac(await this.ask('vm_stat', []));
    this.gpu =
      (this.platform === 'linux' && gpuLinux()) ||
      (this.platform === 'darwin'
        ? gpuMac(await this.ask('ioreg', ['-r', '-d', '1', '-w', '0', '-c', 'IOAccelerator']))
        : gpuNvidia(await this.ask('nvidia-smi', ['--query-gpu=name,utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'])));
    if (!this.gpu && this.platform !== 'darwin') this.next = now + 600e3; // there's nothing to ask
  }
  async report(now = Date.now()) {
    this.load(now);
    await this.look(now);
    const total = os.totalmem(),
      free = (this.platform === 'linux' && memLinux(read('/proc/meminfo'))) || this.free || os.freemem();
    let disk = null;
    try {
      const s = fs.statfsSync(os.homedir());
      disk = { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
    } catch {
      // left out
    }
    return { cpu: this.cpu, cores: this.cpus().length, mem: { used: total - free, total }, gpu: this.gpu, disk };
  }
}
