// The last hours again in about a minute. People act out saved events, faster than life, and the bar says that it's a replay. The
// real feed keeps running behind it: a new session, or one that needs you, ends the replay at once.
const $ = (i) => document.getElementById(i),
  LONG = 60e3; // how long a full one takes
export class Replay {
  /** page: what main.js lends: { say, now(), clear(), show(frame), back() } */
  constructor(page) {
    this.page = page;
    this.on = false;
    $('replayb').onclick = () => (this.on ? this.stop() : this.start());
    $('replayx').onclick = () => this.stop();
  }
  async start() {
    let j;
    $('replayb').disabled = true;
    try {
      const r = await fetch('api/replay', { cache: 'no-store' });
      if (!r.ok) throw 0;
      j = await r.json();
    } catch {
      return this.page.say('Restart the office program to see this. It is closed or still an older version.');
    } finally {
      $('replayb').disabled = false;
    }
    if (j.frames.length < 3) return this.page.say('Not enough has happened in the last 12 hours for a replay.');
    this.page.clear();
    this.frames = j.frames;
    this.i = -1;
    this.on = true;
    this.note(this.page.now()); // what is really going on as it starts
    $('replay').hidden = false;
    document.body.classList.add('replaying');
    $('replayb').textContent = 'Stop replay';
    this.next();
    this.t = setInterval(() => this.next(), Math.min(2500, Math.max(500, LONG / this.frames.length)));
  }
  next() {
    const f = this.frames[++this.i];
    if (!f) return this.stop('That was the replay. This is now.');
    const d = new Date(f.ts);
    $('replayt').textContent = `Replay, ${d.toDateString() === new Date().toDateString() ? 'today' : 'yesterday'} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    $('replayi').style.width = `${((this.i + 1) / this.frames.length) * 100}%`;
    this.page.show(f);
  }
  /** The real picture, while a replay runs. */
  real(agents) {
    if (!this.on) return;
    const need = agents.find((a) => a.state === 'need' && !this.needs.has(a.id)),
      fresh = agents.find((a) => !a.parent && !this.known.has(a.id));
    this.note(agents);
    if (need) this.stop(`Replay stopped. ${need.name} needs you.`);
    else if (fresh) this.stop(`Replay stopped. ${fresh.name} has started.`);
  }
  note(agents) {
    this.known = new Set(agents.map((a) => a.id));
    this.needs = new Set(agents.filter((a) => a.state === 'need').map((a) => a.id));
  }
  stop(why) {
    if (!this.on) return;
    clearInterval(this.t);
    this.on = false;
    $('replay').hidden = true;
    document.body.classList.remove('replaying');
    $('replayb').textContent = 'Replay';
    this.page.back();
    if (why) this.page.say(why, 6000);
  }
}
