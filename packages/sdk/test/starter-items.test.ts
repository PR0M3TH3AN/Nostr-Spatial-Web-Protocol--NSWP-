// The items in sites/items (protocol/17-items.md): what is signed there must be what is served. Two lists, each signed
// note held to its own: the six starter items made here (items.json, by make-items.mjs) and the twelve hats, the 3D
// artist's own files (hats.json, measured by make-items.mjs).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildItem, howHeld, parseItem, parseWorldEvent, verifyEvent, type ItemInput, type NostrEvent } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createItems, ITEM_BUDGET } from "../src/items.js";

const sites = join(__dirname, "..", "..", "..", "sites");
const config = JSON.parse(readFileSync(join(sites, "sites.json"), "utf8")) as { publisher: string; keepsItems: string; worlds: Record<string, { url: string; items?: string }> };
const inputs = JSON.parse(readFileSync(join(sites, "items", "items.json"), "utf8")) as { d: string; model: { url: string; sha256: string } }[];
const hats = JSON.parse(readFileSync(join(sites, "items", "hats.json"), "utf8")) as { d: string; model: { url: string; sha256: string }; size: [number, number, number]; tints: { slot: string }[] }[];
/** Every signed note in sites/items, starter items and hats alike. */
const signed = readdirSync(join(sites, "items"))
  .filter((f) => f.endsWith(".event.json"))
  .map((f) => JSON.parse(readFileSync(join(sites, "items", f), "utf8")) as NostrEvent);
const isHat = (event: NostrEvent) => hats.some((h) => h.d === parseItem(event)?.d);
const starters = signed.filter((e) => !isHat(e));
const signedHats = signed.filter(isHat);

describe("the starter items", () => {
  it("are each really signed by the reference publisher, and are what make-items.mjs last wrote", () => {
    // Each signed note is a starter item or a hat, and each of the two lists is signed whole.
    expect(starters.map((e) => parseItem(e)!.d).sort()).toEqual(inputs.map((i) => i.d).sort());
    for (const event of starters) {
      expect(verifyEvent(event)).toBe(true);
      expect(event.pubkey).toBe(config.publisher);
      const item = parseItem(event)!;
      const input = inputs.find((i) => i.d === item.d)!;
      expect(item.model).toEqual(input.model);
      expect(item.use).toBe("anyone");
      // Only the blaster does anything of its own. The rest are shapes, and nothing of theirs runs.
      expect(item.script === null).toBe(!["dart-blaster", "rifle"].includes(item.d));
    }
  });

  it("and the hats are each signed by the reference publisher, as make-items.mjs measured them: worn on the head, in the file's own tints", () => {
    expect(signedHats.map((e) => parseItem(e)!.d).sort()).toEqual(hats.map((h) => h.d).sort());
    for (const event of signedHats) {
      expect(verifyEvent(event)).toBe(true);
      expect(event.pubkey).toBe(config.publisher);
      const item = parseItem(event)!;
      const hat = hats.find((h) => h.d === item.d)!;
      expect(item.model, item.d).toEqual(hat.model);
      expect(item.size, item.d).toEqual(hat.size);
      expect(item.behaviors, item.d).toContain("wearable");
      expect(item.fits, item.d).toEqual(["head"]);
      expect(item.tints.map((t) => t.slot), item.d).toEqual(hat.tints.map((t) => t.slot));
      expect(item.script, item.d).toBeNull();
    }
  });

  it("are described ready to sign again with where each is held from: every one builds, and says all of it", () => {
    // What make-items.mjs writes for the owner to sign (protocol/17-items.md, "Where it is held from"). The notes
    // signed beside them may say it or not, until he signs these: each names the same model either way.
    for (const input of inputs as unknown as ItemInput[]) {
      const made = buildItem({ ...input, now: 1 });
      expect(made, input.d).not.toBeNull();
      const read = parseItem({ ...made!, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!;
      expect(read.grips.length, input.d).toBeGreaterThan(0);
      expect(howHeld(read).guessed, input.d).toBe(false);
      // Its hit box as the kit draws it: stood on the middle of its base.
      for (const c of read.colliders) expect([c.centre[0], c.centre[2]], input.d).toEqual([0, 0]);
    }
  });

  it("each name a model the world that keeps them serves, whose bytes have the hash signed", () => {
    const host = `${config.worlds[config.keepsItems]!.url}items/`;
    for (const event of signed) {
      const item = parseItem(event)!;
      expect(item.model.url).toBe(`${host}${item.model.sha256}.glb`);
      const bytes = readFileSync(join(sites, "items", "models", `${item.model.sha256}.glb`));
      expect(bytesToHex(sha256(bytes))).toBe(item.model.sha256);
      expect(bytes.length).toBeLessThanOrEqual(ITEM_BUDGET.bytes);
    }
  });

  it("serve every other file an item names, each with the hash signed: a script, its sounds, what it sends out", () => {
    const host = `${config.worlds[config.keepsItems]!.url}items/`;
    let checked = 0;
    for (const event of signed) {
      const item = parseItem(event)!;
      const named: [{ url: string; sha256: string }, string][] = [...(item.script ? [[item.script, "js"] as [typeof item.model, string]] : []), ...Object.values(item.sounds).map((s) => [s, "ogg"] as [typeof item.model, string]), ...item.sends.map((s) => [s.model, "glb"] as [typeof item.model, string])];
      for (const [file, ext] of named) {
        expect(file.url).toBe(`${host}${file.sha256}.${ext}`);
        expect(bytesToHex(sha256(readFileSync(join(sites, "items", "models", `${file.sha256}.${ext}`))))).toBe(file.sha256);
        checked++;
      }
      // What a thing it sends out sounds like is one of its own sounds, and what it asks of a person is on the list.
      for (const send of item.sends) for (const moment of ["lands", "drops", "strikes", "tells"] as const) if (send[moment]) expect(item.sounds[send[moment]!], `${item.d} ${moment}`).toBeTruthy();
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("keep the blaster's sounds as the owner picked them: each file beside the models is one in sites/items/sounds", () => {
    const blaster = signed.map((e) => parseItem(e)!).find((i) => i.d === "dart-blaster");
    if (!blaster) return;
    for (const [name, file] of Object.entries(blaster.sounds)) expect(bytesToHex(sha256(readFileSync(join(sites, "items", "sounds", `${name}.ogg`)))), name).toBe(file.sha256);
    // Its script is asked about before it runs, and says only what the description lets it: Fire and Reload.
    expect(blaster.does).toEqual({ use: "Fire", second: "Reload" });
    // Its sight is on it: above its middle, toward its front, and it asks for no more than a toy's zoom.
    expect(blaster.aim!.at[1]).toBeGreaterThan(blaster.size[1] * 0.6);
    expect(blaster.aim!.at[2]).toBeLessThan(0);
    expect(blaster.aim!.zoom).toBeGreaterThanOrEqual(0.45);
    expect(blaster.effects).toEqual([{ of: "dart", state: "health", take: 1 }]);
  });

  it("draw the blaster in its holder's colours, and only theirs: another copy keeps its maker's", async () => {
    const blaster = signed.map((e) => parseItem(e)!).find((i) => i.d === "dart-blaster");
    if (!blaster) return;
    const items = createItems({ relays: [], fetchBytes: async (url) => new Uint8Array(readFileSync(join(sites, "items", "models", url.split("/").pop()!))) });
    const colours = (root: THREE.Object3D, slot: string) => {
      const found = new Set<string>();
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        for (const m of mesh.isMesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : []) if (m.userData.nswpTint === slot) found.add((m as THREE.MeshStandardMaterial).color.getHexString());
      });
      return [...found];
    };
    const mine = await items.model(blaster, { accent: "#8b5cf6", dart: "#46d95a", barrel: "#000000" });
    const theirs = await items.model(blaster);
    expect(colours(mine, "accent")).toEqual(["8b5cf6"]);
    expect(colours(mine, "dart")).toEqual(["46d95a"]);
    expect(colours(theirs, "accent")).toEqual(["f2691c"]);
    // A dart it sends out is the holder's colour too, and what isn't a tint is never touched.
    expect(colours(await items.sent(blaster, "dart", { dart: "#46d95a" }), "dart")).toEqual(["46d95a"]);
    expect(blaster.tints.map((t) => t.slot)).toEqual(["accent", "dart"]);
    expect(blaster.sends[0]!.trail).toBeGreaterThan(0);
  });

  it("are asked for again when a file didn't come: a bad moment on the network isn't for the rest of the visit", async () => {
    const blaster = signed.map((e) => parseItem(e)!).find((i) => i.d === "dart-blaster");
    if (!blaster) return;
    const real = new Uint8Array(readFileSync(join(sites, "items", "models", `${blaster.model.sha256}.glb`)));
    const onlyAFrame = (root: THREE.Object3D) => {
      let solid = 0;
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && !(Array.isArray(mesh.material) ? mesh.material : [mesh.material]).every((m) => (m as THREE.MeshBasicMaterial).wireframe === true)) solid++;
      });
      return solid === 0;
    };
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // Nothing came the first time. The plain marker is drawn, and the file isn't fetched over and over meanwhile.
      // The first attempt exhausts both the Grove and Blossom. Neither
      // gets polled again during the cooldown.
      const urls = [blaster.model.url, `https://blossom.bitblocks.network/${blaster.model.sha256}.glb`];
      const asked: string[] = [];
      const items = createItems({ relays: [], fetchBytes: async (url) => (asked.push(url) <= urls.length ? null : real) });
      expect(onlyAFrame(await items.model(blaster))).toBe(true);
      expect(onlyAFrame(await items.model(blaster))).toBe(true);
      expect(asked).toEqual(urls);
      // A little later it is asked for again, and the thing itself is drawn.
      await vi.advanceTimersByTimeAsync(5000);
      expect(onlyAFrame(await items.model(blaster))).toBe(false);
      expect(asked).toEqual([...urls, urls[0]]);
      // A file that came and isn't what its description promised is refused for good: asking again gets the same file.
      const wrong: string[] = [];
      const lied = createItems({ relays: [], fetchBytes: async (url) => (wrong.push(url), new Uint8Array([1, 2, 3])) });
      expect(onlyAFrame(await lied.model(blaster))).toBe(true);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(onlyAFrame(await lied.model(blaster))).toBe(true);
      expect(wrong).toEqual(urls);
    } finally {
      vi.useRealTimers();
    }
  });

  it("are each drawn as themselves by the kit, not as a marker", async () => {
    for (const event of signed) {
      const hat = isHat(event);
      const item = parseItem(event)!;
      const items = createItems({ relays: [], fetchBytes: async () => new Uint8Array(readFileSync(join(sites, "items", "models", `${item.model.sha256}.glb`))) });
      const model = await items.model(item);
      // A marker is one wireframe box. The item itself is solid, of several parts.
      const meshes: THREE.Mesh[] = [];
      model.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh)));
      expect(meshes.length, item.d).toBeGreaterThan(1);
      expect(meshes.some((m) => (m.material as THREE.MeshBasicMaterial).wireframe), item.d).toBe(false);
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      const drawn = [size.x, size.y, size.z];
      if (!hat) {
        // A starter item, made here: it fills the box its description gives, to the millimetre.
        expect(Math.max(...drawn.map((v, i) => Math.abs(v - item.size[i]!))), item.d).toBeLessThan(0.002);
        continue;
      }
      // A hat, the artist's own file: its box is measured from each part's own box, turned as its node turns it
      // (core measureGlb), so a turned part's box is a little looser than the part. It holds the hat whole, and is
      // never more than 3 mm larger on a side (the cat ears' is 2.3 mm, the loosest).
      for (const [i, v] of drawn.entries()) {
        expect(v, `${item.d} ${"xyz"[i]}`).toBeLessThanOrEqual(item.size[i]! + 0.0005);
        expect(item.size[i]! - v, `${item.d} ${"xyz"[i]}`).toBeLessThan(0.003);
      }
    }
  });

  it("are kept by a world whose own announcement says it draws what people carry", () => {
    const grove = parseWorldEvent(JSON.parse(readFileSync(join(sites, "announcements", `${config.keepsItems}.event.json`), "utf8")), { requireSigned: true });
    expect(grove.ok && grove.value.items).toBe("allowed");
    expect(config.worlds[config.keepsItems]!.items).toBe("allowed");
  });
});
