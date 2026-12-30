// Keep multipart requests below the default Next.js server action body limit.
export const MAX_VOICE_BYTES = 900 * 1024;
export const MAX_VOICE_SECONDS = 180;

export async function isVoiceNote(file: File) {
  if (
    file.size < 48 ||
    file.size > MAX_VOICE_BYTES ||
    file.type !== "audio/ogg"
  )
    return false;
  const bytes = new Uint8Array(await file.slice(0, 47).arrayBuffer());
  const ascii = new TextDecoder();
  // Require a mono Opus identification packet on the first Ogg page.
  return (
    ascii.decode(bytes.slice(0, 4)) === "OggS" &&
    bytes[4] === 0 &&
    bytes[5] === 2 &&
    bytes[26] === 1 &&
    bytes[27] === 19 &&
    ascii.decode(bytes.slice(28, 36)) === "OpusHead" &&
    bytes[36] === 1 &&
    bytes[37] === 1
  );
}
