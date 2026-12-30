import { NextRequest, NextResponse } from "next/server";
import { DateTime } from "luxon";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { TIME_ZONE } from "@/lib/booking/admin-schedule";
import { dayHours } from "@/lib/booking/waitlist-hours";
import { waitlistDay } from "@/lib/booking/waitlist-day";

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session)
    return NextResponse.json({ error: "Invalid Session" }, { status: 401 });
  const parsed = z
    .object({
      dateStore: z.iso.date(),
      prestaLength: z.number().int().positive(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Paramètres invalides" },
      { status: 400 },
    );
  const { dateStore, prestaLength } = parsed.data;
  const day = DateTime.fromISO(dateStore, { zone: TIME_ZONE });
  const now = DateTime.now().setZone(TIME_ZONE);
  if (
    day <= now ||
    day.weekday === 6 ||
    day > now.plus({ months: 1 }).endOf("month")
  )
    return NextResponse.json({ availableHours: [], waitingHours: [] });
  return NextResponse.json(
    dayHours(await waitlistDay(dateStore), prestaLength),
  );
}
