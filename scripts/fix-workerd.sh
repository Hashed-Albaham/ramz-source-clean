#!/usr/bin/env bash
# workerd لا يعمل من وحدة التخزين الموصولة (bus error عند الفتح بـmmap).
# ننسخ الحزمة إلى قرص محلي ونربطها مكانها. أعِد تشغيله بعد كل إعادة بناء للبيئة.
set -euo pipefail
cd "$(dirname "$0")/.."
pkg=node_modules/@cloudflare/workerd-linux-64
tmp=/tmp/workerd-pkg
if [ -L "$pkg" ] && [ -x "$pkg/bin/workerd" ]; then echo "workerd already local"; exit 0; fi
rm -rf "$tmp"
cp -r "$pkg" "$tmp"
rm -rf "$pkg"
ln -s "$tmp" "$pkg"
echo "workerd copied to $tmp and linked"
