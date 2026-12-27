import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { furnitureGallery } from "../src/store-tour.js";
import { shelf } from "../src/store-shelf.js";
import { furnitureModels } from "../src/furniture-models.js";
import { tavern } from "../src/furniture-tavern.js";
import { modelTriangles } from "../src/studio-assets.js";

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
    await button("next").act();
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
  const released=()=>{
    const events:ReturnType<typeof vi.fn>[]=[];
    const geometry=new Set<T.BufferGeometry>(), materials=new Set<T.MeshStandardMaterial>();
    mounted().traverse(m=>{
      if(m instanceof T.Mesh){geometry.add(m.geometry); materials.add(m.material);}
    });
    for(const resource of [...geometry,...materials,...Array.from(materials,m=>m.map).filter(Boolean)]){
      const done=vi.fn();
      resource!.addEventListener("dispose",done);
      events.push(done);
    }
    return ()=>events.forEach(done=>expect(done).toHaveBeenCalledOnce());
  };
  const stall=released();
  const before=mounted().rotation.y;
  await button("turn").act();
  expect(mounted().rotation.y).toBeCloseTo(before+Math.PI/2);
  await gallery.open("tankard");
  stall();
  const tankard=released();
  const pending=gallery.open("bed");
  gallery.dispose();
  await pending;
  tankard();
  expect(anchor.children).toEqual([neighbour]);
  expect(gallery.actions.every(a=>a.hidden?.())).toBe(true);
  await gallery.action.act();
  expect(gallery.active).toBe(false);
});
