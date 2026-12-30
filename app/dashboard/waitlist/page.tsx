import { verifAdmin } from "@/lib/auth/verif-admin";
import { Waitlist } from "../messages/waitlist";

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await verifAdmin();
  const { date } = await searchParams;
  return <Waitlist filter={typeof date === "string" ? date : "all"} />;
}
