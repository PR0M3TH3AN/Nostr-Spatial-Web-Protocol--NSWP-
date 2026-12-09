import { AVATAR_KIND, finalizeEvent, getPublicKey, LOOK_BUDGET, readGlb, readLookModel, withoutRequired, glbJson, encodeNaddr, type Filter, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { forgetFileHosts, setOwnHostsOnly } from "../src/file-hosts.js";
import { chooseLooks, worldDrawsModels, createLookModels, forgetModelsSwitch, lookBudget, ownLookNote, setShowsModels, showsModels } from "../src/look-models.js";
import { forgetRelays } from "../src/relay-book.js";
import { arriveWith, currentSettings, resetSettings } from "../src/settings.js";
import { tinyVrm } from "./tiny-vrm.js";

const GROVE = "https://grove.bitblocks.network/items/";
const KEY = sha256(utf8ToBytes("nswp look models test key"));
const me = getPublicKey(KEY);
const vrm = tinyVrm();
const sha = bytesToHex(sha256(vrm));
const network = (holds: Record<string, Uint8Array>) => {
  const asked: string[] = [];
  return { asked, fetchBytes: async (url: string) => (asked.push(url), holds[url] ?? null) };
};
const model = (o: Partial<{ url: string; sha256: string; height: number; format: "vrm" | "glb" }> = {}) => ({ url: `${GROVE}${sha}.vrm`, format: "vrm" as const, sha256: sha, height: 1.7, ...o });

beforeEach(() => {
  resetSettings();
  forgetFileHosts();
  forgetModelsSwitch();
  forgetRelays();
});

describe("a tiny VRM, made in code", () => {
  it("is read within a look's budget, with its joints and morphs counted", () => {
    const read = readGlb(vrm, LOOK_BUDGET);
    expect(read.ok).toBe(true);
    expect(read.ok && [read.count.joints, read.count.morphs]).toEqual([2, 2]);
  });
  it("is refused when it requires spring bones", () => {
    expect(readGlb(tinyVrm({ springBones: true }), LOOK_BUDGET)).toEqual({ ok: false, why: "needs-more" });
  });
  it("is handed to an engine with nothing on its required list, and nothing else changed", () => {
    const plain = withoutRequired(vrm)!;
    const json = glbJson(plain)!;
    expect(json.extensionsRequired).toBeUndefined();
    expect(json.extensionsUsed).toEqual(["VRMC_vrm"]);
    expect(readGlb(plain).ok).toBe(true);
    expect(withoutRequired(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe("people's own models, fetched and fitted", () => {
  it("is fetched by hash from a listed host, fitted to its height, feet on the floor, facing -z", async () => {
    const net = network({ [`${GROVE}${sha}.vrm`]: vrm });
    const looks = createLookModels({ fetchBytes: net.fetchBytes, viewer: () => null });
    const drawn = (await looks.object(model({ height: 2.2 })))!;
    expect(drawn).not.toBeNull();
    drawn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(drawn);
    expect(box.max.y - box.min.y).toBeCloseTo(2.2, 2);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(drawn.userData.lookHeight).toBe(2.2);
    // glTF faces +z; the kit draws everyone facing -z.
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(drawn.children[0]!.quaternion);
    expect(forward.z).toBeCloseTo(-1, 5);
    // The file says nothing of metal, which in a glTF means all metal: drawn as plain, or it would be black here.
    const metals: number[] = [];
    drawn.traverse((o) => void ((o as THREE.Mesh).isMesh && metals.push(((o as THREE.Mesh).material as THREE.MeshStandardMaterial).metalness)));
    expect(metals).toEqual([0]);
    // A second wearer of the same file gets a copy of their own, the file fetched once.
    const other = (await looks.object(model({ height: 1 })))!;
    expect(other).not.toBe(drawn);
    // Its bones its own: a skeleton shared within one wearer's copy (shareSkeletons) is never another wearer's, and
    // bending one wearer's head moves nothing of the other's.
    const skins = (o: THREE.Object3D) => {
      const all: THREE.SkinnedMesh[] = [];
      o.traverse((x) => (x as THREE.SkinnedMesh).isSkinnedMesh && all.push(x as THREE.SkinnedMesh));
      return all;
    };
    const [mine, theirs] = [skins(drawn)[0]!, skins(other)[0]!];
    expect(theirs.skeleton).not.toBe(mine.skeleton);
    expect(theirs.skeleton.bones.some((b) => mine.skeleton.bones.includes(b))).toBe(false);
    other.updateMatrixWorld(true);
    theirs.skeleton.update();
    const top = () => theirs.applyBoneTransform(2, new THREE.Vector3().fromBufferAttribute(theirs.geometry.attributes.position as THREE.BufferAttribute, 2));
    const before = top();
    mine.skeleton.bones.find((b) => b.name === "head")!.rotation.z = 1;
    drawn.updateMatrixWorld(true);
    mine.skeleton.update();
    theirs.skeleton.update();
    expect(top().distanceTo(before)).toBe(0);
    expect(net.asked.length).toBe(1);
    expect(looks.why(model())).toBeNull();
  });

  it("leaves a VRM 0.x facing the way it is written", async () => {
    const old = tinyVrm({ vrm0: true });
    const s = bytesToHex(sha256(old));
    const looks = createLookModels({ fetchBytes: network({ [`${GROVE}${s}.vrm`]: old }).fetchBytes, viewer: () => null });
    const drawn = (await looks.object(model({ sha256: s, url: `${GROVE}${s}.vrm` })))!;
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(drawn.children[0]!.quaternion).z).toBeCloseTo(1, 5);
  });

  it("is fetched from where its maker keeps it; with the visitor's stricter choice it isn't, and says why", async () => {
    const at = `https://maker.example/looks/${sha}.vrm`;
    const net = network({ [at]: vrm });
    const looks = createLookModels({ fetchBytes: net.fetchBytes, viewer: () => null });
    expect(await looks.object(model({ url: at }))).not.toBeNull();
    expect(net.asked[0]).toBe(at);
    setOwnHostsOnly(true);
    const strict = network({ [at]: vrm });
    const kept = createLookModels({ fetchBytes: strict.fetchBytes, viewer: () => null });
    expect(await kept.object(model({ url: at }))).toBeNull();
    expect(strict.asked.some((u) => u.startsWith("https://maker.example/"))).toBe(false);
    expect(kept.why(model({ url: at }))).toBe("elsewhere");
    setOwnHostsOnly(false);
  });

  it("is refused over a world's lower budget, or when it requires spring bones", async () => {
    const springy = tinyVrm({ springBones: true });
    const s = bytesToHex(sha256(springy));
    const looks = createLookModels({ fetchBytes: network({ [`${GROVE}${sha}.vrm`]: vrm, [`${GROVE}${s}.vrm`]: springy }).fetchBytes, viewer: () => null });
    expect(await looks.object(model(), lookBudget({ maxTriangles: 4 }))).toBeNull();
    expect(looks.why(model())).toBe("refused");
    expect(await looks.object(model({ sha256: s, url: `${GROVE}${s}.vrm` }))).toBeNull();
    expect(lookBudget({ maxFileSizeMb: 50, maxTriangles: 1e9 })).toEqual({ ...LOOK_BUDGET });
    expect(lookBudget({ maxFileSizeMb: 0.5 }).bytes).toBe(500_000);
  });
});

describe("seeing people's own models", () => {
  it("is on until the visitor turns it off, and that travels", () => {
    expect(showsModels()).toBe(true);
    setShowsModels(false);
    expect(currentSettings().models).toBe(false);
    forgetModelsSwitch();
    resetSettings();
    arriveWith({ models: false });
    expect(showsModels()).toBe(false);
  });
});

describe("the visitor's own look note", () => {
  const note = (o: { key?: Uint8Array; d?: string } = {}) => finalizeEvent({ kind: AVATAR_KIND, created_at: 1_800_000_000, tags: [["d", o.d ?? "default"], ["model", `${GROVE}${sha}.vrm`, "vrm", sha]], content: "" }, o.key ?? KEY);
  const relays = (kept: NostrEvent[]) => async (asked: string[], f: Filter) => ({ events: kept.filter((e) => f.kinds!.includes(e.kind) && f.authors!.includes(e.pubkey) && e.tags.some((t) => t[0] === "d" && f["#d"]!.includes(t[1]!))), relays: Object.fromEntries(asked.map((r) => [r, "eose" as const])) });
  it("is the one their arrival named, by their own key", async () => {
    const naddr = encodeNaddr({ kind: AVATAR_KIND, pubkey: me, identifier: "default" });
    const got = await ownLookNote({ naddr, author: me, relays: ["wss://one.example"], query: relays([note()]) });
    expect(got && readLookModel(got)?.sha256).toBe(sha);
    // Named for someone else, or with nobody signed in: none.
    expect(await ownLookNote({ naddr, author: getPublicKey(sha256(utf8ToBytes("other"))), query: relays([note()]) })).toBeNull();
    expect(await ownLookNote({ naddr, author: null, query: relays([note()]) })).toBeNull();
    expect(await ownLookNote({ naddr: null, author: me, query: relays([note()]) })).toBeNull();
  });
});

// The plan's trials 3 and 5 (docs/plans/own-models.md), as the rule presence draws by.
describe("who is drawn as their own model", () => {
  const person = (key: string, metres: number, o: { format?: string | null; simple?: boolean } = {}) => ({ key, metres, format: o.format === undefined ? "vrm" : o.format, ...(o.simple ? { simple: true } : {}) });
  const both = { formats: ["vrm", "glb"] };

  it("is nobody in a world that names no format, and nobody in one that dresses everyone itself", () => {
    const people = [person("ada", 1), person("ben", 2, { format: "glb" }), person("guest", 3, { format: null })];
    for (const world of [null, undefined, { formats: [] }, { formats: ["fbx"] }, { formats: ["vrm", "glb"], dress: "own" as const }]) {
      expect(worldDrawsModels(world)).toBe(false);
      expect([...chooseLooks(people, world, true)]).toEqual([["ada", "world"], ["ben", "world"], ["guest", "none"]]);
    }
  });

  it("is only those whose format the world draws", () => {
    expect(worldDrawsModels({ formats: ["vrm"] })).toBe(true);
    expect(Object.fromEntries(chooseLooks([person("ada", 1), person("ben", 2, { format: "glb" })], { formats: ["vrm"] }, true))).toEqual({ ada: "draw", ben: "world" });
  });

  it("is nobody for a viewer who turned models off, and not the one person they chose to see simple", () => {
    expect([...chooseLooks([person("ada", 1), person("ben", 2)], both, false).values()]).toEqual(["off", "off"]);
    expect([...chooseLooks([person("ada", 1, { simple: true }), person("ben", 2)], both, true)]).toEqual([["ada", "person"], ["ben", "draw"]]);
  });

  it("is at most eight at once, the nearest: the ninth is drawn simple", () => {
    const nine = Array.from({ length: 9 }, (_, i) => person(`p${i}`, 9 - i));
    const chosen = chooseLooks(nine, both, true);
    expect([...chosen.values()].filter((w) => w === "draw").length).toBe(8);
    // p0 stands farthest off (9 m), and is the one left out.
    expect(chosen.get("p0")).toBe("crowd");
    expect(chosen.get("p8")).toBe("draw");
    // Someone the viewer sees simple, or a guest, doesn't take one of the eight.
    const ten = [...nine, person("guest", 0.5, { format: null }), person("plain", 0.6, { simple: true })];
    const again = chooseLooks(ten, both, true);
    expect([...again.values()].filter((w) => w === "draw").length).toBe(8);
    expect(again.get("p0")).toBe("crowd");
    // As they move, who is nearest changes, and so who is drawn.
    const moved = chooseLooks(nine.map((p) => (p.key === "p0" ? { ...p, metres: 0.1 } : p)), both, true);
    expect(moved.get("p0")).toBe("draw");
    expect(moved.get("p1")).toBe("crowd");
    // A place with a lower limit of its own.
    expect([...chooseLooks(nine, both, true, 2).values()].filter((w) => w === "draw").length).toBe(2);
  });
});
