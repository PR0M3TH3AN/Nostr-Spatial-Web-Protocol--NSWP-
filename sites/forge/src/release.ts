import { fileAt, hintProblem } from "@nswp/core";
import { addressesFor, learnFileHosts, ownHostsOnly } from "../../../packages/sdk/src/file-hosts.js";
import { worldSigner, type WorldSigner } from "nswp-sdk/three";
import { metadata, type Document } from "./library.js";
import { sha256Hex } from "./voxel/canonical.js";
import { decodeTiles, assemble, readRelease, RELEASE, TILED, split, type Pending, type Pin, type Release } from "./release-codec.js";

// No permanent extra thread on Quest. The worker exists only while (de)compressing a selected game.
function job<T>(input: unknown, fallback: () => Promise<T>, transfer: Transferable[] = []): Promise<T> {
  if (typeof Worker === "undefined") return fallback();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./release-worker.js", document.baseURI), { type: "module" });
    const timer = setTimeout(() => fail("Game file timed out."), 30000);
    function stop() {
      clearTimeout(timer);
      worker.terminate();
    }
    function fail(message: string) {
      stop();
      reject(Error(message));
    }
    worker.onerror = worker.onmessageerror = () => fail("Cannot process game files.");
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data.value);
    };
    try {
      worker.postMessage(input, transfer);
    } catch {
      fail("Cannot transfer game files.");
    }
  });
}

export const prepareParts = (doc: Document, tiled=false) => job({ doc, tiled }, () => split(doc,tiled));

export function releaseOf(doc: Document, parts: Pin[]) {
  const { event, address, ...info } = metadata(doc.info);
  return readRelease({ format: parts[0]?.slot==="base"?TILED:RELEASE, info, parts });
}

// Bound actual streamed bytes even if the server omits Content-Length or uses content encoding.
async function exact(url: string, part: Pick<Pin, "hash" | "bytes">, signal?:AbortSignal): Promise<Uint8Array | null> {
  if (hintProblem(url, part.hash)) return null;
  try {
    const res = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
    });
    if (!res.ok || !res.body || Number(res.headers.get("content-length")) > part.bytes) {
      await res.body?.cancel();
      return null;
    }
    const body = new Uint8Array(part.bytes),
      reader = res.body.getReader();
    let at = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (at + value.length > body.length) {
        await reader.cancel();
        return null;
      }
      body.set(value, at);
      at += value.length;
    }
    return at === part.bytes && (await sha256Hex(body)) === part.hash ? body : null;
  } catch {
    return null;
  }
}

export async function prepareHosts(){
  if (typeof window !== "undefined" && ownHostsOnly()) {
    const viewer = worldSigner();
    await learnFileHosts(viewer.state === "unlocked" && !viewer.guest ? viewer.pubkey : null);
  }
}

export async function readPin(p:Pin,signal?:AbortSignal){
  for(const url of addressesFor(p.hash,p.url)){
    signal?.throwIfAborted();
    const body=await exact(url,p,signal);
    if(body)return body;
  }
  throw Error("Cannot verify "+p.slot+". Check file hosts or try the previous release.");
}

// Limit concurrent downloads, including retries. An invalid part cancels its sibling.
export async function readPins(parts:Pin[],signal?:AbortSignal){
  const stop=new AbortController();
  const request=signal ? AbortSignal.any([signal,stop.signal]) : stop.signal;
  const bodies:Uint8Array[]=[];
  let next=0;
  async function lane(){
    while(next<parts.length){
      const i=next++;
      bodies[i]=await readPin(parts[i],request);
    }
  }
  try{await Promise.all([lane(),lane()]);}
  finally{stop.abort();}
  return bodies;
}

export function decodePages(seed:number,parts:Pin[],bodies:Uint8Array[]){
  return job({seed,parts,bodies},()=>decodeTiles(seed,parts,bodies),bodies.map(b=>b.buffer));
}

export async function openRelease(release: Release) {
  const index = readRelease(release);
  await prepareHosts();
  const bodies=await readPins(index.parts);
  return job(
    { release: index, bodies },
    () => assemble(index, bodies),
    bodies.map((b) => b.buffer),
  );
}

export async function savePart(
  part: Pending,
  signer: Pick<WorldSigner, "saveFile" | "pubkey" | "vr">,
  current: () => boolean,
  previous?: Pin,
): Promise<Pin> {
  const { body, ...pin } = part;
  const check = () => {
    if (!current()) throw Error("World or account changed. Review again.");
  };
  check();
  if (
    previous?.hash === pin.hash &&
    addressesFor(pin.hash, previous.url).includes(previous.url) &&
    (await exact(previous.url, pin))
  ) {
    check();
    return { ...pin, url: previous.url };
  }
  check();
  const result = await signer.saveFile({
    name: "forge-" + pin.slot + "-" + pin.hash.slice(0, 12) + ".gz",
    type: "application/gzip",
    bytes: body,
    private: false,
  });
  check();
  if (!result || result.private || result.size !== pin.bytes) throw Error("Public file save was not confirmed.");
  // Some VR signers return no URL. Only probe the author's own signed server list for a confirmed public save.
  const hosts =
    ownHostsOnly() || (!result.url && signer.vr.includes("files")) ? await learnFileHosts(signer.pubkey) : [];
  const urls = result.url
    ? [result.url]
    : signer.vr.includes("files")
      ? hosts.map((host) => fileAt(host, pin.hash))
      : [];
  for (const url of urls) {
    check();
    if (url.length > 500 || hintProblem(url, pin.hash) || !addressesFor(pin.hash, url).includes(url)) continue;
    if (await exact(url, pin)) {
      check();
      return { ...pin, url };
    }
  }
  throw Error("Public file could not be verified. Check BitLogin Files before retrying. No post sent.");
}
