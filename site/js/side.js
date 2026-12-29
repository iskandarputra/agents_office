// Folds the sidebar away and back. A small button stays and says when somebody needs you, so nothing is missed.
const $ = (i) => document.getElementById(i),
  KEY = 'agent-office.side',
  C = document.body.classList;
export function startSide() {
  let folded = false;
  try {
    folded = JSON.parse(localStorage.getItem(KEY))?.folded === true;
  } catch {
    // private windows may refuse storage: it's open then
  }
  const draw = () => {
    C.toggle('folded', folded);
    $('rosterb').setAttribute('aria-expanded', innerWidth > 820 ? !folded : C.contains('roster'));
  };
  function fold(on, by) {
    folded = on;
    try {
      localStorage.setItem(KEY, JSON.stringify({ folded }));
    } catch {
      // see above
    }
    draw();
    if (by) $(on ? 'rosterb' : 'sidex').focus({ preventScroll: true });
  }
  $('sidex').onclick = () => fold(true, true);
  $('rosterb').onclick = () => {
    if (innerWidth > 820) return fold(false, true);
    C.toggle('roster'); // on a small screen the list opens over the room and closes with the same button
    draw();
  };
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'b' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || innerWidth <= 820) return;
    if (e.target.closest?.('input,textarea,select,#term') || document.querySelector('dialog[open]') || C.contains('playing')) return;
    fold(!folded);
  });
  addEventListener('resize', draw);
  draw();
}
