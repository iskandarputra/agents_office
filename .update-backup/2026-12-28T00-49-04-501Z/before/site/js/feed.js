// Where the picture of the agents comes from. A feed calls onData with { now, events, agents: [...] } and onStatus with 'live' or 'lost'.
// To use another source, return an object with the same start() from here. The rest of the page doesn't need to change.
export function officeFeed(url = 'api/stream') {
  return {
    start({ onData, onStatus }) {
      let es, beat;
      const open = () => {
        es = new EventSource(url);
        es.onopen = () => onStatus('live');
        es.onmessage = (e) => {
          let d;
          try {
            d = JSON.parse(e.data);
          } catch {
            return;
          }
          onStatus('live');
          onData(d);
        };
        es.onerror = () => {
          onStatus('lost');
          if (es.readyState === 2) {
            clearTimeout(beat);
            beat = setTimeout(open, 2500);
          }
        };
      };
      open();
      return () => {
        clearTimeout(beat);
        es.close();
      };
    },
  };
}
/** The office only has a feed when it is served from this computer by "office.mjs start". Anywhere else it shows the demo. */
export async function hasFeed() {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return false;
  try {
    const r = await fetch('api/state', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    return r.ok && Array.isArray((await r.json()).agents);
  } catch {
    return false;
  }
}
