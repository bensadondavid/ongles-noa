# Ongles Noa

Ongles Noa is a Next.js appointment booking app with an admin dashboard for
scheduling, client records, accounting and WhatsApp conversations.

## Client records and attendance

Open **Fiche complète** in `/dashboard/users` to load one registered client's
history, next confirmed visit, average interval between completed visits,
cancellations, absences and recorded payments. Guest bookings are not linked
by name or phone. The WhatsApp shortcut uses the same unique phone match as
the inbox, where admins can see the next confirmed visit and open the booking
form with that client selected.

After a confirmed booking ends, the planning screen lets an admin mark it
as a no-show or undo that decision. The server checks the previous status
and end time in the same update. No-shows are excluded from estimated revenue
and visit frequency. Recorded payments remain independent of attendance.
Neither action sends messages or schedules jobs.

## Moving bookings

From an appointment in the admin planning screen, **Déplacer** changes a
future confirmed booking in a serializable transaction. The original ID,
duration and payments are preserved. The server checks the original start
time, opening hours and overlapping bookings again before committing.
Reminders use the booking ID and start time. A late move can trigger the
existing late reminder path independently of the rescheduling notice.

Admin moves default to notifying the appointment phone on WhatsApp. Uncheck
the box to skip that notice for a single move. The utility template
`appointment_rescheduled` uses the booking locale (fr, en, he) and two
positional parameters, the previous and new Jerusalem times in
`dd/MM/yyyy · HH:mm` format. All three translations were submitted for Meta
review. The sender uses the existing Cloud API credentials. A rejected or
uncertain send is reported without retrying or rolling back the booking.
An accepted message is recorded in the inbox. Acceptance does not prove delivery.

Clients can reschedule their own confirmed appointments from My appointments
more than 48 hours before the original start. The new date must be a future
day through the end of next month, excluding Saturdays. The authenticated
availability endpoint returns only compatible dates and times. The server
rechecks ownership, notice period, duration, original start and availability
in the move transaction. Client moves notify subscribed admins by Web Push.
They do not send the admin rescheduling template.

The self-service booking limit counts five pending or confirmed appointments
whose end time has not passed, across all months. Cancelled visits do not
count. A move keeps the same record and does not use an additional place.

## WhatsApp waitlist

Migration `20261231180000_whatsapp_waitlist` adds the request table.
Signed-in clients can select a booked start on a partially or fully booked day.
Only starts that fit the selected services within a single opening rule are
eligible. A full day with multiple options also offers any start. Switching
days discards the previous choice and consent. Clients can
review their account name, email and prefilled phone, then consent to alerts.
The admin list reads name and email from the linked account. The WhatsApp
number is stored with the request and can be completed directly in the form.
Changing the number clears consent and leaves the profile unchanged.
The waitlist page after My appointments lists requests and supports withdrawal.
The duration follows the selected services. Each account and normalized
phone can have one request per local date.

Use **Dashboard → Liste d’attente** or the daily planning count. Requests are grouped by day and ordered by time. Opening
the list does not poll the database. Check availability, review the preview
and confirm manually. This release schedules no automatic waitlist sends.
The 48-hour warning uses the requested start in Jerusalem or the earliest
eligible start for flexible requests. The exact window spans one service
duration, so other times cannot trigger an opening alert. A compatible opening takes priority. An ambiguous send blocks
retries. A confirmed failure allows manual retry. An accepted request
means Meta accepted the message, without proof of delivery.

Within the 24-hour reply window the dashboard can send a text. Outside it,
configure approved localized Meta templates before sending. Set
`WHATSAPP_WAITLIST_SLOT_TEMPLATE` for the opening (body parameters date and
time) and `WHATSAPP_WAITLIST_WARNING_TEMPLATE` for the warning (date only).
The preview displays the template name, locale and parameters.
After Meta approval, set `WHATSAPP_WAITLIST_SLOT_TEMPLATE=waitlist_slot_available_v2`
and `WHATSAPP_WAITLIST_WARNING_TEMPLATE=waitlist_48h_notice_v2`.

## WhatsApp inbox

Open [Messages](app/dashboard/messages/page.tsx) at `/dashboard/messages` with
an admin account. The inbox uses the dashboard's beige, cream and taupe palette.
On mobile, selecting a contact opens a full-width conversation.

- **Find a conversation.** Search by name or phone number and switch between
  all conversations and unread ones. The dashboard badge counts unread
  messages. The filter counts conversations with unread messages. Read state
  is shared by admins and does not send a WhatsApp read receipt.
- **Navigate the thread.** Browse older messages in batches of 50, use the
  date separators or jump to the latest message. The header shows the phone
  number, remaining reply time and a client link when exactly one registered
  client matches the normalized phone number.
- **Reply.** Swipe right or select the reply arrow to quote a specific
  message. Clear the quote for a standalone reply. Text and voice replies
  require an incoming customer message within the last 24 hours.
- **Record a voice note.** With the text field empty, tap the microphone.
  Stop to preview, discard or explicitly send. Recording stops after three
  minutes or when the page is hidden. The server accepts mono Ogg Opus files
  up to 900 KiB. Playback supports seeking and 1×, 1.5× and 2× speeds.
- **View attachments.** Open or download photos, audio, videos and PDFs.
  Photos show their estimated expiry. Save a local copy before expiry.
  Deleting a conversation from the options menu also deletes its private files.

## Private media and retention

The signed Meta webhook stores message metadata in Neon and queues incoming
media for immediate download. The admin-only media route serves files from
the private Vercel Blob store. Incoming images are limited to 5 MiB and
audio, video and PDF files to 16 MiB each.

| Trigger | Behavior |
| --- | --- |
| JPEG or PNG above 500,000 bytes | Sharp tries to compress the photo before upload, with a maximum optimized long edge of 1,920 pixels. The original is kept if optimization fails or does not reduce its size. |
| Start of each hour | Inngest requeues pending imports older than five minutes. Failed imports can be retried from the conversation while Meta still has the file. |
| Daily at 04:00 in Israel | Delete every photo stored for at least seven full days, even if downloaded. Message text, captions and timestamps remain. |
| 600 MB of tracked WhatsApp files | Show a storage warning in the inbox. |
| 750 MB or more at the start of cleanup | After expired photos, remove the oldest remaining files over 90 days old, including sent voice notes, until usage falls to 600 MB or less or no eligible files remain. |

These thresholds use current file sizes recorded in Neon, with 1 MB equal
to 1,000,000 bytes. They exclude the public gallery and do not measure
Vercel's monthly usage. Recent files can still exceed the thresholds.

## Deployment and checks

1. Review pending migrations with `pnpm exec prisma migrate status` against
   the intended database. `pnpm exec prisma migrate deploy` applies **all**
   pending migrations.
   The inbox uses `20261230140000_whatsapp_media`,
   `20261230220000_whatsapp_voice_replies` and
   `20261231001000_whatsapp_media_retention`. Existing incoming files start
   their retention period when the retention migration runs.
2. Keep `WHATSAPPBLOB_STORE_ID` for private messages and `BLOB_STORE_ID`
   for the public gallery. The private store uses Vercel OIDC.
3. After deployment, verify the Inngest sync at `/api/inngest`. Confirm
   `download-whatsapp-media`, `recover-whatsapp-media` and
   `clean-whatsapp-media` alongside the three appointment reminder functions.
4. Run the local checks below. Then use an authorized test contact over
   HTTPS to verify microphone access, quoted replies, photo previews and
   voice playback after refresh. Confirm that signed-out visitors cannot
   retrieve private files.

```sh
node --experimental-strip-types --test tests/whatsapp-*.test.mjs
pnpm exec tsc --noEmit
```

See the [WhatsApp setup and testing guide](docs/whatsapp.md) and
[push notification guide](docs/push-notifications.md).

## Waitlist administration and performance

Migration `20261231200000_waitlist_switch` initializes the global waitlist
switch to enabled. Use **Dashboard → Liste d’attente** to pause new requests
and notice claims. Previously claimed sends can finish. Existing records and
withdrawals remain available. New signups trigger an admin Web Push after
commit. Tapping it opens requests for that date in the installed dashboard.

Migration `20261231210000_waitlist_days` adds an empty array of paused
Jerusalem dates. Select a day in the dashboard calendar or filter
`/dashboard/waitlist` by date to pause signups and sends for that day.
The global pause overrides daily settings. Writes lock the settings row
and discard past exceptions. No new scheduled jobs or Blob storage are needed.

See the [performance audit](docs/performance-audit-2026-12-31.md) and
[waitlist template copy](docs/waitlist-templates.md).

See the [site review](docs/site-review-2026-12-31.md) for security, route
recovery, performance and resource usage findings.

## Booking progress and activity

The site layout keeps BookingProgress mounted across the four booking pages.
It uses the localized path to highlight the current label and animates a thin
line in the reading direction unless reduced motion is requested. Progress
labels cannot bypass step validation.

Apply migration `20261231220000_reminder_tracking` before deploying the
regenerated Prisma client. It adds one nullable JSONB column without backfill.
The reminder sender stores only the latest provider ID, rejection time or
uncertain attempt time for the current slot. A successful retry replaces the
previous error. Moving an appointment clears both tracking and sent time.
A signed failure callback updates only a matching current message ID. A
callback arriving before ID persistence cannot be correlated. No historical
failures are inferred. The existing sender retry policy is unchanged.

Open **Suivi & statistiques** at `/dashboard/activity` as an admin.
Reminder weeks start on the selected Jerusalem date. Sent means accepted by
Meta. The screen reads on navigation and does not poll. Attendance uses the
last 30, 90 (default) or 365 calendar days including today. Repeat rate divides
registered clients with at least two completed visits by registered clients
with any completed visit in that window. Absence rate includes guests and
uses no-shows plus completed visits as its denominator. Pending, cancelled
and unfinished appointments are excluded.

PostgreSQL size is the current database size, not plan usage. WhatsApp bytes
sum recorded sizes for retained incoming files and outgoing voice notes.
The progress bar uses internal retention thresholds, not provider quotas.
Gallery photos and pending downloads are counts. No billing API is called.

## Gallery and planning data

The public gallery fetches six images per explicit request. The first page
and API share a stable ordering. Next.js generates responsive versions for
the public gallery host configured in lib/gallery.ts. Update that host when
moving stores. Other hosts use their original URLs. No image is rewritten
in Blob. The retry button reuses the current offset.

Planning loads no client directory. An explicit WhatsApp clientId selects
one CLIENT account. The registered-client picker waits 300 ms after typing,
then requests up to six names, email addresses and phones through the
admin-only POST /api/dashboard/client-search. Clearing the field, changing
the query or switching to a guest cancels outstanding work. Booking creation
still validates the selected account on the server.

The dashboard menu counts distinct WhatsApp senders with unread messages,
matching the inbox conversation list. The collapsed menu shows the same
count. On devices receiving WhatsApp Web Push, the worker signals open
dashboard windows to refresh, coalescing bursts and waiting for visibility.
No additional polling is used. Without push the badge updates on subsequent
dashboard refreshes.
