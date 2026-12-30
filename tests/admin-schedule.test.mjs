import assert from "node:assert/strict";
import { test } from "node:test";
import { getAppointmentDisplayStatus } from "../lib/booking/appointment-display-status.ts";
import { dailyRevenue } from "../lib/booking/revenue.ts";
import { DateTime } from "luxon";
import { buildSchedule, nextSlot, TIME_ZONE, duplicateIds, moveTarget } from "../lib/booking/admin-schedule.ts";

const now = DateTime.fromISO("2026-12-31T09:00", { zone: TIME_ZONE });
const rule = (day, start, end) => ({
  date: now.startOf("day").plus({ days: day }).toJSDate(),
  startMin: start * 60, endMin: end * 60,
});
const booking = (start, end, status) => ({
  startsAt: now.set({ hour: start }).toJSDate(),
  endsAt: now.set({ hour: end }).toJSDate(),
  customerName: "Test", status,
});

test("exclude elapsed slots and overlaps, allow adjacent and cancelled bookings", () => {
  const days = buildSchedule([rule(0, 9, 19)], [
    booking(13, 15, "PENDING"), booking(11, 13, "CANCELLED"), booking(16, 17, "CONFIRMED"),
  ], now);
  const day = days["2026-12-31"];
  assert.deepEqual(day.slots, [{ time: "11:00", capacity: 1 }, { time: "17:00", capacity: 1 }]);
  assert.equal(day.bookings.length, 2);
  assert.equal(nextSlot(days, "2026-12-31", 2), undefined);
});

test("distinguish full and closed days and find the next contiguous opening across months", () => {
  const days = buildSchedule([rule(3, 10, 16), rule(0, 11, 13), rule(2, 9, 11), rule(2, 11, 13)],
    [booking(11, 13, "CONFIRMED")], now);
  assert.equal(days["2026-12-31"].open, true);
  assert.deepEqual(days["2026-12-31"].slots, []);
  assert.equal(days["2027-01-01"], undefined);
  assert.deepEqual(nextSlot(days, "2026-12-31", 1), { date: "2027-01-02", time: "09:00" });
  assert.deepEqual(nextSlot(days, "2026-12-31", 2), { date: "2027-01-03", time: "10:00" });
  assert.equal(nextSlot(days, "2027-01-04", 1), undefined);
});

test("only confirmed appointments that have ended count as completed", () => {
  const end = now.toJSDate();
  assert.equal(getAppointmentDisplayStatus("CONFIRMED", end, end).key, "COMPLETED");
  assert.equal(getAppointmentDisplayStatus("CONFIRMED", end, now.minus({ minutes: 1 }).toJSDate()).key, "CONFIRMED");
  for (const status of ["CANCELLED", "NO_SHOW", "PENDING"]) {
    assert.equal(getAppointmentDisplayStatus(status, end, end).key, status);
  }
});

test("daily estimates follow the selected date and exclude cancelled or pending bookings", () => {
  const row = { date: "2026-12-31", status: "CONFIRMED", amount: 150, missingPrices: 0 };
  const rows = [
    row, { ...row, amount: 80 }, { ...row, status: "CANCELLED" },
    { ...row, status: "PENDING" }, { ...row, date: "2027-01-01", missingPrices: 1 },
  ];
  assert.deepEqual(dailyRevenue(rows, "2026-12-31"), { total: 230, missing: false });
  assert.deepEqual(dailyRevenue(rows, "2027-01-01"), { total: 150, missing: true });
  assert.deepEqual(dailyRevenue(rows, "2027-01-02"), { total: 0, missing: false });
});

test("moving keeps the original duration and uses Jerusalem time", () => {
  const visit = booking(11, 15, "CONFIRMED");
  const moved = moveTarget(visit, "2027-01-02", "10:00", now);
  assert.equal(moved.count, 2);
  assert.equal(moved.start.toUTC().toISO(), "2027-01-02T08:00:00.000Z");
  assert.equal(moved.end.toFormat("HH:mm"), "14:00");
  assert.equal(moveTarget(visit, "2026-12-31", "11:00", now), null);
  assert.equal(moveTarget(visit, "2026-12-31", "08:00", now), null);
  assert.equal(moveTarget(visit, "2027-02-30", "10:00", now), null);
  for (const status of ["PENDING", "NO_SHOW", "CANCELLED"]) {
    assert.equal(moveTarget({...visit, status}, "2027-01-02", "10:00", now), null);
  }
  assert.equal(moveTarget(booking(9,11,"CONFIRMED"), "2027-01-02", "10:00", now), null);
});

test("copies only unambiguous active catalog items", () => {
  const catalog = [
    {id:"a",name:"Gel",isActive:true},
    {id:"b",name:"Old",isActive:false},
    {id:"c",name:"Other",isActive:true},
    {id:"d",name:"Other",isActive:true},
  ];
  assert.deepEqual(duplicateIds(["Gel","Old","Other","Unknown"],catalog),["a"]);
});
