# The apps

What people download: the office with Node inside. Nothing else to install, and no commands to type.

| | File | Where it goes | Starts with |
|---|---|---|---|
| Windows | `-setup.exe` (Inno Setup, for one person, no administrator) | `%LOCALAPPDATA%\Programs\Agent Office` | `Agent Office.exe` from `pack/Start.cs`, so no black window |
| macOS | `.dmg`, one for Apple chips and one for Intel | Applications | `pack/start.sh` in the app |
| Ubuntu, Debian | `.deb` | `/opt/agent-office` | `pack/start.sh` |
| Other Linux | `.AppImage` | wherever you keep it | `AppRun` |

All of them run `app/bin/office.mjs app` with their own Node. `packed.json` next to `package.json` says which kind it is.

## Build one

On the system it is for, with a Node from nodejs.org:

```bash
node pack/build.mjs deb        # or appimage, mac, win. The result is in dist/
node pack/smoke.mjs FOLDER     # opens it, connects, sends a session, closes it. FOLDER holds node and app
```

`appimage` needs [appimagetool](https://github.com/AppImage/appimagetool) (`APPIMAGETOOL=/path`), `win` needs [Inno Setup](https://jrsoftware.org/isinfo.php) 6 (`ISCC=path`).

`win` also fetches [node-pty](https://github.com/microsoft/node-pty) 1.1.0 from npm, for the terminal in the office, and stops if it isn't exactly the file that was checked. To change its version, change the address and the checksum in `pack/build.mjs`.

## Release

`.github/workflows/apps.yml` builds and tries all of them after a merge to `main`, not for each pull request. To try a branch before merging: `gh workflow run apps.yml --ref BRANCH`. The files are under **Artifacts** of that run.

A tag makes a release as a draft, which nobody sees until you publish it:

1. Set the version in `package.json`, `CITATION.cff` and `VERSION` in `site/js/update.js` (a test compares the first and the last).
2. `git tag v1.13.0 && git push origin v1.13.0`
3. When the run is done, open the draft under Releases, try the files, and publish. From then on every open office tells its user, within 15 minutes. It shows the lines under `## New` in the release's text, and finds the file by its name, so keep both as they are.
