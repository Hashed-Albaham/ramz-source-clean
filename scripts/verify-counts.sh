#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== final counts =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM codes) AS codes, (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM scans) AS scans, (SELECT COUNT(*) FROM audit_log) AS audit;" 2>&1 | grep -E '"(users|codes|sessions|scans|audit)":' | head -6
echo "== audit rows still naming user 13 =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT COUNT(*) AS n FROM audit_log WHERE target LIKE '%user:13%' OR actor_user_id=13;" 2>&1 | grep -E '"n":' | head -2
