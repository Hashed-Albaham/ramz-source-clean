#!/bin/bash
# 1) start a full suite run detached, 2) take a production D1 backup.
set -u
cd /workspace/ramz-qr || exit 1
pkill -f "worker[d]" 2>/dev/null
pkill -f "wrangler[ ]dev" 2>/dev/null
sleep 2
rm -f /tmp/suite.log /tmp/suite.exit
setsid bash -c 'cd /workspace/ramz-qr && npm test > /tmp/suite.log 2>&1; echo $? > /tmp/suite.exit' < /dev/null > /dev/null 2>&1 &
sleep 2
echo "suite started"

export CLOUDFLARE_API_TOKEN=$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)
mkdir -p /workspace/backups
STAMP=$(date -u +%Y%m%dT%H%M%S)
OUT=/workspace/backups/prod-$STAMP.sql
npx wrangler d1 export ramz-db --remote --output "$OUT" 2>&1 | tail -4
ls -l "$OUT" 2>/dev/null
md5sum "$OUT" 2>/dev/null
grep -c "demomenu" "$OUT" 2>/dev/null | sed 's/^/demomenu rows in backup: /'
