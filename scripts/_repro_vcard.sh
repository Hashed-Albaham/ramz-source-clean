#!/bin/bash
set -u
B=http://127.0.0.1:8830
J=/tmp/vc.jar
rm -f $J
csrffrom() { grep -o 'name="csrf" value="[^"]*"' "$1" | head -1 | sed 's/.*value="//;s/"$//'; }
curl -s -c $J "$B/signup" -o /tmp/v_signup.html
C=$(csrffrom /tmp/v_signup.html)
EMAIL="vcard$(date +%s)@example.com"
curl -s -b $J -c $J -o /dev/null -w 'signup %{http_code} -> %{redirect_url}\n' -X POST "$B/signup" \
  --data-urlencode "name=صاحب المطعم" --data-urlencode "email=$EMAIL" \
  --data-urlencode "password=TestPass123" --data-urlencode "password2=TestPass123" --data-urlencode "csrf=$C"
curl -s -b $J -c $J "$B/app/new/vcard" -o /tmp/v_form.html
C2=$(csrffrom /tmp/v_form.html)
echo "form fields:"; grep -oE 'name="[a-z_]+"' /tmp/v_form.html | sort -u | tr '\n' ' '; echo
curl -s -b $J -c $J -o /tmp/v_resp.html -w 'create %{http_code} -> %{redirect_url}\n' -X POST "$B/app/new/vcard" \
  --data-urlencode "name=بطاقة" --data-urlencode "full_name=أحمد" --data-urlencode "phone=+966500000000" \
  --data-urlencode "email=a@example.com" --data-urlencode "csrf=$C2"
grep -oE 'class="alert[^"]*">[^<]{3,60}' /tmp/v_resp.html | head -3
