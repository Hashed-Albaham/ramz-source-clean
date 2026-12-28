#!/bin/bash
set -u
cd /workspace/ramz-qr || exit 1
pkill -x workerd 2>/dev/null
sleep 2
timeout 45 npx wrangler dev --port 8794 > /tmp/dev4.log 2>&1 &
sleep 18
echo "=== ar menu page ==="
curl -s -m 10 "http://127.0.0.1:8794/p/demomenu" | grep -oE 'lang="[a-z]+" dir="[a-z]+"|lang-switch' | head -3
echo "=== en menu page ==="
curl -s -m 10 "http://127.0.0.1:8794/en/p/demomenu" | grep -oE 'lang="[a-z]+" dir="[a-z]+"|Hosted page|lang-switch|صفحة مستضافة' | head -4
echo "=== unavailable 404 ==="
curl -s -m 10 "http://127.0.0.1:8794/en/p/nosuchcode" | grep -oE 'Code not found|الرمز غير موجود' | head -2
