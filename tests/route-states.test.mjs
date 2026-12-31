import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as clients from "../lib/booking/client-search.ts";
import * as gallery from "../lib/gallery.ts";

// Exercise the real TSX without starting a server or creating an admin session.
function component(path, mocks = {}, exportName = "default") {
  const source = readFileSync(
    new URL("../app/" + path, import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  const load = createRequire(import.meta.url);
  runInNewContext(outputText, {
    exports,
    require: (name) => mocks[name] ?? load(name),
  });
  return exports[exportName];
}

test("dashboard announces loading and respects reduced motion", () => {
  const markup = renderToStaticMarkup(component("dashboard/loading.tsx")());
  assert.match(markup, /role="status"/);
  assert.match(markup, /motion-safe:animate-spin/);
});

test("dashboard offers recovery without displaying exception details", () => {
  let calls = 0;
  const tree = component("dashboard/error.tsx")({
    error: new Error("internal detail"),
    retry: () => calls++,
  });
  const markup = renderToStaticMarkup(tree);
  assert.doesNotMatch(markup, /internal detail/);
  assert.match(markup, /href="\/dashboard"/);
  const buttons = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (node.type === "button") buttons.push(node);
    visit(node.props.children);
  }
  visit(tree);
  assert.equal(calls, 0);
  buttons[0].props.onClick();
  assert.equal(calls, 1);
});

for (const locale of ["fr", "he", "en"]) {
  test("four ordered booking steps with one current step in " + locale, () => {
    const { booking } = JSON.parse(
      readFileSync(
        new URL("../messages/" + locale + ".json", import.meta.url),
        "utf8",
      ),
    );
    let path = "/appointments";
    const Progress = component(
      "../components/pages/BookingProgress.tsx",
      {
        "@/i18n/navigation": { usePathname: () => path },
        "next-intl": { useTranslations: () => (key) => booking[key] },
      },
      "BookingProgress",
    );
    assert.equal(Progress(), null);
    for (const [index, route] of [
      "/prestations",
      "/options",
      "/reservation",
      "/confirmation",
    ].entries()) {
      path = route;
      const step = index + 1;
      const markup = renderToStaticMarkup(Progress());
      assert.doesNotMatch(markup.replace(/<[^>]+>/g, ""), /[0-9]/);
      assert.ok(markup.includes(`scaleX(${step})`));
      const items = markup.match(/<li\b.*?<\/li>/g);
      assert.equal(items.length, 4);
      items.forEach((item, index) => {
        assert.equal(item.includes('aria-current="step"'), index + 1 === step);
        assert.ok(
          item.includes(booking["step" + (index + 1)].replace("&", "&amp;")),
        );
      });
    }
  });
}

test("planning only reads one client for an explicit WhatsApp selection", async () => {
  const reads = [];
  const catalog = { findMany: async () => [] };
  const Page = component("dashboard/page.tsx", {
    "@/lib/booking/client-search": clients,
    "@/lib/auth/verif-admin": { verifAdmin: async () => true },
    "@/components/pages/DashboardAvailability": "section",
    "@/components/dashboard-push-control": { DashboardPushControl: "aside" },
    "@/lib/data/prisma": {
      prisma: {
        prestations: catalog,
        options: catalog,
        user: {
          findFirst: async ({ where }) => {
            reads.push(where);
            return { id: where.id };
          },
        },
      },
    },
  });
  for (const clientId of [undefined, "", ["a"], "a".repeat(129)]) {
    await Page({ searchParams: Promise.resolve({ clientId }) });
  }
  assert.equal(reads.length, 0);
  const page = await Page({
    searchParams: Promise.resolve({ clientId: "chosen" }),
  });
  assert.equal(page.props.children[0].props.client.id, "chosen");
  assert.equal(reads.length, 1);
  assert.equal(reads[0].role, "CLIENT");
});

test("client search requires admin, rejects empty inputs and caps literal matches", async () => {
  let admin = false;
  const queries = [];
  const post = component(
    "api/dashboard/client-search/route.ts",
    {
      "@/lib/auth/require-admin": { requireAdmin: async () => admin },
      "@/lib/booking/client-search": clients,
      "@/lib/data/prisma": {
        prisma: {
          user: {
            findMany: async (args) => {
              queries.push(args);
              return [];
            },
          },
        },
      },
    },
    "POST",
  );
  const lookup = (query) => post({ json: async () => ({ query }) });
  assert.equal((await lookup("test")).status, 403);
  admin = true;
  for (const query of ["  ", 42, null, "t".repeat(121)])
    assert.equal((await lookup(query)).status, 400);
  assert.equal(queries.length, 0);
  const response = await lookup(" A_% ");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(queries[0].where.role, "CLIENT");
  assert.equal(queries[0].take, 6);
  assert.equal(queries[0].where.OR[0].name.contains, "A\\_\\%");
});

test("gallery reads one extra row to decide whether to offer another batch", async () => {
  const galleryPage = component(
    "../lib/data/gallery.ts",
    {
      "@/lib/gallery": gallery,
      "@/lib/data/prisma": {
        prisma: {
          image: {
            findMany: async ({ skip, take }) =>
              Array.from({ length: 7 }, (_, id) => ({ id })).slice(
                skip,
                skip + take,
              ),
          },
        },
      },
    },
    "galleryPage",
  );
  const get = component(
    "api/gallery/route.ts",
    { "@/lib/data/gallery": { galleryPage } },
    "GET",
  );
  const load = (skip) =>
    get({ nextUrl: new URL("https://example.invalid/?skip=" + skip) });
  for (const offset of ["-1", "NaN", "1.5", "100000"])
    assert.equal((await load(offset)).status, 400);
  const first = await (await load(0)).json();
  assert.equal(first.images.length, 6);
  assert.equal(first.hasMore, true);
  assert.deepEqual(await (await load(6)).json(), {
    images: [{ id: 6 }],
    hasMore: false,
  });
});
