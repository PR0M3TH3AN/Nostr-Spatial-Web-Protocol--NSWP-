// Node adapter exercises the same entry and ArrayBuffer transfer list.
// node --import tsx figure-review/worker-figures.mjs
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import assert from "node:assert/strict";
import { register } from "tsx/esm/api";
if (!isMainThread) {
  register();
  globalThis.self = { postMessage: (value, { transfer }) => parentPort.postMessage(value, transfer) };
  await import("../sites/forge/src/figure-worker.ts");
  parentPort.once("message", (data) => self.onmessage({ data }));
} else {
  const { catalogue, prepareFigure, figure } = await import("../sites/forge/src/figure-index.ts");
  function start() {
    const worker = new Worker(new URL(import.meta.url));
    return {
      set onmessage(fn) {
        worker.once("message", (data) => fn({ data }));
      },
      set onerror(fn) {
        worker.once("error", fn);
      },
      postMessage(id) {
        worker.postMessage(id);
      },
      terminate() {
        worker.terminate();
      },
    };
  }
  for (const id of catalogue) {
    const f = await prepareFigure(id, start);
    assert.equal(f, figure(id));
    assert.equal(await prepareFigure(id, () => assert.fail("Already cached")), f);
    assert.equal(f.levels.length, 3);
    for (const l of f.levels) assert.ok(l.index.byteLength > 0 && l.normal.length === l.position.length);
    console.log(
      id,
      f.levels.map((l) => l.index.length / 3),
      "transferred",
    );
  }
}
