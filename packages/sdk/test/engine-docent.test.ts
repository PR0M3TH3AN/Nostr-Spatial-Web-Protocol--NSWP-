// The Docent for another engine (engine-people.ts; docs/plans/godot-docent.md): the kit poses it, the engine draws it.
// Here, a pose packed as it is handed over, and read back as an engine reads it, from the kit's own Docent file.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DOCENT_POSE_FLOATS, docentPose } from "../src/engine-people.js";
import { docentForTests } from "./docent-file.js";

const unpack = (b64: string): Float32Array => {
  const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
};

describe("a Docent's pose, for an engine to draw", () => {
  it("is every bone's turn in the skin's order, then the hips' place, then each fitted bone's place", async () => {
    const { scene } = await docentForTests();
    let skin: THREE.SkinnedMesh | null = null;
    let most = 0;
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && m.geometry.attributes.position!.count > most) [most, skin] = [m.geometry.attributes.position!.count, m];
    });
    const s = skin as unknown as THREE.SkinnedMesh;
    const bones = s.skeleton.bones;
    // The file's 57 bones fit the pose's 228 turns, with the hips' place and one spare after them.
    expect(bones.length).toBe(57);
    expect(DOCENT_POSE_FLOATS).toBe(57 * 4 + 3 + 1);
    // A pose of its own: an arm raised, the hips lifted, a forearm lengthened as a size does.
    const arm = bones.find((b) => /upper.*arm|arm.*upper/i.test(b.name)) ?? bones[10]!;
    arm.quaternion.setFromEuler(new THREE.Euler(0.4, -0.2, 1.1));
    const hips = bones.find((b) => b.name === "hips")!;
    hips.position.y += 0.05;
    const fore = bones.find((b) => /fore/i.test(b.name)) ?? bones[12]!;
    fore.position.multiplyScalar(1.1);
    const f = unpack(docentPose(s, [fore.name, "no-such-bone"]));
    expect(f.length).toBe(DOCENT_POSE_FLOATS + 6);
    const i = bones.indexOf(arm);
    expect([...f.subarray(i * 4, i * 4 + 4)].map((n) => Math.round(n * 1e5))).toEqual([arm.quaternion.x, arm.quaternion.y, arm.quaternion.z, arm.quaternion.w].map((n) => Math.round(n * 1e5)));
    expect([...f.subarray(228, 231)].map((n) => Math.round(n * 1e5))).toEqual(hips.position.toArray().map((n) => Math.round(n * 1e5)));
    expect([...f.subarray(DOCENT_POSE_FLOATS, DOCENT_POSE_FLOATS + 3)].map((n) => Math.round(n * 1e5))).toEqual(fore.position.toArray().map((n) => Math.round(n * 1e5)));
    // A bone the file hasn't: left at nothing, never a wrong one's place.
    expect([...f.subarray(DOCENT_POSE_FLOATS + 3)]).toEqual([0, 0, 0]);
    // About 1.2 KB as text, a person a frame: under the plan's 1.5 KB.
    expect(docentPose(s, new Array(16).fill(fore.name)).length).toBeLessThan(1600);
  });

  it("hands the file, its faces, the bone order and the fitted bones once, from the world's own site only", async () => {
    const { resetDocentFiles, setDocentFile } = await import("../src/docent.js");
    const { docent } = await import("../src/engine-people.js");
    const file = await docentForTests();
    const asked: string[] = [];
    const g = globalThis as { fetch?: unknown };
    const was = g.fetch;
    g.fetch = async (url: string) => {
      asked.push(String(url));
      const body = String(url).endsWith(".json") ? JSON.stringify({ columns: 16, faces: { idle: { tiles: [0] } } }) : new Uint8Array([1, 2, 3, 4]);
      return new Response(body, { status: 200 });
    };
    try {
      setDocentFile(file.scene, file.animations, undefined, file.extras);
      expect(JSON.parse(docent())).toEqual({ ok: false, waiting: true });
      for (let i = 0; i < 6; i++) await new Promise((ok) => setTimeout(ok, 0));
      const got = JSON.parse(docent()) as { ok: boolean; file: string; faces: { png: string; json: unknown }; bones: string[]; fitted: string[]; poseFloats: number; screens: Record<string, { dots: number[] }>; seat: { top: number } };
      expect(got.ok).toBe(true);
      expect(got.file).toBe(Buffer.from([1, 2, 3, 4]).toString("base64"));
      expect(got.faces.json).toEqual({ columns: 16, faces: { idle: { tiles: [0] } } });
      expect(got.bones).toHaveLength(57);
      expect(got.bones).toContain("hips");
      expect(got.fitted.length).toBeGreaterThan(0);
      expect(got.fitted.every((n) => got.bones.includes(n))).toBe(true);
      expect(got.poseFloats).toBe(DOCENT_POSE_FLOATS);
      expect(got.screens.eye!.dots).toEqual([24, 24]);
      expect(got.screens.chest!.dots).toEqual([36, 24]);
      // From the world's own site, and once.
      expect(asked.sort()).toEqual(["/docent/kit/docent-faces.json", "/docent/kit/docent-faces.png", "/docent/kit/docent.glb"]);
      docent();
      expect(asked).toHaveLength(3);
    } finally {
      g.fetch = was;
      resetDocentFiles();
    }
  });
});

