#!/bin/bash
# Self-host IBM Plex Sans Arabic: Arabic + Latin subsets, weights 400/600, plus the OFL license.
set -u
cd /workspace/ramz-qr || exit 1
mkdir -p public/assets/fonts
BASE=https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.3.1/files
for f in ibm-plex-sans-arabic-arabic-400-normal.woff2 \
         ibm-plex-sans-arabic-arabic-600-normal.woff2 \
         ibm-plex-sans-arabic-latin-400-normal.woff2 \
         ibm-plex-sans-arabic-latin-600-normal.woff2; do
  curl -sfL -m 40 "$BASE/$f" -o "public/assets/fonts/$f" && echo "ok $f $(stat -c%s public/assets/fonts/$f) bytes" || echo "FAIL $f"
done
# الترخيص بجانب الملفات: OFL يفرض ذلك.
curl -sfL -m 40 "https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.3.1/LICENSE" -o public/assets/fonts/OFL.txt && head -2 public/assets/fonts/OFL.txt || echo "license fetch failed"
ls -l public/assets/fonts/
