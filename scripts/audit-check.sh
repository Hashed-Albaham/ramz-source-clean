#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== audit rows written since the temp account existed =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT id, action, target, created_at FROM audit_log WHERE created_at >= '2026-12-25T07:37:00Z' ORDER BY id;" 2>&1 | grep -E '"(id|action|target|created_at)":' | head -40
