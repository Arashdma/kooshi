# Takes pictures of the installer, then checks that uninstalling leaves the user's data.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Save-Screen($name) {
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = New-Object System.Drawing.Bitmap $area.Width, $area.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $image.Save("$PWD\build\shots\$name.png")
}
$setup = Start-Process build\Kooshi-Setup.exe -PassThru
Start-Sleep 5
Save-Screen 'installer-1'
[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
Start-Sleep 8
Save-Screen 'installer-2'
[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
if (!$setup.WaitForExit(15000)) { throw 'The installer did not finish' }
Start-Sleep 5
Save-Screen 'installer-3-opened'
if (!(Get-Process Kooshi -ErrorAction SilentlyContinue)) { throw 'The installer did not open Kooshi' }
Get-Process Kooshi | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep 4

$data = "$env:LOCALAPPDATA\Kooshi"
Set-Content "$data\state.json" '{}'
Start-Process "$env:LOCALAPPDATA\Programs\Kooshi\unins000.exe" '/VERYSILENT', '/SUPPRESSMSGBOXES' -Wait
Start-Sleep 3
if (Test-Path "$env:LOCALAPPDATA\Programs\Kooshi\Kooshi.exe") { throw 'Kooshi is still there' }
if (Test-Path "$data\WebView") { throw 'The web view files are still there' }
if (Test-Path 'HKCU:\Software\Classes\Kooshi.Backup') { throw 'The file type is still there' }
if (!(Test-Path "$data\state.json")) { throw 'The data is gone' }
'Uninstalled, and the data stayed'
