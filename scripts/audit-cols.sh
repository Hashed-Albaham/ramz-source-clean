#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== audit_log columns =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT group_concat(name, ',') AS cols FROM pragma_table_info('audit_log');" 2>&1 | grep '"cols"' | head -2
echo "== audit rows naming the temp account or its codes =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT COUNT(*) AS n FROM audit_log WHERE target = 'user:13' OR target IN ('code:28','code:29','code:30','code:31','code:32','code:33','code:34','code:35','code:36');" 2>&1 | grep '"n"' | head -2
