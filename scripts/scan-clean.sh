#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== remove the probe's scan rows =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --command "DELETE FROM scans WHERE scanned_at >= '2026-12-25T12:24:00Z' AND scanned_at <= '2026-12-25T12:28:00Z'" 2>&1 | grep -o '"changes": [0-9]*' | head -1
echo "== also fix the counter on the demo code =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT id, slug, scans_total FROM codes ORDER BY id;" 2>&1 | grep -E '"(id|slug|scans_total)":' | paste - - - | head -5
echo "== final counts =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM codes) AS codes, (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM scans) AS scans, (SELECT COUNT(*) FROM scan_daily) AS scan_daily, (SELECT COUNT(*) FROM audit_log) AS audit;" 2>&1 | grep -E '"(users|codes|sessions|scans|scan_daily|audit)":' | head -7
