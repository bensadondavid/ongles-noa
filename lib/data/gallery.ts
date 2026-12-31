import { galleryPageSize } from "@/lib/gallery";
import { prisma } from "@/lib/data/prisma";

// Use the same stable ordering for the initial page and subsequent batches.
export async function galleryPage(skip: number) {
  const rows = await prisma.image.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, name: true, url: true },
    skip,
    take: galleryPageSize + 1,
  });
  return {
    images: rows.slice(0, galleryPageSize),
    hasMore: rows.length > galleryPageSize,
  };
}
