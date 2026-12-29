// The icon near the clock on Linux, run by gjs and started by tray.mjs. It speaks the StatusNotifierItem protocol, which KDE and
// Ubuntu's GNOME understand, and has its menu in the form they ask for (com.canonical.dbusmenu).
// In: lines "number <tab> text <tab> name of Quit". Out: "ready", "open", "quit". It ends when nobody talks to it.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
const ITEM = `<node><interface name="org.kde.StatusNotifierItem">
<property name="Category" type="s" access="read"/><property name="Id" type="s" access="read"/><property name="Title" type="s" access="read"/>
<property name="Status" type="s" access="read"/><property name="IconName" type="s" access="read"/><property name="IconPixmap" type="a(iiay)" access="read"/>
<property name="ToolTip" type="(sa(iiay)ss)" access="read"/><property name="ItemIsMenu" type="b" access="read"/><property name="Menu" type="o" access="read"/>
<method name="Activate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
<method name="SecondaryActivate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
<method name="ContextMenu"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
<method name="Scroll"><arg type="i" direction="in"/><arg type="s" direction="in"/></method>
<signal name="NewIcon"/><signal name="NewTitle"/><signal name="NewToolTip"/><signal name="NewStatus"><arg type="s"/></signal>
</interface></node>`,
  MENU = `<node><interface name="com.canonical.dbusmenu">
<property name="Version" type="u" access="read"/><property name="TextDirection" type="s" access="read"/><property name="Status" type="s" access="read"/><property name="IconThemePath" type="as" access="read"/>
<method name="GetLayout"><arg type="i" direction="in"/><arg type="i" direction="in"/><arg type="as" direction="in"/><arg type="u" direction="out"/><arg type="(ia{sv}av)" direction="out"/></method>
<method name="GetGroupProperties"><arg type="ai" direction="in"/><arg type="as" direction="in"/><arg type="a(ia{sv})" direction="out"/></method>
<method name="GetProperty"><arg type="i" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
<method name="Event"><arg type="i" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="in"/><arg type="u" direction="in"/></method>
<method name="EventGroup"><arg type="a(isvu)" direction="in"/><arg type="ai" direction="out"/></method>
<method name="AboutToShow"><arg type="i" direction="in"/><arg type="b" direction="out"/></method>
<method name="AboutToShowGroup"><arg type="ai" direction="in"/><arg type="ai" direction="out"/><arg type="ai" direction="out"/></method>
<signal name="ItemsPropertiesUpdated"><arg type="a(ia{sv})"/><arg type="a(ias)"/></signal><signal name="LayoutUpdated"><arg type="u"/><arg type="i"/></signal>
</interface></node>`;
const v = (t, x) => new GLib.Variant(t, x),
  loop = new GLib.MainLoop(null, false),
  out = new Gio.DataOutputStream({ base_stream: Gio.UnixOutputStream?.new?.(1, false) ?? new (await import('gi://GioUnix')).default.OutputStream({ fd: 1 }) }),
  say = (t) => {
    try {
      out.put_string(`${t}\n`, null);
      out.flush(null);
    } catch {
      loop.quit();
    }
  };
let need = 0,
  text = 'Agent Office',
  quit = 'Quit',
  rev = 1;
/** The office's sign (site/icon.svg) in a few plain shapes: a and o, and the o turns orange when a session waits. Drawn here, so that no icon has to be installed. */
function picture(n) {
  const BACK = [24, 28, 30],
    px = new Uint8Array(n * n * 4),
    S = 4,
    round = (x, y, r) => {
      const dx = Math.max(r - x, x - 1 + r, 0),
        dy = Math.max(r - y, y - 1 + r, 0);
      return dx * dx + dy * dy <= r * r;
    },
    in_ = (x, y, a, b, r) => (x - a) ** 2 + (y - b) ** 2 <= r * r,
    ring = (x, y, a) => in_(x, y, a, 0.5, 0.2) && !in_(x, y, a, 0.5, 0.098),
    letter = (x, y) => ring(x, y, 0.33) || (x > 0.44 && x < 0.54 && y > 0.3 && y < 0.7);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let s = 0; s < S * S; s++) {
        const x = (i + ((s % S) + 0.5) / S) / n,
          y = (j + (Math.floor(s / S) + 0.5) / S) / n;
        if (!round(x, y, 0.24)) continue;
        const a_ = letter(x, y),
            c = ring(x, y, 0.67) ? (need ? (a_ ? [196, 97, 26] : [255, 160, 40]) : a_ ? [84, 92, 96] : [138, 148, 152]) : a_ ? [244, 246, 246] : BACK;
        (r += c[0]), (g += c[1]), (b += c[2]), a++;
      }
      if (a) px.set([Math.round((a / S / S) * 255), Math.round(r / a), Math.round(g / a), Math.round(b / a)], (j * n + i) * 4);
    }
  return [n, n, px];
}
const pictures = () => [22, 44].map(picture),
  props = () => ({
    0: { 'children-display': v('s', 'submenu') },
    1: { label: v('s', text), enabled: v('b', false) },
    2: { type: v('s', 'separator') },
    3: { label: v('s', 'Open the office') },
    4: { label: v('s', quit) },
  }),
  hit = (id, what) => what === 'clicked' && (id === 3 ? say('open') : id === 4 && say('quit'));
const item = Gio.DBusExportedObject.wrapJSObject(ITEM, {
    Category: 'ApplicationStatus',
    Id: 'agent-office',
    get Title() {
      return `Agent Office: ${text}`;
    },
    Status: 'Active',
    IconName: '',
    get IconPixmap() {
      return v('a(iiay)', pictures());
    },
    get ToolTip() {
      return v('(sa(iiay)ss)', ['', [], 'Agent Office', text]);
    },
    ItemIsMenu: false,
    Menu: '/Menu',
    Activate: () => say('open'),
    SecondaryActivate: () => say('open'),
    ContextMenu() {},
    Scroll() {},
  }),
  menu = Gio.DBusExportedObject.wrapJSObject(MENU, {
    Version: 3,
    TextDirection: 'ltr',
    Status: 'normal',
    IconThemePath: [],
    GetLayoutAsync([parent], call) {
      const p = props(),
        kids = parent === 0 ? [1, 2, 3, 4].map((id) => v('(ia{sv}av)', [id, p[id], []])) : [];
      call.return_value(v('(u(ia{sv}av))', [rev, [parent, p[parent] || {}, kids]]));
    },
    GetGroupPropertiesAsync([ids], call) {
      const p = props();
      call.return_value(v('(a(ia{sv}))', [(ids.length ? ids : [0, 1, 2, 3, 4]).filter((i) => p[i]).map((i) => [i, p[i]])]));
    },
    GetPropertyAsync([id, name], call) {
      call.return_value(v('(v)', [props()[id]?.[name] || v('s', '')]));
    },
    Event: (id, what) => hit(id, what),
    EventGroup(l) {
      for (const [id, what] of l) hit(id, what);
      return [];
    },
    AboutToShow: () => false,
    AboutToShowGroup: () => [[], []],
  });
const input = new Gio.DataInputStream({ base_stream: Gio.UnixInputStream?.new?.(0, false) ?? new (await import('gi://GioUnix')).default.InputStream({ fd: 0 }) }),
  read = () =>
    input.read_line_async(0, null, (s, r) => {
      let l = null;
      try {
        [l] = s.read_line_finish_utf8(r);
      } catch {
        // gone
      }
      if (l === null) return loop.quit();
      const [n, t, q] = l.split('\t');
      need = Number(n) || 0;
      text = t || text;
      quit = q || quit;
      rev++;
      for (const x of ['NewIcon', 'NewTitle', 'NewToolTip']) item.emit_signal(x, null);
      menu.emit_signal('LayoutUpdated', v('(ui)', [rev, 0]));
      read();
    });
const bus = Gio.DBus.session,
  own = `org.kde.StatusNotifierItem-${new Gio.Credentials().get_unix_pid()}-1`,
  WATCHER = 'org.kde.StatusNotifierWatcher';
item.export(bus, '/StatusNotifierItem');
menu.export(bus, '/Menu');
Gio.bus_own_name_on_connection(bus, own, 0, null, null);
// whenever there's a place for icons, also after the desktop has started again
Gio.bus_watch_name(Gio.BusType.SESSION, WATCHER, 0, () =>
  bus.call(WATCHER, '/StatusNotifierWatcher', WATCHER, 'RegisterStatusNotifierItem', v('(s)', [own]), null, 0, -1, null, (c, r) => {
    try {
      c.call_finish(r);
      say('ready');
    } catch {
      // then there is no icon
    }
  }), null);
read();
loop.run();
