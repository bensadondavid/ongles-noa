// Vercel injects the project OIDC identity. The unprefixed store belongs to the gallery.
export function whatsappStoreId() {
  const storeId = process.env.WHATSAPPBLOB_STORE_ID?.trim();
  if (!storeId || storeId === process.env.BLOB_STORE_ID?.trim()) return null;
  // Without OIDC the SDK could otherwise fall back to an unrelated gallery token.
  if (process.env.BLOB_READ_WRITE_TOKEN && !process.env.VERCEL_OIDC_TOKEN)
    return null;
  return storeId;
}

export function privateBlobOptions() {
  const storeId = whatsappStoreId();
  if (!storeId) throw new Error("Private WhatsApp storage unavailable");
  return { storeId };
}
