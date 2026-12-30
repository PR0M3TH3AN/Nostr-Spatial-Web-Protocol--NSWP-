import { heardPad } from "nswp-sdk/three";
import type { QuestStop } from "./quest-stops.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { GroundSamples } from "./layers-tour.js";
import type { createLandformsTour } from "./voxel/mountain-tour.js";
import type * as Three from "three";
import { newRecipe } from "./voxel/recipe.js";

const section = "my-worlds";

export function stand() {
  const recipe = newRecipe(1729);
  recipe.terrain.heightMm = 0;
  return recipe;
}

function mount(forge: Forge, recipe: ReturnType<typeof stand>, root: Three.Group, z: number, dispose: () => void) {
  const ground = forge.groundBelow(recipe, 0, z, recipe.boundsMm[4]/1000) ?? forge.groundOffset;
  root.position.set(0, ground + .92, z);
  forge.group.add(root);
  function close(event: PageTransitionEvent) {
    if (event.persisted) return;
    removeEventListener("pagehide", close);
    dispose();
  }
  addEventListener("pagehide", close);
}

// Route only the local table. The tour host reserves the canvas and XR
// trigger while here so release cannot also walk through the exhibit.
function tableInput(T: typeof Three, kit: WorldKit, table: ReturnType<typeof createLandformsTour>) {
  const { renderer, camera } = kit.drawnWith!;
  const canvas = renderer.domElement;
  const mouse = new T.Vector2(), caster = new T.Raycaster();
  const abort = new AbortController();
  const options = { capture:true, signal:abort.signal };
  const blocked = () => kit.editorCovered?.() || kit.crossingActive?.();
  function point(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    mouse.set((event.clientX-box.left)*2/box.width-1, 1-(event.clientY-box.top)*2/box.height);
    caster.setFromCamera(mouse, camera);
    return caster.ray;
  }
  function take(event: Event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0 || blocked() || !table.press(event.pointerId, point(event))) return;
    canvas.setPointerCapture(event.pointerId);
    take(event);
  }, options);
  canvas.addEventListener("pointermove", event => {
    if (blocked()) return;
    table.move(event.pointerId, point(event));
    if (table.owner === event.pointerId) take(event);
  }, options);
  canvas.addEventListener("pointerup", event => {
    if (table.release(event.pointerId)) take(event);
  }, options);
  function lost(event: PointerEvent) {
    if (table.owner === event.pointerId) table.cancel();
  }
  canvas.addEventListener("lostpointercapture", lost, options);
  canvas.addEventListener("pointercancel", lost, options);
  canvas.addEventListener("wheel", event => {
    if (!blocked() && table.wheel(-Math.sign(event.deltaY))) take(event);
  }, {...options, passive:false});
  const cancel = () => { if (table.owner !== undefined) table.cancel(); };
  window.addEventListener("blur", cancel, options);
  window.addEventListener("keydown", event => {
    if (event.key === "Escape") cancel();
    if (blocked() || event.repeat || event.isComposing || !(event.ctrlKey || event.metaKey) ||
        event.code !== "KeyZ" || (event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.matches("input,textarea,select")))) return;
    take(event);
    if (event.shiftKey) table.redo();
    else table.undo();
  }, options);

  const ray = new T.Ray(), rotation = new T.Quaternion();
  let active = 0, undoDown = false;
  const hands = [0,1].map(slot => {
    const controller = renderer.xr.getController(slot), id = -1-slot;
    function aim() {
      if (!controller.visible || !renderer.xr.isPresenting || kit.crossingActive?.() ||
          kit.editingBlocked?.() || kit.editorRayBlocked?.(slot)) return false;
      controller.getWorldPosition(ray.origin);
      controller.getWorldQuaternion(rotation);
      ray.direction.set(0,0,-1).applyQuaternion(rotation);
      return true;
    }
    function press() {
      if (table.owner !== undefined || !aim()) return;
      active = slot;
      table.press(id, ray, ray.origin.y);
    }
    function release() { table.release(id); }
    function disconnect() { if (table.owner === id) table.cancel(); }
    controller.addEventListener("selectstart",press);
    controller.addEventListener("selectend",release);
    controller.addEventListener("disconnected",disconnect);
    return {
      move() {
        if (!controller.visible) disconnect();
        if (aim()) table.move(id, ray, ray.origin.y);
      },
      dispose() {
        controller.removeEventListener("selectstart",press);
        controller.removeEventListener("selectend",release);
        controller.removeEventListener("disconnected",disconnect);
      }
    };
  });
  return {
    frame(dt: number) {
      const xr = renderer.xr.isPresenting;
      table.frame(xr ? renderer.xr.getCamera() : camera, xr, dt);
      if (xr) {
        hands[active].move();
        const session = renderer.xr.getSession();
        const sources = session?.inputSources;
        let down = false;
        if (sources) for (const source of sources) {
          if (heardPad(session, source as Parameters<typeof heardPad>[1])?.buttons[5]?.pressed) down = true;
        }
        if (down && !undoDown && !kit.editingBlocked?.() && !kit.crossingActive?.()) table.undo();
        undoDown = down;
      } else {
        undoDown = false;
        if (table.owner !== undefined && table.owner < 0) table.cancel();
      }
    },
    dispose() {
      abort.abort();
      for (const hand of hands) hand.dispose();
      table.dispose();
    }
  };
}

async function readGround() {
  const worker = new Worker("/tour-ground.js", {type:"module"});
  let timer = 0;
  try {
    return await new Promise<GroundSamples>((resolve,reject) => {
      const fail = () => reject(Error("Could not sample the landscape."));
      timer = window.setTimeout(fail, 20000);
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = event => resolve(event.data);
      worker.postMessage(null);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

// A topographic model. The tree and house symbols use the original roots
// and footprint. Only the height surface is exchanged on a seed change.
function mapTable(T: typeof Three, sample: GroundSamples, kit: WorldKit) {
  const { side, segments, maps, room, river, trees } = sample;
  const root = new T.Group();
  root.name = "forge-tour-ground";
  root.scale.setScalar(.034);
  const surface = new T.PlaneGeometry(side, side, segments, segments).rotateX(-Math.PI/2);
  const points = surface.getAttribute("position");
  const colors = new T.BufferAttribute(new Float32Array(points.count*3), 3);
  surface.setAttribute("color", colors);
  const low = new T.Color(0x45664c), high = new T.Color(0xe4d184), color = new T.Color();
  const land = new T.Mesh(surface, new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  const base = new T.Mesh(new T.BoxGeometry(side+.4,2,side+.4), new T.MeshLambertMaterial({color:0x31383f}));
  base.position.y = .85;
  root.add(land, base);
  let selected = 0;
  function show(index: number) {
    selected = index;
    maps[index].heights.forEach((height,i) => {
      points.setY(i,height);
      color.lerpColors(low,high,T.MathUtils.clamp((height-2)/3.5,0,1));
      colors.setXYZ(i,color.r,color.g,color.b);
    });
    points.needsUpdate = colors.needsUpdate = true;
    surface.computeVertexNormals();
    surface.computeBoundingSphere();
  }
  show(0);
  const pines = new T.InstancedMesh(new T.ConeGeometry(.3,1,6).translate(0,.5,0),
    new T.MeshLambertMaterial({color:0x164a38}), trees.length);
  const matrix = new T.Matrix4();
  trees.forEach(({x,y,z,h},i) => pines.setMatrixAt(i,matrix.makeScale(h,h,h).setPosition(x,y,z)));
  root.add(pines);
  const w=room.w/1000, h=room.h/1000, d=room.d/1000;
  const gable = new T.Shape();
  gable.moveTo(0,0); gable.lineTo(w,0); gable.lineTo(w,h);
  gable.lineTo(w/2,h+1.6); gable.lineTo(0,h); gable.closePath();
  const house = new T.Mesh(new T.ExtrudeGeometry(gable,{depth:d,bevelEnabled:false}),
    new T.MeshLambertMaterial({color:0xef8b42}));
  house.position.set(room.x/1000,room.y/1000,room.z/1000);
  root.add(house);
  const stream = new T.BufferGeometry();
  const path: number[] = [], triangles: number[] = [];
  river.points.forEach(([x,z,y],i) => {
    const j = i*2;
    path.push(x/1000,y/1000,(z-river.radius)/1000, x/1000,y/1000,(z+river.radius)/1000);
    if (i) triangles.push(j-2,j-1,j, j,j-1,j+1);
  });
  stream.setAttribute("position", new T.Float32BufferAttribute(path,3));
  stream.setIndex(triangles);
  root.add(new T.Mesh(stream,new T.MeshBasicMaterial({color:0x53c6ea,side:T.DoubleSide})));
  kit.controls.add(...maps.map(({seed},i) => ({
    id:"fg-ground-"+seed, section, label:(i ? "Seed " : "Original ")+seed,
    on:()=>selected===i, act(){ show(i); kit.controls.add(); }
  })));
  return {
    root,
    dispose() {
      root.removeFromParent();
      pines.dispose();
      root.traverse(o=>{
        if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); }
      });
    }
  };
}

export const terrainStops: QuestStop[] = [
  {
    id:"grass", name:"Meadow and reeds", group:"Landscapes",
    detail:"Compare flowers, reeds and a bare bank at two planting densities",
    async load() {
      const { createGrassTour } = await import("./grass-tour.js");
      const recipe = stand();
      return { recipe, enter(kit,forge) {
        const stop = createGrassTour(forge.blockout.wind, forge.blockout.state.paint?.season);
        mount(forge,recipe,stop.group,2.35,stop.dispose);
        kit.controls.add(...stop.rows(section,()=>kit.controls.add()));
      } };
    }
  },
  {
    id:"landforms", name:"Mountains and rocks", group:"Landscapes",
    detail:"Hold the trigger and lift, or hold the mouse button and scroll. Undo clears the table.",
    async load() {
      const [T,{ createLandformsTour }] = await Promise.all([import("three"),import("./voxel/mountain-tour.js")]);
      const recipe = stand();
      let update: ((dt: number) => void) | undefined;
      return { recipe, enter(kit,forge) {
        const table = createLandformsTour(()=>kit.controls.add());
        const input = tableInput(T,kit,table);
        update = input.frame;
        mount(forge,recipe,table.root,2.35,input.dispose);
        kit.controls.add({id:"fg-tour-lift-help",section,kind:"line",label:()=>table.hint,act(){}});
        kit.controls.add(...table.actions.map(row=>({...row,section})));
        // An untouched table is a bare tray. It shows once what a hand does here, and leaves the range standing.
        table.demonstrate();
      }, frame(dt){ update?.(dt); } };
    }
  },
  {
    id:"layers", name:"Protected landscape", group:"Landscapes",
    detail:"Change the seed under a fixed forest, river and house on a relief map",
    async load() {
      const [T,sample] = await Promise.all([import("three"), readGround()]);
      const recipe = stand();
      return { recipe, enter(kit,forge) {
        const table = mapTable(T,sample,kit);
        mount(forge,recipe,table.root,2.4,table.dispose);
      } };
    }
  },
];
