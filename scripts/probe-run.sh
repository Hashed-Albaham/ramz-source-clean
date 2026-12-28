#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
pkill -f "wrangler tail" || true
sleep 2
rm -f /tmp/tailProbe.log
setsid nohup npx wrangler tail --config wrangler.preview.jsonc --format json --sampling-rate 0.9999 > /tmp/tailProbe.log 2>&1 < /dev/null &
sleep 12
B=https://ramz-qr-preview.hashedhassanzaeed222.workers.dev
for path in "__probe/alloc/80" "__probe/alloc/140" "__probe/cpu/40"; do
  for i in 1 2 3; do
    code=$(curl -s -o /tmp/probe-body.txt -w '%{http_code}' "$B/$path")
    echo "$path #$i -> $code $(head -c 120 /tmp/probe-body.txt)"
    sleep 1
  done
done
sleep 12
echo "tail bytes: $(wc -c < /tmp/tailProbe.log)"
