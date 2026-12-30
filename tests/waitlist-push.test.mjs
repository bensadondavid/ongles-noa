import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { waitlistPush } from "../lib/push/waitlist.ts";

test("waitlist pushes reuse a stable tag and open the requested day only", async () => {
  const payload = waitlistPush("example", "2027-01-15", 240);
  assert.equal(payload.tag, "waitlist-example");
  assert.match(payload.body, /15 janvier · 4 h/);
  let result, opened, task;
  const handlers = {};
  runInNewContext(
    readFileSync(new URL("../public/push-sw.js", import.meta.url), "utf8"),
    {
      URL,
      self: {
        addEventListener: (name, fn) => (handlers[name] = fn),
        registration: {
          showNotification: async (_, options) => {
            result = options;
          },
        },
      },
      clients: {
        matchAll: async () => [],
        openWindow: async (url) => {
          opened = url;
        },
      },
    },
  );
  const waitUntil = (p) => {
    task = p;
  };
  for (const [url, expected] of [
    [payload.url, "/dashboard/messages?waitlist=2027-01-15"],
    ["/dashboard/messages", "/dashboard/messages"],
    ["https://invalid.example/", "/dashboard"],
    [payload.url + "&extra=1", "/dashboard"],
  ]) {
    handlers.push({ data: { json: () => ({ ...payload, url }) }, waitUntil });
    await task;
    handlers.notificationclick({
      notification: { data: result.data, close() {} },
      waitUntil,
    });
    await task;
    assert.equal(opened, expected);
  }
});
