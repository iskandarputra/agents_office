; The Windows installer, made with Inno Setup. It installs for one person and needs no administrator.
[Setup]
AppId={{6B0C3B0E-5B7B-4C39-9C55-0F2E6A3C7D11}
AppName=Agent Office
AppVersion={#Version}
AppPublisher=Iskandar Putra
AppPublisherURL=https://github.com/iskandarputra/agents_office
DefaultDirName={localappdata}\Programs\Agent Office
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#Out}
OutputBaseFilename=agent-office-{#Version}-setup
SetupIconFile={#Stage}\icon.ico
UninstallDisplayIcon={app}\Agent Office.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#Stage}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{userprograms}\Agent Office"; Filename: "{app}\Agent Office.exe"
Name: "{userdesktop}\Agent Office"; Filename: "{app}\Agent Office.exe"

[Registry]
; the entry for starting with Windows is made by the office itself, and goes with it
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "AgentOffice"; Flags: dontcreatekey uninsdeletevalue

[Run]
Filename: "{app}\Agent Office.exe"; Description: "Open Agent Office"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; takes the office out of the settings of Claude Code, Codex and Antigravity, then stops it
Filename: "{app}\node.exe"; Parameters: """{app}\app\bin\office.mjs"" disconnect"; Flags: runhidden; RunOnceId: "Disconnect"
Filename: "powershell.exe"; Parameters: "-NoProfile -Command ""Get-Process node -ErrorAction SilentlyContinue | Where-Object {{ $_.Path -eq '{app}\node.exe' } | Stop-Process -Force"""; Flags: runhidden; RunOnceId: "Stop"

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  { an office that is running keeps its files, so it stops before an update }
  Exec('powershell.exe', '-NoProfile -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ''' + ExpandConstant('{localappdata}\Programs\Agent Office\node.exe') + ''' } | Stop-Process -Force"', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Result := '';
end;
