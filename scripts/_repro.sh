#!/bin/bash
cd /workspace/ramz-qr || exit 1
setsid npx wrangler dev --port 8797 --persist-to /tmp/wstate > /tmp/dev3.log 2>&1 < /dev/null &
sleep 16
curl -s -c /tmp/j2.txt -m 15 "http://127.0.0.1:8797/signup" -o /tmp/s2.html
C=$(grep -o 'name="csrf" value="[^"]*"' /tmp/s2.html | head -1 | sed 's/.*value="//;s/"$//')
echo "csrf len ${#C}"
curl -s -b /tmp/j2.txt -o /tmp/r2.html -w 'status %{http_code}\n' -m 20 -X POST "http://127.0.0.1:8797/signup" \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data "name=T&email=t9@example.com&password=TestPass123&password2=TestPass123&csrf=$C"
echo "=== server log ==="
grep -iE "error|throw|no such|D1_|TypeError" /tmp/dev3.log | head -10
