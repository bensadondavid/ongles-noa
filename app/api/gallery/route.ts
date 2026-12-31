import { NextRequest, NextResponse } from "next/server";
import { galleryPage } from "@/lib/data/gallery";

export async function GET(req: NextRequest) {
  const skip = req.nextUrl.searchParams.get("skip") ?? "0";
  if (!/^(0|[1-9]\d{0,4})$/.test(skip)) {
    return NextResponse.json({ error: "Invalid offset" }, { status: 400 });
  }
  return NextResponse.json(await galleryPage(Number(skip)));
}
