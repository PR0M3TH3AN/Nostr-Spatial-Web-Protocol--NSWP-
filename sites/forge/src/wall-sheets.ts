import * as T from "three";
// The pictures of the walls' close-up layer (surface-tiles.ts, close-tiles.ts), two ways. They are the same for everybody and never
// change, so the build makes them and the page fetches them, which is sooner on a headset than a few seconds of its own work beside
// everything else that a room needs as it opens. If they don't come, the device makes them after all: the two have nothing in common that could fail.
import { closeSheets, fineSheets, sheetBytes } from "./close-tiles.js";

/** The file's name in this build, or nothing where it has none. */
declare const __wallSheets: string;
/** All of them in one, packed. A wall without its close-up part doesn't look at the later ones. */
export const allSheets = fineSheets + closeSheets.length;
export type SheetWay = "fetched" | "made-here";
/** Why there are none, in fixed words. */
export type SheetFault = "not-fetched" | "not-made" | "too-late";
export class NoSheets extends Error { constructor(readonly fault: SheetFault) { super(fault); } }
/** How long each way may take, ms. */
export const sheetPatience: Record<SheetWay, number> = { fetched: 12_000, "made-here": 30_000 };

/** The ways there are here, the sooner one first. */
export const sheetWays = (): readonly SheetWay[] => (typeof __wallSheets !== "undefined" && __wallSheets ? ["fetched", "made-here"] : ["made-here"]);

async function fetched(stop: AbortSignal) {
  const reply = await fetch(new URL(__wallSheets, document.baseURI), { mode: "same-origin", credentials: "omit", redirect: "error", signal: stop });
  if (!reply.ok || !reply.body) throw Error("No such file.");
  return new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
function made(stop: AbortSignal) {
  return new Promise<Uint8Array>((done, fail) => {
    const worker = new Worker(new URL("./material-worker.js", document.baseURI), { type: "module" }), end = () => worker.terminate();
    stop.addEventListener("abort", end);
    worker.onerror = (e) => { e.preventDefault?.(); end(); fail(Error("The worker failed.")); };
    worker.onmessageerror = () => { end(); fail(Error("Its answer couldn't be read.")); };
    worker.onmessage = ({ data }: MessageEvent<Uint8Array>) => { end(); done(data); };
    worker.postMessage("close-walls");
  });
}

/** All sheets, or NoSheets. `stop` ends it without another word being needed. */
export function sheetsBy(way: SheetWay, stop: AbortSignal) {
  return new Promise<Uint8Array>((done, fail) => {
    const mine = new AbortController(), timer = setTimeout(() => end(new NoSheets("too-late")), sheetPatience[way]);
    const end = (what: Uint8Array | NoSheets) => {
      clearTimeout(timer);
      stop.removeEventListener("abort", stopped);
      mine.abort();
      if (what instanceof NoSheets) fail(what); else done(what);
    };
    const none = () => new NoSheets(way === "fetched" ? "not-fetched" : "not-made"), stopped = () => end(none());
    stop.addEventListener("abort", stopped);
    try {
      (way === "fetched" ? fetched : made)(mine.signal).then((data) => end(data instanceof Uint8Array && data.length === allSheets * sheetBytes ? data : none()), () => end(none()));
    } catch { end(none()); }
  });
}

export function sheetsOf(data:Uint8Array) {
  const sheet=new T.DataArrayTexture(data as Uint8Array<ArrayBuffer>,256,256,data.length/sheetBytes);
  sheet.wrapS=sheet.wrapT=T.RepeatWrapping;
  sheet.magFilter=T.LinearFilter;
  sheet.minFilter=T.LinearMipmapLinearFilter;
  sheet.generateMipmaps=sheet.needsUpdate=true;
  return sheet;
}
