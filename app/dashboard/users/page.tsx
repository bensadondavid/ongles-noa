import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";
import { ChevronDown } from "lucide-react";

const registrationDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Asia/Jerusalem",
});

const appointmentDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});

export default async function Users() {
  await verifAdmin();
  const now = new Date();

  const users = await prisma.user.findMany({
    where: { role: "CLIENT" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      createdAt: true,
      appointments: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 2,
        select: { id: true, startsAt: true, endsAt: true, status: true },
      },
    },
  });

  if (users.length === 0) {
    return <p className="pt-10">Aucun utilisateur trouvé.</p>;
  }

  return (
    <ol className="flex flex-col items-center gap-3 px-4 pt-15">
      {users.map((user, index) => (
        <li
          key={user.id}
          className="w-full max-w-4xl rounded-2xl bg-border/40 text-white"
        >
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 font-bold outline-none focus-visible:ring-2 focus-visible:ring-white [&::-webkit-details-marker]:hidden">
              <span>{index + 1}. {user.name}</span>
              <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-white/20 px-4 pb-4 pt-3">
              <p>{user.email}</p>
              {user.phone && <p>{user.phone}</p>}
              <p>Inscrit le {registrationDateFormatter.format(user.createdAt)}</p>

              <div className="mt-3 border-t border-white/20 pt-3">
                <p className="font-semibold">2 derniers rendez-vous</p>
                {user.appointments.length === 0 ? (
                  <p className="text-sm text-white/70">Aucun rendez-vous.</p>
                ) : (
                  <ul className="mt-1 space-y-1 text-sm">
                    {user.appointments.map((appointment) => {
                      const displayStatus = getAppointmentDisplayStatus(
                        appointment.status,
                        appointment.endsAt,
                        now,
                      );

                      return (
                        <li key={appointment.id} className="flex flex-wrap items-center gap-2">
                          <span>{appointmentDateFormatter.format(appointment.startsAt)}</span>
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${displayStatus.color}`}>
                            {displayStatus.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
