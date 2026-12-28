#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
pkill -f "wrangler tail" || true
sleep 2
rm -f /tmp/tailProd3.log
setsid nohup npx wrangler tail ramz-qr --format json --sampling-rate 0.9999 > /tmp/tailProd3.log 2>&1 < /dev/null &
sleep 12
echo "tail bytes before: $(wc -c < /tmp/tailProd3.log)"
node /tmp/cpu-probe.mjs 2>&1 | tail -2
sleep 12
echo "tail bytes after: $(wc -c < /tmp/tailProd3.log)"
