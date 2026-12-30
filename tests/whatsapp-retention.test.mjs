import assert from "node:assert/strict";
import { test } from "node:test";
import { planRetention } from "../lib/whatsapp/retention.ts";

const now = new Date("2027-05-01T04:00:00Z");
function file(id, kind, days, mb = 1) {
  return {
    kind,
    path: "whatsapp/" + id,
    storedAt: new Date(now.getTime() - days * 86400000),
    bytes: mb * 1_000_000,
  };
}
test("all photos expire after seven complete days and captions are outside the deletion plan", () => {
  const files = [
    file("recent", "image", 6.999),
    file("opened", "image", 7),
    file("downloaded", "image", 7.001),
    file("voice", "audio", 8),
    file("document", "document", 9),
  ];
  assert.deepEqual(planRetention(files, now).paths, [
    "whatsapp/opened",
    "whatsapp/downloaded",
  ]);
});
test("never delete unrelated paths or a file without a verified storage date", () => {
  const image = file("image", "image", 100);
  for (const path of [
    "gallery/photo",
    "https://example.org/blob",
    "whatsapp/../x",
    "whatsapp/",
    "whatsapp/foo/bar",
    "whatsapp-other/1",
  ]) {
    assert.deepEqual(planRetention([{ ...image, path }], now).paths, []);
  }
  assert.deepEqual(
    planRetention([{ ...image, storedAt: null }], now).paths,
    [],
  );
});
test("low usage retains old audio", () => {
  assert.deepEqual(
    planRetention([file("voice", "audio", 130, 749)], now).paths,
    [],
  );
});
test("at 750 MB remove oldest eligible files first, including sent recordings, stopping at 600 MB", () => {
  const files = [
    file("video", "video", 93, 50),
    file("audio", "audio", 110, 80),
    file("sent/abc-123.ogg", "audio", 107, 70),
    file("recent", "document", 14, 550),
  ];
  assert.deepEqual(planRetention(files, now), {
    paths: ["whatsapp/audio", "whatsapp/sent/abc-123.ogg"],
    total: 750000000,
    remaining: 600000000,
  });
});
test("young files and recordings exactly 90 days old stay even above the threshold", () => {
  const files = [
    file("recent", "audio", 90, 750),
    file("new", "image", 2, 3),
    file("old", "video", 90.001, 4),
  ];
  assert.deepEqual(planRetention(files, now).paths, ["whatsapp/old"]);
});
test("the seven-day cleanup takes priority over deleting old recordings", () => {
  const files = [
    file("old", "audio", 100, 600),
    ...Array.from({ length: 50 }, (_, i) => file("photo-" + i, "image", 8, 3)),
  ];
  const result = planRetention(files, now);
  assert.equal(result.paths.length, 50);
  assert.equal(result.remaining, 600000000);
  assert(!result.paths.includes("whatsapp/old"));
});
