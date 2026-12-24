#!/bin/bash
# Wraps dist/index.html in an Android app. Needs JDK 17, the Android SDK and Gradle 9.6 or later.
#   build/Kooshi-debug.apk      for the tests, which look inside it
#   build/Kooshi-unsigned.apk   for people, once android/sign.mjs has signed it
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf build/android-assets && mkdir -p build/android-assets
cp dist/index.html build/android-assets/
bash macos/licenses.sh > build/android-assets/licenses.txt
gradle -p android --console=plain lintRelease assembleDebug assembleRelease
cp android/build/outputs/apk/debug/*.apk build/Kooshi-debug.apk
cp android/build/outputs/apk/release/*.apk build/Kooshi-unsigned.apk
if "$ANDROID_HOME"/build-tools/36.0.0/aapt2 dump permissions build/Kooshi-unsigned.apk | grep uses-permission; then
  echo 'The app asks for a permission' >&2
  exit 1
fi
echo 'Built. The app asks for no permission.'
