import { tavern } from "../src/furniture-tavern.js";
import { village } from "../src/furniture-village.js";
import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { finishes, readDraft, lantern, Draft, building, decodeDraft, limit } from "../src/studio-model.js";
import { assetId, modelTriangles, bodyBounds, putModel, needsStudio35 } from "../src/studio-assets.js";
import { Parts } from "../src/studio-mesh.js";
import { market } from "../src/furniture-market.js";
import { furnitureModels, smallThings, sculpted } from "../src/furniture-models.js";
import * as T from "three";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { opening } from "../src/opening.js";
import { checked } from "../src/library.js";
import { previewTint } from "../src/world-preview.js";
import { FORMAT, recipeText } from "../src/voxel/recipe.js";
import { PlacedModels } from "../src/studio-instances.js";
import { x10 } from "../src/x10-spots.js";
import { furnishedExample } from "../src/furniture-examples.js";
import { cage } from "../src/studio-cage.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { fieldReader } from "../src/voxel/field.js";
import { MeshEdit } from "../src/studio-edit.js";
import { maxDraft } from "../src/studio-limits.js";
import type { UiAction } from "nswp-sdk/ui";

it("preserves the original lantern draft, pinned version and rendered parts", () => {
  const model = lantern(), parts = new Parts();
  parts.draw(model);
  const hash = createHash("sha256");
  for (const mesh of parts.meshes) {
    const { geometry: g, material: m } = mesh;
    hash.update(JSON.stringify([mesh.matrix.elements, m.name, m.color, m.emissive, m.roughness, m.metalness]));
    for (const attr of [g.index!, g.attributes.position, g.attributes.normal, g.attributes.uv])
      hash.update(new Uint8Array(attr.array.buffer));
    if (m.map) hash.update((m.map as T.DataTexture).image.data as Uint8Array);
  }
  parts.dispose();
  expect([createHash("sha256").update(JSON.stringify(model)).digest("hex"), assetId(model), hash.digest("hex")]).toEqual([
    "fee13cd14b6efc5d6dfba09b08768b05dec5b00dd33b97351c14a37f061359a1",
    "5c435589fd17e4cdc09dcfa2eafd432168133d13826c837983f0969faa61dece",
    "32316118c0c79ee332200dd9b04ab1901e4d445e1b636f119f0089969f92f3be",
  ]);
});

for (const [name, build] of Object.entries(furnitureModels)) {
  it(name + " reopens in the Studio and stands on its floor within budget", () => {
    const model = build(), raw = JSON.stringify(model);
    const draft = new Draft();
    draft.restore(raw);
    expect(draft.model).toEqual(model);
    const parts = new Parts();
    parts.draw(model);
    const bounds = new T.Box3().setFromObject(parts.group, true);
    const body = bodyBounds(model, 100);
    const near = parts.compact(), far = parts.compact(1);
    const cost = (group: T.Group) => group.children.reduce((sum, m) => sum + (m as T.Mesh).geometry.index!.count / 3, 0);
    expect(body.h).toBeLessThanOrEqual(4000);
    // Loose bodies have a 100 mm minimum even for a woven rug.
    if (name === "rug") expect(body.h).toBe(100);
    else expect(body.y - body.h / 2).toBeGreaterThanOrEqual(-0.5);
    expect(new T.Box3().setFromObject(far, true).min.y).toBeCloseTo(0, 6);
    // Broad phase only. A positive gap here is a detached part even if a
    // particular camera angle hides it. Use the edited vertices, including rake.
    const boxes = parts.meshes.map(m => new T.Box3().setFromObject(m, true).expandByScalar(.0001));
    const reachable = new Set(boxes.filter(b => b.min.y <= 0));
    for (const box of reachable)
      for (const other of boxes) if (box.intersectsBox(other)) reachable.add(other);
    expect(model.parts.filter((_, i) => !reachable.has(boxes[i])).map(p => p.name)).toEqual([]);
    expect(bounds.min.y).toBeCloseTo(0, 6);
    expect(cost(near)).toBeLessThanOrEqual(modelTriangles(model));
    if (name in smallThings) expect(modelTriangles(model)).toBeLessThan(1000);
    if (name in tavern || name in village || name in market || name in sculpted) expect(modelTriangles(model)).toBeLessThan(1500);
    expect(cost(near)).toBeLessThanOrEqual(["chair", "lamp", "radio", "crate"].includes(name) ? 1500 : 4000);
    expect(cost(far)).toBeLessThan(cost(near));
    for (const m of [...near.children, ...far.children]) (m as T.Mesh).geometry.dispose();
    parts.dispose();
  });
}

for (const place of ["cabin", "bunker", "shelf"] as const) {
  it(place + " opens with its fittings and pinned Studio copies under the draw budget", async () => {
    const cuts = faceCuts.open, fittings = roomFittings.open;
    try {
      faceCuts.open = roomFittings.open = true;
      const r = await furnishedExample(place);
      const url = new URL("https://example.invalid/?example=" + (place === "shelf" ? "cabin-shelf" : place + "-furnished"));
      const result = await opening(url);
      expect(result.from).toBe("recipe");
      expect(result.recipe.format).toBe(Math.min(FORMAT, 35));
      const text = recipeText(r);
      expect(recipeText(result.recipe)).toEqual(text);
      expect(recipeText(checked(JSON.parse(text)))).toEqual(text);
      const names = place === "shelf" ? ["table","stove","clock","picture","coat","rug","firewood","mug"] as const :
        place === "cabin" ? ["table", "chair", "lamp", "stove", "bed", "bookshelf", "trunk"] as const : ["desk", "locker", "bunk", "radio", "crate"] as const;
      const hashes = names.map(name => assetId(furnitureModels[name]()));
      const assets = r.studio!.models!.filter(a => hashes.includes(a.hash));
      expect(assets).toHaveLength(names.length);
      expect(assets.every(needsStudio35)).toBe(true);
      expect(structuredClone(assets).every(needsStudio35)).toBe(true);
      if (place === "cabin") {
        expect(assets[1].poses).toHaveLength(2);
        expect(r.studio!.lights).toContainEqual(expect.objectContaining({x:-2850,y:1140,z:-2950,color:0xffaf54}));
      } else if (place === "shelf") {
        const pose = (name:keyof typeof furnitureModels) =>
          assets.find(a=>a.hash===assetId(furnitureModels[name]()))!.poses[0];
        expect(pose("rug").solid).toBeUndefined();
        expect(pose("clock").z + 26).toBe(-200);
        expect(pose("picture").x + 20).toBe(4800);
        expect(pose("coat").z + 112).toBe(-200);
        expect(pose("mug").liftMm).toBe(750);
      } else {
        expect(r.studio!.lights).toContainEqual(expect.objectContaining({x:6000,y:1950,z:6040,power:25}));
        const tube = r.studio!.models!.find(a => a.model.parts[0].name === "Housing");
        expect(tube!.poses).toContainEqual(expect.objectContaining({x:6240,z:6070,liftMm:2708}));
      }
      const group = new T.Group(), models = new PlacedModels(group);
      const blockout = new Blockout(new T.Scene(), new T.Group(), groundMaterial());
      blockout.soil = blockout.terrain = fieldReader(r).top;
      blockout.apply(r.studio!);
      models.apply(assets, (x, z, from) => blockout.floor(x, z, from, -Infinity));
      expect(group.children).toHaveLength(place === "shelf" ? 25 : place === "cabin" ? 23 : 22);
      const contact = group.getObjectByName("studio-contact") as T.InstancedMesh;
      expect(contact.count).toBe(place === "shelf" ? 9 : place === "cabin" ? 25 : 15);
      const matrix = new T.Matrix4();
      for (const a of assets) {
        const mesh = group.children.find(o => o.name === "forge-object-" + a.hash) as T.InstancedMesh;
        expect(mesh.count).toBe(a.poses.length);
        a.poses.forEach((pose, i) => {
          mesh.getMatrixAt(i, matrix);
          expect(matrix.elements[13]).toBeCloseTo((pose.y + (pose.liftMm ?? 0)) / 1000);
        });
      }
      for (const x of [-4,-1,0,4,7,12,35,80]) {
        models.viewer(new T.Vector3(x,1.6,place === "bunker" ? 6 : -2.6));
        expect(group.children.length).toBeLessThanOrEqual(25);
        expect(group.children.length).toBeGreaterThan(0);
      }
      if (place === "bunker") {
        const ground = (x:number,z:number,from:number) => blockout.floor(x,z,from,-Infinity);
        models.apply(r.studio!.models!,ground);
        const patches = () => (group.getObjectByName("studio-contact") as T.InstancedMesh).count;
        expect(patches()).toBe(19);
        for (const [hide, left] of [[true,4],[false,0]] as const) {
          for (const [hash, batch] of models["groups"]) if (hashes.includes(hash) === hide) {
            for (const copy of batch.copies) copy.hidden = true;
            batch.draw();
          }
          models["updateContacts"](ground,r.studio!.effects);
          expect(patches()).toBe(left);
        }
      }
      models.apply([], () => null);
    } finally {
      faceCuts.open = cuts;
      roomFittings.open = fittings;
    }
  });
}
it("fits a four metre board, limits the assembled size and keeps a large draft editable", () => {
  const d = new Draft();
  const part = { ...furnitureModels.table().parts[0], width: 4000, height: 40, depth: 400, y: 20 };
  delete part.edits;
  d.restore(JSON.stringify({ version: 1, parts: [part], next: 3 }));
  d.selection.depth = 9;
  d.transform({ ...d.part, yaw: 90 });
  expect(bodyBounds(d.model, 100).d).toBe(4000);
  expect(() => d.transform({ ...d.part, width: 4001 })).toThrow();
  expect(() => d.change((m, p) => { m.parts.push({ ...p, id: m.next++, z: 20 }); })).toThrow(/four metres/);
  expect(() => d.change((_, p) => { p.edits = [["Face", 0, 10, 0, 0]]; })).toThrow(/four metres/);
  const parts = Array.from({ length: limit }, (_, i) => ({ ...part, width: 90, id: i+2, y: 20 + 30*i }));
  const raw = JSON.stringify({ version: 1, parts, next: limit + 2 });
  expect(raw.length).toBeGreaterThan(12000);
  d.restore(raw);
  expect(d.model.parts).toHaveLength(128);
  expect(() => d.add()).toThrow();
  expect(() => decodeDraft(raw.padEnd(maxDraft + 1))).toThrow(/exceeds/);
});

it("uses the very same bevel on the workbench, with closed outward faces and one-step undo", () => {
  const d = new Draft();
  d.add("Box");
  d.change((_, p) => { Object.assign(p, { width: 1500, height: 40, depth: 180, finish: "Oak" }); });
  const before = assetId(d.model);
  const actions = new Map<string, UiAction>();
  const e = new MeshEdit(d, () => {}, words => { throw Error(words); });
  e.actions(row => actions.set(row.id, row), () => {});
  const run = (id: string, n?: number) => actions.get("fg-studio-mesh-" + id)!.act(n?.toString());
  run("Face");
  run("step", 2);
  run("chamfer");
  expect(d.part.edits).toEqual([["Chamfer", 3, 1500, 40, 180]]);
  const data = cage("Box", d.part.edits);
  expect(data.points).toHaveLength(24);
  expect(data.faces).toHaveLength(26);
  const edges = new Set<string>();
  for (const face of data.faces) {
    const [a,b,c] = face.map(i => new T.Vector3(...data.points[i]));
    expect(b.sub(a).cross(c.sub(a)).dot(a)).toBeGreaterThan(0);
    face.forEach((i,k) => edges.add([i, face[(k+1) % face.length]].join()));
  }
  expect(edges.size).toBe(96);
  for (const edge of edges) expect(edges.has(edge.split(",").reverse().join())).toBe(true);
  expect(assetId(d.model)).not.toBe(before);
  d.history();
  expect(assetId(d.model)).toBe(before);
  e.dispose();
  for (const invalid of [0, .5, 20, 21, -1])
    expect(() => cage("Box", [["Chamfer", invalid, 1500, 40, 180]])).toThrow();
  expect(() => cage("Plane", [["Chamfer", 2, 60, 40, 60]])).toThrow();
  expect(() => cage("Box", [["Flip", 0], ["Chamfer", 2, 60, 40, 60]])).toThrow();
});

it("bakes and reuses the building finishes without changing the five original choices", () => {
  const model = lantern();
  building.forEach((name, i) => { model.parts[i].finish = model.parts[i + building.length].finish = name; });
  const parts = new Parts();
  parts.draw(decodeDraft(JSON.stringify(model)));
  building.forEach((name, i) => {
    const material = parts.meshes[i].material;
    expect(material.name).toBe(name);
    expect(parts.meshes[i + building.length].material).toBe(material);
    if (["Oak","Walnut","Cloth"].includes(name)) {
      expect((material.map as T.DataTexture).image.width).toBe(128);
      return;
    }
    expect((material.map as T.DataTexture).image.width).toBe(64);
    expect(material.roughnessMap).toBeTruthy();
    expect(material.bumpMap).toBeTruthy();
  });
  parts.dispose();
});

it("drops the bunk outside the guard desk view, keeping a piece if either eye can see it", () => {
  const group = new T.Group(), models = new PlacedModels(group), desk = x10[0];
  const assets = putModel(undefined, furnitureModels.bunk(), { x: 4370, y: 0, z: 4870, yaw: 0, scale: 100, solid: 1 }, true);
  const head = new T.Vector3(desk.x, 1.6, desk.z);
  models.apply(assets, () => 0);
  models.viewer(head);
  group.updateMatrixWorld();
  // IWER in forge-x10-seen, 1280 x 900 split between the eyes.
  const eyes = [-.0315, .0315].map(offset => {
    const eye = new T.PerspectiveCamera(90, 640 / 900, .01, 100);
    eye.position.copy(head);
    eye.rotation.y = T.MathUtils.degToRad(desk.yaw);
    eye.translateX(offset);
    eye.updateMatrixWorld();
    return eye;
  });
  const view = () => new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera(eyes));
  const pair = view(), bunk = group.children.filter(o => o.name.startsWith("forge-object-")) as T.InstancedMesh[];
  const offered = bunk.filter(m => pair.intersectsObject(m));
  expect(offered.map(m => m.geometry.index!.count / 3)).toEqual([1364, 440]);
  for (const m of offered) {
    const matrix = new T.Matrix4();
    m.getMatrixAt(0, matrix);
    m.geometry.computeBoundingBox();
    expect(pair.intersectsBox(m.geometry.boundingBox!.clone().applyMatrix4(matrix))).toBe(false);
    expect(m.intersectsFrustum(pair)).toBe(false);
  }
  eyes[1]!.lookAt(4.37, 1, 4.87);
  eyes[1]!.updateMatrixWorld();
  for (const m of offered) expect(m.intersectsFrustum(view())).toBe(true);
  // A quarter turn around the viewer brings the bunk from the left to straight ahead.
  group.rotation.y = -Math.PI / 2;
  group.position.copy(head).sub(head.clone().applyQuaternion(group.quaternion));
  group.updateMatrixWorld();
  for (const m of offered) expect(m.intersectsFrustum(pair)).toBe(true);
  group.rotation.y = 0;
  group.position.set(0, 0, 0);
  group.updateMatrixWorld();
  for (const m of offered) {
    m.setMatrixAt(0, new T.Matrix4().makeTranslation(6, 0, 6.6));
    expect(m.intersectsFrustum(pair)).toBe(true);
  }
  models.apply([], () => null);
});

it("reduces the actual table batches after a few metres and keeps full collision", () => {
  const group = new T.Group(), models = new PlacedModels(group);
  const assets = putModel(undefined, furnitureModels.table(), { x: 0, y: 0, z: 0, scale: 100, yaw: 0, solid: 1 });
  models.apply(assets, () => 0);
  const count = () => group.children.filter(m => m.name !== "studio-contact").reduce((n,m) => n + (m as T.Mesh).geometry.index!.count / 3, 0);
  const full = count();
  models.viewer(new T.Vector3(0,1.6,5));
  expect(count()).toBeLessThan(full);
  let facets = 0;
  models.facets(() => facets++, true);
  expect(facets).toBe(full);
  models.viewer(new T.Vector3(0,1.6,1));
  expect(count()).toBe(full);
  models.apply([], () => null);
});

it("recalls each placed version with its name, fits the turntable and lets a maker edit a copy", async () => {
  const { Workbench } = await import("../src/studio-bench.js");
  const state = { models: Object.values(furnitureModels).map(build =>
    putModel(undefined, build(), { x: 0, y: 0, z: 0, yaw: 0, scale: 100 })[0]) };
  const f = {
    panel: "studio", group: new T.Group(), view: { active: true }, inXR: false,
    editorCamera: new T.PerspectiveCamera(), blockout: { state },
    warning: (s: string) => { throw Error(s); },
  };
  const kit = { scene: new T.Scene(), controls: { add() {} } };
  const bench = new Workbench(f as never, kit as never);
  Object.assign(f, { bench });
  const actions = new Map<string, UiAction>();
  bench.actions(a => actions.set(a.id, a));
  const press = (id: string) => {
    const a = actions.get("fg-studio-" + id)!;
    expect(a.hidden?.()).toBeFalsy();
    a.act();
  };
  bench.frame();
  expect(bench.view!.parts.group.scale.x).toBe(1);
  for (const a of state.models) {
    press("recall");
    expect(bench.draft.name).toBeTruthy();
    expect(assetId(bench.draft.model)).toBe(a.hash);
    expect(actions.get("fg-studio-terms")!.hidden?.()).toBe(false);
    const parts = bench.view!.parts;
    const matrix = new T.Matrix4().makeScale(...parts.group.scale.toArray());
    const bounds = new T.Box3();
    for (const m of parts.meshes) bounds.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrix).applyMatrix4(matrix));
    expect(bounds.max.y).toBeLessThanOrEqual(.501);
    expect(bounds.getSize(new T.Vector3()).x).toBeLessThan(.6);
    press("finish");
    expect(assetId(a.model)).toBe(a.hash);
    expect(assetId(bench.draft.model)).not.toBe(a.hash);
    expect(actions.get("fg-studio-terms")!.hidden?.()).toBe(true);
    press("version");
  }
  f.panel = "terrain";
  bench.frame();
  expect(bench.view).toBeUndefined();
});

it("recognises format 35 stock, finishes and edits without upgrading the lantern", () => {
  const old = lantern();
  const pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 100 };
  expect(needsStudio35(putModel([],old,pose)[0])).toBe(false);
  const draft = new Draft();
  draft.add("Box");
  const read = () => readDraft(JSON.stringify(draft.model)).needs35;
  expect(read()).toBe(false);
  draft.part.width = 601;
  expect(read()).toBe(true);
  draft.part.width = 600;
  draft.part.finish = "Linen";
  expect(read()).toBe(true);
  draft.part.finish = "Porcelain";
  draft.part.edits = [["Chamfer",2,600,100,100]];
  expect(read()).toBe(true);
  draft.part.edits = [["Inset",0,2,710,100,100]];
  expect(read()).toBe(true);
  expect(Object.keys(previewTint).sort()).toEqual([...finishes].sort());
});

it("keeps the grain along the stock, varies boards and cuts across the rings at their ends", () => {
  const parts = new Parts();
  parts.draw(furnitureModels.table());
  const first = parts.meshes[0], second = parts.meshes[1];
  const { uv, normal } = first.geometry.attributes;
  expect(uv.getX(0)).not.toBe(second.geometry.attributes.uv.getX(0));
  const along: number[] = [], across: number[] = [];
  for (let i=0;i<uv.count;i++) {
    if (Math.abs(normal.getX(i)) === 1) expect(uv.getY(i)).toBeGreaterThan(.75);
    if (normal.getY(i) === 1) {
      expect(uv.getX(i)).not.toBe(second.geometry.attributes.uv.getX(i));
      along.push(uv.getX(i));
      across.push(uv.getY(i));
    }
  }
  expect(Math.max(...along)-Math.min(...along)).toBeGreaterThan(1);
  expect(Math.max(...across)).toBeLessThan(.75);
  const { data } = (first.material.map as T.DataTexture).image;
  const red = Array.from(data).filter((_,i) => i%4 === 0);
  expect(Math.max(...red)-Math.min(...red)).toBeLessThan(45);
  parts.dispose();
});

it("keeps the transparent chimney, bright flame and darker firebox edges at every distance", () => {
  for (const model of [furnitureModels.lamp(),furnitureModels.stove()]) {
    const parts = new Parts();
    parts.draw(model);
    for (const detail of [0,1,2] as const) {
      const group = parts.compact(detail);
      const materials = group.children.map(m => (m as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material);
      const find = (name: string) => materials.find(m => m.name === name)!;
      if (find("Glass")) {
        expect(find("Glass").opacity).toBeLessThan(.3);
        expect(find("Glass").depthWrite).toBe(false);
        expect(find("Old brass").emissive.getHex()).toBe(0);
        expect(find("Amber").emissive.r).toBeGreaterThan(.9);
      } else {
        const { data,width } = (find("Embers").emissiveMap as T.DataTexture).image;
        expect(data[4*(64*width+64)]).toBeGreaterThan(data[4*64*width]+120);
      }
      for (const m of group.children) (m as T.Mesh).geometry.dispose();
    }
    parts.dispose();
  }
});

it("averages the weave to a flat colour by the second mip on both beds",()=>{
  for (const build of [furnitureModels.bed,furnitureModels.bunk]) {
    const parts = new Parts();
    parts.draw(build());
    for (const finish of ["Cloth","Linen"]) {
      const map = parts.meshes.find(m=>m.material.name===finish)!.material.map as T.DataTexture;
      expect(map.generateMipmaps).toBe(true);
      expect(map.minFilter).toBe(T.LinearMipmapLinearFilter);
      const {width,height,data} = map.image;
      const swatches = new Set<number>();
      const sums = new Set<number>();
      for (let y=0;y<height;y+=4) for (let x=0;x<width;x+=4) {
        let total=0;
        for(let i=0;i<16;i++) {
          const red=data[4*((y+Math.floor(i/4))*width+x+i%4)];
          swatches.add(red);
          total+=red;
        }
        sums.add(total);
      }
      expect(swatches.size).toBeGreaterThan(1);
      expect(sums.size).toBe(1);
    }
    parts.dispose();
  }
});

it("gives the lamp a round reservoir, a taller flame and a grazing highlight in the Forge",()=>{
  const model = furnitureModels.lamp(), parts=new Parts();
  parts.draw(model);
  const flame=model.parts.find(p=>p.name==="Flame")!;
  expect(flame.height).toBeGreaterThan(56);
  const foot=model.parts.find(p=>p.name==="Foot")!;
  expect(cage(foot.shape,foot.edits).points.filter(p=>p[1]===500)).toHaveLength(32);
  const reservoir=model.parts.find(p=>p.name==="Oil reservoir")!;
  expect(cage(reservoir.shape,reservoir.edits).points.filter(p=>p[1]===-500)).toHaveLength(32);
  const glass=parts.meshes.find(m=>m.material.name==="Glass")!.material;
  const shader = {fragmentShader:T.ShaderLib.standard.fragmentShader};
  glass.onBeforeCompile(shader as never,{} as never);
  expect(shader.fragmentShader).toContain("float glint");
  expect(shader.fragmentShader).toContain("#include <opaque_fragment>");
  parts.dispose();
});

it("centres rings on both cuts of every log with quiet variation around a ring",()=>{
  const parts=new Parts();
  parts.draw(furnitureModels.firewood());
  const cuts=parts.meshes.filter(m=>m.name.startsWith("Cut end"));
  expect(cuts).toHaveLength(18);
  for (const m of cuts) {
    const uv=m.geometry.attributes.uv;
    const u=Array.from({length:uv.count},(_,i)=>uv.getX(i));
    const v=Array.from({length:uv.count},(_,i)=>uv.getY(i));
    expect((Math.max(...u)+Math.min(...u))/2).toBeCloseTo(.5,1);
    expect((Math.max(...v)+Math.min(...v))/2).toBeCloseTo(.875,3);
    expect(Math.min(...v)).toBeGreaterThan(.75);
  }
  const {data,width}=(cuts[0].material.map as T.DataTexture).image;
  const red=(x:number,y:number)=>data[4*(width*y+x)];
  const radial:number[]=[];
  for(let r=1;r<=10;r++){
    const around=[red(63,112+r),red(63,112-r),red(64+Math.round(r*128/31)-1,112)];
    expect(Math.max(...around)-Math.min(...around)).toBeLessThan(13);
    radial.push(around[0]);
  }
  expect(Math.max(...radial)-Math.min(...radial)).toBeGreaterThan(14);
  parts.dispose();
});

it("keeps closed quad surfaces facing out on the shelf",()=>{
  for(const build of Object.values(furnitureModels)) for(const p of build().parts){
    if(p.edits?.[0][0]!=="Mesh") continue;
    const {points,faces}=cage(p.shape,p.edits);
    const edges=new Map<number,number>();
    const positions=points.map(point=>new T.Vector3(...point));
    let volume=0;
    for(const face of faces){
      face.forEach((a,i)=>{
        const b=face[(i+1)%4], key=256*Math.min(a,b)+Math.max(a,b);
        edges.set(key,(edges.get(key)??0)+1);
      });
      const [a,b,c,d]=face.map(i=>positions[i]);
      volume+=a.dot(b.clone().cross(c))+a.dot(c.clone().cross(d));
    }
    // Open profiles such as a glass chimney have no enclosed volume.
    if([...edges.values()].every(n=>n===2)) expect(volume,p.name).toBeGreaterThan(0);
  }
});

it("retains the seat hollow and the editable quad cages from the mesh desk",()=>{
  for(const build of Object.values(sculpted)){
    const model=build();
    expect(model.parts.every(p=>p.edits?.[0][0]==="Mesh")).toBe(true);
    const first=assetId(model);
    model.parts[0].x++;
    expect(assetId(build())).toBe(first);
  }
  const parts=new Parts();
  parts.draw(sculpted.armchair());
  parts.group.updateMatrixWorld(true);
  const cushion=parts.meshes.find(m=>m.name.startsWith("Sunken cushion"))!;
  const height=(x:number)=>new T.Raycaster(new T.Vector3(x,1,.05),new T.Vector3(0,-1,0))
    .intersectObject(cushion)[0].point.y;
  expect(height(0)).toBeGreaterThan(.37);
  expect(Math.min(height(-.205),height(.205))-height(0)).toBeGreaterThan(.04);
  parts.dispose();
});
