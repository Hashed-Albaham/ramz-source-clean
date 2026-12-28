#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
pkill -f "wrangler tail" || true
sleep 2
rm -f /tmp/tailProd4.log
setsid nohup npx wrangler tail ramz-qr --format json --sampling-rate 0.9999 > /tmp/tailProd4.log 2>&1 < /dev/null &
sleep 12
echo "tail bytes before: $(wc -c < /tmp/tailProd4.log)"
node /tmp/cpu-probe2.mjs 2>&1 | tail -3
sleep 15
echo "tail bytes after: $(wc -c < /tmp/tailProd4.log)"
