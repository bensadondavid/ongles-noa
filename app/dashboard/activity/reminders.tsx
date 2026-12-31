import { DateTime } from "luxon";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/data/prisma";
import { reminderState } from "@/lib/booking/activity";
import { areWhatsAppRemindersEnabled } from "@/lib/whatsapp/config";
import { getAppointmentReminderAt } from "@/lib/whatsapp/reminder-schedule";

const labels = {
  failed: ["Échec", "bg-red-100 text-red-900"],
  uncertain: ["À vérifier", "bg-amber-100 text-amber-900"],
  sent: ["Envoyé", "bg-emerald-100 text-emerald-900"],
  unknown: ["Sans trace", "bg-stone-200 text-stone-800"],
  disabled: ["Désactivé", "bg-stone-200 text-stone-800"],
  late: ["En retard", "bg-amber-100 text-amber-900"],
  pending: ["En attente", "bg-[#ede4dc] text-[#563a31]"],
};

function format(date: Date) {
  return DateTime.fromJSDate(date, { zone: "Asia/Jerusalem" }).toFormat(
    "dd/MM · HH:mm",
  );
}

export function loadReminders(week: DateTime) {
  const until = week.plus({ days: 7 });
  return prisma.appointment.findMany({
    where: {
      startsAt: { gte: week.toJSDate(), lt: until.toJSDate() },
      status: { in: ["CONFIRMED", "NO_SHOW"] },
    },
    select: {
      customerName: true,
      id: true,
      startsAt: true,
      reminderTracking: true,
      reminderSentAt: true,
    },
    orderBy: { startsAt: "asc" },
  });
}

export function ReminderList({
  appointments,
  week,
  now,
  days,
}: {
  appointments: Awaited<ReturnType<typeof loadReminders>>;
  week: DateTime;
  now: DateTime;
  days: number;
}) {
  const until = week.plus({ days: 7 });
  const href = (date: DateTime) =>
    `?days=${days}&week=${date.toISODate()}#rappels`;
  const enabled = areWhatsAppRemindersEnabled();
  return (
    <>
      <h2 className="text-xl font-bold">Rappels WhatsApp</h2>
      <p className="mt-2 text-sm">
        Envoi prévu la veille à 20 h, heure de Jérusalem. « Envoyé » indique que
        WhatsApp a accepté le rappel, sans garantie de livraison.
      </p>
      {!enabled && (
        <p className="mt-2 font-semibold">
          Les envois sont actuellement désactivés.
        </p>
      )}
      <nav
        aria-label="Dates des rendez-vous"
        className="my-3 flex items-center justify-between rounded-xl bg-[#ede4dc] text-sm font-semibold"
      >
        <Link
          prefetch={false}
          href={href(week.minus({ days: 7 }))}
          aria-label="Sept jours précédents"
          className="p-3"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <span>
          {week.toFormat("d MMM")} –{" "}
          {until.minus({ days: 1 }).toFormat("d MMM yyyy")}
        </span>
        <Link
          prefetch={false}
          href={href(until)}
          aria-label="Sept jours suivants"
          className="p-3"
        >
          <ChevronRight className="size-5" />
        </Link>
      </nav>
      {!appointments.length && (
        <p className="py-3 text-sm">
          Aucun rendez-vous à suivre sur cette période.
        </p>
      )}
      <ul className="divide-y divide-[#decec4]">
        {appointments.map((row) => {
          const { state, at } = reminderState(
            row,
            getAppointmentReminderAt(row.startsAt),
            now.toJSDate(),
            enabled,
          );
          const [label, color] = labels[state];
          return (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-semibold wrap-anywhere">
                  {row.customerName}
                </p>
                <p>RDV {format(row.startsAt)}</p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${color}`}
                >
                  {label}
                </span>
                {at && (
                  <p className="mt-1 text-xs">
                    {state === "pending" || state === "late" ? "Prévu " : ""}
                    {format(at)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs">
        Dernier état connu pour chaque créneau. Une tentative peut être relancée
        automatiquement. « Sans trace » signifie qu’aucun envoi ni échec n’a été
        enregistré.
      </p>
    </>
  );
}
