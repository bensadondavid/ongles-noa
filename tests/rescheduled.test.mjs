import assert from "node:assert/strict";
import { test } from "node:test";
import { notifyMove } from "../lib/whatsapp/rescheduled.ts";
import { WhatsAppRejected } from "../lib/whatsapp/cloud-api.ts";

const previous = new Date("2027-01-15T12:00:00Z");
const moved = {
  customerPhone: "+972501234567",
  locale: "fr",
  startsAt: new Date("2027-06-17T13:00:00Z"),
};
for (const [locale, label] of [
  ["fr", "Ancien créneau"],
  ["en", "Previous appointment"],
  ["he", "המועד הקודם"],
]) {
  test(
    "rescheduling in " +
      locale +
      " preserves old/new order across daylight saving",
    async () => {
      let saved, call;
      const result = await notifyMove(
        { ...moved, locale },
        previous,
        async (data) => (saved = data),
        async (...args) => {
          call = args;
          return { id: "test" };
        },
      );
      assert.equal(result, "accepted");
      assert.deepEqual(call, [
        "972501234567",
        locale,
        "appointment_rescheduled",
        ["15/01/2027 · 14:00", "17/06/2027 · 16:00"],
      ]);
      assert.ok(saved.text.includes(label));
      assert.ok(saved.text.includes("noa-bensadon.art"));
      assert.equal(saved.text.includes("{{"), false);
      assert.equal(saved.messageId, "test");
    },
  );
}
test("provider rejection, timeout and transcript failure never replay a notification", async () => {
  for (const mode of ["rejected", "uncertain", "unlogged"]) {
    let calls = 0;
    const result = await notifyMove(
      moved,
      previous,
      async () => {
        throw Error();
      },
      async () => {
        calls++;
        if (mode === "rejected") throw new WhatsAppRejected();
        if (mode === "uncertain") throw Error();
        return { id: "test" };
      },
    );
    assert.equal(calls, 1);
    assert.equal(result, mode);
  }
});

import { DateTime } from "luxon";
import {
  canMoveOwnAppointment,
  clientMoveDay,
} from "../lib/booking/client-move.ts";
import { TIME_ZONE } from "../lib/booking/admin-schedule.ts";
const now = DateTime.fromISO("2027-01-12T12:00", { zone: TIME_ZONE });
test("only the owner of a confirmed visit outside the notice period can move it", () => {
  const source = {
    status: "CONFIRMED",
    startsAt: now.plus({ hours: 49 }).toJSDate(),
    userId: "a",
  };
  assert.equal(canMoveOwnAppointment(source, "a", +now), true);
  assert.equal(canMoveOwnAppointment(source, "b", +now), false);
  for (const status of ["PENDING", "CANCELLED", "NO_SHOW"])
    assert.equal(
      canMoveOwnAppointment({ ...source, status }, "a", +now),
      false,
    );
  for (const hours of [-1, 0, 47, 48])
    assert.equal(
      canMoveOwnAppointment(
        { ...source, startsAt: now.plus({ hours }).toJSDate() },
        "a",
        +now,
      ),
      false,
    );
});
test("client move dates follow the Jerusalem calendar and booking horizon", () => {
  for (const [date, allowed] of [
    ["2027-01-12", false],
    ["2027-01-13", true],
    ["2027-01-16", false],
    ["2027-02-28", true],
    ["2027-03-01", false],
  ]) {
    assert.equal(
      clientMoveDay(DateTime.fromISO(date, { zone: TIME_ZONE }), now),
      allowed,
    );
  }
});
