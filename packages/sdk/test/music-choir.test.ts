import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { docentFileNow, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { insideTorso } from "../src/docent-walk.js";
import { Choir, LONG_REST, PLAYER_LOUDNESS, SATB_LAYOUT, SINGER_LEVEL, type Performance, type Performer, type Syllable } from "../src/music.js";
import { docentForTests } from "./docent-file.js";

/**
 * The choir on the kit's own Docents (nswp-sdk/music, NSWP-18), from a work made here by hand: two sopranos singing a
 * line of Thomas Ken's Doxology (1674, in the public domain) on made-up notes, and an organ holding chords under them;
 * and a second work with a tenor in it, whose performers wait on this stage through the first. No sound is made: the
 * clock is a stand-in for the page's audio, which a test has none of.
 */
let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => {
  file = await docentForTests();
});
afterEach(() => resetDocentFiles());

function singer(id: string, seed: number): Performer {
  const words = ["Praise", "God", "from", "whom", "all", "bless", "ings", "flow"];
  const notes: [number, number, number][] = [];
  const syllables: Syllable[] = [];
  words.forEach((w, i) => {
    const t = 0.5 + i;
    notes.push([t, 0.9, 64 + i]);
    syllables.push({ text: w, vowel: ["e", "a", "o", "u", "i", "e", "i", "o"][i]!, start: t, end: t + 0.9, wordEnd: w !== "bless", phraseEnd: i === 7, stress: i % 2 ? 0 : 1 });
  });
  return { id, notes, syllables, seed };
}
const organNotes: [number, number, number][] = [0, 2, 4, 6].flatMap((t) => [[t, 2, 48], [t, 2, 55], [t, 2, 64]] as [number, number, number][]);
const work: Performance = {
  format: "nswp-performance/0.1",
  work: { id: "doxology", title: "Doxology", composer: "", credits: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] },
  seconds: 9,
  timeline: { beatsPerBar: 4, barStarts: [0, 4, 8], tempo: [[0, 0, 1]] },
  parts: [
    { id: "S", label: "Soprano", kind: "singer", sound: "soprano", performers: [singer("S1", 1101), singer("S2", 1202)] },
    { id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [{ id: "organ", notes: organNotes, syllables: [] }] },
  ],
};
const other: Performance["parts"][number] = { id: "T", label: "Tenor", kind: "singer", sound: "tenor", performers: [singer("T1", 3101)] };

/** A stand-in for the page's audio: a clock a test sets, and nodes that do nothing. */
function clock(): BaseAudioContext & { currentTime: number } {
  const any = (): unknown => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any()), apply: () => any(), set: () => true });
  return new Proxy({ currentTime: 0 } as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : any()), set: (t, k, v) => ((t[k] = v), true) }) as unknown as BaseAudioContext & { currentTime: number };
}

const eyes = { at: new THREE.Vector3(0, 1.6, 6), forward: new THREE.Vector3(0, 0, -1) };
const run = (choir: Choir, seconds: number, ctx?: { currentTime: number }) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    if (ctx) ctx.currentTime += 1 / 30;
    choir.update(1 / 30, eyes);
    choir.group.updateMatrixWorld(true);
  }
};

describe("a choir on the kit's Docents", () => {
  it("stands each performer of the work on the stage as a Docent, and the programme's others too, waiting", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, { ...SATB_LAYOUT, parts: { ...SATB_LAYOUT.parts } }, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    expect(choir.performers.map((s) => `${s.kind}:${s.performer.id}${s.waits ? " waits" : ""}`)).toEqual(["singer:S1", "singer:S2", "player:organ", "singer:T1 waits"]);
    // Parts to make are this work's only; its designation is on its chest. Its players, as makeParts takes them: the
    // organ, not the one who waits.
    expect(choir.partsTotal).toBe(3);
    expect(choir.players).toEqual(["organ"]);
    for (const s of choir.performers) expect(s.figure.showing.chest).toBe("designation");
    run(choir, 2);
    // Each where its stage puts it: its feet on its row, the tenor up on the riser behind.
    const feet = (s: Choir["performers"][number]) => s.figure.model.getObjectByName("docent")!.getWorldPosition(new THREE.Vector3());
    expect(Math.abs(feet(choir.performers[3]!).y - 0.6)).toBeLessThan(0.15);
    expect(feet(choir.performers[0]!).x).toBeLessThan(feet(choir.performers[1]!).x);
    // The organist sits, as an orchestra's players do: drawn sitting, its hips on its bench's top, a kit bench under it.
    const organist = choir.performers[2]!;
    expect(organist.figure.size?.sitting).toBe(true);
    expect(organist.seat).toBeCloseTo(0.485, 3);
    expect(choir.group.getObjectByName("seat-church-organ")).toBeTruthy();
    expect(feet(organist).y).toBeLessThan(-0.2);
    choir.dispose();
  });

  it("waiting, they look their own ways, show their own faces, and keep their hands out of their bodies", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    run(choir, 3);
    const looks = new Set(choir.performers.map((s) => s.figure.head.quaternion.toArray().map((v) => v.toFixed(2)).join()));
    expect(looks.size).toBeGreaterThan(1);
    for (const s of choir.performers) expect(s.figure.showing.face).toBe("set");
    const torso = docentFileNow()!.torso;
    for (const s of choir.performers) {
      const model = s.figure.model.getObjectByName("docent")!;
      for (const h of s.figure.hands) {
        expect(h.visible).toBe(true);
        const inModel = model.worldToLocal(s.figure.group.localToWorld(h.position.clone()));
        expect(insideTorso(inModel, torso, 0.03)).toBe(false);
      }
    }
    choir.dispose();
  });

  it("singing, each shows the vowel it holds and its hands go their own way; the organist's hands over the keys; one with nothing here waits", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, SATB_LAYOUT, { captions: false, waiting: [other] });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    run(choir, 3, ctx);
    expect(choir.at).toBeGreaterThan(2.5);
    const [s1, s2, organ, tenor] = choir.performers;
    expect(s1!.figure.showing.face).toBe("named");
    expect(s2!.figure.showing.face).toBe("named");
    expect(organ!.figure.showing.face).toBe("named");
    // The tenor has nothing in this work: it waits, its own face.
    expect(tenor!.figure.showing.face).toBe("set");
    // The organist's hands at its keyboard: before it (its own space), at the keys' height above the floor (where it
    // sits, its own space is brought down onto its bench, so the height is read in the stage's).
    const kb = organ!.instrument!.keyboard!;
    const body = organ!.figure.model.getObjectByName("docent")!;
    for (const h of [organ!.hands.left, organ!.hands.right]) {
      const up = choir.group.worldToLocal(body.localToWorld(h.at.clone())).y;
      expect(Math.abs(up - kb.y)).toBeLessThan(0.15);
      expect(Math.abs(h.at.z - kb.z)).toBeLessThan(0.05);
    }
    expect(organ!.hands.left.at.x).toBeGreaterThan(organ!.hands.right.at.x);
    choir.stop();
    expect(choir.at).toBeNull();
    run(choir, 0.5);
    expect(LONG_REST).toBe(6);
    choir.dispose();
  });

  it("a player's part is heard at the kit's level, from its own measure; a world's level on top, and changed while it plays", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const choir = new Choir(work, { ...SATB_LAYOUT, levels: { organ: -3 } }, { captions: false });
    await Promise.all(choir.performers.map((s) => s.figure.ready));
    const ctx = clock();
    choir.start(ctx, {} as AudioNode);
    // A 997 Hz sine at 0.01: -43 LUFS. Its first ten seconds are measured at once, the rest between frames.
    const organ = Float32Array.from({ length: 48000 * 30 }, (_, i) => 0.01 * Math.sin((2 * Math.PI * 997 * i) / 48000));
    choir.useSamples("organ", organ, 48000);
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 - 3, 1);
    await new Promise((ok) => setTimeout(ok, 50));
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 - 3, 1);
    // Its two singers are at their parts as made: a choir of two is never brought above them.
    choir.useSamples("S1", organ, 48000);
    expect(choir.levelOf("S1")).toBe(0);
    choir.setPartLevel("organ", 2);
    expect(choir.levelOf("organ")!).toBeCloseTo(PLAYER_LOUDNESS + 43.01 + 2, 1);
    choir.setPartLevel("S", -6);
    expect(choir.levelOf("S2")).toBe(-6);
    choir.stop();
    choir.dispose();
  });
  it("a choir of twelve sings at the kit's singer level", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const twelve: Performance = { ...work, parts: [{ ...work.parts[0]!, performers: Array.from({ length: 12 }, (_, i) => singer(`S${i + 1}`, 1100 + i)) }, work.parts[1]!] };
    const choir = new Choir(twelve, SATB_LAYOUT, { captions: false });
    expect(choir.levelOf("S7")).toBe(SINGER_LEVEL);
    choir.dispose();
  });
});
