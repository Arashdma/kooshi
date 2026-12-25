#!/bin/bash
# Wraps dist/index.html in a Linux app: build/Kooshi.deb and build/Kooshi.rpm
# Needs a C compiler, libwebkit2gtk-4.1-dev, dpkg-deb and rpmbuild.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./package.json').version")
id=io.github.arashdma.kooshi
root=$PWD/build/linux
rm -rf "$root" build/Kooshi.deb build/Kooshi.rpm
install -d "$root/usr/bin"

cc -std=gnu17 -O2 -Wall -Werror -Wno-error=deprecated-declarations -D_GNU_SOURCE -D_FORTIFY_SOURCE=2 \
  -fstack-protector-strong -fPIE -pie -Wl,-z,relro,-z,now,--as-needed -s \
  linux/*.c -o build/kooshi $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0)
install -D build/kooshi "$root/usr/lib/kooshi/kooshi"
mkdir -p "$root/usr/lib/kooshi"
node linux/page.mjs "$root/usr/lib/kooshi/index.html"
ln -s ../lib/kooshi/kooshi "$root/usr/bin/kooshi"
install -Dm644 "linux/$id.desktop" "$root/usr/share/applications/$id.desktop"
install -Dm644 linux/kooshi.xml "$root/usr/share/mime/packages/kooshi.xml"
install -Dm644 docs/icon.png "$root/usr/share/icons/hicolor/512x512/apps/$id.png"
install -Dm644 linux/document.png "$root/usr/share/icons/hicolor/256x256/mimetypes/application-x-kooshi.png"
install -d "$root/usr/share/doc/kooshi"
{
  cat LICENSE
  bash macos/licenses.sh
} > "$root/usr/share/doc/kooshi/copyright"

# The desktop refreshes its menu, icons and file types by itself when a package adds to these folders.
mkdir "$root/DEBIAN"
cat > "$root/DEBIAN/control" <<CONTROL
Package: kooshi
Version: $version
Architecture: $(dpkg --print-architecture)
Maintainer: Arash Daman Afshan <arashdma@gmail.com>
Homepage: https://kooshi.pages.dev
Section: misc
Priority: optional
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Depends: libwebkit2gtk-4.1-0 (>= 2.40), libgtk-3-0 | libgtk-3-0t64, xdg-utils
Description: Reads Persian bank statements and shows where the money went
 Works offline: the system refuses it every internet connection.
CONTROL
dpkg-deb --root-owner-group -Zxz --build "$root" build/Kooshi.deb
rm -r "$root/DEBIAN"

rpmbuild -bb --quiet --define "_topdir $PWD/build/rpm" --define "version $version" --define "tree $root" \
  linux/kooshi.spec
mv build/rpm/RPMS/*/*.rpm build/Kooshi.rpm
rm -r build/rpm
ls -l build/Kooshi.deb build/Kooshi.rpm
