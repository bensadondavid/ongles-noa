import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { clientSearch } from "@/lib/booking/client-search";
import { prisma } from "@/lib/data/prisma";

// Keep names and contact details out of URL logs.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const search = clientSearch(body?.query);
  if (!search) {
    return NextResponse.json({ error: "Recherche invalide" }, { status: 400 });
  }
  return NextResponse.json(await prisma.user.findMany(search), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
