import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attendance,
  percentage,
  reminderState,
} from "../lib/booking/activity.ts";
import { getAppointmentReminderAt } from "../lib/whatsapp/reminder-schedule.ts";

const now = new Date("2027-01-15T11:00:00Z");
const startsAt = new Date("2027-01-16T11:00:00Z");
const due = getAppointmentReminderAt(startsAt);

test("repeat clients exclude guests and unfinished or missed visits", () => {
  const visit = (userId, status = "CONFIRMED", endsAt = now) => ({
    userId,
    status,
    endsAt,
  });
  assert.deepEqual(
    attendance(
      [
        visit("a"),
        visit("a"),
        visit("b"),
        visit("b", "CANCELLED"),
        visit("b", "NO_SHOW"),
        visit("b", "CONFIRMED", startsAt),
        visit(null),
        visit(null),
        visit(null, "NO_SHOW"),
        visit("c", "PENDING"),
      ],
      now,
    ),
    { completed: 5, absent: 2, clients: 2, repeat: 1 },
  );
  assert.equal(percentage(0, 0), "—");
  assert.match(percentage(1, 4), /^25/);
});

const row = { startsAt, reminderTracking: null, reminderSentAt: null };
test("missing history is distinct from failure and disabled reminders", () => {
  assert.equal(due.toISOString(), "2027-01-15T18:00:00.000Z");
  assert.equal(reminderState(row, due, now, true).state, "pending");
  assert.equal(reminderState(row, due, now, false).state, "disabled");
  assert.equal(
    reminderState(row, due, new Date(+due + 60000), true).state,
    "late",
  );
  assert.equal(reminderState(row, due, startsAt, true).state, "unknown");
});

test("verified failure supersedes acceptance, timeouts stay uncertain", () => {
  const accepted = { ...row, reminderSentAt: due };
  assert.equal(reminderState(accepted, due, startsAt, false).state, "sent");
  assert.equal(
    reminderState(
      { ...accepted, reminderTracking: { failedAt: due.toISOString() } },
      due,
      startsAt,
      true,
    ).state,
    "failed",
  );
  assert.equal(
    reminderState(
      { ...row, reminderTracking: { uncertainAt: due.toISOString() } },
      due,
      startsAt,
      true,
    ).state,
    "uncertain",
  );
});
