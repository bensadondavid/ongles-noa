import type { Prisma } from "../data/prisma/client";

// Serialize new requests and notice claims against an admin pause. A send
// already handed off to WhatsApp cannot be recalled by this switch.
export async function whileWaitlistOpen<T>(
  tx: Pick<Prisma.TransactionClient, "$queryRaw">,
  date: string,
  run: () => Promise<T>,
) {
  const [settings] = await tx.$queryRaw<
    { enabled: boolean; pausedDates: string[] }[]
  >`SELECT "enabled", "pausedDates" FROM "WaitlistSettings" WHERE id = 1 FOR SHARE`;
  return settings?.enabled && !settings.pausedDates.includes(date)
    ? run()
    : null;
}
