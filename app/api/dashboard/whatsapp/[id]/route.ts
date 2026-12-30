import { get } from "@vercel/blob";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { mediaType } from "@/lib/whatsapp/media-policy";
import { privateBlobOptions } from "@/lib/whatsapp/private-blob";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await verifAdmin();
  const { id } = await params;
  const sent = new URL(request.url).searchParams.has("sent");
  const row = sent
    ? await prisma.whatsAppOutboundMessage
        .findUnique({
          where: { id },
          select: { voicePath: true },
        })
        .then((message) => ({
          mediaPath: message?.voicePath,
          mediaMimeType: "audio/ogg",
          type: "audio",
          mediaStatus: "ready",
        }))
    : await prisma.whatsAppInboundMessage.findUnique({
        where: { id },
        select: {
          mediaPath: true,
          mediaMimeType: true,
          type: true,
          mediaStatus: true,
        },
      });
  const mime = row && mediaType(row.type, row.mediaMimeType);
  if (
    !row?.mediaPath?.startsWith("whatsapp/") ||
    row.mediaStatus !== "ready" ||
    !mime
  )
    return new Response(null, { status: 404 });

  const range = request.headers.get("range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range))
    return new Response(null, { status: 416 });
  try {
    const file = await get(row.mediaPath, {
      access: "private",
      ...privateBlobOptions(),
      headers: range ? { Range: range } : {},
    });
    if (!file?.stream) return new Response(null, { status: 404 });
    const headers = new Headers({
      "Content-Type": mime,
      "Content-Disposition": new URL(request.url).searchParams.has("download")
        ? "attachment"
        : "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    });
    for (const key of ["content-length", "content-range", "accept-ranges"]) {
      const value = file.headers.get(key);
      if (value) headers.set(key, value);
    }
    return new Response(file.stream, {
      headers,
      status: headers.has("content-range") ? 206 : 200,
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
