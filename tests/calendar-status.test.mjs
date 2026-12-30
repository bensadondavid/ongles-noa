import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarStatus } from "../lib/booking/calendar-status.ts";

const today = "2026-12-28";
const month = {
  dates: new Set(["2026-12-30"]),
  open: new Set(["2026-12-29", "2026-12-30"]),
};

test("only future days with known availability receive a status", () => {
  assert.equal(calendarStatus(null, "2026-12-30", today, false), null);
  assert.equal(calendarStatus(month, today, today, false), null);
  assert.equal(calendarStatus(month, "2026-12-27", today, false), null);
});

test("distinguishes closed days from open days without a suitable slot", () => {
  assert.equal(calendarStatus(month, "2026-12-29", today, false), "full");
  assert.equal(calendarStatus(month, "2026-12-30", today, false), "available");
  assert.equal(calendarStatus(month, "2026-12-31", today, false), "closed");
  const saturday = "2027-01-02";
  const dates = new Set([saturday]);
  assert.equal(
    calendarStatus({ dates, open: dates }, saturday, today, true),
    "closed",
  );
});

import { canSelectDay } from "../lib/booking/calendar-status.ts";
test("full dates stay selectable for waitlisting and normal dates stay selectable during a pause", () => {
  assert.equal(canSelectDay("full", true), true);
  assert.equal(canSelectDay("full", false), false);
  for (const enabled of [true, false]) {
    assert.equal(canSelectDay("available", enabled), true);
    assert.equal(canSelectDay("closed", enabled), false);
    assert.equal(canSelectDay(null, enabled), false);
  }
});
