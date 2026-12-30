import assert from "node:assert/strict";
import { test } from "node:test";
import { extractInboundMessages } from "../lib/whatsapp/webhook-payload.ts";
import { readMedia, validMediaUrl } from "../lib/whatsapp/media-policy.ts";
import { privateBlobOptions } from "../lib/whatsapp/private-blob.ts";

function parse(type, media) {
  const message = {
    id: "wamid.TEST",
    from: "12345678",
    timestamp: "1790000000",
    type,
    [type]: media,
  };
  return extractInboundMessages({
    entry: [{ changes: [{ value: { messages: [message] } }] }],
  })[0];
}

test("voice notes retain their distinct media ID and normalize Opus metadata", () => {
  const row = parse("audio", {
    id: "789",
    voice: true,
    mime_type: "audio/ogg; codecs=opus",
  });
  assert.equal(row.messageId, "wamid.TEST");
  assert.equal(row.mediaId, "789");
  assert.equal(row.isVoice, true);
  assert.equal(row.mediaMimeType, "audio/ogg");
  assert.equal(row.mediaStatus, "pending");
});
test("images retain captions and media without captions still queue", () => {
  assert.equal(
    parse("image", { id: "42", caption: " photo ", mime_type: "image/jpeg" })
      .text,
    "photo",
  );
  assert.equal(parse("image", { id: "42" }).mediaStatus, "pending");
  assert.equal(
    parse("video", { id: "42", mime_type: "video/mp4" }).mediaStatus,
    "pending",
  );
  assert.equal(
    parse("document", {
      id: "42",
      filename: "test.pdf",
      mime_type: "application/pdf",
    }).mediaFilename,
    "test.pdf",
  );
});
test("malformed identifiers and unsafe formats are never queued", () => {
  assert.equal(parse("image", { id: "../1" }).mediaStatus, "missing");
  assert.equal(
    parse("audio", { id: "42", mime_type: "text/html" }).mediaStatus,
    "unsupported",
  );
  assert.equal(
    parse("document", { id: "42", mime_type: "image/jpeg" }).mediaStatus,
    "unsupported",
  );
});
test("only the HTTPS Meta media host is allowed", () => {
  assert.equal(
    validMediaUrl("https://lookaside.fbsbx.com/whatsapp_business/attachments/")
      .protocol,
    "https:",
  );
  for (const url of [
    "http://lookaside.fbsbx.com",
    "https://lookaside.fbsbx.com.example.org",
    "https://lookaside.fbsbx.com@evil.example",
  ])
    assert.throws(() => validMediaUrl(url));
});
test("media limits apply even without Content-Length", async () => {
  assert.equal((await readMedia(new Response("abc"), 3)).toString(), "abc");
  await assert.rejects(readMedia(new Response("abcd"), 3));
  await assert.rejects(readMedia(new Response(""), 3));
  await assert.rejects(readMedia(new Response("abc", { status: 401 }), 3));
});
test("private storage fails closed without a separate store", (t) => {
  const previous = process.env;
  t.after(() => {
    process.env = previous;
  });
  process.env = { BLOB_STORE_ID: "gallery" };
  assert.throws(privateBlobOptions);
  process.env.WHATSAPPBLOB_STORE_ID = "gallery";
  assert.throws(privateBlobOptions);
  process.env.WHATSAPPBLOB_STORE_ID = "private";
  assert.deepEqual(privateBlobOptions(), { storeId: "private" });
});
