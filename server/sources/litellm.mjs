// API usage from a LiteLLM proxy, if you run one. Set LITELLM_BASE_URL and LITELLM_API_KEY where you start the office.
// The key is used only here, in requests to that address. It is never stored, logged or sent to the page.
// https://docs.litellm.ai/docs/proxy/cost_tracking (response format from LiteLLM 1.115.1)
const DAY = 24 * 3600e3,
  local = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
const zero = () => ({ in: 0, out: 0, read: 0, write: 0, n: 0, cost: 0 });
const add = (a, m = {}) => {
  const read = +m.cache_read_input_tokens || 0,
    write = +m.cache_creation_input_tokens || 0;
  a.read += read;
  a.write += write;
  a.in += Math.max(0, (+m.prompt_tokens || 0) - read - write);
  a.out += +m.completion_tokens || 0;
  a.n += +m.api_requests || 0;
  a.cost += +m.spend || 0;
};
/** LiteLLM counts by day, so there is no 5-hour figure. */
export function fromLiteLLM(pages, now = Date.now()) {
  const today = local(now),
    total = { today: zero(), d7: zero() },
    models = {};
  for (const p of pages)
    for (const d of p?.results || []) {
      const spans = [total.d7, ...(d.date >= today ? [total.today] : [])];
      for (const s of spans) add(s, d.metrics);
      for (const [name, m] of Object.entries(d.breakdown?.models || {})) {
        const x = (models[name] ??= { name, today: zero(), d7: zero() });
        add(x.d7, m.metrics);
        if (d.date >= today) add(x.today, m.metrics);
      }
    }
  return {
    total,
    models: Object.values(models)
      .sort((a, b) => b.d7.cost - a.d7.cost || b.d7.n - a.d7.n)
      .slice(0, 12),
  };
}
/** The same reply by date, with each key. A key's name is the one it has in LiteLLM; the page never gets the key itself. */
export function daysOf(pages) {
  const out = {};
  for (const p of pages)
    for (const d of p?.results || []) {
      if (!/^\d{4}-\d\d-\d\d$/.test(d.date)) continue;
      const o = (out[d.date] ??= { cost: 0, n: 0, tokens: 0, models: {}, keys: {} }),
        m = d.metrics || {};
      o.cost += +m.spend || 0;
      o.n += +m.api_requests || 0;
      o.tokens += (+m.prompt_tokens || 0) + (+m.completion_tokens || 0);
      for (const [name, x] of Object.entries(d.breakdown?.models || {})) {
        const t = (o.models[name] ??= { cost: 0, n: 0 });
        t.cost += +x.metrics?.spend || 0;
        t.n += +x.metrics?.api_requests || 0;
      }
      for (const [id, x] of Object.entries(d.breakdown?.api_keys || {})) {
        const k = id.slice(0, 16), // LiteLLM gives a hash, and its start is enough to tell keys apart
          t = (o.keys[k] ??= { name: '', cost: 0 });
        t.name = String(x.metadata?.key_alias || (id.startsWith('litellm_proxy_master') ? 'Master key' : '') || `Key ${id.slice(0, 6)}`).slice(0, 80);
        t.cost += +x.metrics?.spend || 0;
      }
    }
  return out;
}
/** back: how many days. The page's own view needs 7, server/costs.mjs asks for a month and gets it by date. */
export async function readLiteLLM({ url, key, now = Date.now(), get = fetch, back = 7 }) {
  const bad = (message) => ({ state: 'error', message, at: now });
  let base;
  try {
    base = new URL(url);
    if (!/^https?:$/.test(base.protocol)) throw 0;
  } catch {
    return bad('LITELLM_BASE_URL is not a web address.');
  }
  if (!key) return bad('Set LITELLM_API_KEY where you start the office.');
  const pages = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const u = new URL(base.pathname.replace(/\/(v1\/?)?$/, '') + '/user/daily/activity', base);
      u.search = new URLSearchParams({
        start_date: local(now - (back - 1) * DAY),
        end_date: local(now),
        page,
        page_size: 1000,
        timezone: new Date(now).getTimezoneOffset(),
        include_current_utc_day: true,
      });
      const r = await get(u, {
        headers: { authorization: `Bearer ${key}` },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (r.status === 401 || r.status === 403)
        return bad("LiteLLM didn't accept the key, or the key isn't allowed to read usage.");
      if (!r.ok) {
        const t = (await r.text().catch(() => '')).toLowerCase();
        return bad(
          /db|database/.test(t)
            ? 'LiteLLM has no database connected, so it keeps no usage.'
            : `LiteLLM answered with an error (${r.status}).`,
        );
      }
      const j = await r.json();
      pages.push(j);
      if (!j.metadata?.has_more) break;
    }
  } catch {
    return bad("LiteLLM didn't answer. Is it running?");
  }
  return { state: 'ok', at: now, ...(back > 7 ? { days: daysOf(pages) } : fromLiteLLM(pages, now)) };
}
