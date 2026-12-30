import { afterEach, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, prepareForWorld } from "@nswp/core";
import { woodland } from "../woodland.mjs";
import { woodlandDive } from "../src/dive.js";
import { checked, thumbnail, type Document } from "../src/library.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { eventRef, inspectPost, openPost, publicNote, resolveWorld, share, storageSize } from "../src/cloud.js";
import { scan } from "../src/discovery.js";
import { assemble, readRelease } from "../src/release-codec.js";
import { openRelease, prepareParts, releaseOf, savePart } from "../src/release.js";
import * as hosts from "../../../packages/sdk/src/file-hosts.js";
import * as relays from "../../../packages/sdk/src/relay-book.js";

const key = crypto.getRandomValues(new Uint8Array(32)),
  pubkey = getPublicKey(key);
const origin = "https://forge.bitblocks.network",
  host = "https://files.example.org/";
const sign = (note: Awaited<ReturnType<typeof publicNote>>, when = 1700000000) =>
  finalizeEvent(prepareForWorld(note, origin, when)!, key);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function dive(): Promise<Document> {
  const base = checked(woodland());
  woodlandDive(base.studio!);
  const recipe = checked(base);
  return {
    recipe,
    info: {
      name: "Woodland Dive",
      world: "7".repeat(24),
      root: await stateRoot(recipe),
      seed: recipe.seed,
      count: recipe.edits.length,
      parent: null,
      thumb: thumbnail([], recipe),
      date: 1700000000000,
    },
  };
}
async function fixture(input?: Document) {
  const game = input ?? (await dive()),
    parts = await prepareParts(game);
  const pins = parts.map(({ body, ...pin }) => ({ ...pin, url: host + pin.hash }));
  const files = new Map(parts.map((p) => [host + p.hash, p.body]));
  const get = vi.fn(async (url: string) =>
    files.has(url) ? new Response(files.get(url)) : new Response(null, { status: 404 }),
  );
  vi.stubGlobal("fetch", get);
  const saveFile = vi.fn(
    async (file: {
      bytes: Uint8Array;
    }): Promise<{ name: string; size: number; private: boolean; url: string | null } | null> => ({
      private: false,
      size: file.bytes.length,
      url: host + parts.find((p) => p.body === file.bytes)!.hash,
      name: "game.gz",
    }),
  );
  const signer = {
    pubkey,
    state: "unlocked" as const,
    guest: false,
    device: false,
    vr: [] as "files"[],
    saveFile,
    sign: vi.fn(async (note: Parameters<typeof sign>[0]) => sign(note)),
    open: vi.fn(),
    find: vi.fn(),
    save: vi.fn(),
  };
  const event = sign(await publicNote(game, undefined, pins));
  return { game, parts, pins, get, files, signer, event };
}

it("keeps Woodland Dive inline by default and never fetches a public file to browse an index", async () => {
  // Whether it was taken down is asked when it is opened: nobody says so.
  vi.spyOn(relays, "askOwn").mockResolvedValue({ own: [], relays: {}, state: "found", events: [] });
  const { game, event, get } = await fixture();
  expect(await openPost(sign(await publicNote(game)))).toEqual(game);
  const rows = await scan([event], [], () => true);
  expect(rows[0]).toMatchObject({ name: game.info.name, category: "Blossom", root: game.info.root });
  expect(get).not.toHaveBeenCalled();
  expect(await rows[0].read()).toEqual(game);
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    }),
  );
});

it("signs only after verifying public files and reopens the exact post through a local relay double", async () => {
  const { game, pins, signer, event, get } = await fixture();
  vi.spyOn(relays, "askOwn").mockResolvedValue({ own: [], events: [event], relays: {}, state: "found" });
  // A copy the browser kept doesn't show that the file is still on its server.
  const asked = () => get.mock.calls.map(([url, init]: unknown[]) => [url, (init as RequestInit).cache]);
  let before: unknown[] = [];
  signer.sign.mockImplementationOnce(async (note) => { before = asked(); return sign(note); });
  const sent = vi.spyOn(relays, "sendWell").mockResolvedValue({ took: 1, relays: [], own: 0 });
  expect(await share(game, signer, undefined, pins)).toMatch(/^nevent1/);
  expect(sent.mock.calls[0][0].id).toBe(event.id);
  expect(before).toEqual(pins.map((p) => [p.url, "no-store"]));
  expect(signer.sign).toHaveBeenCalledTimes(1);
});

it("does not republish terrain on a journal edit and still verifies its public copy", async () => {
  const { game, pins, parts, signer, get } = await fixture();
  game.recipe.studio!.game!.pieces.find((p) => p.label === "Field journal")!.label = "Dive log";
  game.info.root = await stateRoot(game.recipe);
  const changed = await prepareParts(game);
  expect(changed[0].hash).toBe(parts[0].hash);
  expect(changed[1].hash).not.toBe(parts[1].hash);
  expect(await savePart(changed[0], signer, () => true, pins[0])).toEqual(pins[0]);
  expect(get).toHaveBeenCalledOnce();
  expect(signer.saveFile).not.toHaveBeenCalled();
});

it("round trips an editable game beyond the inline cap", async () => {
  const game = await dive();
  let x = 87;
  const number = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) % 1000;
  for (let i = 0; i < 80; i++)
    game.recipe.edits.push({
      op: "dig",
      radiusMm: 250,
      id: game.recipe.edits.at(-1)!.id + 1,
      pointsMm: Array.from({ length: 50 }, () => [number(), 4000 + number(), number()]),
    });
  game.info.count = game.recipe.edits.length;
  game.info.root = await stateRoot(game.recipe);
  expect((await storageSize(game)).message).toBeNull();
  const { event } = await fixture(game);
  expect(await openPost(event)).toEqual(game);
});

it("rejects malformed references and signed identity mismatch before a fetch", async () => {
  const { game, pins, event, get } = await fixture();
  await expect(inspectPost({ ...event, content: "wrong" })).rejects.toThrow();
  const bad = await publicNote(game, undefined, pins);
  bad.tags.find((t) => t[0] === "x")![1] = "b".repeat(64);
  await expect(openPost(sign(bad))).rejects.toThrow();
  const index = releaseOf(game, pins);
  for (const update of [
    { url: "https://localhost/" + pins[0].hash },
    { url: pins[0].url + "?token=x" },
    { bytes: -1 },
    { decoded: 1024 * 1024 },
    { slot: "script" },
    { hash: "0".repeat(64) },
  ]) {
    expect(() => readRelease({ ...index, parts: [{ ...pins[0], ...update }, pins[1]] })).toThrow();
  }
  expect(() => readRelease({ ...index, parts: [...pins, pins[1]] })).toThrow();
  expect(get).not.toHaveBeenCalled();
});

it("bounds decompression, checks the final root and refuses incomplete or altered content before signing", async () => {
  const { game, pins, parts, files, signer } = await fixture();
  const index = releaseOf(game, pins),
    bodies = parts.map((p) => p.body);
  await expect(assemble(index, bodies.slice(1))).rejects.toThrow();
  await expect(assemble({ ...index, info: { ...index.info, root: "0".repeat(64) } }, bodies)).rejects.toThrow(/hash/);
  index.parts[0].decoded--;
  await expect(assemble(index, bodies)).rejects.toThrow(/budget/);
  for (const body of [new Uint8Array(parts[0].bytes), new Uint8Array(parts[0].bytes + 1), undefined]) {
    if (body) files.set(pins[0].url, body);
    else files.delete(pins[0].url);
    await expect(share(game, signer, undefined, pins)).rejects.toThrow(/verify terrain/);
  }
  expect(signer.sign).not.toHaveBeenCalled();
});

it("accepts only a verified public return, including a URL-less VR save on the creator's own host", async () => {
  const { parts, pins, signer, get } = await fixture();
  const p = parts[0],
    save = () => savePart(p, signer, () => true);
  signer.saveFile.mockResolvedValueOnce(null);
  await expect(save()).rejects.toThrow(/not confirmed/);
  const result = { private: true, size: p.bytes, url: pins[0].url, name: "terrain.gz" };
  signer.saveFile.mockResolvedValueOnce(result);
  await expect(save()).rejects.toThrow(/not confirmed/);
  await expect(savePart(p, signer, () => false)).rejects.toThrow(/changed/);
  expect(get).not.toHaveBeenCalled();
  expect(await save()).toEqual(pins[0]);
  signer.vr = ["files"];
  vi.spyOn(hosts, "learnFileHosts").mockResolvedValue([host]);
  signer.saveFile.mockResolvedValueOnce({ ...result, private: false, url: null });
  expect(await save()).toEqual(pins[0]);
  expect(signer.saveFile).toHaveBeenCalledWith(expect.objectContaining({ private: false, bytes: p.body }));
});

it("honours own-hosts-only and recovers identical bytes from an eligible mirror", async () => {
  const { game, pins, files, get } = await fixture();
  hosts.setOwnHostsOnly(true);
  try {
    for (const p of pins) files.set(hosts.fileHosts()[0] + p.hash, files.get(p.url)!);
    expect(await openRelease(releaseOf(game, pins))).toEqual(game);
    expect(get.mock.calls.every(([url]) => !url.startsWith(host))).toBe(true);
  } finally {
    hosts.setOwnHostsOnly(false);
  }
});

it("falls back to a pinned post when the latest Blossom release is missing", async () => {
  const { game, signer, event, files } = await fixture();
  const earlier = sign(await publicNote(game), event.created_at - 1);
  const ref = eventRef(earlier.id, pubkey, 1);
  const reply = { own: [], relays: {}, state: "found" as const };
  // The post by its id, whether it was taken down, and newer ones.
  vi.spyOn(relays, "askOwn").mockImplementation(async (f) => ({ ...reply, events: f.ids ? [earlier] : f.kinds?.includes(5) ? [] : [event] }));
  files.clear();
  expect(await resolveWorld(ref, signer, true)).toEqual(game);
});

it("will not sign a review that changed during file verification", async () => {
  const { game, signer, pins } = await fixture();
  await expect(share(game, signer, undefined, pins, () => false)).rejects.toThrow(/changed/);
  expect(signer.sign).not.toHaveBeenCalled();
});

it("publishes only approved public atlas nodes and reads just the selected signed path",async()=>{
  const {stageAtlas,signedAtlas,remoteAtlas}=await import("../src/atlas-network.js");
  const {newRecipe}=await import("../src/voxel/recipe.js");
  const {sha256Hex}=await import("../src/voxel/canonical.js");
  const {exactPublicEvent,postAtlas}=await import("../src/cloud.js");
  const {files,signer,get}=await fixture();
  const districts=await Promise.all([-1,0,1].map(async x=>{
    const recipe=newRecipe(7,640);
    const at:[number,number]=[x,0];
    recipe.district=at;
    const {files:district,event}=await fixture({recipe,info:{
      world:String(x+2).repeat(24),root:await stateRoot(recipe),seed:7,count:0,date:1,parent:null,
      thumb:thumbnail([],recipe),name:"Public district"
    }});
    for(const [url,body] of district)files.set(url,body);
    return {at,event,ref:eventRef(event.id,pubkey,1)};
  }));
  vi.stubGlobal("fetch",get);
  const stage=await stageAtlas(pubkey,districts);
  const check=vi.fn();
  expect(signer.saveFile).not.toHaveBeenCalled();
  await expect(stage.review(check)).rejects.toThrow(/Finish/);
  signer.saveFile.mockImplementation(async({bytes})=>{
    const url=host+await sha256Hex(bytes)+".json";
    files.set(url,bytes);
    return {url,name:"index.json",size:bytes.length,private:false};
  });
  while(stage.progress[0]<stage.progress[1])await stage.save(signer,check);
  // A file disappears while the author approves the atlas nodes. Keep
  // the signed selection frozen, even if the UI later changes its copy.
  const {release}=await inspectPost(districts[0].event);
  const url=release!.parts[0].url, terrain=files.get(url)!;
  files.delete(url);
  await expect(stage.review(check)).rejects.toThrow(/verify terrain/);
  expect(signer.sign).not.toHaveBeenCalled();
  files.set(url,terrain);
  districts[0].event.tags.length=0;
  get.mockClear();
  const note=await stage.review(check);
  expect(get.mock.calls.length).toBeGreaterThan(stage.progress[1]);
  expect(get.mock.calls.every(([,init]:unknown[])=>(init as RequestInit).cache==="no-store")).toBe(true);
  const event=sign(note);
  const reply={own:[],relays:{},state:"found" as const,events:[event]};
  vi.spyOn(relays,"askOwn").mockResolvedValue(reply);
  const send=vi.spyOn(relays,"sendWell").mockResolvedValue({took:1,relays:[],own:0});
  await expect(postAtlas(note,signer,()=>false)).rejects.toThrow(/changed/);
  signer.sign.mockImplementationOnce(async input=>{
    const template=prepareForWorld(input,origin,1700000000)!;
    return finalizeEvent({...template,tags:[...template.tags,["nswp:world",origin]]},key);
  });
  await expect(postAtlas(note,signer,()=>true)).rejects.toThrow(/signed Forge atlas/);
  expect(send).not.toHaveBeenCalled();
  const ref=await postAtlas(note,signer,()=>true);
  expect(send).toHaveBeenCalledTimes(1);
  const signed=await exactPublicEvent(ref);
  get.mockClear();
  const link=signedAtlas(signed);
  expect(link.at).toEqual([-1,0]);
  expect(()=>signedAtlas(sign({...note,tags:[...note.tags,note.tags[1]]}))).toThrow();
  expect(()=>signedAtlas({...signed,content:"altered"})).toThrow();
  expect(()=>remoteAtlas({...link,url:"https://forge-local.invalid/"+link.root})).toThrow();
  expect(get).not.toHaveBeenCalled();
  const atlas=remoteAtlas(link);
  expect((await atlas.get(1,0))?.info.world).toBe("3".repeat(24));
  expect(get.mock.calls.length).toBeLessThan(stage.progress[1]);
  expect(await atlas.get(1,1)).toBeUndefined();
  files.set(link.url,new Uint8Array(33793));
  await expect(remoteAtlas(link).get(0,0)).rejects.toThrow(/verify/);
  await expect(stage.review(check)).rejects.toThrow(/verify/);
});

it("round trips the signed spawn previews and gallery without following remote hints on discovery",async()=>{
  const {doorDetails}=await import("../src/door-details.js");
  const {DoorDraft}=await import("../src/door-draft.js");
  const {defaults}=await import("../src/policy.js");
  const game=await dive();
  const pins=await prepareParts(game);
  const media=(n:string,width:number,height:number)=>({url:host+n.repeat(64),sha256:n.repeat(64),width,height});
  const details={
    summary:"Through the forest", description:"Walk from the valley to the lake.",
    previews:[{...media("1",2048,1024),type:"pano"},{...media("2",256,128),type:"pano-soft"}],
    media:[{...media("3",1200,800),type:"webp",alt:"The trail"},{...media("4",1280,720),type:"webm",alt:"River walk"}],
  } as const;
  const ask=vi.fn();
  vi.stubGlobal("fetch",ask);
  const note=await publicNote(game,game.recipe.studio?.visitors??defaults,
    pins.map(({body,...p})=>({...p,url:host+p.hash})),{...details,previews:[...details.previews],media:[...details.media]});
  const event=sign(note);
  const restored=doorDetails(event);
  expect(restored).toEqual(details);
  expect((await scan([event],[],()=>true))[0]?.details).toEqual(details);
  expect(ask).not.toHaveBeenCalled();
  const same=new DoorDraft(restored,true);
  expect(same.details()).toEqual(details);
  const changed=new DoorDraft(restored,false);
  expect(changed.ready).toBe(false);
  expect(changed.media).toEqual(details.media);
  expect(()=>changed.details()).toThrow();
  expect(()=>doorDetails({tags:[...note.tags,["summary","extra"]]})).toThrow();
  const altered=structuredClone(note);
  altered.tags.find(t=>t[0]==="media")![1]=host+"0".repeat(64);
  expect(()=>doorDetails(altered)).toThrow();
});

it("refuses private files, altered bytes and stale revisions before requesting a door signature", async () => {
  const { signer, game, pins, files } = await fixture();
  const { defaults } = await import("../src/policy.js");
  const { DoorDraft } = await import("../src/door-draft.js");
  const { sha256Hex } = await import("../src/voxel/canonical.js");
  const { savePublicFile } = await import("../src/release.js");
  const data = new Uint8Array([1, 2, 3]);
  const hash = await sha256Hex(data), url = host + hash;
  const pin = {slot:"webp" as const, hash, bytes:data.length};
  signer.saveFile.mockResolvedValueOnce({name:"p.webp",size:data.length,url,private:true});
  await expect(savePublicFile(pin,data,signer,()=>{})).rejects.toThrow(/not confirmed/);
  expect(signer.saveFile).toHaveBeenCalledWith(expect.objectContaining({private:false,type:"image/webp"}));
  const draft = new DoorDraft();
  draft.summary = "The lake";
  draft.previews = [
    {type:"pano",width:2048,height:1024,url,sha256:hash},
    {type:"pano-soft",width:256,height:128,url,sha256:hash},
  ];
  const publish = (current:()=>boolean) => share(game,signer,game.recipe.studio?.visitors??defaults,pins,current,undefined,draft.details());
  files.set(url,new Uint8Array([1,2,4]));
  await expect(publish(()=>true)).rejects.toThrow(/verify public door media/);
  files.set(url,data);
  await expect(publish(()=>false)).rejects.toThrow(/Review/);
  expect(signer.sign).not.toHaveBeenCalled();
});

it("a friend's first link follows a second publication and the exact post still opens the first world", async () => {
  const { game, signer } = await fixture();
  const posts: ReturnType<typeof sign>[] = [];
  signer.sign.mockImplementation(async note => sign(note, 1700000000 + posts.length));
  vi.spyOn(relays, "sendWell").mockImplementation(async event => {
    posts.push(event);
    return { took: 1, relays: [], own: 0 };
  });
  vi.spyOn(relays, "askOwn").mockImplementation(async filter => ({
    state: "found" as const, own: [], relays: {},
    events: filter.kinds?.includes(5) ? [] : posts.filter(p => !filter.ids || filter.ids.includes(p.id)),
  }));
  const first = await share(game, signer);
  const next = structuredClone(game);
  next.recipe.studio!.game!.pieces.find(p => p.label === "Field journal")!.label = "Dive log";
  next.info.root = await stateRoot(next.recipe);
  next.info.date += 1000;
  expect(await share(next, signer)).not.toBe(first);
  const friend = { ...signer, guest: true };
  expect(await resolveWorld(first, friend, true)).toEqual(next);
  expect(await resolveWorld(first, friend)).toEqual(game);
});
