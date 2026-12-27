// Node entry for the paced guard check. Use the page worker's exact protocol.
import { parentPort } from "node:worker_threads";
import { tsImport } from "tsx/esm/api";

globalThis.self = {postMessage:(data,options) => parentPort.postMessage(data,options.transfer)};
await tsImport("../sites/forge/src/light-worker.ts",import.meta.url);
parentPort.on("message",data => self.onmessage({data}));
