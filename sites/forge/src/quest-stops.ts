import { HEADSET_BROWSERS } from "@nswp/core";
import { pageAddress, x10Try } from "./address.js";
import { placeSource } from "./place-file.js";
import { campStop } from "./quest-camp.js";
import { terrainStops } from "./quest-terrain.js";
import { collections } from "./quest-collections.js";
import type { WorldKit } from "../../shared/world.js";
import type { BlossomTiles } from "./blossom-tiles.js";
import type { Spawn } from "./entities.js";
import type { Forge } from "./forge.js";
import type { Recipe } from "./voxel/recipe.js";

/** One page owns one read-only scene. A module can dress it before terrain
 * construction, attach a model after construction and animate it in Forge's loop. */
export interface QuestScene {
  recipe: Recipe;
  stream?: BlossomTiles;
  beforeBuild?(kit: WorldKit, forge: Forge): void | Promise<void>;
  /** Once it stands, before anybody sees it and before its shaders are made. */
  dress?(kit: WorldKit, forge: Forge): void | Promise<void>;
  enter?(kit: WorldKit, forge: Forge): void | Promise<void>;
  frame?(dt: number): void;
}

export interface QuestStop {
  /** Stable lowercase slug, used only for lookup in this build's catalogue. */
  id: string;
  name: string;
  detail: string;
  group: "Rooms" | "Models" | "Weather" | "Landscapes" | "Games" | "Tests";
  /** The recipe's entrance in mm, for initial terrain focus before hydration. */
  spawn?: Spawn;
  /** What people carry works here. Left out, it doesn't: a tour's stop is for looking at. */
  items?: "allowed";
  load(): Promise<QuestScene>;
}

declare const __questTour: boolean;
declare const __guardCull: boolean;
declare const __actingTry: boolean;
declare const __forgeStory: boolean;
const displays = typeof __questTour !== "undefined" && __questTour;

/** The longest that the guard room, once built, waits for its walls' detail, ms. */
const extrasWithin = 4000;
const rifle = async () => {
  const reply = await fetch("/tour-rifle.json", {mode:"same-origin",credentials:"omit",redirect:"error"});
  if (!reply.ok) throw Error("The rifle on the desk could not be opened.");
  return reply.text();
};
const room = (id: "lantern" | "cabin" | "guard", name: string, detail: string, x:number, z:number, yaw:number): QuestStop => ({
  id, name, detail, group: "Rooms", spawn: {id:"main-entrance",kind:"spawn",x,z,yaw},
  ...(id === "guard" ? { items: "allowed" as const } : {}),
  async load() {
    const response = await fetch("/tour-" + id + ".json", {mode:"same-origin",credentials:"omit",redirect:"error"});
    if (!response.ok) throw Error("The room could not be opened.");
    const { checked } = await import("./library.js");
    let practice: ((dt:number)=>void) | undefined;
    let shadows: import("./room-shadow-test.js").RoomShadowTest | undefined;
    let mood: import("./room-atmosphere-stop.js").AtmosphereStop | undefined;
    let close: import("./close-room-stop.js").CloseStop | undefined;
    /** What the guard room opens with, begun before the room is built. */
    let shapes: ReturnType<typeof import("./damage.js").shapesBeside> | undefined, sheets: Promise<void> | undefined;
    const recipe = checked(await response.json());
    return {
      recipe,
      ...(id === "guard" ? {
        // Live, baked or no lamp shadows, to compare in the headset too.
        async dress(kit: WorldKit, forge: Forge) {
          if (typeof __guardCull !== "undefined" && __guardCull && forge.blockout.placeLit && kit.drawnWith)
            (await import("./guard-ground.js")).guardGround(forge.group,forge.blockout,kit.drawnWith.renderer);
          const extras = !!shapes, headset = HEADSET_BROWSERS.test(navigator.userAgent);
          if (!forge.blockout.placeLit) shadows = (await import("./room-shadow-test.js")).roomShadowRows(kit, forge);
          // And the evening light: flicker, beams and dust. What walls, tiles and a wet floor show from close by. A headset's own browser gets their cheaper kinds.
          const [evening, walls, { evening: all, eveningCheaper }] = await Promise.all([import("./room-atmosphere-stop.js"), import("./close-room-stop.js"), import("./room-atmosphere.js")]);
          const atmosphere = headset ? eveningCheaper : all, wallsHere = headset ? walls.closeCheaper : walls.closeFull;
          const light = x10Try ? { ...atmosphere, shafts: (await import("./x10-looks.js")).enhancedShafts } : atmosphere;
          const detail = x10Try ? { ...wallsHere, enhanced: true } : wallsHere;
          mood = evening.atmosphereRows(kit, forge, () => close, extras ? light : undefined, light);
          close = walls.closeRows(kit, forge, () => mood, extras ? detail : undefined, shapes && (() => shapes!), detail);
          if (forge.blockout.placeLit) (await import("./room-costs-stop.js")).guardCosts(kit, forge, mood, close);
          if (!extras) return;
          // Both are there in the first picture, not a moment after it. What takes too long comes in later by itself.
          mood.frame(); close.frame();
          await Promise.race([Promise.allSettled([shapes, sheets]), new Promise((done) => setTimeout(done, extrasWithin))]);
          close.frame();
        },
        frame(dt) { shadows?.frame(); mood?.frame(); close?.frame(); practice?.(dt); },
      } : {}),
      async beforeBuild(kit, forge) {
        if (id === "cabin" && forge.fx.models) {
          const { cabinDressing } = await import("./preview-levels.js");
          forge.fx.models.previewDressing = cabinDressing(() => true);
        }
        if (id === "guard" && forge.fx.models) {
          if (x10Try && kit.drawnWith) {
            const [{practiceRifle},{site},{plateOptions},{setParticleLighting},file]=await Promise.all([
              import("./practice-rifle.js"),import("./fx-data.js"),import("./plate-options.js"),import("./particle-light.js"),rifle(),
            ]);
            // Inner reveal of the guard room's south window. Keep the
            // baked recipe and all authored effect/channel indices intact.
            forge.fx.previewSites=[{...site("Glass"),x:5000,y:1450,z:7697,w:1600,h:500,d:6,yaw:180,channel:0}];
            plateOptions.enabled=true;
            setParticleLighting(true,false);
            practice=practiceRifle(kit,forge,file);
          } else {
            const desk = await import("./guard-dressing.js");
            // The one to pick up, where this world offers it (its world.json). Until its files have come, the one that is only looked at.
            const offered = desk.rifleOnDesk(kit, forge.group), looked = rifle();
            const file = await looked.catch((fault) => { if (offered) return ""; throw fault; });
            if (file) desk.dressDesk(forge.fx.models, file, offered);
          }
        }
        // Use the visitor's switches, not the measurement overrides. Fine
        // surfaces already respond to the headset frame budget in Forge.
        const rooms = forge.blockout.coatings.shade.rooms;
        // The light comes with the room. It is there before the first frame, so nothing about it changes as one walks in.
        // How this stop opens, by its own address, for trials: `light=old` without its finished light, to hold the lamp shadows baked on
        // the page against the live ones, and `extras=off` as it is built. How anything is lit goes by what is there, never by this.
        const asked = new URLSearchParams(pageAddress()?.search), bare = asked.get("extras") === "off";
        rooms.compare = id === "guard" && asked.get("light") === "old";
        if (id === "guard" && !rooms.compare) {
          if (!bare) {
            const [{ shapesBeside }, { guardDamage }] = await Promise.all([import("./damage.js"), import("./close-room.js")]), { fine } = forge.blockout.coatings;
            shapes = shapesBeside(guardDamage);
            shapes.catch(() => { /* said where the damage is asked for */ });
            sheets = fine?.begin();
          }
          // One of its two lights. The other is fetched when somebody changes the switch.
          const light = bare ? "built" : "evening";
          rooms.place.watch(kit.drawnWith?.renderer.domElement);
          const file = await (await import("./place-load.js")).loadPlace("guard", light);
          if (recipe.studio && file.book.from === placeSource(recipe.studio)) {
            rooms.place.add(file, recipe.studio);
            forge.blockout.placeLit = rooms.place.show(light);
          } else rooms.place.why = "This light was made for a different drawing or sun.";
        }
        // The guard room as it is built is what its extras are held against, so there the closest layer waits for its switch too.
        if (id === "guard" && !shapes) forge.blockout.coatings.fine?.closeUp(false);
        rooms.switched();
        rooms.enabled = rooms.bounce = true;
        forge.blockout.primeRoomDepth();
        // A moving cubemap can re-render the whole room. Let the visitor
        // choose live reflections from Travel without disabling daylight.
        rooms.reflections = false;
      }
    };
  }
});

export const joinedStops: readonly QuestStop[] = displays ? [
  room("lantern","The Wayfarer’s Lantern","Visit Mara at the pub, then try the guest room and cellar",0,15600,0),
  room("cabin","Furnished cabin","Dining room, stairs and bedroom in daylight",3450,-2350,320),
  room("guard","X10","Guard quarters in a mountain bunker, a flooded floor and a yard",4400,7200,275),
  { id:"arches", name:"Arches and round windows", detail:"Walk through each arch and look along its curve", group:"Rooms",
    spawn:{id:"main-entrance",kind:"spawn",x:0,z:9000,yaw:0},
    async load(){return { recipe:(await import("./quest-arches.js")).arches() };} },
  { id:"van", name:"Field Party 07", detail:"Walk around the abandoned survey van", group:"Models",
    async load(){return (await import("./quest-models.js")).van();} },
  { id:"cast", name:"Meet the cast", detail:"Nine figures including Bracken the dog and the kiln spider", group:"Models",
    async load(){return (await import("./quest-models.js")).cast();} },
  { id:"tidekeeper", name:"Tidekeeper", detail:"Turn the painted harbor compass", group:"Models",
    async load(){return (await import("./quest-tidekeeper.js")).tidekeeperScene();} },
  ...(typeof __actingTry !== "undefined" && __actingTry ? [{ id: "acting", name: "Act for a character", detail: "Hand something over or wave, and see two characters do it", group: "Tests" as const,
    spawn: { id: "main-entrance" as const, kind: "spawn" as const, x: 0, z: 1300, yaw: 0 },
    async load() { return (await import("./act-stop.js")).actStop(); } }] : []),
  ...(typeof __forgeStory !== "undefined" && __forgeStory ? [{ id: "talk", name: "A reading in the lab", detail: "Walk up to a robot and a doctor who disagree, and listen", group: "Games" as const,
    spawn: { id: "main-entrance" as const, kind: "spawn" as const, x: 0, z: 10000, yaw: 0 },
    async load() { return (await import("./story-stop.js")).labScene(); } }] : []),
  ...collections,
  ...terrainStops,
  campStop,
  { id:"weather", name:"Weather and fog", detail:"Compare rain, snow, fog and clouds under Worlds", group:"Weather",
    spawn:{id:"main-entrance",kind:"spawn",x:-2000,z:6500,yaw:0},
    async load(){
      const { lakeside } = await import("./lakeside.js");
      const { weatherStop } = await import("./weather-stop.js");
      const { skyEffectControls, cloudShadowControl } = await import("./sky-controls.js");
      return { recipe:lakeside(), enter(kit, forge) {
        const sky = [cloudShadowControl(forge), ...skyEffectControls(forge)];
        kit.controls.add(...weatherStop(kit,forge,"my-worlds"), ...sky.map(row=>({...row,section:"my-worlds"})));
      } };
    } }
] : [];
