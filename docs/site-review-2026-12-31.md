# Ongles Noa site review · 31 December 2026

Baseline 4ccbe07. The initial review covered route fallbacks. The follow-up
added booking progress, reminder tracking, attendance and resource indicators
locally. See the README for scope. The reminder migration was applied to the
configured Neon database on 1 January 2027. No app deployment, live account
test, penetration test or load test was performed during this review.

## 1. Security

**Accepted product decision · email ownership.** In `lib/auth/auth.ts` the password
configuration requires verification but lines 73–91 omit the delivery
callback and force every new user's verified flag to true. The installed
Better Auth 1.7.31 sign-up handler supplies false, the create hook overrides
it before persistence, and password sign-in checks the stored flag.
A new client can therefore be recorded as verified without proving mailbox
ownership. This does not establish access to existing accounts or admin rights.

The owner confirmed automatic verification is intentional. Keep this behavior.
Do not use the flag as evidence of mailbox ownership for sensitive decisions.

**Dependency triage.** The pnpm production audit returned 135 entries
(120 distinct advisory URLs) across 848 dependencies including optional
ones. Counts by severity were 2 critical, 53 high, 67 moderate and 13 low.
These are registry matches, not 135 confirmed application defects.

- [proxy-addr 2.0.7](https://github.com/advisories/GHSA-jqcg-44mw-7w3h)
  comes through Inngest and Express. The app imports the Next adapter.
- [cross-spawn 7.0.6](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)
  comes through Vercel Blob tooling and shadcn, among others.
**1 January 2027 follow-up.** The existing ranges from Express, ESLint,
Execa, foreground-child and the MCP SDK accepted proxy-addr 2.0.8 and
cross-spawn 7.1.2. Only the lockfile changed for these updates. A frozen
install and pnpm why confirmed one version each. A fresh pnpm audit --prod
returned no alerts for either package and 0 critical, 51 high, 67 moderate
and 13 low entries overall. The remaining advisories require separate review.

pnpm-lock.yaml SHA-256 at 4ccbe07669f1d3bdf8d906b2d99395b06a88ce7f
was `44bec55c46a6b95a9bd220765ded31ec11c8805d06b8a109b8606fa4544bc3e4`.
The updated working copy is
`01fa32ebee70dcbecc9ee05d5b303e7bdd0070f9eebae0941ef254e4bb748aad`.

**Controls sampled.** The proxy checks cookie presence. Server guards in
`lib/auth/require-admin.ts` and `verif-admin.tsx` check the session and role.
The role is excluded from signup input. Cancellation scopes writes to the
session user. WhatsApp checks the signature before processing inbound data.
A limited tracked-file credential pattern check returned no matches.
This single-reviewer pass does not certify every handler or production setting.

**Rate limits.** Installed Better Auth defaults to production throttling in
memory (3 requests per 10 seconds for sign-in/sign-up and 3 per minute for
password reset). Separate server instances have separate memory. The Vercel
connector denied access to the project's custom firewall settings. Suggested
starting points for observation, before enforcing limits: 30 gallery reads
per minute per IP, 60 combined availability reads per minute per account,
and 5 attempts per minute per account for each booking mutation. Check
normal peaks, shared networks, retries and accessibility before enforcement.
Keep provider callbacks separate from public traffic rules.

**Hardening.** Restrict localhost trust to development. In
`app/api/dashboard/add-image/route.ts`, keep the admin guard and 8 MiB
per-file limit, cap the whole batch and decode/re-encode public images before
upload. Strip metadata and produce thumbnails in the same operation.
Validate gallery offsets as bounded nonnegative integers and return 400
for invalid input. Verify effective production rate limits and response
headers before adding duplicate controls.

## 2. Next.js 16.5.3

The localized site and dashboard have separate root layouts. Keep global
error and global 404 documents, the localized loading, error and 404 UI,
manifest, sitemap, robots and proxy. The experimental global 404 handles
unmatched paths. No dashboard page currently calls notFound(), so an extra
segment 404 would not handle mistyped URLs. The global screens remain French.

Added dashboard loading and error boundaries inside SidebarInset, which
already renders main. The sidebar remains available on child failures.
A failed root layout still uses global-error. Loading starts after the
admin layout's authorization and unread-count work. Existing global and
localized error buttons now use the installed retry callback.
Test recovery and narrow screens in a signed-in preview before release.

## 3. Performance

**Local follow-up.** The gallery now uses explicit pagination and responsive
Next.js images. The planning form now searches on demand. The Lighthouse
numbers below predate both changes. Repeat the measurements after deployment.

The [existing Lighthouse report](performance-audit-2026-12-31.md) is the
production baseline, not a new measurement of this checkout. Mobile French
home scored 96 with 2.8 s LCP. Gallery scored 83 with 4.3 s LCP and 7,423 KiB.
The baseline gallery observed a 200 px margin with no reserved image
dimensions. The API serves six images per page but the earlier run loaded
37 images before scrolling.

1. Reserve image space, deliver thumbnails, defer offscreen images and add
   an explicit localized load-more control with retry. Acceptance target:
   six initial images, no further batch until requested, all images reachable.
   Recheck mobile median LCP over three cold runs, aiming for 2.5 s or less.
2. Replace the inbox's periodic full refresh with a lightweight change check
   covering new replies, reads, deletions and changed visits. Retain visibility
   refresh. Check that two admin tabs converge and unread counts remain correct.
3. Page the client list by creation date and ID. The current take of two
   limits appointments per client only. Replace the planning page's full
   client directory with server search and fetch the selected record by ID.
   Preserve recent-first ordering and direct links from WhatsApp.
4. Profile the home LCP element and font waterfall before adding preloads.
   Measure real visitor p75 by language and device when available.

Local Webpack build after changes, unique JS paths per client-reference
manifest, summed after individual gzip compression, rounded to KiB.

| Home | Gallery | Reservation | Planning | Clients | Revenue | Messages |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 97 | 98 | 135 | 138 | 138 | 141 | 160 |

These include potentially deferred chunks and exclude runtime outside the
manifest. Do not equate them with actual downloads or add routes together.

## 4. Consumption

| Source | Scenario over 30 days | How to verify savings |
| --- | --- | --- |
| Gallery | 1,000 cold visits like the baseline could avoid about 6.05 GB and 6,000 pagination requests if everyone stops after six images | Compare transfer and requests before any scroll, then gallery completion rate |
| Inbox | One visible tab at 8 h/day and 30 s intervals triggers up to 28,800 scheduled refreshes plus visibility events | Measure refresh count, function CPU and query time per active hour |
| Pending media | One batch every 8 s while visible and pending, up to 450 checks per hour of continuous waiting | Track pending duration and stop on terminal states |
| Inngest | Hourly media recovery plus daily retention and reminders give 780 scheduled triggers if all three schedules run | Separate schedules, skipped work, events, steps and retries |
| Neon | Full client lists grow with registrations. Inbox SQL groups messages and reads latest replies and upcoming visits | Track transferred bytes and compute time by period before adding indexes |

Neon project metadata returned active_time 182064 (about 50.6 hours
if expressed in seconds). The reporting interval was not established.
The plan denied daily consumption data. Vercel Observability returned 404.
No project-level invoice, Blob transfer totals, Inngest run history,
WhatsApp delivery totals or Resend usage were verified. Browser transfer,
refresh attempts and scheduled triggers are separate units. No monetary
estimate can be justified from these figures alone.

## 5. Product opportunities

- Clients: repeat a previous booking with current active services and fresh
  availability, then require confirmation. Preserve individual prices only.
- Clients: offer the next available day when a chosen date fills up, alongside
  the existing waitlist. Preserve selection, language and Hebrew RTL.
- Admin: show a daily exception list for completed visits without recorded
  payments, failed reminders and unresolved media. Link to the existing
  screens and preserve the distinction between estimated and collected revenue.
- Admin: show delivery status and duplicate-safe manual retry for failed
  reminders. Never resend automatically from a page refresh.

## Local verification

76 Node tests passed including fallback, booking progress and activity checks. ESLint,
TypeScript and the Webpack production build passed. The default Turbopack
build could not bind a local port even after retry. No browser-level visual
or authenticated recovery test was run.
