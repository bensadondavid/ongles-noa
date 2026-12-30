"use server";
import { whileWaitlistOpen } from "@/lib/booking/waitlist-switch";
import { after } from "next/server";
import { sendWaitlistPush } from "@/lib/push/admin-push";
import { DateTime } from "luxon";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { verifSession } from "@/lib/auth/verif-session";
import { prisma } from "@/lib/data/prisma";
import { normalizeWaitlistPhone } from "@/lib/phone";
import { TIME_ZONE, SLOT_MIN } from "@/lib/booking/admin-schedule";
import { requestWindow } from "@/lib/booking/waitlist-hours";
import { waitlistDay } from "@/lib/booking/waitlist-day";
import { warningDueAt } from "@/lib/booking/waitlist";
import { Prisma } from "@/lib/data/prisma/client";

export async function myRequests() {
  const { user } = await verifSession();
  const now = DateTime.now().setZone(TIME_ZONE);
  const records = await prisma.waitlistEntry.findMany({
    where: {
      userId: user.id,
      revokedAt: null,
      requestedDate: { gte: new Date(now.toISODate()!) },
    },
    select: {
      id: true,
      requestedDate: true,
      phone: true,
      earliestMin: true,
      latestEndMin: true,
      durationMin: true,
    },
    orderBy: { requestedDate: "asc" },
  });
  return records.map((row) => ({
    id: row.id,
    phone: row.phone,
    minute:
      row.latestEndMin - row.earliestMin === row.durationMin
        ? row.earliestMin
        : null,
    date: row.requestedDate.toISOString().slice(0, 10),
  }));
}

export async function withdrawRequest(id: string) {
  const { user } = await verifSession();
  if (typeof id !== "string" || !id) return;
  await prisma.waitlistEntry.updateMany({
    where: { id, userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function joinWaitlist(
  date: string,
  count: number,
  consent: boolean,
  displayedPhone: string,
  minute: number | null,
) {
  const { user } = await verifSession();
  if (
    consent !== true ||
    !z.iso.date().safeParse(date).success ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 6
  )
    return "invalid";
  const day = DateTime.fromISO(date, { zone: TIME_ZONE });
  const now = DateTime.now().setZone(TIME_ZONE);
  if (
    day.weekday === 6 ||
    day <= now ||
    day > now.plus({ months: 1 }).endOf("month")
  )
    return "invalid";
  const account = await prisma.user.findFirst({
    where: { id: user.id, role: "CLIENT" },
    select: { id: true },
  });
  if (!account) return "invalid";
  if (typeof displayedPhone !== "string" || displayedPhone.length > 40)
    return "phone";
  let phone: string;
  try {
    phone = normalizeWaitlistPhone(displayedPhone);
  } catch {
    return "phone";
  }
  const durationMin = count * SLOT_MIN;
  const window = requestWindow(await waitlistDay(date), count, minute);
  if (!window) return "invalid";
  const { earliestMin, latestEndMin } = window;
  const locale = z.enum(["fr", "he", "en"]).parse(await getLocale());
  const data = {
    userId: user.id,
    requestedDate: new Date(date),
    earliestMin,
    latestEndMin,
    durationMin,
    phone,
    locale,
    consentAt: new Date(),
    consentVersion: "wa-waitlist-v2",
    warningDueAt: warningDueAt(date, earliestMin),
  };
  try {
    const accepted = await prisma.$transaction((tx) =>
      whileWaitlistOpen(tx, date, async () => {
        // Withdrawal must not reset an in-flight or already sent notification.
        const restored = await tx.waitlistEntry.updateManyAndReturn({
          select: { id: true },
          where: {
            userId: user.id,
            requestedDate: data.requestedDate,
            revokedAt: { not: null },
            slotClaimedAt: null,
            warningClaimedAt: null,
          },
          data: { ...data, revokedAt: null },
        });
        return (
          restored[0] ?? tx.waitlistEntry.create({ data, select: { id: true } })
        );
      }),
    );
    if (!accepted) return "paused";
    // Only the transaction winner notifies subscribed devices, after commit.
    after(async () => {
      try {
        await sendWaitlistPush(accepted.id, date, durationMin);
      } catch {
        console.error("Waitlist push failed");
      }
    });
    return "joined";
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return "duplicate";
    throw error;
  }
}
