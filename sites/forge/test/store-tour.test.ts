import * as T from "three";
import { createControls } from "nswp-sdk/ui";
import { afterEach, expect, it, vi } from "vitest";
import { furnitureGallery } from "../src/store-tour.js";
import { shelf } from "../src/store-shelf.js";
import { furnitureModels } from "../src/furniture-models.js";
import { tavern } from "../src/furniture-tavern.js";
import { modelTriangles } from "../src/studio-assets.js";
import { Parts } from "../src/studio-mesh.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup() {
  const anchor = new T.Group(), neighbour = new T.Group();
  anchor.add(neighbour);
  const refresh = vi.fn(), say = vi.fn();
  const gallery = furnitureGallery({ anchor, refresh, say, section: "tour" });
  const button = (id: string) => gallery.actions.find(a => a.id === "tour-furniture-" + id)!;
  const mounted = () => anchor.children[1];
  return { anchor, neighbour, gallery, button, mounted, refresh, say };
}

// The kit schedules a wrist press on a microtask. Drive it through the
// actual controls before there is a world editor, pointer or placed copy.
it("leaves no queued wrist press behind when leaving the stop, then reopens normally", async () => {
  const controls = createControls({ title: "Forge" });
  const anchor = new T.Group();
  const gallery = furnitureGallery({ anchor, refresh: () => controls.add(), say: vi.fn() });
  controls.add(...gallery.actions);
  const rows = () => controls.view().sections.find(s => s.id === "my-worlds")?.items ?? [];
  const labels = () => rows().map(i => i.label);
  const id = gallery.action.id;
  expect(labels()).toEqual(["Furniture gallery"]);
  expect(controls.run(id)).toBe(true);
  gallery.close();
  await Promise.resolve();
  expect(gallery.active).toBe(false);
  expect(anchor.children).toHaveLength(0);
  expect(labels()).toEqual(["Furniture gallery"]);

  expect(controls.run(id)).toBe(true);
  await Promise.resolve();
  expect(labels()).toEqual(["Opening…", "Back to tour"]);
  expect(controls.run(id + "-next")).toBe(false);
  await vi.waitFor(() => expect(gallery.current).toBe("bar"));
  expect(labels()).toEqual([
    "Bar counter · 260 × 107 × 82 cm", "Previous piece", "Next piece",
    "Turn a quarter", "See the cabin", "Back to tour",
  ]);
  expect(rows()[0].kind).toBe("line");
  expect(controls.run(id + "-piece")).toBe(false);
  expect(controls.run(id + "-collection")).toBe(true);
  await vi.waitFor(() => expect(gallery.current).toBe("chair"));
  expect(labels()[0]).toBe("Spindle chair · 45 × 91 × 50 cm");
  expect(labels()).toContain("See the bunker");
  expect(controls.run(id + "-close")).toBe(true);
  await Promise.resolve();
  expect(anchor.children).toHaveLength(0);
  expect(labels()).toEqual(["Furniture gallery"]);
  gallery.dispose();
  expect(labels()).toEqual([]);
  expect(controls.run(id)).toBe(false);
});

function trackRelease(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return;
    resources.add(obj.geometry);
    resources.add(obj.material);
    // The same packed texture can supply roughness, metalness and bump.
    for (const value of Object.values(obj.material)) {
      if (value instanceof T.Texture) resources.add(value);
    }
  });
  const counts = [...resources].map(resource => {
    let count = 0;
    resource.addEventListener("dispose", () => count++);
    return () => count;
  });
  return () => {
    expect(root.parent).toBeNull();
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.every(count => count() === 1)).toBe(true);
  };
}

it("leaves the exhibit unloaded until pressed and ignores a late import after exit", async () => {
  const build = vi.spyOn(furnitureModels,"bar");
  const other = vi.spyOn(furnitureModels,"bed");
  const {gallery,anchor,neighbour,button} = setup();
  expect(gallery.actions.filter(a=>!a.hidden?.())).toEqual([gallery.action]);
  expect(gallery.actions.every(a=>a.section==="tour")).toBe(true);
  const pending = gallery.action.act();
  expect(button("close").hidden?.()).toBe(false);
  await button("close").act();
  await pending;
  expect(build).not.toHaveBeenCalled();
  expect(anchor.children).toEqual([neighbour]);
  await gallery.action.act();
  expect(build).toHaveBeenCalledOnce();
  expect(other).not.toHaveBeenCalled();
  expect(gallery.current).toBe("bar");
  gallery.dispose();
});

it("shows every exact Store copy once, with all pub pieces together and no account or download", async () => {
  const entries = shelf(), seen = new Set<string>(), pub = new Set<string>();
  const request = vi.fn(()=>{throw Error("Offline");});
  for (const name of ["fetch","WebSocket","Image"]) vi.stubGlobal(name,request);
  const {gallery,button,anchor,mounted,say} = setup();
  await gallery.action.act();
  for(let i=0;i<entries.length;i++) {
    const entry=entries.find(e=>e.id===gallery.current)!;
    expect(entry).toBeDefined();
    seen.add(entry.id);
    if(i<Object.keys(tavern).length) pub.add(entry.id);
    expect(anchor.children).toHaveLength(2);
    expect(mounted().name).toBe("tour-furniture-"+entry.hash);
    const caption=button("piece").label;
    expect(typeof caption==="function" && caption()).toContain(entry.title);
    const stock=mounted().children[1];
    const bounds=new T.Box3().setFromObject(stock,true);
    expect(bounds.min.y).toBeCloseTo(.78,5);
    expect(bounds.max.y).toBeLessThanOrEqual(1.941);
    const model=entry.load();
    const meshes=stock.children[0].children as T.Mesh[];
    expect(meshes).toHaveLength(new Set(model.parts.map(p=>p.finish)).size);
    expect(meshes.reduce((sum,m)=>sum+m.geometry.index!.count/3,0)).toBe(modelTriangles(model));
    const released = trackRelease(mounted());
    await button("next").act();
    released();
  }
  expect(seen.size).toBe(42);
  expect(pub).toEqual(new Set(Object.keys(tavern)));
  expect(gallery.current).toBe("bar");
  expect(say).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  gallery.dispose();
});

it("changes collections, turns in place, and releases geometry, materials and maps on switch or close", async()=>{
  const {gallery,anchor,neighbour,button,mounted}=setup();
  await gallery.action.act();
  await button("previous").act();
  expect(gallery.current).toBe("signpost");
  for (const id of ["bar","chair","desk","stall"]) {
    await button("collection").act();
    expect(gallery.current).toBe(id);
  }
  const stall=trackRelease(mounted());
  const before=mounted().rotation.y;
  await button("turn").act();
  expect(mounted().rotation.y).toBeCloseTo(before+Math.PI/2);
  await gallery.open("tankard");
  stall();
  const tankard=trackRelease(mounted());
  const pending=gallery.open("bed");
  gallery.dispose();
  await pending;
  tankard();
  expect(anchor.children).toEqual([neighbour]);
  expect(gallery.actions.every(a=>a.hidden?.())).toBe(true);
  await gallery.action.act();
  expect(gallery.active).toBe(false);
});

it("keeps only the last selection and can close mid-switch without disturbing neighbouring objects", async () => {
  const { gallery, anchor, neighbour, mounted, say } = setup();
  const skipped = vi.spyOn(furnitureModels, "bunk");
  await gallery.open("chair");
  const chair = trackRelease(mounted());
  await Promise.all([gallery.open("bunk"), gallery.open("desk")]);
  expect(skipped).not.toHaveBeenCalled();
  expect(gallery.current).toBe("desk");
  expect(anchor.children).toHaveLength(2);
  chair();

  const desk = trackRelease(mounted());
  const pending = gallery.open("bunk");
  gallery.close();
  await gallery.open("lamp");
  await pending;
  expect(skipped).not.toHaveBeenCalled();
  desk();
  expect(gallery.current).toBe("lamp");
  const lamp = trackRelease(mounted());
  gallery.close();
  gallery.dispose();
  lamp();
  expect(anchor.children).toEqual([neighbour]);
  expect(say).not.toHaveBeenCalled();
});

it("honours leaving the stop from a Three removal listener while changing pieces", async () => {
  const { gallery, anchor, neighbour, mounted, say } = setup();
  const dispose = vi.spyOn(Parts.prototype, "dispose");
  await gallery.open("bar");
  const bar = trackRelease(mounted());
  mounted().addEventListener("removed", () => gallery.close());
  await gallery.open("chair");
  expect(gallery.active).toBe(false);
  expect(gallery.current).toBeUndefined();
  expect(anchor.children).toEqual([neighbour]);
  bar();
  // Both the outgoing bar and the chair that never reached the scene.
  expect(dispose).toHaveBeenCalledTimes(2);
  expect(new Set(dispose.mock.contexts).size).toBe(2);
  expect(say).not.toHaveBeenCalled();
  gallery.dispose();
});
