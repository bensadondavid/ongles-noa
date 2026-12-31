export const clientFields = {
  id: true,
  name: true,
  email: true,
  phone: true,
} as const;

export type BookingClient = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
};

// Prisma uses PostgreSQL ILIKE. Treat wildcard characters in names and emails literally.
export function clientSearch(query: unknown) {
  if (
    typeof query !== "string" ||
    query.length > 120 ||
    !query.trim() ||
    query.includes("\0")
  )
    return null;
  const contains = query.trim().replace(/[\\%_]/g, "\\$&");
  const filter = { contains, mode: "insensitive" as const };
  return {
    where: {
      role: "CLIENT" as const,
      OR: [{ name: filter }, { email: filter }, { phone: filter }],
    },
    orderBy: [{ name: "asc" as const }, { id: "asc" as const }],
    select: clientFields,
    take: 6,
  };
}
