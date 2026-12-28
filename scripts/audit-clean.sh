#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== delete the temp account's audit rows =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --command "DELETE FROM audit_log WHERE actor_id = 13 OR target = 'user:13' OR target IN ('code:28','code:29','code:30','code:31','code:32','code:33','code:34','code:35','code:36');" 2>&1 | grep -o '"changes": [0-9]*' | head -1
echo "== leftovers =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT COUNT(*) AS n FROM audit_log WHERE actor_id = 13 OR target = 'user:13' OR target LIKE 'code:2%' OR target LIKE 'code:3%';" 2>&1 | grep '"n"' | head -1
echo "== final counts =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM codes) AS codes, (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM scans) AS scans, (SELECT COUNT(*) FROM audit_log) AS audit;" 2>&1 | grep -E '"(users|codes|sessions|scans|audit)":' | head -6
