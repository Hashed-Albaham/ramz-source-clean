#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== remove the scope probe secret =="
timeout 60 npx wrangler secret delete PROBE_SCOPE_TEST --config wrangler.preview.jsonc 2>&1 | tail -2
echo "== secrets on preview (names only) =="
timeout 60 npx wrangler secret list --config wrangler.preview.jsonc 2>&1 | tail -4
echo "== secrets on production (names only) =="
timeout 60 npx wrangler secret list --config wrangler.jsonc 2>&1 | tail -4
