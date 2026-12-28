#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== the one leftover row =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT id, actor_id, action, target, created_at FROM audit_log WHERE actor_id = 13 OR target = 'user:13' OR target LIKE 'code:2%' OR target LIKE 'code:3%';" 2>&1 | grep -E '"(id|actor_id|action|target|created_at)":' | head -12
