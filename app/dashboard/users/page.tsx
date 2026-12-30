import { ClientHistory } from "./client-history";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";
import { ChevronDown } from "lucide-react";
import Link from "next/link";

const registrationDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Asia/Jerusalem",
});

const appointmentDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});

export default async function Users({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; client?: string }>;
}) {
  await verifAdmin();
  const { q: rawQuery, client } = await searchParams;
  const clientId =
    typeof client === "string" && client.length <= 128 ? client : undefined;
  const query =
    typeof rawQuery === "string" ? rawQuery.trim().slice(0, 120) : "";
  const now = new Date();

  const users = await prisma.user.findMany({
    where: {
      role: "CLIENT",
      ...(clientId ? { id: clientId } : {}),
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" as const } },
              { email: { contains: query, mode: "insensitive" as const } },
              { phone: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      createdAt: true,
      appointments: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: clientId ? 0 : 2,
        select: { id: true, startsAt: true, endsAt: true, status: true },
      },
    },
  });

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-15 pb-10">
      <form
        action="/dashboard/users"
        method="get"
        role="search"
        className="mb-5 rounded-2xl bg-border/40 p-4 text-white"
      >
        <label
          htmlFor="client-search"
          className="mb-2 block text-sm font-semibold"
        >
          Rechercher une cliente
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="client-search"
            name="q"
            type="search"
            maxLength={120}
            defaultValue={query}
            placeholder="Nom, e-mail ou téléphone"
            className="min-w-0 flex-1 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-white placeholder:text-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          />
          <button
            type="submit"
            className="rounded-lg bg-white px-4 py-2 font-semibold text-stone-700 hover:bg-white/85"
          >
            Rechercher
          </button>
          {(query || clientId) && (
            <Link
              href="/dashboard/users"
              className="rounded-lg border border-white/30 px-4 py-2 text-center font-semibold text-white hover:bg-white/10"
            >
              Effacer
            </Link>
          )}
        </div>
      </form>
      {users.length === 0 ? (
        <p className="text-white/80">
          {query
            ? "Aucune cliente trouvée pour cette recherche."
            : "Aucune cliente inscrite."}
        </p>
      ) : (
        <ol className="flex flex-col items-center gap-3">
          {users.map((user, index) => (
            <li
              key={user.id}
              className="w-full max-w-4xl wrap-anywhere rounded-2xl bg-border/40 text-white"
            >
              <details
                className="group"
                open={clientId === user.id || undefined}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 font-bold outline-none focus-visible:ring-2 focus-visible:ring-white [&::-webkit-details-marker]:hidden">
                  <span>
                    {index + 1}. {user.name}
                  </span>
                  <ChevronDown
                    className="size-5 shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-white/20 px-4 pb-4 pt-3">
                  <p>{user.email}</p>
                  {user.phone && <p>{user.phone}</p>}
                  <p>
                    Inscrit le{" "}
                    {registrationDateFormatter.format(user.createdAt)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!clientId && (
                      <Link
                        prefetch={false}
                        className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-stone-700"
                        href={`/dashboard/users?client=${encodeURIComponent(user.id)}`}
                      >
                        Fiche complète
                      </Link>
                    )}
                    {user.phone && (
                      <Link
                        prefetch={false}
                        className="rounded-lg border border-white/50 px-3 py-2 text-sm font-semibold"
                        href={`/dashboard/messages?client=${encodeURIComponent(user.id)}`}
                      >
                        WhatsApp
                      </Link>
                    )}
                    <Link
                      prefetch={false}
                      href={`/dashboard?clientId=${encodeURIComponent(user.id)}`}
                      className="inline-flex max-w-full rounded-lg text-center bg-white px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-white/85"
                    >
                      Prendre un RDV pour cette cliente
                    </Link>
                  </div>
                  {clientId ? (
                    <ClientHistory userId={user.id} now={now} />
                  ) : (
                    <div className="mt-3 border-t border-white/20 pt-3">
                      <p className="font-semibold">2 derniers rendez-vous</p>
                      {user.appointments.length === 0 ? (
                        <p className="text-sm text-white/70">
                          Aucun rendez-vous.
                        </p>
                      ) : (
                        <ul className="mt-1 space-y-1 text-sm">
                          {user.appointments.map((appointment) => {
                            const displayStatus = getAppointmentDisplayStatus(
                              appointment.status,
                              appointment.endsAt,
                              now,
                            );

                            return (
                              <li
                                key={appointment.id}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <span>
                                  {appointmentDateFormatter.format(
                                    appointment.startsAt,
                                  )}
                                </span>
                                <span
                                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${displayStatus.color}`}
                                >
                                  {displayStatus.label}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
