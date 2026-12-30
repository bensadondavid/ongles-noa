import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sendWhatsAppText,
  sendWhatsAppVoice,
} from "../lib/whatsapp/cloud-api.ts";
import { extractInboundMessages } from "../lib/whatsapp/webhook-payload.ts";
import { isVoiceNote, MAX_VOICE_BYTES } from "../lib/whatsapp/voice.ts";

function sample(channels = 1, size = 120) {
  const bytes = Buffer.alloc(size);
  bytes.write("OggS");
  bytes[5] = 2;
  bytes[26] = 1;
  bytes[27] = 19;
  bytes.write("OpusHead", 28);
  bytes[36] = 1;
  bytes[37] = channels;
  return new File([bytes], "voice.ogg", { type: "audio/ogg" });
}

test("voice upload validates the Ogg mono Opus header and size", async () => {
  assert.equal(await isVoiceNote(sample()), true);
  assert.equal(await isVoiceNote(sample(2)), false);
  assert.equal(await isVoiceNote(sample(1, MAX_VOICE_BYTES + 1)), false);
  assert.equal(
    await isVoiceNote(
      new File([Buffer.alloc(100)], "a.ogg", { type: "audio/ogg" }),
    ),
    false,
  );
});

test("incoming replies only keep valid WhatsApp context IDs", () => {
  const message = {
    id: "wamid.ONE",
    from: "12345678",
    timestamp: "1790000000",
    type: "text",
    text: { body: "OK" },
  };
  const parse = (id) =>
    extractInboundMessages({
      entry: [
        {
          changes: [{ value: { messages: [{ ...message, context: { id } }] } }],
        },
      ],
    })[0];
  assert.equal(parse("wamid.TWO").replyToMessageId, "wamid.TWO");
  assert.equal(parse("../bad").replyToMessageId, undefined);
});

function fakeMeta(t, handler) {
  const original = process.env;
  process.env = {
    ...original,
    WHATSAPP_ACCESS_TOKEN: "fake",
    WHATSAPP_GRAPH_API_VERSION: "v25.0",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APPOINTMENT_REMINDER_TEMPLATE: "test",
  };
  t.after(() => {
    process.env = original;
  });
  return t.mock.method(globalThis, "fetch", handler);
}

test("voice notes upload before delivery and reference the selected message", async (t) => {
  const fetchMock = fakeMeta(t, async (url, { body }) => {
    if (url.endsWith("/media")) {
      assert.equal(body.get("file").type, "audio/ogg");
      assert.equal(body.get("messaging_product"), "whatsapp");
      return Response.json({ id: "456" });
    }
    assert.ok(url.endsWith("/messages"));
    const data = JSON.parse(body);
    assert.deepEqual(data.audio, { id: "456", voice: true });
    assert.equal(data.context.message_id, "wamid.TARGET");
    assert.equal(data.to, "12345678");
    return Response.json({ messages: [{ id: "wamid.SENT" }] });
  });
  const result = await sendWhatsAppVoice({
    phone: "12345678",
    voice: sample(),
    replyToMessageId: "wamid.TARGET",
  });
  assert.equal(result.id, "wamid.SENT");
  assert.equal(fetchMock.mock.callCount(), 2);
});

test("failed media upload never triggers a send", async (t) => {
  const fetchMock = fakeMeta(
    t,
    async () => new Response(null, { status: 500 }),
  );
  await assert.rejects(
    sendWhatsAppVoice({ phone: "12345678", voice: sample() }),
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("ordinary messages omit context while explicit text replies include it", async (t) => {
  const contexts = [];
  fakeMeta(t, async (_, { body }) => {
    contexts.push(JSON.parse(body).context);
    return Response.json({ messages: [{ id: "wamid.SENT" }] });
  });
  const data = { phone: "12345678", text: "OK" };
  await sendWhatsAppText(data);
  await sendWhatsAppText({ ...data, replyToMessageId: "wamid.SELECTED" });
  assert.deepEqual(contexts, [undefined, { message_id: "wamid.SELECTED" }]);
});
