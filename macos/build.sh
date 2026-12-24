#!/bin/bash
# Wraps dist/index.html in a Mac app: build/Kooshi.app
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./package.json').version")
contents=build/Kooshi.app/Contents
rm -rf build/Kooshi.app build/icon.iconset build/document.iconset
mkdir -p "$contents/MacOS" "$contents/Resources"

cp dist/index.html "$contents/Resources/"
for package in react react-dom scheduler motion framer-motion motion-dom motion-utils lucide-react pdfjs-dist @fontsource-variable/estedad; do
  license=$(find "node_modules/$package" -maxdepth 1 -iname 'license*' | head -1)
  [ -n "$license" ] || { echo "No license found for $package" >&2; exit 1; }
  printf '\n===== %s =====\n\n' "$package"
  cat "$license"
done > "$contents/Resources/Third-party licenses.txt"
sed "s/VERSION/$version/" macos/Info.plist > "$contents/Info.plist"
for language in en:Kooshi fa:کوشی; do
  strings="$contents/Resources/${language%%:*}.lproj"
  mkdir -p "$strings"
  printf 'CFBundleName = "%s";\nCFBundleDisplayName = "%s";\n' "${language#*:}" "${language#*:}" > "$strings/InfoPlist.strings"
done

# One app for Apple silicon and Intel, from the oldest macOS in Info.plist.
minimum=$(/usr/libexec/PlistBuddy -c 'Print LSMinimumSystemVersion' macos/Info.plist)
for arch in arm64 x86_64; do
  swiftc -O -target "$arch-apple-macos$minimum" macos/{main,AppDelegate,ExternalLink,MainMenu,OfflineWebView,StateStore}.swift -o "build/Kooshi-$arch"
done
lipo -create build/Kooshi-arm64 build/Kooshi-x86_64 -output "$contents/MacOS/Kooshi"
# The app's icon, and the icon of its backup files.
for icon in icon document; do
  mkdir -p "build/$icon.iconset"
  for size in 16 32 128 256 512; do
    sips -z $size $size "macos/$icon.png" --out "build/$icon.iconset/icon_${size}x${size}.png" >/dev/null
    sips -z $((size * 2)) $((size * 2)) "macos/$icon.png" --out "build/$icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
  done
  iconutil -c icns "build/$icon.iconset" -o "$contents/Resources/$icon.icns"
done

# Signed for this Mac only. Sharing a ready-made app needs an Apple Developer ID.
codesign --force --options runtime --sign - build/Kooshi.app
echo "build/Kooshi.app $version"
