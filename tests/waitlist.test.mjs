import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claimWaitlistNotice,
  waitlistClaim,
  warningDueAt,
} from "../lib/booking/waitlist.ts";

const due = warningDueAt("2027-03-27", 600);
const entry = {
  id: "example",
  requestedDate: new Date("2027-03-27"),
  earliestMin: 600,
  latestEndMin: 900,
  durationMin: 120,
  consentAt: new Date("2027-03-01"),
  updatedAt: new Date("2027-03-01"),
  warningDueAt: due,
  revokedAt: null,
  notifiedAt: null,
  warningClaimedAt: null,
  warnedAt: null,
  slotClaimedAt: null,
};
const slot = { date: "2027-03-27", startMin: 660, capacityMin: 120 };

test("warning is due exactly 48 elapsed hours before local time across Israeli DST", () => {
  assert.equal(due.toISOString(), "2027-03-25T07:00:00.000Z");
  assert.equal(waitlistClaim(entry, new Date(+due - 1), null), null);
  const claim = waitlistClaim(entry, due, null);
  assert.deepEqual(claim.data, { warningClaimedAt: due });
  assert.equal(claim.where.warningClaimedAt, null);
  assert.equal(claim.where.updatedAt, entry.updatedAt);
  assert.equal(
    claim.where.user.appointments.none.createdAt.gte,
    entry.consentAt,
  );
  assert.equal(waitlistClaim(entry, new Date(+due + 48 * 3600000), null), null);
});

test("revocation, pending delivery or a previous opening alert suppress both notices", () => {
  for (const key of [
    "revokedAt",
    "slotClaimedAt",
    "notifiedAt",
    "warningClaimedAt",
  ]) {
    for (const opening of [null, slot])
      assert.equal(waitlistClaim({ ...entry, [key]: due }, due, opening), null);
  }
});

test("a delivered warning can be followed by a compatible opening, never a second warning", () => {
  const warned = { ...entry, warningClaimedAt: due, warnedAt: due };
  assert.equal(waitlistClaim(warned, due, null), null);
  assert.deepEqual(waitlistClaim(warned, due, slot).data, {
    slotClaimedAt: due,
  });
  for (const changes of [
    { date: "2027-03-28" },
    { startMin: 590 },
    { startMin: 790 },
    { capacityMin: 60 },
  ]) {
    assert.equal(waitlistClaim(warned, due, { ...slot, ...changes }), null);
  }
});

test("a competing claim that updates zero rows never authorizes a message", async () => {
  let available = true;
  const store = {
    async updateMany() {
      const count = Number(available);
      available = false;
      return { count };
    },
  };
  assert.deepEqual(
    await Promise.all([
      claimWaitlistNotice(store, entry, due, null),
      claimWaitlistNotice(store, entry, due, null),
    ]),
    [true, false],
  );
});

import { requestState, clockLabel } from "../lib/booking/waitlist-display.ts";
import { logMessageStatuses } from "../lib/whatsapp/webhook-payload.ts";

test("display uncertain sends without allowing another offer", () => {
  assert.equal(requestState(entry, due), "waiting");
  assert.equal(requestState({ ...entry, slotFailedAt: due }, due), "failed");
  assert.equal(
    requestState({ ...entry, warningClaimedAt: due }, due),
    "uncertain",
  );
  assert.equal(
    requestState({ ...entry, slotClaimedAt: due, notifiedAt: due }, due),
    "offered",
  );
  assert.equal(
    requestState({ ...entry, booked: true, notifiedAt: due }, due),
    "booked",
  );
  assert.equal(
    requestState({ ...entry, warnedAt: due, warningClaimedAt: due }, due),
    "warned",
  );
  assert.equal(clockLabel(545), "09:05");
});
test("only failed messages from the configured number can release a waitlist claim", (t) => {
  t.mock.method(console, "error", () => {});
  const old = process.env.WHATSAPP_PHONE_NUMBER_ID;
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  try {
    const event = (phone) => ({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: phone },
                statuses: [{ id: "wamid.TEST123=", status: "failed" }],
              },
            },
          ],
        },
      ],
    });
    assert.deepEqual(logMessageStatuses(event("123")), ["wamid.TEST123="]);
    assert.deepEqual(logMessageStatuses(event("456")), []);
  } finally {
    if (old === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = old;
  }
});

import { whileWaitlistOpen } from "../lib/booking/waitlist-switch.ts";
test("paused and missing settings block new signups and claims without running writes", async () => {
  for (const enabled of [true, false, undefined]) {
    let calls = 0;
    const tx = {
      $queryRaw: async (sql) => {
        assert.match(sql[0], /FOR SHARE/);
        return enabled === undefined ? [] : [{ enabled, pausedDates: [] }];
      },
    };
    const result = await whileWaitlistOpen(
      tx,
      "2027-01-15",
      async () => ++calls,
    );
    assert.equal(calls, enabled ? 1 : 0);
    assert.equal(result, enabled ? 1 : null);
  }
});

import { normalizeWaitlistPhone } from "../lib/phone.ts";
test("a day pause only blocks the selected local date", async () => {
  const tx = {
    $queryRaw: async () => [{ enabled: true, pausedDates: ["2027-01-15"] }],
  };
  assert.equal(
    await whileWaitlistOpen(tx, "2027-01-15", async () => assert.fail()),
    null,
  );
  assert.equal(
    await whileWaitlistOpen(tx, "2027-01-16", async () => true),
    true,
  );
});
test("waitlist numbers use one key for equivalent local and international formats", () => {
  for (const phone of [
    "050-123-4567",
    "+972 50 1234567",
    "00972501234567",
    "972501234567",
  ])
    assert.equal(normalizeWaitlistPhone(phone), "972501234567");
  assert.equal(normalizeWaitlistPhone("+33 6 12 34 56 78"), "33612345678");
  for (const phone of ["", "123", "abc", "0501234", "+9720501234567", "+336"])
    assert.throws(() => normalizeWaitlistPhone(phone));
});

import { dayHours, requestWindow } from "../lib/booking/waitlist-hours.ts";
const mixedDay = {
  rules: [
    { startMin: 600, endMin: 960 },
    { startMin: 600, endMin: 720 },
  ],
  slots: [
    { time: "10:00", capacity: 1 },
    { time: "14:00", capacity: 1 },
  ],
};
test("partially booked days allow one occupied start and reject free, off-grid and stale choices", () => {
  assert.deepEqual(dayHours(mixedDay, 1), {
    availableHours: ["10:00", "14:00"],
    waitingHours: [720],
  });
  for (const minute of [600, 660, 840, 960, null, undefined, "720"])
    assert.equal(requestWindow(mixedDay, 1, minute), null);
  assert.deepEqual(requestWindow(mixedDay, 1, 720), {
    earliestMin: 720,
    latestEndMin: 840,
  });
  assert.equal(
    requestWindow(
      { ...mixedDay, slots: [{ time: "12:00", capacity: 1 }] },
      1,
      720,
    ),
    null,
  );
});
test("a flexible request requires a full day and a service must fit in one opening", () => {
  assert.deepEqual(requestWindow({ ...mixedDay, slots: [] }, 1, null), {
    earliestMin: 600,
    latestEndMin: 960,
  });
  assert.deepEqual(dayHours(mixedDay, 2), {
    availableHours: [],
    waitingHours: [600, 720],
  });
  assert.equal(requestWindow(mixedDay, 2, 840), null);
  assert.equal(
    requestWindow(
      {
        rules: [
          { startMin: 600, endMin: 720 },
          { startMin: 720, endMin: 840 },
        ],
        slots: [],
      },
      2,
      null,
    ),
    null,
  );
});
test("exact waitlist alerts only match the chosen time and warning threshold", () => {
  const exact = {
    ...entry,
    ...requestWindow(mixedDay, 1, 720),
    warningDueAt: warningDueAt(slot.date, 720),
  };
  assert.equal(waitlistClaim(exact, due, null), null);
  assert.ok(waitlistClaim(exact, exact.warningDueAt, null));
  for (const startMin of [600, 719, 721, 840])
    assert.equal(waitlistClaim(exact, due, { ...slot, startMin }), null);
  assert.ok(waitlistClaim(exact, due, { ...slot, startMin: 720 }));
});
