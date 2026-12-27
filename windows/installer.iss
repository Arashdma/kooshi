; Installs for the current user, so Windows does not ask for an administrator.
; Built by windows/build.sh, which passes the version.
[Setup]
AppId=io.github.arashdma.koosh
AppName=Kooshi
AppVersion={#Version}
AppPublisher=Arash Daman Afshan
AppPublisherURL=https://kooshi.pages.dev
DefaultDirName={localappdata}\Programs\Kooshi
PrivilegesRequired=lowest
MinVersion=10.0.18362
; Kooshi must be closed before its files are replaced.
AppMutex=Kooshi
ChangesAssociations=yes
DisableWelcomePage=yes
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\Kooshi.exe
UninstallDisplayName=Kooshi
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\build
OutputBaseFilename=Kooshi-Setup

[LangOptions]
LanguageName=Persian
LanguageID=$0429
RightToLeft=yes

[Messages]
SetupAppTitle=نصب کوشی
SetupWindowTitle=نصب کوشی
UninstallAppTitle=حذف کوشی
UninstallAppFullTitle=حذف کوشی
ButtonBack=قبلی
ButtonNext=بعدی
ButtonInstall=نصب کن
ButtonFinish=تمام
ButtonCancel=لغو
ButtonOK=باشه
ButtonYes=آره
ButtonNo=نه
ClickNext=
WizardSelectTasks=یه چیز کوچیک
SelectTasksDesc=
SelectTasksLabel2=بعدش «بعدی» رو بزن تا کوشی نصب بشه.
WizardPreparing=آماده می‌شیم
PreparingDesc=
WizardInstalling=دارم نصب می‌کنم
InstallingLabel=چند ثانیه بیشتر طول نمی‌کشه.
FinishedHeadingLabel=کوشی نصب شد
FinishedLabelNoIcons=کوشی آماده‌ست.
FinishedLabel=کوشی آماده‌ست. از منوی استارت هم پیداش می‌کنی.
ClickFinish=
StatusExtractFiles=فایل‌ها رو می‌ذارم سر جاشون…
StatusCreateIcons=میانبرها رو می‌سازم…
StatusCreateRegistryEntries=فایل‌های پشتیبان رو به کوشی وصل می‌کنم…
StatusSavingUninstall=آخراشه…
StatusRunProgram=آخراشه…
SetupAppRunningError=کوشی بازه. اول ببندش، بعد «باشه» رو بزن.
UninstallAppRunningError=کوشی بازه. اول ببندش، بعد «باشه» رو بزن.
ExitSetupTitle=نصب نصفه بمونه؟
ExitSetupMessage=کوشی هنوز نصب نشده. ببندمش؟
ConfirmUninstall=کوشی حذف بشه؟ داده‌هات می‌مونن.
UninstalledAll=کوشی حذف شد. داده‌هات هنوز این‌جان: AppData\Local\Kooshi
WinVersionTooLowError=کوشی ویندوز ۱۰ نسخه‌ی ۱۹۰۳ یا بالاتر می‌خواد.

[Tasks]
Name: desktop; Description: "میانبر روی دسکتاپ"

[InstallDelete]
; Leaves nothing of an older version behind.
Type: filesandordirs; Name: "{app}\runtimes"
Type: files; Name: "{app}\WebView2Loader.dll"

[Files]
Source: "..\build\windows\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
Source: "document.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\کوشی Kooshi"; Filename: "{app}\Kooshi.exe"
Name: "{autodesktop}\کوشی Kooshi"; Filename: "{app}\Kooshi.exe"; Tasks: desktop

[Registry]
Root: HKCU; Subkey: "Software\Classes\.kooshi"; ValueType: string; ValueData: "Kooshi.Backup"; Flags: uninsdeletevalue uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\Classes\Kooshi.Backup"; ValueType: string; ValueData: "Kooshi backup"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Kooshi.Backup\DefaultIcon"; ValueType: string; ValueData: "{app}\document.ico"
Root: HKCU; Subkey: "Software\Classes\Kooshi.Backup\shell\open\command"; ValueType: string; ValueData: """{app}\Kooshi.exe"" ""%1"""

[Run]
Filename: "{app}\Kooshi.exe"; Description: "همین الان بازش کن"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; The web view's own files. The user's data beside them stays.
Type: filesandordirs; Name: "{localappdata}\Kooshi\WebView"
