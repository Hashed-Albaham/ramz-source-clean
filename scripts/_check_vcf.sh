#!/bin/bash
set -u
cd /workspace/ramz-qr || exit 1
SL=$(npx wrangler d1 execute DB --local --json --command "SELECT slug FROM codes WHERE id=7" 2>/dev/null | grep '"slug"' | head -1 | sed 's/.*: "//;s/".*//')
T=$(npx wrangler d1 execute DB --local --json --command "SELECT type, is_active FROM codes WHERE id=7" 2>/dev/null | grep -E '"type"|"is_active"' | tr -d ' ",' | tr '\n' ' ')
echo "slug=$SL $T"
curl -s -o /dev/null -w 'vcf %{http_code} %{content_type}\n' -m 10 "http://127.0.0.1:8830/v/$SL.vcf"
curl -s -o /dev/null -w 'page %{http_code}\n' -m 10 "http://127.0.0.1:8830/p/$SL"
curl -s -o /dev/null -w 'short %{http_code} %{redirect_url}\n' -m 10 "http://127.0.0.1:8830/r/$SL"
