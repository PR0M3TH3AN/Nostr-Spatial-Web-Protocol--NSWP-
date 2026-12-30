import { farBook, farIds } from "./far-sheet.js";
import { farSliced, farTake, farVan } from "./far-bake.js";
import { fieldPartyAssets } from "./vehicle-tour-assets.js";

const farQueue = new MessageChannel();
const farPause = () =>
  new Promise<void>((resolve) => {
    farQueue.port1.onmessage = () => resolve();
    farQueue.port2.postMessage(0);
  });

async function farPrepare() {
  const book = farBook();
  for (let i = 0; i < farIds.length; i++) {
    const { body, timing } = await farTake(i, book, farPause);
    const transfer = body.figure.levels.flatMap((l) => Object.values(l).map((a) => a.buffer as ArrayBuffer));
    self.postMessage({ body, timing }, { transfer: [...transfer, body.poses.buffer] });
    await farPause();
  }
  const spec = fieldPartyAssets.far;
  const reply = await fetch("./field-party-07/" + spec.filename, {
    credentials: "omit",
    redirect: "error",
    mode: "same-origin",
  });
  if (!reply.ok) throw Error("No survey van in this build");
  const pack = await reply.blob();
  if (pack.size !== spec.compressed) throw Error("Unexpected survey van pack");
  const reader = pack.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const bytes = new Uint8Array(spec.bytes);
  let at = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes.set(value, at);
    at += value.length;
  }
  if (at !== spec.bytes) throw Error("Incomplete survey van");
  const timing = { name: "van", setup: 0, work: 0, longest: 0, slices: 0, wall: 0 };
  const van = await farSliced(farVan(bytes.buffer, book), farPause, timing);
  self.postMessage({ book, van, timing }, { transfer: [book.paint.buffer, book.face.buffer, bytes.buffer] });
}
self.onmessage = () => farPrepare().catch((error) => self.postMessage({ error: String(error) }));
