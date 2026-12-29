// How the page talks to the office program. The demo puts an invented one in its place (demo.js), so everything else on the page is
// the same code in both, and nothing the demo does can reach the real program.
let made = null;
export const call = (url, init) => (made ? made.fetch(url, init) : fetch(url, init));
export const pretendWith = (x) => (made = x);
/** Where something is kept in this browser. What you do in the demo never mixes with your own office. */
export const place = (key) => (made ? `${key}.demo` : key);
