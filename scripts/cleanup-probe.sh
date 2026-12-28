#!/usr/bin/env bash
set -u
cd /workspace/ramz-qr
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-677521/password)"
echo "== codes owned by the probe account =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT id, type FROM codes WHERE user_id=14 ORDER BY id;" 2>&1 | grep -E '"(id|type)":' | paste - - | head -10
for q in \
  "DELETE FROM scans WHERE code_id IN (SELECT id FROM codes WHERE user_id=14)" \
  "DELETE FROM scan_daily WHERE code_id IN (SELECT id FROM codes WHERE user_id=14)" \
  "DELETE FROM codes WHERE user_id=14" \
  "DELETE FROM sessions WHERE user_id=14" \
  "DELETE FROM password_resets WHERE user_id=14" \
  "DELETE FROM plan_requests WHERE user_id=14" \
  "DELETE FROM audit_log WHERE actor_id=14 OR target='user:14' OR target IN ('code:37','code:38','code:39','code:40','code:41')" \
  "DELETE FROM users WHERE id=14" ; do
  printf '%s => ' "${q:0:44}"
  timeout 45 npx wrangler d1 execute DB --remote --config wrangler.jsonc --command "$q" 2>&1 | grep -o '"changes": [0-9]*' | head -1
  echo
done
echo "== final counts =="
timeout 60 npx wrangler d1 execute DB --remote --config wrangler.jsonc --json --command "SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM codes) AS codes, (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM scans) AS scans, (SELECT COUNT(*) FROM audit_log) AS audit;" 2>&1 | grep -E '"(users|codes|sessions|scans|audit)":' | head -6
