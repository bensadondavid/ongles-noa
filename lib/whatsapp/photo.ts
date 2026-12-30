import sharp from "sharp";

export const PHOTO_THRESHOLD = 500_000;

// Compress once before upload. Never overwrite the original with a larger rendition.
export async function preparePhoto(data: Buffer, mime: string) {
  const original = { data, mime };
  if (
    data.length <= PHOTO_THRESHOLD ||
    !["image/jpeg", "image/png"].includes(mime)
  )
    return original;

  try {
    const image = sharp(data, { limitInputPixels: 40_000_000 });
    const { format, hasAlpha, pages } = await image.metadata();
    if ((format !== "jpeg" && format !== "png") || (pages && pages > 1))
      return original;
    // Apply EXIF orientation before stripping metadata. Keep transparency where present.
    const resized = image.rotate().resize({
      width: 1920,
      height: 1920,
      fit: "inside",
      withoutEnlargement: true,
    });
    const output = await (
      hasAlpha
        ? resized.png({ palette: true, quality: 90 })
        : resized.jpeg({ quality: 82, mozjpeg: true })
    ).toBuffer();
    return output.length < data.length
      ? { data: output, mime: hasAlpha ? "image/png" : "image/jpeg" }
      : original;
  } catch {
    // An unsupported image or decoder failure must not lose the customer's attachment.
    return original;
  }
}
