# Replying to a Cloudflare Trust & Safety notice

Cloudflare sends abuse reports to the **abuse contact on the account**, asks for a response within **24 hours**, and treats no response or no action as grounds to block the content or suspend the service. That is the risk this document exists to remove: not that a customer does something bad, but that a notice arrives and nobody answers it in time.

The rule stays the same as everywhere else in this app: **nothing is suspended automatically**. You read the report, you decide, and the decision is recorded with a timestamp. The record is what makes the answer to Cloudflare credible.

## 1. Before you reply (about five minutes)

1. **Find the link.** Open `/admin/reports`. Reports filed through the public `/abuse` page are already there. If Cloudflare names a link that is not in the queue, file it yourself from `/abuse` so it gets a reference number and an audit trail.
2. **Judge it.** Open the destination. Read the reporter's description. Look at the owner's other reports in the same row (`N بلاغات على الحساب`).
3. **Decide, one of three:**
   - `إيقاف الرمز` disables that code. Its short link and hosted page return 410 immediately.
   - `إيقاف الحساب` suspends the owner. Every code on that account returns 410.
   - `رفض` dismisses it. A written reason is required and is kept.
4. **Export the evidence.** `/admin/reports/export.csv` and `/admin/audit/export.csv`. Both carry timestamps, the report, the decision, and who made it.
5. **Note two references:** the report's `ref` (`RMZ-XXXXXX`) and the audit row for `abuse_code_disabled`, `abuse_account_suspended` or `abuse_report_dismissed`.

## 2. Reply template: violation found and action taken

Replace everything in `[square brackets]`. Send from the account's abuse contact address, keep the Cloudflare ticket number in the subject, and attach both CSV exports.

```
Subject: Re: [Cloudflare ticket number] - abuse report for ramz-qr.hashedhassanzaeed222.workers.dev

Hello Cloudflare Trust & Safety,

Thank you for the notice of [date]. We have reviewed the reported URL and taken
action.

Reported URL: [the URL from the notice]
Our reference: [RMZ-XXXXXX]
Hosting account: <YOUR_CLOUDFLARE_ACCOUNT_ID> (Worker: ramz-qr)

Finding: the URL is a short link created through our QR service by a user of the
service, and it redirected to [destination host]. We confirm the destination
[match the description in the report / is a credential-harvesting page
impersonating [brand]].

Action taken: [the code has been disabled and now returns HTTP 410 / the account
has been suspended and all of its links return HTTP 410]. This was applied at
[time, UTC] on [date].

Account: [email of the account, or "the account has been suspended; details
available to law enforcement on valid legal process"]

Prevention: our service shows a destination warning page before redirecting
scanners of recently created codes, blocks destination hosts we have judged
abusive, rate-limits code creation per account, and publishes an acceptable use
policy and a public abuse form (/abuse). We review every report filed through it.

Attached: our abuse report log and our administrative audit log, both with
timestamps, covering this report and the decision.

We will keep this link disabled. If you need anything further, reply to this
message and we will answer within 24 hours.

Regards,
[Name]
[Role], Ramz
[abuse contact email]
```

## 3. Reply template: no violation found

```
Subject: Re: [Cloudflare ticket number] - abuse report for ramz-qr.hashedhassanzaeed222.workers.dev

Hello Cloudflare Trust & Safety,

Thank you for the notice of [date]. We reviewed the reported URL.

Reported URL: [URL]
Our reference: [RMZ-XXXXXX]

The link belongs to a customer of our QR service and redirects to
[destination host]. We opened the destination and reviewed the page: [it is the
customer's own restaurant menu / it is a legitimate business page / it does not
request credentials, payment details or downloads]. The complaint appears to
concern [the printed material carrying the code / a different site].

We have not disabled the link, because it is not being used for the conduct
described. The report is recorded in our abuse log with this decision and the
reason. We will act immediately if further evidence shows the link is being used
for abuse, and we are happy to reconsider if you can share additional detail.

Attached: our abuse report log and administrative audit log with timestamps.

Regards,
[Name]
[Role], Ramz
[abuse contact email]
```

## 4. What not to do

- Do not reply that the content is "user generated" and leave it there. That is the answer that gets an account suspended. Say what you did about it.
- Do not promise a timeframe you will not keep. "Within 24 hours" is the commitment; if you need longer, say when you will answer next.
- Do not disable a code you have not opened. The queue shows the destination host and the scan count so the decision is informed; use it.
- Do not delete the report row after acting. The audit trail is the defence.
