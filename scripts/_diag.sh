#!/bin/bash
# Diagnose /admin/content on the running local dev server.
set -u
B=http://127.0.0.1:8791
J=/tmp/diag.jar
rm -f $J
curl -s -c $J "$B/login" -o /tmp/diag_login.html
C=$(grep -o 'name="csrf" value="[^"]*"' /tmp/diag_login.html | head -1 | sed 's/.*value="//;s/"$//')
curl -s -b $J -c $J -o /dev/null -w 'login %{http_code} -> %{redirect_url}\n' -X POST "$B/login" \
  --data-urlencode "email=owner+my1u90al@example.com" --data-urlencode "password=SuperSecret123" --data-urlencode "csrf=$C"
curl -s -b $J -o /tmp/diag_content.html -w 'content %{http_code}\n' "$B/admin/content"
grep -oE "خطأ في الخادم|الإدارة فقط|رمز" /tmp/diag_content.html | head -3
