import { DashboardPage } from "@/components/pages/DashboardPage";
import { VisitStatus } from "./visit-status";
import { ClientHistory } from "./client-history";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";
import {
  ArrowLeft,
  ChevronDown,
  Search,
  CalendarPlus,
  MessageCircle,
} from "lucide-react";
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
  const listHref = query
    ? `/dashboard/users?q=${encodeURIComponent(query)}`
    : "/dashboard/users";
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
    <DashboardPage
      title="Clientes"
      description={
        clientId
          ? "Fiche complète"
          : query
            ? `${users.length} résultat${users.length > 1 ? "s" : ""}`
            : `${users.length} cliente${users.length > 1 ? "s" : ""} · Inscriptions récentes en premier`
      }
    >
      {clientId && (
        <Link
          href={listHref}
          prefetch={false}
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#604439] hover:bg-[#f3ebe4]"
        >
          <ArrowLeft size={18} aria-hidden />
          {query ? "Retour aux résultats" : "Retour aux clientes"}
        </Link>
      )}
      <form
        action="/dashboard/users"
        method="get"
        role="search"
        className="mb-5 flex flex-wrap items-center gap-2"
      >
        <div className="flex min-w-0 flex-1 basis-60 items-center rounded-xl border border-[#dfd4cc] bg-white pl-3 focus-within:ring-2 focus-within:ring-[#806356]">
          <input
            aria-label="Rechercher une cliente"
            key={query}
            name="q"
            type="search"
            maxLength={120}
            defaultValue={query}
            placeholder="Nom, e-mail ou téléphone"
            className="min-h-12 min-w-0 flex-1 outline-none placeholder:text-[#82695c]"
          />
          <button
            type="submit"
            aria-label="Rechercher"
            className="m-1 grid size-11 shrink-0 place-items-center rounded-lg bg-[#604439] text-white hover:bg-[#483128]"
          >
            <Search size={19} />
          </button>
        </div>
        {query && (
          <Link
            href="/dashboard/users"
            className="px-2 py-3 text-sm font-medium underline underline-offset-4"
          >
            {clientId ? "Toutes les clientes" : "Effacer"}
          </Link>
        )}
      </form>
      {users.length === 0 ? (
        <p className="text-[#74594d]">
          {query
            ? "Aucune cliente trouvée pour cette recherche."
            : "Aucune cliente inscrite."}
        </p>
      ) : (
        <ol className="divide-y divide-[#eee6e0] rounded-2xl bg-white">
          {users.map((user) => (
            <li
              key={`${clientId ? "profile" : "list"}-${user.id}`}
              className="wrap-anywhere"
            >
              <details
                className="group open:bg-[#fffdfb] rounded-2xl"
                open={clientId === user.id || undefined}
              >
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-4 hover:bg-[#f7f1ec] focus-visible:ring-2 sm:px-5 [&::-webkit-details-marker]:hidden">
                  {!clientId && (
                    <span className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-[#f2e8df] text-[#604439] group-open:flex">
                      <ArrowLeft size={19} aria-hidden />
                      <span className="sr-only">Replier la fiche de </span>
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={`${clientId ? "" : "group-open:hidden"} grid size-10 shrink-0 place-items-center rounded-full bg-[#f2e8df] text-sm font-semibold text-[#604439]`}
                  >
                    {user.name
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part.charAt(0))
                      .join("")
                      .toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong dir="auto" className="block text-sm sm:text-base">
                      {user.name}
                    </strong>
                    <span className="mt-0.5 block truncate text-xs text-[#74594d] group-open:hidden sm:text-sm">
                      {user.phone || user.email}
                    </span>
                  </span>
                  <span className="hidden text-xs text-[#74594d] md:block">
                    Inscrite le{" "}
                    {registrationDateFormatter.format(user.createdAt)}
                  </span>
                  <ChevronDown
                    className="size-5 shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-[#eee6e0] px-4 pb-5 pt-4 text-sm leading-6 sm:px-5">
                  <p>{user.email}</p>
                  {user.phone && <p>{user.phone}</p>}
                  <p className="md:hidden">
                    Inscrite le{" "}
                    {registrationDateFormatter.format(user.createdAt)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!clientId && (
                      <Link
                        prefetch={false}
                        className="inline-flex min-h-11 items-center rounded-xl bg-[#f3ebe4] px-3 text-sm font-semibold"
                        href={{
                          pathname: "/dashboard/users",
                          query: {
                            client: user.id,
                            ...(query ? { q: query } : {}),
                          },
                        }}
                      >
                        Fiche complète
                      </Link>
                    )}
                    {user.phone && (
                      <Link
                        prefetch={false}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-800"
                        href={`/dashboard/messages?client=${encodeURIComponent(user.id)}`}
                      >
                        <MessageCircle size={16} /> WhatsApp
                      </Link>
                    )}
                    <Link
                      prefetch={false}
                      href={`/dashboard?clientId=${encodeURIComponent(user.id)}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#604439] px-3 text-sm font-semibold text-white"
                    >
                      <CalendarPlus size={16} />
                      Prendre un RDV
                    </Link>
                  </div>
                  {clientId ? (
                    <ClientHistory userId={user.id} now={now} />
                  ) : (
                    <div className="mt-3 border-t border-[#eee6e0] pt-3">
                      <p className="font-semibold">2 derniers rendez-vous</p>
                      {user.appointments.length === 0 ? (
                        <p className="text-sm text-[#74594d]">
                          Aucun rendez-vous.
                        </p>
                      ) : (
                        <ul className="mt-2 space-y-2 text-sm">
                          {user.appointments.map((appointment) => {
                            const displayStatus = getAppointmentDisplayStatus(
                              appointment.status,
                              appointment.endsAt,
                              now,
                            );

                            return (
                              <li
                                key={appointment.id}
                                className="flex flex-wrap items-center justify-between gap-2"
                              >
                                <span>
                                  {appointmentDateFormatter.format(
                                    appointment.startsAt,
                                  )}
                                </span>
                                <VisitStatus status={displayStatus} />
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
    </DashboardPage>
  );
}
