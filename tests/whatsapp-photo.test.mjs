import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { preparePhoto, PHOTO_THRESHOLD } from "../lib/whatsapp/photo.ts";

test("small photos and non-image media are passed through unchanged", async () => {
  const sample = Buffer.alloc(PHOTO_THRESHOLD);
  assert.equal((await preparePhoto(sample, "image/jpeg")).data, sample);
  const audio = Buffer.alloc(PHOTO_THRESHOLD + 1);
  assert.equal((await preparePhoto(audio, "audio/ogg")).data, audio);
});

test("large photos respect EXIF orientation and shrink before Blob upload", async () => {
  const input = await sharp({
    create: {
      width: 2200,
      height: 1100,
      channels: 3,
      noise: { type: "gaussian", mean: 128, sigma: 50 },
    },
  })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95 })
    .toBuffer();
  assert.ok(input.length > PHOTO_THRESHOLD);
  const file = await preparePhoto(input, "image/jpeg");
  assert.equal(file.mime, "image/jpeg");
  assert.ok(file.data.length < input.length);
  const image = await sharp(file.data).metadata();
  assert.equal(image.width, 960);
  assert.equal(image.height, 1920);
  assert.equal(image.orientation, undefined);
});

test("decoder failure preserves original bytes", async () => {
  const input = Buffer.alloc(PHOTO_THRESHOLD + 1);
  assert.equal((await preparePhoto(input, "image/jpeg")).data, input);
});
