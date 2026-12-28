#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== scans written during the probe window =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT COUNT(*) AS n, MIN(scanned_at) AS first, MAX(scanned_at) AS last FROM scans WHERE scanned_at >= '2026-12-25T12:23:00Z';" 2>&1 | grep -E '"(n|first|last)":' | head -4
echo "== scan_daily rows =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT code_id, day, count FROM scan_daily ORDER BY day DESC LIMIT 5;" 2>&1 | grep -E '"(code_id|day|count)":' | head -12
