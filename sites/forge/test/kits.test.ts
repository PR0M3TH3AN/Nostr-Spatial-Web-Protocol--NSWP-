import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { collections, encodeKit, decodeKit, original, cliffAngle } from "../src/catalog.js";
import { canonical, sha256Hex } from "../src/voxel/canonical.js";
import { approach, faces, footprint, layout, pieces, studio } from "../src/voxel/studio.js";
import { Blockout, groundMaterial } from "../src/blockout.js";

const room = footprint("room", [-4, 0, -2], [2, 0, 2], 500, 3000, 200, "gray");
const floor = (x: number, z: number, w: number, d: number) =>
  footprint("floor", [x,0,z], [x+w,0,z+d], 500, 3000, 200, "orange");
const approaches = [floor(-2,2,2,3), floor(-7,-1,3,2), floor(-2,-5,2,3), floor(2,-1,3,2)];

it("an asymmetric room can be entered and exited on any chosen side", () => {
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  for (const [i, face] of faces.entries()) {
    const path = approaches[i];
    expect(approach(room, [path])).toBe(face);
    b.apply({ ...studio(), blocks: [path] });
    b.tool = "room";
    b.begin(new Vector3(-4,0,-2));
    b.move(new Vector3(2,0,2));
    expect(b.dimensions).toContain("Door meets floor");
    const resolved = b.finishDrag();
    expect(resolved.blocks[1].door ?? "+Z").toBe(face);
    b.apply(resolved);
    const cross = i % 2 === 1, sign = i === 0 || i === 3 ? 1 : -1;
    for (const direction of [-1, 1]) {
      let y = direction === 1 ? 0.05 : 0.2;
      for (let t = -20; t <= 20; t++) {
        const x = cross ? -1 + sign * (3 + t * direction / 20) : -1;
        const z = cross ? 0 : sign * (2 + t * direction / 20);
        y = b.floor(x, z, y + 0.501, 0)!;
        expect(b.clear(x,y,z,1.7)).toBe(true);
      }
    }
    expect(b.clear(cross ? -1 + sign * 2.9 : 0, 0.2, cross ? 1 : sign * 1.9, 1.7)).toBe(false);
  }
});

it("declines ambiguous or obstructed paths, honours a lock and preserves old recipes", () => {
  expect(approach(room, approaches)).toBeUndefined();
  expect(approach(room, [approaches[0], { ...approaches[0], type: "wall" }])).toBeUndefined();
  expect(approach(room, [{ ...approaches[0], y: 2000 }])).toBeUndefined();
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.apply({ ...studio(), blocks: [approaches[0]] });
  b.door = "-X";
  b.tool = "room";
  b.begin(new Vector3(-4,0,-2));
  b.move(new Vector3(2,0,2));
  expect(b.finishDrag().blocks[1].door).toBe("-X");
  expect(layout({ ...studio(), blocks: [{ ...room, door: "+Z" }] })).toEqual({ ...studio(), blocks: [room] });
  expect(() => layout({ ...studio(), blocks: [{ ...room, door: "+Y" }] })).toThrow();
});

it("round trips bounded collections, rejecting corruption, code, unknown keys and invalid sizes", async () => {
  for (const c of collections) {
    const code = await encodeKit(c);
    expect(code.length).toBeLessThan(500);
    expect(await decodeKit(code)).toEqual(c);
    await expect(decodeKit(code.replace(c.name, "Tampered"))).rejects.toThrow();
  }
  const c = collections[0];
  for (const bad of [{ ...c, script: "run" }, { ...c, v: 2 }, { ...c, build: { ...c.build, url: "x" } },
    { ...c, raise: 999 }, { ...c, dig: 4200 }, { ...c, build: { ...c.build, height: 100000 } },
    { ...c, paint: { ...original, grass: [1, 0, 1001] } }]) {
    const body = canonical(bad);
    await expect(decodeKit("fg1." + await sha256Hex(body) + "." + body)).rejects.toThrow();
  }
  await expect(decodeKit("x".repeat(501))).rejects.toThrow();
});

it("resolves the kit’s slope range and original RGB independently of geometry", () => {
  const mat = groundMaterial();
  const b = new Blockout(new Scene(), new Group(), mat);
  const shader = { uniforms: {} as Record<string, { value: { toArray(): number[] } }>, vertexShader: "", fragmentShader: "" };
  mat.onBeforeCompile(shader as never, {} as never);
  expect(shader.uniforms.forgeGrass.value.toArray()).toEqual([0.33,0.47,0.22]);
  expect(shader.uniforms.forgeRock.value.toArray()).toEqual([0.42,0.38,0.33]);
  for (const { paint } of collections) {
    const s = layout({ ...studio(), blocks: [room], paint });
    b.apply(s);
    expect(pieces(s.blocks[0])).toEqual(pieces(room));
    expect(b.floor(-1,0,1,0)).toBeCloseTo(0.05);
    expect(b.clear(-1,0.05,2,1.7)).toBe(true);
    expect(shader.uniforms.forgeRock.value.toArray()).toEqual(paint.rock.map(v => v / 1000));
    if (paint.soil) expect(shader.uniforms.forgeSoil.value.toArray()).toEqual(paint.soil.map(v => v / 1000));
    const [low, high] = shader.uniforms.forgeSlopes.value.toArray();
    expect(low).toBeCloseTo(Math.cos((cliffAngle(paint)+12)*Math.PI/180));
    expect(high).toBeCloseTo(Math.cos((cliffAngle(paint)-12)*Math.PI/180));
    expect(low).toBeGreaterThan(0);
    expect(high).toBeLessThan(1);
  }
});
