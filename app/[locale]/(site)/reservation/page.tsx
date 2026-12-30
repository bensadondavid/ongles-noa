import { prisma } from "@/lib/data/prisma";
import Reservations from "@/components/pages/Reservations";
import { verifSession } from "@/lib/auth/verif-session";

export default async function Reservation() {
  const { user } = await verifSession();

  const settings = await prisma.waitlistSettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  return (
    <Reservations
      enabled={settings.enabled}
      pausedDates={settings.pausedDates}
      contact={{ name: user.name, email: user.email, phone: user.phone ?? "" }}
    />
  );
}
