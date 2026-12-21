import { it, expect, vi } from "vitest";
import { Group, LinearFilter, Scene } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { index, Landscape, N } from "../src/landscape.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { surfaceWeights } from "../src/voxel/surface.js";

const soil: Mark = { kind: "soil", radius: 3000, points: [[125, 125, 0]] };
const rock: Mark = { kind: "rock", radius: 1500, points: [[125, 125, 0]] };
const erase: Mark = { ...rock, kind: "restore" };

it("keeps both materials at an overhead overlap and feathers Restore by the same amount", () => {
  const p = new Landscape();
  const compile = (...marks: Mark[]) => p.compile({ ...studio(), marks }, [], () => true);
  const weights = (x: number) => {
    const q = index(x + 125, 125) * 4;
    return [...p.pigments!.subarray(q, q + 4)];
  };
  compile(soil, rock);
  expect(weights(0)).toEqual([0, 0, 255, 0]);
  expect(weights(1250)).toEqual([0, 128, 128, 0]);
  expect(weights(1500)).toEqual([0, 255, 0, 0]);
  const original = p.atlas.slice();
  compile(soil, rock, erase);
  expect(weights(0)).toEqual([0, 0, 0, 0]);
  expect(weights(1250)).toEqual([0, 64, 64, 0]);
  expect(weights(1500)).toEqual([0, 255, 0, 0]);
  compile(soil, rock);
  expect(p.atlas).toEqual(original);
});

it("composites the nearest segment only once, even when tracing an edge repeatedly", () => {
  const p = new Landscape();
  const sample = (stroke: Mark) => {
    p.compile({ ...studio(), marks: [soil, stroke] }, [], () => true);
    return p.pigments!.slice();
  };
  const short: Mark = { ...rock, points: [[125, 125, 0], [125, 1125, 0]] };
  expect(sample({ ...short, points: [...short.points, ...short.points] })).toEqual(sample(short));
});

it("reuses one landscape sampler, reclaiming the overhead page on undo and keeping the sea intact", () => {
  const terrain = groundMaterial();
  const bind = vi.spyOn(terrain, "layers");
  const b = new Blockout(new Scene(), new Group(), terrain);
  function apply(...marks: Mark[]) {
    b.apply({ ...studio(), sea: 4000, marks });
    b.refreshPlants();
    return bind.mock.calls.at(-1)![0]!;
  }
  const water = apply();
  const releaseWater = vi.fn();
  water.addEventListener("dispose", releaseWater);
  const painted = apply(soil);
  expect(releaseWater).toHaveBeenCalledOnce();
  expect(water.image.height).toBe(N);
  expect(painted.image.height).toBe(2 * N);
  expect(painted.magFilter).toBe(LinearFilter);
  expect(painted.image.data).toBe(b.plan!.atlas);
  expect(b.plan!.rgba[index(125, 125) * 4 + 3]).toBe(96);
  expect(apply(soil, rock)).toBe(painted);
  const releasePaint = vi.fn();
  painted.addEventListener("dispose", releasePaint);
  expect(apply({ ...rock, facing: [2], softness: 50 }).image.height).toBe(N);
  expect(releasePaint).toHaveBeenCalledOnce();
  expect(b.plan!.pigments).toBeUndefined();
  expect(b.plan!.level(125, 125)).toBe(4000);
});

it("fades 3D paint at changes of slope and depth without crossing onto reverse faces", () => {
  const paint = { ...soil, points: [[0, 0, 0]], facing: [2], softness: 0 } as Mark;
  function weight(y: number, up: number) {
    return surfaceWeights(
      [paint], { cx: 0, cy: 0, cz: 0 },
      new Float32Array([0, y, 0]),
      new Float32Array([Math.sqrt(1 - up ** 2), up, 0]),
    )[1];
  }
  expect(weight(0, 1)).toBe(255);
  expect(weight(0, .4)).toBeGreaterThan(weight(0, .3));
  expect(weight(0, .4)).toBeLessThan(255);
  expect(weight(0, -.8)).toBe(0);
  expect(weight(.47, 1)).toBeLessThan(255);
  expect(weight(.47, 1)).toBeGreaterThan(weight(.57, 1));
  expect(weight(.65, 1)).toBe(0);
});

it("paints a summit on the adaptive grid and never snaps the mark back to the old ceiling",async()=>{
  const {normalize,newRecipe}=await import("../src/voxel/recipe.js");
  const {changedSurfaces}=await import("../src/voxel/surface.js");
  const paint:Mark={kind:"soil",radius:1500,points:[[0,0,304000]],facing:[2],softness:0};
  const r=normalize({...newRecipe(5,640),edits:[{id:1,op:"add",radiusMm:320000,pointsMm:[[0,4000,0]],
    profile:{pitchMm:8000,curve:"round",core:10,height:300000,noise:0,scale:2000}}]});
  const painted=normalize({...r,studio:{...studio(),marks:[paint]}});
  expect(painted.studio!.marks).toEqual([paint]);
  expect(changedSurfaces(r,painted).size).toEqual(4);
  const weights=surfaceWeights([paint],{cx:0,cy:0,cz:0},new Float32Array([0,304,0]),new Float32Array([0,1,0]),8,true);
  expect(weights[1]).toBe(255);
  expect(()=>normalize({...painted,edits:[]})).toThrow(/Paint/);
});
