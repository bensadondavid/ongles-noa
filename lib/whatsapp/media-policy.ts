const formats: Record<string, string[]> = {
  image: ["image/jpeg", "image/png"],
  audio: ["audio/ogg", "audio/mpeg", "audio/mp4", "audio/aac", "audio/amr"],
  video: ["video/mp4", "video/3gpp"],
  document: ["application/pdf"],
};

export function mediaType(type: string, mime: unknown) {
  const value =
    typeof mime === "string" ? mime.split(";")[0].trim().toLowerCase() : "";
  return Object.hasOwn(formats, type) && formats[type].includes(value)
    ? value
    : null;
}

// Never forward the Meta token to a redirect or an arbitrary download host.
export function validMediaUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "lookaside.fbsbx.com" ||
    url.port ||
    url.username ||
    url.password
  ) {
    throw new Error("Unexpected WhatsApp media origin");
  }
  return url;
}

export async function readMedia(response: Response, limit: number) {
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("content-length")) > limit
  )
    throw new Error("Invalid media response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Media too large");
    }
    chunks.push(value);
  }
  if (!size) throw new Error("Empty media");
  return Buffer.concat(chunks);
}
