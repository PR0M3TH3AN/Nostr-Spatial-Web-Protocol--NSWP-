import { isTestMap, type TestMap } from "./test-maps.js";
import {packChanged, type PageReuse} from "./page-reuse.js";
import { PREVIEW_LIMITS, WORLD_FILE_LIMITS, fileAt, hintProblem } from "@nswp/core";
import { addressesFor, learnFileHosts, ownHostsOnly } from "../../../packages/sdk/src/file-hosts.js";
import { worldSigner, type WorldSigner } from "nswp-sdk/three";
import { metadata, type Document } from "./library.js";
import { sha256Hex } from "./voxel/canonical.js";
import { unpackSpatial, decodeTiles, assemble, readRelease, RELEASE, SPATIAL, TREE, LAYERED, treeLeaves, TILED, split, type Pending, type Pin, type Release } from "./release-codec.js";

// No permanent extra thread on Quest. The worker exists only while (de)compressing a selected game.
function job<T>(input: unknown, fallback: () => Promise<T>, transfer: Transferable[] = [], later?: Promise<unknown>): Promise<T> {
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
      // Sent once it is there. A worker that has ended by then hears nothing.
      void later?.then((more) => worker.postMessage(more)).catch(() => fail("Cannot transfer game files."));
    } catch {
      fail("Cannot transfer game files.");
    }
  });
}

import {tilePlan,type Focus} from "./voxel/residency.js";
// Releasing the previous landing's pinned pages can revisit the same
// immutable revision and focus. Keep only its last plan, including seams.
const plans=new WeakMap<Document["recipe"],{focus:Focus;tiles:ReturnType<typeof tilePlan>}>();
export async function regionTiles(recipe:Document["recipe"],focus:Focus,changed:boolean){
  const prior=plans.get(recipe);
  if(prior && prior.focus.x===focus.x && prior.focus.z===focus.z && prior.focus.radius===focus.radius && prior.focus.minSpan===focus.minSpan && prior.focus.far===focus.far)return prior.tiles;
  // A new spatial revision invalidates the channel and foundation index.
  // Build its quadtree away from XR. Avoid worker startup on ordinary steps.
  const tiles=changed ? await job({terrain:recipe,focus},async()=>tilePlan(recipe,[focus])) : tilePlan(recipe,[focus]);
  plans.set(recipe,{focus:{...focus},tiles});
  return tiles;
}

import { bedsFrom } from "./beds-ahead.js";
/** The beds of this world's water, cut off the page. Undefined where that doesn't work or takes too long: then the page cuts them itself. */
export async function bedsAhead(recipe: Document["recipe"]) {
  const late = new Promise<undefined>((done) => setTimeout(done, 1500));
  const sent = await Promise.race([job<Parameters<typeof bedsFrom>[0] | undefined>({ beds: recipe }, async () => undefined), late]).catch(() => undefined);
  return sent && bedsFrom(sent);
}

import { restoreBed } from "./voxel/field.js";
import { Landscape } from "./landscape.js";
import type { WorkerCover } from "./region-cover.js";
import type { ShoreGround } from "./voxel/shore-ground.js";
import { publishes } from "./saving-test.js";
/** With `shore`, the ground of the shore that is being read, the whole shore comes with it. */
export async function regionCover(recipe: Document["recipe"],packPlants=false,shore?:Promise<ShoreGround|undefined>):Promise<WorkerCover|undefined>{
  const s=recipe.studio;
  if(typeof Worker==="undefined"||!s||s.motion?.ground===false||s.blocks.some(b=>b.sketch)||
    !s.marks?.some(m=>m.kind==="forest")&&!s.plants?.length)return;
  const prepared=await job<WorkerCover>({cover:recipe,packPlants,shore:!!shore},()=>Promise.reject(Error("Worker unavailable.")),[],shore?.then(shoreGround=>({shoreGround})));
  Landscape.restore(prepared.plan);
  restoreBed(recipe,prepared.bed);
  return prepared;
}

export function prepareParts(doc: Document, tiled=false, reuse?:PageReuse) {
  if(reuse && tiled && doc.recipe.boundsMm[3]>=160000)
    return reuse.review(doc.info.world,previous=>job({doc,tiled,previous},
      ()=>packChanged(previous,pack=>split(doc,tiled,pack))));
  return job({doc,tiled},()=>split(doc,tiled));
}

export function releaseOf(doc: Document, parts: Pin[]) {
  const { event, address, ...info } = metadata(doc.info);
  if(parts[0]?.layered || parts.some(p=>p.slot==="branch"))
    return readRelease({format:parts[0].layered?LAYERED:TREE,info,parts:parts.filter(p=>p.slot!=="tile")});
  return readRelease({ format: parts[0]?.slot==="scene"?SPATIAL:parts[0]?.slot==="base"?TILED:RELEASE, info, parts });
}

type Ask=Pick<Pin,"hash"|"bytes">;
// Bound actual streamed bytes even if the server omits Content-Length or uses content encoding.
// Null when a whole answer came but isn't this file. Throws where none came: no network, out of time, called off.
async function ask(url:string, part:Ask, signal:AbortSignal, cache:RequestCache, bounded:boolean): Promise<Uint8Array | null> {
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache,
    signal,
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
  if (!at || (!bounded && at !== part.bytes)) return null;
  const bytes = body.subarray(0, at);
  return (await sha256Hex(bytes)) === part.hash ? bytes : null;
}

// A piece is named by its hash, so a copy the browser kept is as good as the server's, once checked. A kept copy that
// is damaged, or a kept "not found", is asked for once more, past the cache. Both asks share one time limit.
// `fresh` never looks in the cache: for saying that a public file is on its server now.
async function exact(url: string, part: Ask, signal?:AbortSignal, {example=false, bounded=false, fresh=false}={}): Promise<Uint8Array | null> {
  if (example ? !isTestMap(url.split("/")[1])||url!=="/"+url.split("/")[1]+"/"+part.hash||!/^[a-f0-9]{64}$/.test(part.hash) : hintProblem(url, part.hash)) return null;
  const limit = signal ? AbortSignal.any([signal,AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000);
  try {
    if (fresh) return await ask(url, part, limit, "no-store", bounded);
    return await ask(url, part, limit, "force-cache", bounded) ?? await ask(url, part, limit, "reload", bounded);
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

// Local atlas placeholders still pass the general Blossom hint rules.
// Never offer their hashes to mirrors, even when a signed branch lists one.
export function publicFile(url:string){
  if(new URL(url).hostname.endsWith(".invalid"))throw Error("Local district files cannot be shared.");
}

// Atlas edges pin a digest. The byte limit is fixed by the atlas format.
export async function readBounded(hash:string, hint:string, limit:number, signal?:AbortSignal, fresh=false){
  publicFile(hint);
  for(const url of addressesFor(hash,hint)){
    signal?.throwIfAborted();
    const body=await exact(url,{hash,bytes:limit},signal,{bounded:true,fresh});
    if(body)return body;
  }
  throw Error("Cannot verify district index.");
}

export async function readPin(p:Pin,signal?:AbortSignal,fresh=false){
  publicFile(p.url);
  for(const url of addressesFor(p.hash,p.url)){
    signal?.throwIfAborted();
    const body=await exact(url,p,signal,{fresh});
    if(body)return body;
  }
  throw Error("Cannot verify "+p.slot+". Check file hosts or try the previous release.");
}

// Before an author signs: is every file really on a server now?
export const readPublicPin=(p:Pin,signal?:AbortSignal)=>readPin(p,signal,true);

// Limit concurrent downloads, including retries. An invalid part cancels its siblings.
const LANES=4;
export async function readPins(parts:Pin[],signal?:AbortSignal,reader=readPin){
  const stop=new AbortController();
  const request=signal ? AbortSignal.any([signal,stop.signal]) : stop.signal;
  const bodies:Uint8Array[]=[];
  let next=0;
  async function lane(){
    while(next<parts.length){
      // Not every reader minds the signal: ask for nothing more once one has failed.
      request.throwIfAborted();
      const i=next++;
      bodies[i]=await reader(parts[i],request);
    }
  }
  try{await Promise.all(Array.from({length:LANES},lane));}
  finally{stop.abort();}
  return bodies;
}

// The bundled benchmark uses the same checks and scheduling without consulting
// the visitor's Blossom mirrors. A public release never enters this path.
const readTestMap=(map:TestMap)=>async(p:Pin,signal?:AbortSignal)=>{
  const path="/"+map+"/"+p.hash;
  // Local previews may run on loopback. Use same-origin paths exclusively.
  const body=await exact(path,p,signal,{example:true});
  if(!body)throw Error("Benchmark file unavailable.");
  return body;
};
export const readExample:Readonly<Record<TestMap,(p:Pin,signal?:AbortSignal)=>Promise<Uint8Array>>>={bellwater640:readTestMap("bellwater640"),"palmbay640-2":readTestMap("palmbay640-2")};

export function decodeSpatial(parts:Pin[],bodies:Uint8Array[]){
  return job({spatial:true,parts,bodies},()=>unpackSpatial(parts,bodies),bodies.map(b=>b.buffer));
}

export function decodePages(seed:number,parts:Pin[],bodies:Uint8Array[]){
  return job({seed,parts,bodies},()=>decodeTiles(seed,parts,bodies),bodies.map(b=>b.buffer));
}

export async function openRelease(release: Release,signal?:AbortSignal,reader=readPin) {
  const index = readRelease(release);
  await prepareHosts();
  const bodies=await readPins(index.parts,signal,reader);
  if(index.format===TREE||index.format===LAYERED)bodies.push(...await readPins(await treeLeaves(index,bodies),signal,reader));
  return assembleParts(index,bodies);
}

export function assembleParts(index:Release,bodies:Uint8Array[]){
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
    (await exact(previous.url, pin, undefined, {fresh:true}))
  ) {
    check();
    return { ...pin, url: previous.url };
  }
  check();
  const url=await savePublicFile(pin,body,signer,check);
  return {...pin,url};
}

export async function savePublicFile(
  pin: Pick<Pin,"hash"|"bytes"> & {slot:Pin["slot"]|"atlas"|"webp"|"mp4"|"webm"}, body: Uint8Array,
  signer: Pick<WorldSigner, "saveFile" | "pubkey" | "vr">, check:()=>void,
){
  publishes();
  check();
  const json=pin.slot==="atlas";
  const media=pin.slot==="webp" || pin.slot==="mp4" || pin.slot==="webm";
  const result = await signer.saveFile({
    name: "forge-" + pin.slot + "-" + pin.hash.slice(0, 12) + (media ? "."+pin.slot : json ? ".json" : ".gz"),
    type: media ? pin.slot==="webp" ? "image/webp" : "video/"+pin.slot : json ? "application/json" : "application/gzip",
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
    if (await exact(url, pin, undefined, {fresh:true})) {
      check();
      return url;
    }
  }
  throw Error("Public file could not be verified. Check BitLogin Files before retrying. No post sent.");
}

// Read each original public URL, one at a time. A working mirror does not
// excuse a broken link in an announcement.
export async function verifyDoorMedia(d:import("./door-details.js").DoorDetails, check=()=>{}) {
  for (const file of [...d.previews,...d.media]) {
    check();
    const bytes = file.type==="pano" || file.type==="pano-soft" ? PREVIEW_LIMITS[file.type].bytes :
      file.type==="mp4" || file.type==="webm" ? WORLD_FILE_LIMITS.video.bytes : WORLD_FILE_LIMITS.picture.bytes;
    if (!addressesFor(file.sha256,file.url).includes(file.url) ||
        !await exact(file.url,{hash:file.sha256,bytes},undefined,{bounded:true,fresh:true}))
      throw Error("Could not verify public door media. Check Files before publishing.");
    check();
  }
}
