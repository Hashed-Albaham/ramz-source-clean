#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== real scan rows per code =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT code_id, COUNT(*) AS n FROM scans GROUP BY code_id;" 2>&1 | grep -E '"(code_id|n)":' | paste - - | head -5
echo "== reset the denormalised counter to the real count =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --command "UPDATE codes SET scans_total = (SELECT COUNT(*) FROM scans WHERE scans.code_id = codes.id)" 2>&1 | grep -o '"changes": [0-9]*' | head -1
echo "== counters after =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT id, slug, scans_total FROM codes ORDER BY id;" 2>&1 | grep -E '"(id|slug|scans_total)":' | paste - - - | head -4
