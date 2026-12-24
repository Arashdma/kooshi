#!/bin/bash
# Prints the licenses of everything that is built into the page. Both apps carry them.
set -euo pipefail
cd "$(dirname "$0")/.."
for package in react react-dom scheduler motion framer-motion motion-dom motion-utils lucide-react pdfjs-dist @fontsource-variable/estedad; do
  license=$(find "node_modules/$package" -maxdepth 1 -iname 'license*' | head -1)
  [ -n "$license" ] || { echo "No license found for $package" >&2; exit 1; }
  printf '\n===== %s =====\n\n' "$package"
  cat "$license"
done
