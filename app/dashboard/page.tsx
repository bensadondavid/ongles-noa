import { clientFields } from "@/lib/booking/client-search";
import { verifAdmin } from "@/lib/auth/verif-admin";
import DashboardAvailability from "@/components/pages/DashboardAvailability";
import { DashboardPushControl } from "@/components/dashboard-push-control";
import { prisma } from "@/lib/data/prisma";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string | string[] }>;
}) {
  await verifAdmin();
  const { clientId } = await searchParams;

  const [client, services, options] = await Promise.all([
    typeof clientId === "string" &&
    clientId.length > 0 &&
    clientId.length <= 128
      ? prisma.user.findFirst({
          where: { id: clientId, role: "CLIENT" },
          select: clientFields,
        })
      : null,
    prisma.prestations.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, isActive: true, price: true },
    }),
    prisma.options.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, isActive: true, price: true },
    }),
  ]);
  return (
    <>
      <DashboardAvailability
        client={client}
        services={services}
        options={options}
      />
      <DashboardPushControl />
    </>
  );
}
