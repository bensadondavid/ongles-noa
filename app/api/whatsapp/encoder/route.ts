import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Serve the package's standalone AudioWorklet on the same origin, without bundling it into the UI.
export const dynamic = "force-static";

export async function GET() {
  const source = await readFile(
    join(process.cwd(), "node_modules/opus-recorder/dist/encoderWorker.min.js"),
    "utf8",
  );
  return new Response(source, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
