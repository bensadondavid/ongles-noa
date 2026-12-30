import { WaitlistSignup } from "@/components/pages/WaitlistSignup";
import { myRequests } from "../reservation/waitlist";
import { prisma } from "@/lib/data/prisma";

export default async function WaitlistPage() {
  const requests = await myRequests();
  const settings = await prisma.waitlistSettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  return (
    <WaitlistSignup initialRequests={requests} enabled={settings.enabled} />
  );
}
