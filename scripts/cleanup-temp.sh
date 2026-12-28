#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
queries=(
  "DELETE FROM scans WHERE code_id IN (SELECT id FROM codes WHERE user_id=13)"
  "DELETE FROM scan_daily WHERE code_id IN (SELECT id FROM codes WHERE user_id=13)"
  "DELETE FROM codes WHERE user_id=13"
  "DELETE FROM sessions WHERE user_id=13"
  "DELETE FROM password_resets WHERE user_id=13"
  "DELETE FROM plan_requests WHERE user_id=13"
  "DELETE FROM audit_log WHERE user_id=13"
  "DELETE FROM users WHERE id=13"
)
for q in "${queries[@]}"; do
  printf '%s => ' "${q:0:48}"
  timeout 45 npx wrangler d1 execute DB --remote --config wrangler.jsonc --command "$q" 2>&1 | grep -o '"changes": [0-9]*' | head -1
  echo
done
