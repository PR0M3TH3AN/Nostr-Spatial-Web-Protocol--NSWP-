import { expect, it, vi } from "vitest";
import * as T from "three";
import { EditorPreview, wireBand, bands, registerWireTiers } from "../src/editor-preview.js";
import { TerrainMesh, ViewInstances } from "../src/visibility.js";
import { Wrist } from "../src/wrist.js";
import type { Forge } from "../src/forge.js";

function world() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x224477);
  scene.fog = new T.Fog(0x527f8a, 2, 36);
  const group = new T.Group();
  const sun = new T.DirectionalLight(0xffab12);
  const sky = new T.Mesh();
  sky.name = "forge-daylight";
  const weather = new T.Points();
  weather.name = "forge-weather";
  const horizon = new T.Mesh();
  horizon.name = "forge-skybox";
  const land = new TerrainMesh();
  const tool = new T.Mesh();
  const plants = new ViewInstances(new T.BoxGeometry(), new T.MeshLambertMaterial(), 1);
  plants.setColorAt(0,new T.Color(0x303844));
  plants.userData.detail = 0;
  const unused = new T.PointLight();
  unused.visible = false;
  group.add(sun, horizon, land, tool, plants, unused);
  scene.add(group, sky, weather);
  const water = {sky:new T.Color(0xffab12), ambient:new T.Color(0x0066aa), sunlight:new T.Vector4(0,1,2,.4)};
  return {scene, group, sun, sky, weather, horizon, land, tool, plants, unused, water};
}

it("neutral and wire passes restore fog, weather, water, geometry, light and tool state", () => {
  const preview = new EditorPreview();
  expect(preview.mode).toBe("game");
  const {scene,group,sun,sky,weather,horizon,land,tool,plants,unused,water} = world();
  const {background,fog} = scene;
  const waterBefore = JSON.stringify(water);
  const originals = [land.material, tool.material, plants.material];
  for (const mode of ["neutral", "wire", "neutral"] as const) {
    preview.mode = mode;
    preview.begin(scene,group,water,[tool]);
    expect(scene.fog).toBeNull();
    expect(scene.background).not.toBe(background);
    expect([sun,sky,weather,horizon,unused].every(o=>!o.visible)).toBe(true);
    expect(scene.children.filter(o=>o.visible && o instanceof T.AmbientLight)).toHaveLength(1);
    expect(water.sunlight.w).toBe(-1);
    expect(water.ambient.getHex()).toBe(0xffffff);
    expect(tool.material).toBe(originals[1]);
    if (mode === "neutral") expect(land.material).toBe(originals[0]);
    else {
      expect((land.material as T.MeshBasicMaterial).wireframe).toBe(true);
      expect((plants.material as T.MeshBasicMaterial).color.getHexString()).toBe(bands[4][1].slice(1));
      expect(plants.instanceColor).not.toBeNull();
      expect(plants.material).not.toBe(land.material);
    }
    preview.end(scene,water);
    expect(scene.fog).toBe(fog);
    expect(scene.background).toBe(background);
    expect(JSON.stringify(water)).toBe(waterBefore);
    expect([sun,sky,weather,horizon].every(o=>o.visible)).toBe(true);
    expect(unused.visible).toBe(false);
    expect([land.material, tool.material, plants.material]).toEqual(originals);
    expect(scene.children.some(o=>o.visible && o instanceof T.AmbientLight)).toBe(false);
  }
});

it("wire bands follow selected detail, including reduced index ranges", () => {
  const {land,plants,tool} = world();
  for (const level of [0,1,2,3,4]) {
    land.userData.patchTier = level;
    expect(wireBand(land)).toBe(level);
  }
  land.userData.patchTier = 0;
  land.geometry.setDrawRange(20,6);
  expect(wireBand(land)).toBe(1);
  for (const level of [2,1,0]) {
    plants.userData.detail = level;
    expect(wireBand(plants)).toBe(4-2*level);
  }
  expect(wireBand(tool)).toBe(5);
});

it("wrist choices keep the active tool and prevent preview changes during Explore", () => {
  const f = {panel:"terrain", inXR:true, playing:false, mode:"add", previewMode:new EditorPreview(),refreshActions:vi.fn()};
  const wrist = new Wrist(f as unknown as Forge);
  const actions = wrist.shortcuts([],()=>false);
  const action = (id:string)=>actions.find(a=>a.id==="arm-"+id)!;
  expect(action("preview-wire").hidden?.()).toBe(true);
  action("preview").act();
  expect(action("preview-wire").hidden?.()).toBe(false);
  action("preview-wire").act();
  expect(f.previewMode.mode).toBe("wire");
  expect(f.mode).toBe("add");
  expect(action("preview-wire").hidden?.()).toBe(true);
  f.playing = true;
  action("preview-neutral").act();
  expect(f.previewMode.mode).toBe("wire");
});

it("mixed terrain effects follow batch repacks without changing shared colours or splitting draws", () => {
  const {scene,group,water,plants} = world();
  const preview = new EditorPreview();
  const debris = new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial({vertexColors:true}));
  const original = new T.Float32BufferAttribute(new Float32Array(24*3),3);
  const tint = plants.instanceColor;
  debris.geometry.setAttribute("color",original);
  group.add(debris);
  const rebuild = vi.fn();
  let tier = 2;
  registerWireTiers(debris,paint=>{
    rebuild();
    paint(0,0);
    paint(1,tier);
  });
  registerWireTiers(plants,paint=>paint(0,tier));
  preview.mode = "neutral";
  preview.begin(scene,group,water,[]);
  expect(rebuild).not.toHaveBeenCalled();
  preview.end(scene,water);
  preview.mode = "wire";
  for (const next of [2,2,4]) {
    if (tier !== next) {
      tier = next;
      debris.geometry.index!.needsUpdate = true;
      plants.instanceMatrix.needsUpdate = true;
    }
    preview.begin(scene,group,water,[]);
    expect(debris.geometry.attributes.color.getX(1)).toBeCloseTo(new T.Color(bands[tier][1]).r,2);
    expect(plants.instanceColor!.getX(0)).toBeCloseTo(new T.Color(bands[tier][1]).r,2);
    preview.end(scene,water);
    expect(debris.geometry.attributes.color).toBe(original);
    expect(plants.instanceColor).toBe(tint);
  }
  expect(rebuild).toHaveBeenCalledTimes(2);
});
