import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dayLabel,
  replyTime,
  remainingLabel,
  shouldQuote,
} from "../lib/whatsapp/inbox-display.ts";
import { photoExpiry } from "../lib/whatsapp/photo-expiry.ts";

test("preview and separators use the Jerusalem calendar across midnight", () => {
  const now = new Date("2026-12-31T22:02:00Z");
  assert.equal(dayLabel(new Date("2026-12-31T21:59:00Z"), now, true), "Hier");
  assert.equal(dayLabel(now, now), "Aujourd’hui");
  assert.equal(dayLabel(now, now, true), "00:02");
});

test("reply window uses elapsed hours, not local calendar days", () => {
  const received = new Date("2026-12-31T23:59:00Z");
  assert.equal(remainingLabel(replyTime(received, received)), "24 h");
  assert.equal(
    remainingLabel(
      replyTime(received, new Date(+received + 23 * 3600000 + 59999)),
    ),
    "1 h",
  );
  assert.equal(replyTime(received, new Date(+received + 86400000)), 0);
  assert.equal(replyTime(received, new Date(+received - 1000)), 0);
});

test("only intentional rightward gestures quote a message", () => {
  assert(shouldQuote(65, -9));
  assert(!shouldQuote(65, 95));
  assert(!shouldQuote(15, 1));
  assert(!shouldQuote(-100, 2));
});

test("photo expiry is the first 04:00 in Jerusalem after seven full days", () => {
  assert.equal(photoExpiry(null), null);
  assert.equal(
    photoExpiry(new Date("2026-12-20T02:00:00Z")).toISOString(),
    "2026-12-27T02:00:00.000Z",
  );
  assert.equal(
    photoExpiry(new Date("2026-12-20T02:00:01Z")).toISOString(),
    "2026-12-28T02:00:00.000Z",
  );
  assert.equal(
    photoExpiry(new Date("2026-03-23T01:30:00Z")).toISOString(),
    "2026-03-31T01:00:00.000Z",
  );
});
