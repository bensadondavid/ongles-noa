import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeVisits } from "../lib/booking/client-history.ts";

const now = new Date("2026-12-31T12:00:00Z");
function visit(days, status = "CONFIRMED", accounting = null) {
  const startsAt = new Date(+now + days * 86400000);
  return {
    startsAt,
    endsAt: new Date(+startsAt + 3600000),
    status,
    accounting,
  };
}

test("only ended confirmed visits count toward inferred frequency", () => {
  const result = summarizeVisits(
    [
      visit(7),
      visit(-28),
      visit(-14, "NO_SHOW"),
      visit(-7),
      visit(1, "CANCELLED"),
      visit(2),
      visit(-3, "PENDING"),
      visit(-0.01),
    ],
    now,
  );
  assert.deepEqual(result, {
    next: visit(2).startsAt,
    completed: 2,
    cancelled: 1,
    missed: 1,
    averageDays: 21,
    paidMinor: 0,
  });
});

test("only recorded payments count, independently of visit status", () => {
  const result = summarizeVisits(
    [
      visit(-7, "CONFIRMED", { paidOn: null, amountMinor: 5000 }),
      visit(-3, "CANCELLED", { paidOn: now, amountMinor: 1250 }),
    ],
    now,
  );
  assert.equal(result.paidMinor, 1250);
  assert.equal(result.averageDays, null);
  assert.equal(result.next, null);
});

import { attendanceUpdate } from "../lib/booking/appointment-display-status.ts";
import { dailyRevenue } from "../lib/booking/revenue.ts";

test("attendance changes are reversible, restricted to ended visits and preserve payments", () => {
  for (const absent of [true, false]) {
    assert.deepEqual(attendanceUpdate("visit", absent, now), {
      where: {
        id: "visit",
        status: absent ? "CONFIRMED" : "NO_SHOW",
        endsAt: { lte: now },
      },
      data: { status: absent ? "NO_SHOW" : "CONFIRMED" },
    });
  }
  assert.equal(
    dailyRevenue(
      [
        {
          date: "2026-12-30",
          status: "NO_SHOW",
          amount: 120,
          missingPrices: 0,
        },
      ],
      "2026-12-30",
    ).total,
    0,
  );
});
