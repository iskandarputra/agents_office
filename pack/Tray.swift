// The icon in the menu bar on macOS, started by server/tray.mjs.
// In: lines "number <tab> text <tab> name of Quit". Out: "ready", "open", "quit". It ends when nobody talks to it.
import AppKit
setvbuf(stdout, nil, _IOLBF, 0)
final class Tray: NSObject {
  let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
  let state = NSMenuItem(title: "Agent Office", action: nil, keyEquivalent: "")
  let quit = NSMenuItem(title: "Quit", action: #selector(Tray.end), keyEquivalent: "")
  func start() {
    let menu = NSMenu()
    let open = NSMenuItem(title: "Open the office", action: #selector(Tray.show), keyEquivalent: "")
    menu.autoenablesItems = false
    state.isEnabled = false
    open.target = self
    quit.target = self
    menu.addItem(state)
    menu.addItem(NSMenuItem.separator())
    menu.addItem(open)
    menu.addItem(quit)
    item.menu = menu
    item.button?.image = NSImage(systemSymbolName: "person.2.fill", accessibilityDescription: "Agent Office")
    item.button?.imagePosition = .imageLeading
    print("ready")
  }
  func take(_ line: String) {
    let l = line.components(separatedBy: "\t")
    guard l.count == 3 else { return }
    item.button?.title = l[0] == "0" ? "" : " \(l[0])"
    item.button?.toolTip = "Agent Office: \(l[1])"
    state.title = l[1]
    quit.title = l[2]
  }
  @objc func show() { print("open") }
  @objc func end() { print("quit") }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let tray = Tray()
tray.start()
DispatchQueue.global().async {
  while let line = readLine() { DispatchQueue.main.async { tray.take(line) } }
  exit(0)
}
app.run()
