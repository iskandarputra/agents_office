// How the terminal looks: colours, size of the letters, height. Kept in this browser.
const KEY = 'agent-office.term';
const theme = (background, foreground, cursor, selection, colours, light) => {
  const n = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'],
    l = colours.split(' '),
    c = Object.fromEntries(l.map((x, i) => [i < 8 ? n[i] : `bright${n[i - 8][0].toUpperCase()}${n[i - 8].slice(1)}`, `#${x}`])),
    slide = light ? '#0000002e' : '#ffffff2e';
  return { light: !!light, colours: { background, foreground, cursor, cursorAccent: background, selectionBackground: selection, scrollbarSliderBackground: slide, scrollbarSliderHoverBackground: `${slide.slice(0, 7)}50`, scrollbarSliderActiveBackground: `${slide.slice(0, 7)}66`, ...c } };
};
export const THEMES = {
  office: theme('#15191b', '#e4e9ea', '#ffb050', '#3b5561', '2b3235 f2777a 8fd18a f0c674 7fb4e6 c9a0e0 74cbc4 cfd6d8 6f7c81 ff9a9c aee5a8 ffdc94 a5cdf5 dfbdf0 9be4dd ffffff'),
  midnight: theme('#0f1424', '#dbe2f5', '#8ab4ff', '#2c3c68', '232b45 ff7b8f 7fdca4 ffd080 82aaff c8a1ff 7bd9f0 c8d1ea 6b779c ffa0af a5edc0 ffe0a8 aac5ff dcc2ff a8e9f8 ffffff'),
  forest: theme('#161d18', '#dfe8dc', '#b8dc8c', '#3a5240', '2a352d e88074 9ccf7f e0c46c 86b8c9 c7a3cf 80c9aa cbd6c9 74857a f5a397 bfe6a5 f2dc93 abd3e0 dfc3e5 a8e2c8 ffffff'),
  paper: theme('#fbfaf6', '#23292c', '#a84d00', '#cfe0ea', '23292c b3261e 2f6f2c 805600 1d5fa6 82399e 0b6b6b 5b666b 5f6b70 c9352b 387d34 916200 2a6dbb 9646b3 137878 3a4448', true),
};
export const SIZES = [11, 12, 13, 14, 15, 16, 18, 20];
/** Only what the terminal knows. */
export function cleanLook(x) {
  const j = x && typeof x === 'object' ? x : {};
  return {
    theme: Object.hasOwn(THEMES, String(j.theme)) ? j.theme : 'office',
    size: SIZES.includes(j.size) ? j.size : 13,
    height: Number.isFinite(j.height) ? Math.min(3000, Math.max(180, Math.round(j.height))) : 0, // 0: as usual
  };
}
export function readLook() {
  try {
    return cleanLook(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return cleanLook();
  }
}
export function keepLook(l) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    // it lasts until the page closes
  }
}
