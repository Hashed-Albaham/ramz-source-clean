#!/bin/bash
set -u
cd /workspace/ramz-qr || exit 1
setsid npx wrangler dev --port 8799 > /tmp/dev9.log 2>&1 < /dev/null &
sleep 15
B=http://127.0.0.1:8799
J=/tmp/diag9.jar
rm -f $J
curl -s -c $J "$B/login" -o /tmp/d9.html
C=$(grep -o 'name="csrf" value="[^"]*"' /tmp/d9.html | head -1 | sed 's/.*value="//;s/"$//')
curl -s -b $J -c $J -o /dev/null -w 'login %{http_code}\n' -X POST "$B/login" \
  --data-urlencode "email=owner+my1u90al@example.com" --data-urlencode "password=SuperSecret123" --data-urlencode "csrf=$C"
curl -s -b $J -o /tmp/d9c.html -w 'content %{http_code}\n' "$B/admin/content"
echo "=== server log ==="
grep -iE "unhandled_error|Error:|TypeError" /tmp/dev9.log | head -6
