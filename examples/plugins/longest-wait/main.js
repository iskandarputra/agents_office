// An example. It runs by itself, without a page: what the function returns is shown. office.on() calls it again whenever something
// changes, office.again() when you want it to. What you can return is in docs/PLUGINS.md.
office.on(({ agents }) => {
  const l = agents.filter((a) => a.state === 'need').sort((a, b) => a.since - b.since);
  if (!l.length) return 'Nobody is waiting for you.';
  return {
    list: l.map((a) => {
      const min = Math.max(0, Math.round((Date.now() - a.since) / 60e3));
      return { title: a.name, need: true, text: min ? `has waited for ${min} ${min === 1 ? 'minute' : 'minutes'}` : 'has just asked' };
    }),
  };
});
setInterval(office.again, 20e3);
