import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Recipe } from "./voxel/recipe.js";
import { joinedStops } from "./quest-stops.js";
import { AtmosphereStop } from "./room-atmosphere-stop.js";
import { RoomAtmosphere } from "./room-atmosphere.js";
import { CloseRoom, CloseStop } from "./close-room-stop.js";
import { RoomShadowTest, drawnLight, setLampShadows } from "./room-shadow-test.js";
import { guardOpening } from "./room-opening.js";
import { RoomTiming } from "./room-timings.js";
import { receipt } from "./speed-drivers.js";
import { speedExhibit } from "./speed-exhibit.js";
import type { Reading } from "./speed-run.js";

export type GuardPart = "lamps" | "effects" | "surfaces";
export type LoadRoom = (recipe: Recipe, signal: AbortSignal) => Promise<boolean>;
const pause = () => new Promise<void>(resolve => setTimeout(resolve,100));

/** The same dressed room and timed turns as Travel. No Travel rows, frame
 * callbacks, material overrides or decorations are kept for the next test. */
export async function guardRoom(kit:WorldKit, f:Forge, key:GuardPart, signal:AbortSignal, open:LoadRoom): Promise<Reading> {
  const guard = joinedStops.find(s => s.id === "guard");
  if (!guard?.spawn) return {outcome:"skipped",note:"Guard room unavailable"};
  const b = f.blockout, rooms = b.coatings.shade.rooms, models = f.fx.models;
  if (rooms.place.ready || signal.aborted) return {outcome:"skipped",note:"Another room is active"};
  // The regular editor lacks the dedicated old-shadow shader and may
  // lack fine walls. Never wait minutes for a worker it cannot start.
  if (key === "surfaces" && (!b.coatings.fine || !b.coatings.reflection))
    return {outcome:"skipped",note:"Close-up walls need the furnished room"};
  const previous = {enabled:rooms.enabled,bounce:rooms.bounce,reflections:rooms.reflections,baked:rooms.baked,sharp:rooms.sharp};
  const dressing = models?.previewDressing, lit = b.placeLit;
  const camera = kit.drawnWith?.camera, mask = camera?.layers.mask;
  let effects: AtmosphereStop | undefined, surfaces: CloseStop | undefined, lamps: RoomShadowTest | undefined;
  let opening: ReturnType<typeof guardOpening> | undefined;
  let frame: Forge["sceneFrame"], released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (frame && f.sceneFrame === frame) f.sceneFrame = undefined;
    if (lamps?.running) lamps.start();
    if (effects?.timing) effects.time();
    if (surfaces?.timing) surfaces.time();
    opening?.lend(false);
    surfaces?.room?.dispose();
    effects?.effects?.dispose();
    if (camera && mask !== undefined) camera.layers.mask = mask;
    if (models) models.previewDressing = dressing;
    if (rooms.place.ready) rooms.place.dispose();
    b.placeLit = lit;
    Object.assign(rooms,previous);
  };
  signal.addEventListener("abort",release,{once:true});
  try {
    if (key === "lamps") {
      rooms.sharp = true;
      if (!rooms.sharp) return {outcome:"skipped",note:"Needs the guard room’s alternate lamp shadows"};
    }
    const scene = await speedExhibit(signal);
    if (signal.aborted || !models) throw Error("Interrupted");
    const exhibit=scene.assets;
    models.previewDressing=assets=>assets.length ? assets : exhibit;
    rooms.enabled=rooms.bounce=true;
    rooms.reflections=false;
    b.primeRoomDepth();
    if (key === "lamps" && b.placeLit) return {outcome:"skipped",note:"This room uses finished lighting"};
    if (signal.aborted || !await open(scene.recipe,signal)) throw Error("Could not open the guard room");
    const recipe = f.recipe(), session = f.headset, deadline = performance.now()+30000;
    const check = () => {
      if (signal.aborted || f.recipe() !== recipe || f.headset !== session || f.unseen) throw Error("Interrupted");
    };
    const settle = async () => {
      do {
        await pause();
        check();
        if (performance.now() > deadline) throw Error("Room not ready");
      } while (!f.ready || f.settling || f.transitioning);
    };
    await settle();
    const at = key === "surfaces" ? {x:5950,z:5950,yaw:270} : key === "lamps" ? {yaw:355} : {};
    if (!f.arriveAt([{...guard.spawn,...at}])) throw Error("Landing unavailable");
    await settle();
    if (f.sceneFrame || !f.playing) throw Error("Room busy");
    if (key !== "lamps" && !rooms.place.ready) setLampShadows(rooms,"new");
    opening = guardOpening(kit,f,()=>effects,()=>surfaces);
    const keeper = new RoomTiming(kit,f,key === "effects" ? "room-effects" : "room-parts",{
      name:key === "effects" ? "Close-up detail" : "Evening atmosphere", now:()=>"off", choices:()=>""
    },()=>drawnLight(rooms),opening);
    const quiet = () => {};
    if (key === "lamps") {
      opening.lend(true);
      lamps = new RoomShadowTest(rooms,quiet);
      lamps.start();
    } else {
      if (key === "effects") {
        if (camera) RoomAtmosphere.show(camera);
        effects = new AtmosphereStop(()=>new RoomAtmosphere(f.group,b,f.fx),quiet,()=>f.localEye,()=>!kit.controls.theme.motion,f.frameBudget,keeper);
        effects.time();
      } else {
        surfaces = new CloseStop(()=>new CloseRoom(f.group,b),quiet,()=>undefined,()=>f.localEye,f.frameBudget,keeper);
        surfaces.time();
      }
    }
    let failed = false;
    frame = () => {
      if (failed) return;
      try { lamps?.frame(); effects?.frame(); surfaces?.frame(); } catch { failed = true; }
    };
    f.sceneFrame = frame;
    try {
      while (lamps?.running || effects?.timing || surfaces?.timing) {
        await pause();
        check();
        if (failed || f.sceneFrame !== frame) throw Error("Interrupted");
      }
    } finally { if (f.sceneFrame === frame) f.sceneFrame = undefined; }
    const lines = (lamps ?? effects ?? surfaces)!.lines;
    if (!lines.length) throw Error("No measurement");
    return receipt({answer:lines[0],result:key === "lamps" ? undefined : await keeper.receipt()});
  } finally {
    signal.removeEventListener("abort",release);
    release();
  }
}
