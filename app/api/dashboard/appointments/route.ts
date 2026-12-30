import { attendanceUpdate } from "@/lib/booking/appointment-display-status";
import { NextRequest, NextResponse } from "next/server";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { format } from "date-fns";
import { prisma } from "@/lib/data/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { sendCancelledAppointmentPush } from "@/lib/push/admin-push";

const TIME_ZONE = "Asia/Jerusalem";

export async function GET(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  }

  const month = req.nextUrl.searchParams.get("month");
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return NextResponse.json({ error: "Mois invalide" }, { status: 400 });
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const monthStart = fromZonedTime(
    new Date(year, monthNumber - 1, 1),
    TIME_ZONE
  );
  const nextMonthStart = fromZonedTime(
    new Date(year, monthNumber, 1),
    TIME_ZONE
  );

  const appointments = await prisma.appointment.findMany({
    where: {
      startsAt: { gte: monthStart, lt: nextMonthStart },
      status: { in: ["CONFIRMED", "CANCELLED", "NO_SHOW"] },
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      userId: true,
      startsAt: true,
      endsAt: true,
      status: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      appointmentItem: true,
      appointmentOption: true,
      message: true,
      accounting: { select: { services: true, options: true, amountMinor: true, discountMinor: true, method: true, paidOn: true, note: true, version: true } },
    },
  });

  return NextResponse.json({
    appointments: appointments.map((appointment) => {
      const localStart = toZonedTime(appointment.startsAt, TIME_ZONE);
      const localEnd = toZonedTime(appointment.endsAt, TIME_ZONE);

      return {
        ...appointment,
        date: format(localStart, "yyyy-MM-dd"),
        startTime: format(localStart, "HH:mm"),
        endTime: format(localEnd, "HH:mm"),
      };
    }),
  });
}


export async function PUT(req: NextRequest){
  const session = await requireAdmin(req);

  if (!session) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  }

  try{
    const body = await req.json()
    const { id } = body

     if (typeof id !== "string" || !id) {
      return NextResponse.json({ error: "ID invalide" }, { status: 400 });
    }

    const [appointment] = await prisma.appointment.updateManyAndReturn({
      where: { id, status: { in: ["CONFIRMED", "PENDING"] } },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      }
    })
    if (!appointment) {
      return NextResponse.json({ error: "Rendez-vous introuvable ou déjà annulé" }, { status: 404 });
    }

    try {
      await sendCancelledAppointmentPush(appointment);
    } catch (error) {
      console.error("Impossible de notifier l'annulation du rendez-vous :", error);
    }

     return NextResponse.json({ appointment }, { status: 200 }
    );
  }
    catch(error){
      console.log(error)
      return NextResponse.json({ error: "Erreur lors de l'annulation du rendez-vous" }, { status: 500 });
    }
  }

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin(req)) ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (req.headers.has("origin") && req.headers.get("origin") !== req.nextUrl.origin)) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id || typeof body.absent !== "boolean") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const { count } = await prisma.appointment.updateMany(
    attendanceUpdate(body.id, body.absent, new Date()),
  );
  return NextResponse.json({ updated: count === 1 }, { status: count === 1 ? 200 : 409 });
}
