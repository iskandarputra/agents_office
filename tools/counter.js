// Counts a visit to the preview. Only the published website has this file: tools/preview.mjs puts it there when there is a counter.
// It tells Umami which page was opened and which website led there, once a visit. The browser adds its own name, as with any request.
// No cookie, nothing kept, nothing about what somebody does in the office, and none of Umami's own code.
{
  const { site, to } = document.currentScript.dataset,
    n = navigator;
  let from = '';
  try {
    from = new URL(document.referrer).origin; // the website, not the page
  } catch {
    // opened directly
  }
  if (n.doNotTrack !== '1' && !n.globalPrivacyControl)
    fetch(to, {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'event', payload: { website: site, hostname: location.hostname, url: location.pathname, referrer: from === location.origin ? '' : from, title: 'Preview' } }),
    }).catch(() => {}); // blocked or down: the preview goes on
}
