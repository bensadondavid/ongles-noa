import { verifAdmin } from "@/lib/auth/verif-admin";
import DashboardAvailability from "@/components/pages/DashboardAvailability";
import { DashboardPushControl } from "@/components/dashboard-push-control";
import { prisma } from "@/lib/data/prisma";

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ clientId?: string | string[] }>;
}) {
  await verifAdmin();
  const { clientId } = await searchParams;

  const [users, services, options] = await Promise.all([
    prisma.user.findMany({
      where: { role: "CLIENT" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, phone: true },
    }),
    prisma.prestations.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, price: true },
    }),
    prisma.options.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, price: true },
    }),
  ]);
  // Only IDs from the admin's client list may preselect an account in the form.
  const bookingUserId = typeof clientId === "string" && users.some((user) => user.id === clientId)
    ? clientId
    : undefined;

  return (
    <>
      <DashboardAvailability users={users} services={services} options={options} bookingUserId={bookingUserId} />
      <DashboardPushControl />
    </>
  );
}
