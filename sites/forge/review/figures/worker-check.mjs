// Exercise the worker bundle in one Node worker. No browser, network or dist.
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["sites/forge/src/mesh/worker.ts"],
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
});
const shim = `
import {parentPort} from "node:worker_threads";
globalThis.self={postMessage:(msg,options)=>parentPort.postMessage(msg,options?.transfer)};
parentPort.on("message", data => self.onmessage({data}));
`;
const worker = new Worker(
  new URL("data:text/javascript;base64," + Buffer.from(shim + bundle.outputFiles[0].text).toString("base64")),
);
let id = 0;
async function send(...request) {
  const response = once(worker, "message");
  worker.postMessage({ id: ++id, request });
  const [answer] = await response;
  assert.equal(answer.id, id);
  if (answer.error) throw Error(answer.error);
  return answer.result;
}
try {
  const packet = await send("run", [
    ["box", [0, 0, 0], [100, 100, 100]],
    ["name", "block"],
  ]);
  assert.equal(packet.buffers.index.length, 36);
  assert.equal(packet.buffers.normal.length, 72);
  assert.equal(packet.buffers.faceIds.length, 12);
  const wire = (await send("wire")).buffers;
  assert.equal(wire.index.length, 24);
  const drag = await send("drag", [
    ["select", { kind: "point", ids: [1] }],
    ["move", [0, 1, 0]],
  ]);
  assert.deepEqual([...drag.buffers.pointIds], [1]);
  assert.ok(Math.abs(drag.buffers.position[1] - wire.position[4] - 0.001) < 1e-7);
  await send("prepare");
  const hit = await send("ray", [0, 100, 0], [0, -1, 0], "face");
  const grow = [
    ["select", hit.selection],
    ["extrude", [0, 20, 0]],
  ];
  const preview = await send("preview", grow);
  assert.equal(preview.cage.points, 12);
  assert.equal((await send("state")).points, 8);
  assert.deepEqual((await send("run", grow)).buffers, preview.buffers);
  assert.equal((await send("touch", [0, 71, 0], 2, "face")).distance, 1);
  assert.equal(await send("undo"), true);
  await assert.rejects(
    send("run", [
      ["box", [0, 0, 0], [1, 1, 1], [30, 30, 30]],
      ["modifier", ["smooth", 2]],
    ]),
    /20,000/,
  );
  assert.equal(await send("redo"), true);
  assert.equal((await send("state")).points, 12);
  console.log("Worker bundle passed run, preview, transfer, ray, touch, budget rollback and redo.");
} finally {
  await worker.terminate();
}
