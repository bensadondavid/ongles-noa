import { prisma } from "@/lib/data/prisma";
import Reservations from "@/components/pages/Reservations";
import { verifSession } from "@/lib/auth/verif-session";

export default async function Reservation() {
  const { user } = await verifSession();

  const enabled =
    (await prisma.waitlistSettings.findUnique({ where: { id: 1 } }))?.enabled ??
    false;
  return <Reservations enabled={enabled} phone={user.phone ?? ""} />;
}
