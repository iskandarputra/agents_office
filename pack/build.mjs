// Builds what people download: the office with Node inside, so there is nothing else to install.
//
//   node pack/build.mjs deb | appimage | mac | win      the result goes to dist/
//
// Each kind is built on its own system, see .github/workflows/apps.yml. The Node that runs this is the one that goes in, so use
// one from nodejs.org. How it works: docs/APPS.md
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  here = path.join(root, 'pack'),
  dist = path.join(root, 'dist'),
  kind = process.argv[2],
  { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')),
  run = (cmd, args, o) => execFileSync(cmd, args, { stdio: 'inherit', ...o }),
  put = (f, text, mode) => {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text, mode ? { mode } : {});
    if (mode) fs.chmodSync(f, mode);
  };
if (!['deb', 'appimage', 'mac', 'win'].includes(kind)) {
  console.error('Say what to build: deb, appimage, mac or win.');
  process.exit(1);
}
const stage = path.join(dist, `stage-${kind}`);
fs.rmSync(stage, { recursive: true, force: true });
/** The office and Node in one folder. */
function office(to) {
  const app = path.join(to, 'app');
  for (const d of ['bin', 'server', 'hook', 'site']) fs.cpSync(path.join(root, d), path.join(app, d), { recursive: true });
  for (const f of ['package.json', 'LICENSE', 'LICENSES.md']) fs.copyFileSync(path.join(root, f), path.join(app, f));
  put(path.join(app, 'packed.json'), JSON.stringify({ kind, version, build: process.env.GITHUB_SHA?.slice(0, 12) || `${Date.now()}` }) + '\n');
  const node = path.join(to, kind === 'win' ? 'node.exe' : 'node'),
    bin = path.dirname(process.execPath),
    licence = [path.join(bin, 'LICENSE'), path.join(bin, '..', 'LICENSE')].find((f) => fs.existsSync(f));
  fs.copyFileSync(process.execPath, node);
  fs.chmodSync(node, 0o755);
  if (licence) put(path.join(to, 'LICENSE-node.txt'), fs.readFileSync(licence), 0o644);
  else if (process.env.CI) throw new Error("Node's licence has to go along, but it isn't next to this Node.");
  else console.warn("Node's licence isn't next to this Node. Don't give this build to others.");
}
/** Windows has no program that makes a terminal, so node-pty goes along (MIT). The exact file from npm, checked, and only what is needed. */
async function terminal(app) {
  const r = await fetch('https://registry.npmjs.org/node-pty/-/node-pty-1.1.0.tgz');
  if (!r.ok) throw new Error(`node-pty: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()),
    sum = crypto.createHash('sha512').update(b).digest('base64');
  if (sum !== '20JqtutY6JPXTUnL0ij1uad7Qe1baT46lyolh2sSENDd4sTzKZ4nmAFkeAARDKwmlLjPx6XKRlwRUxwjOy+lUg==') throw new Error('This is not the node-pty that was checked.');
  const at = path.join(dist, 'node-pty'),
    to = path.join(app, 'vendor', 'node-pty'),
    built = `prebuilds/win32-${process.arch}`;
  fs.rmSync(at, { recursive: true, force: true });
  put(path.join(at, 'node-pty.tgz'), b);
  run('tar', ['-xzf', 'node-pty.tgz'], { cwd: at });
  for (const f of ['package.json', 'LICENSE', `${built}/conpty.node`, `${built}/conpty_console_list.node`]) put(path.join(to, f), fs.readFileSync(path.join(at, 'package', f)));
  fs.cpSync(path.join(at, 'package', 'lib'), path.join(to, 'lib'), { recursive: true, filter: (f) => !/\.(map|test\.js)$/.test(f) });
  fs.rmSync(at, { recursive: true, force: true });
}
const png = fs.readFileSync(path.join(here, 'icon.png')),
  desktop = (exec) => `[Desktop Entry]
Type=Application
Name=Agent Office
Comment=See which AI agent needs you
Exec=${exec}
Icon=agent-office
Terminal=false
Categories=Development;
StartupWMClass=chrome-127.0.0.1__-Default
`; // the last line is what Chrome calls the office's window, so the dock shows it as the office and not as Chrome
const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch];
if (kind === 'deb') {
  const at = path.join(stage, 'opt', 'agent-office');
  office(at);
  fs.copyFileSync(path.join(here, 'start.sh'), path.join(at, 'agent-office'));
  fs.chmodSync(path.join(at, 'agent-office'), 0o755);
  put(path.join(stage, 'usr/share/applications/agent-office.desktop'), desktop('/opt/agent-office/agent-office'));
  put(path.join(stage, 'usr/share/icons/hicolor/512x512/apps/agent-office.png'), png);
  put(
    path.join(stage, 'DEBIAN/control'),
    `Package: agent-office
Version: ${version}
Architecture: ${arch}
Maintainer: Iskandar Putra <https://github.com/iskandarputra>
Depends: libc6, libstdc++6
Section: devel
Priority: optional
Homepage: https://github.com/iskandarputra/agents_office
Description: See which AI agent needs you
 A 3D office that shows your AI coding sessions as people. It runs on your own computer.
`,
  );
  fs.copyFileSync(path.join(here, 'prerm.sh'), path.join(stage, 'DEBIAN/prerm'));
  fs.chmodSync(path.join(stage, 'DEBIAN/prerm'), 0o755);
  run('dpkg-deb', ['--root-owner-group', '-Zxz', '--build', stage, path.join(dist, `agent-office-${version}-${arch}.deb`)]);
}
if (kind === 'appimage') {
  office(stage);
  put(path.join(stage, 'AppRun'), '#!/bin/sh\nHERE="$(dirname "$(readlink -f "$0")")"\n[ $# -eq 0 ] && set -- app\nexec "$HERE/node" "$HERE/app/bin/office.mjs" "$@"\n', 0o755);
  put(path.join(stage, 'agent-office.desktop'), desktop('AppRun'));
  put(path.join(stage, 'agent-office.png'), png);
  run(process.env.APPIMAGETOOL || 'appimagetool', ['--no-appstream', stage, path.join(dist, `agent-office-${version}-${process.arch}.AppImage`)], {
    env: { ...process.env, ARCH: process.arch === 'arm64' ? 'aarch64' : 'x86_64', APPIMAGE_EXTRACT_AND_RUN: '1' },
  });
}
if (kind === 'mac') {
  const app = path.join(stage, 'Agent Office.app'),
    res = path.join(app, 'Contents', 'Resources');
  office(res);
  fs.mkdirSync(path.join(app, 'Contents', 'MacOS'), { recursive: true });
  fs.copyFileSync(path.join(here, 'start.sh'), path.join(app, 'Contents', 'MacOS', 'agent-office'));
  fs.chmodSync(path.join(app, 'Contents', 'MacOS', 'agent-office'), 0o755);
  run('swiftc', ['-O', '-swift-version', '5', '-target', `${process.arch === 'arm64' ? 'arm64' : 'x86_64'}-apple-macos13.5`, path.join(here, 'Tray.swift'), '-o', path.join(res, 'tray')]);
  // an .icns is a list of pictures; one of 512 pixels is enough
  const head = Buffer.alloc(16);
  head.write('icns', 0);
  head.writeUInt32BE(png.length + 16, 4);
  head.write('ic09', 8);
  head.writeUInt32BE(png.length + 8, 12);
  put(path.join(res, 'icon.icns'), Buffer.concat([head, png]));
  put(
    path.join(app, 'Contents', 'Info.plist'),
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Agent Office</string>
<key>CFBundleIdentifier</key><string>io.github.iskandarputra.agent-office</string>
<key>CFBundleExecutable</key><string>agent-office</string>
<key>CFBundleIconFile</key><string>icon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
<key>CFBundleVersion</key><string>${version}</string>
<key>LSMinimumSystemVersion</key><string>13.5</string>
<key>LSUIElement</key><true/>
</dict></plist>
`,
  );
  run('codesign', ['--force', '--deep', '--sign', '-', app]);
  fs.symlinkSync('/Applications', path.join(stage, 'Applications'));
  const dmg = () =>
    run('hdiutil', ['create', '-volname', 'Agent Office', '-srcfolder', stage, '-ov', '-format', 'ULMO', path.join(dist, `agent-office-${version}-mac-${process.arch === 'arm64' ? 'apple' : 'intel'}.dmg`)]);
  // macOS sometimes still looks through the new files and says "Resource busy"
  for (let i = 1; ; i++)
    try {
      dmg();
      break;
    } catch (e) {
      if (i > 4) throw e;
      execFileSync('sleep', ['5']);
    }
}
if (kind === 'win') {
  office(stage);
  await terminal(path.join(stage, 'app'));
  // an .ico may hold a .png as it is, up to 256 pixels wide; 0 stands for 256
  const small = fs.readFileSync(path.join(here, 'icon-256.png')),
    head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(small.length, 14);
  head.writeUInt32LE(22, 18);
  put(path.join(stage, 'icon.ico'), Buffer.concat([head, small]));
  const net = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  run(net, ['/nologo', '/target:winexe', '/optimize', `/win32icon:${path.join(stage, 'icon.ico')}`, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', `/out:${path.join(stage, 'Agent Office.exe')}`, path.join(here, 'Start.cs')]);
  run(process.env.ISCC || 'iscc', [`/DVersion=${version}`, `/DStage=${stage}`, `/DOut=${dist}`, path.join(here, 'office.iss')]);
}
for (const f of fs.readdirSync(dist)) if (/\.(deb|AppImage|dmg|exe)$/.test(f)) console.log(f, `${Math.round(fs.statSync(path.join(dist, f)).size / 1e6)} MB`);
