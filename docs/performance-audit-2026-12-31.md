# noa-bensadon.art performance audit · 31 December 2026

## Decision

Fix the gallery first. The mobile gallery transferred 17.9 times the bytes of
the French home page. The six images in the first batch accounted for about
1.15 MB, yet 37 images totaling 7.20 MB were fetched before any user scroll.
The next priorities are to reduce repeated dashboard reads and improve home
page text rendering. No gallery or polling changes are included in this audit.

## Evidence and scope

14 sequential Lighthouse 12.8.2 runs against the public production URL in a
separate headless Chrome profile. Mobile defaults unless marked desktop.
The French home page uses medians of three runs. Other results are single
cold lab runs. The live build may differ from the local branch. No forms
were submitted. The automated accessibility score is a partial check.

| Route | Perf | A11y | FCP s | LCP s | CLS | TBT ms | KiB | Requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| /fr | 96 | 96 | 1.0 | 2.8 | 0 | 52 | 415 | 40 |
| /he | 96 | 96 | 1.0 | 2.8 | 0 | 48 | 416 | 40 |
| /en | 96 | 96 | 1.0 | 2.8 | 0 | 34 | 415 | 40 |
| /fr/galerie | 83 | 94 | 1.0 | 4.3 | 0.066 | 45 | 7423 | 76 |
| /fr/contact | 94 | 95 | 1.0 | 3.0 | 0 | 19 | 389 | 33 |
| /fr/sign-in | 95 | 96 | 1.0 | 3.0 | 0 | 62 | 394 | 37 |
| /fr/sign-up | 95 | 85 | 1.0 | 3.0 | 0 | 20 | 394 | 35 |
| /fr/forgot-password | 95 | 96 | 1.1 | 2.9 | 0 | 44 | 391 | 35 |
| /fr/cgv | 97 | 100 | 1.0 | 2.7 | 0 | 33 | 386 | 30 |
| /fr/mentions-legales | 99 | 100 | 1.0 | 2.2 | 0 | 30 | 386 | 30 |
| /fr desktop | 100 | 96 | 0.4 | 0.7 | 0 | 0 | 401 | 47 |
| /fr/galerie desktop | 78 | 94 | 0.4 | 3.6 | 0.009 | 0 | 7426 | 83 |

[Web Vitals reference](https://web.dev/articles/vitals) targets LCP within
2.5 seconds, CLS at most 0.1 and INP within 200 ms at the 75th percentile.
Home mobile LCP needs improvement and gallery mobile LCP is poor. Layout
stability was good on all measured pages. TBT measures main thread blocking.
INP and real visitor percentiles require field data. Production analytics,
active CPU, Blob invoices and Inngest execution totals were unavailable.
No live authenticated navigation or load test was performed.

## Findings in priority order

1. **Gallery · high transfer and loading cost.** Both mobile and desktop
   requested six extra batches from /api/gallery with offsets 6 through 36.
   [GalleryPage](../components/pages/GalleryPage.tsx) observes a sentinel
   200 px ahead of the viewport and reattaches it as the list grows. Its
   images have no reserved dimensions or native lazy loading. Before decoding,
   the sentinel can stay in view. An original JPG was the mobile LCP element.
   Store width and height at upload, reserve aspect ratios, lazy-load below the
   fold and gate pagination on deliberate scrolling or a Load more button.
   Keep the first visible image eager. Generate a thumbnail once at upload and
   use it in both public and admin grids. Check available Blob storage before
   keeping extra variants. The admin endpoint currently returns all images.
   At the measured sizes, limiting a mobile view to batch one would avoid
   roughly 6.05 MB and 31 image requests per cold view. For 100 comparable
   visits that is about 605 MB of browser transfer, before cache effects.
   Browser transfer is not an invoice or storage measurement. Lighthouse's
   responsive-image and modern-format estimates overlap. Do not add them.
   Retest both viewports and verify that all images remain reachable.
2. **Inbox · recurring server work.** [Inbox](../app/dashboard/messages/inbox.tsx)
   refreshes every 30 seconds while visible, up to 120 timer refreshes per hour
   per open tab plus visibility changes. Pending files add a batch check every
   eight seconds while unresolved. A visible tab for eight hours per day over
   30 days can produce 28,800 refreshes alone. At a hypothetical 100 ms active
   CPU per refresh that would use 0.8 CPU-hours. Measure actual CPU per route
   before forecasting against a four-hour allowance. The inbox query scans
   history for totals and latest messages, then resolves replies and upcoming
   appointments. Prefer an idle backoff and a compact change check before
   refreshing the full route. Preserve visibility handling, unread accuracy,
   pending attachments and immediate refresh after mutations. Keep private
   media authenticated with range support and private no-store responses.
3. **Home and authentication · medium.** The French home LCP was the large
   font-fourth text. Four fonts transferred about 106 KiB including a 60 KiB
   resource. Scripts transferred 244 KiB and styles 21 KiB. Lighthouse estimated
   27 KiB unused JS on that navigation. Inspect the font used by the title,
   compare a subset preserving Hebrew and accented glyphs, and measure before
   deferring other fonts. Keep session checks correct. No meaningful blocking
   CSS savings were reported. Improve contrast, signup button naming and
   target sizes, and gallery heading order.
4. **Planning and booking · medium as data grows.** Each admin month change
   fetches monthly availability, monthly appointments and the full future
   manual schedule. Reuse the latter between month changes with invalidation
   on mutations, or limit its horizon. Server conflict checks must remain.
   The public calendar already batches a month. The two independent reads
   in [search-time](../app/api/search-time/route.tsx) are sequential. Test
   parallel reads. Keep final booking validation transactional. The waitlist
   switch adds a single-key read to reservation and a shared row lock at write
   time. Withdrawal stays available. Day counts use one grouped monthly query.
   Signup push runs after commit without another recurring job.
5. **Clients, accounting and revenue · monitor.** The client list is unbounded
   even though it limits the appointment preview to two. The planning picker
   loads all registered clients. Paginate results and search server-side when
   payload or latency grows. Full history is already on demand. Revenue loads
   appointment detail, payments, costs and catalogs for the selected period.
   Consider grouped period totals with detail on demand as annual volume grows.
   Preserve recorded payments, separate estimates, and keep CSV exports complete.
   Review the hourly media recovery job and daily cleanup against actual events
   before increasing their cadence. No additional waitlist cron is necessary
   for the current manual flow.

## Private routes and database measurements

Single read-only EXPLAIN ANALYZE samples against the configured database.
Times are PostgreSQL execution only. Network, connection startup, rendering,
Vercel CPU and device time are excluded. The inbox used the actual page SQL.
Other rows are simplified projections for the indicated filters. No personal
rows are included here.

| Query | ms | Output rows |
| --- | ---: | ---: |
| Inbox with storage, latest replies and next visit | 14.438 | 21 |
| Unread count | 0.073 | 1 |
| Clients ordered by registration | 0.101 | 124 |
| Current and future non-cancelled bookings | 5.770 | 10 |
| Seven latest gallery records | 0.061 | 7 |
| Current year confirmed appointments | 0.137 | 128 |

A sequential scan on a small table is not sufficient reason to add an index.
Repeat under representative growth and inspect buffers before schema changes.
The local production Webpack client-reference manifests point to about 156
KiB of gzip-compressed JS for messages, 134 for planning and clients, 137 for
revenue, 138 for images, 139 for calculator, 140 for services and 133 for
reservation. Other protected customer pages reference 100–110 KiB.
These are deduplicated referenced chunks per route, not measured downloads.
They exclude the shared runtime outside those references and may include
deferred code. Recheck browser waterfalls after deployment with authorized
test accounts. Record p75 interaction latency for day selection, client
search and opening a thread, and compare warm and cold sessions separately.

## Reproduction

Run from an isolated tools directory. Keep raw reports outside the repository.

```sh
npx lighthouse@12.8.2 https://noa-bensadon.art/fr/galerie --only-categories=performance,accessibility --chrome-flags="--headless --disable-extensions" --output=json --output-path=gallery.json
```

Add `--preset=desktop` to repeat on desktop. Repeat each target three times
before and after a change. Compare median LCP, bytes and image count at rest.
