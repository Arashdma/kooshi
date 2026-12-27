#!/bin/bash
# Wraps dist/index.html in a Windows app: build/Kooshi-Setup.exe
# Runs on Windows in Git Bash, and needs the .NET SDK and Inno Setup 6.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./package.json').version")
rm -rf build/windows build/Kooshi-Setup.exe
dotnet build windows/Kooshi.csproj -c Release -o build/windows "-p:Version=$version"
{
  bash macos/licenses.sh
  printf '\n===== Microsoft.Web.WebView2 =====\n\n'
  cat "$HOME"/.nuget/packages/microsoft.web.webview2/*/LICENSE.txt
} > "build/windows/Third-party licenses.txt"
# Without the loader for its own processor, Kooshi cannot open.
for processor in x64 x86 arm64; do
  test -f "build/windows/runtimes/win-$processor/native/WebView2Loader.dll"
done
# Only needed while building.
rm -f build/windows/*.xml build/windows/*.Wpf.dll
MSYS_NO_PATHCONV=1 "/c/Program Files (x86)/Inno Setup 6/ISCC.exe" "/DVersion=$version" 'windows\installer.iss'
echo "build/Kooshi-Setup.exe $version"
