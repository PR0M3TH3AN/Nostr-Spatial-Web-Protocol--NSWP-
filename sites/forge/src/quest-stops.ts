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
  load(): Promise<QuestScene>;
}

declare const __questTour: boolean;
const displays = typeof __questTour !== "undefined" && __questTour;

const rifle = async () => {
  const reply = await fetch("/tour-rifle.json", {mode:"same-origin",credentials:"omit",redirect:"error"});
  if (!reply.ok) throw Error("The rifle on the desk could not be opened.");
  return reply.text();
};
const room = (id: "lantern" | "cabin" | "guard", name: string, detail: string, x:number, z:number, yaw:number): QuestStop => ({
  id, name, detail, group: "Rooms", spawn: {id:"main-entrance",kind:"spawn",x,z,yaw},
  async load() {
    const response = await fetch("/tour-" + id + ".json", {mode:"same-origin",credentials:"omit",redirect:"error"});
    if (!response.ok) throw Error("The room could not be opened.");
    const { checked } = await import("./library.js");
    let shadows: import("./room-shadow-test.js").RoomShadowTest | undefined;
    let mood: import("./room-atmosphere-stop.js").AtmosphereStop | undefined;
    let close: import("./close-room-stop.js").CloseStop | undefined;
    return {
      recipe: checked(await response.json()),
      ...(id === "guard" ? {
        // Live, baked or no lamp shadows, to compare in the headset too.
        async enter(kit: WorldKit, forge: Forge) {
          if (!forge.blockout.placeLit) shadows = (await import("./room-shadow-test.js")).roomShadowRows(kit, forge);
          // And the evening light: flicker, beams and dust, off until somebody switches it on.
          mood = (await import("./room-atmosphere-stop.js")).atmosphereRows(kit, forge, () => close);
          // And what walls, tiles and a wet floor show from close by.
          close = (await import("./close-room-stop.js")).closeRows(kit, forge, () => mood);
        },
        frame() { shadows?.frame(); mood?.frame(); close?.frame(); },
      } : {}),
      async beforeBuild(_, forge) {
        if (id === "cabin" && forge.fx.models) {
          const { cabinDressing } = await import("./preview-levels.js");
          forge.fx.models.previewDressing = cabinDressing(() => true);
        }
        if (id === "guard" && forge.fx.models) forge.fx.models.previewDressing = (await import("./guard-dressing.js")).guardDressing(await rifle());
        // Use the visitor's switches, not the measurement overrides. Fine
        // surfaces already respond to the headset frame budget in Forge.
        const rooms = forge.blockout.coatings.shade.rooms;
        // The light comes with the room. It is there before the first frame, so nothing about it changes as one walks in.
        if (id === "guard" && (await import("./room-light.js")).roomPlace) {
          rooms.place.add(await (await import("./place-load.js")).loadPlace("guard", "built"));
          forge.blockout.placeLit = rooms.place.show("built");
        }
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
  room("guard","Guard quarters","Furnished bunker and lower floor",4400,7200,275),
  { id:"van", name:"Field Party 07", detail:"Walk around the abandoned survey van", group:"Models",
    async load(){return (await import("./quest-models.js")).van();} },
  { id:"cast", name:"Meet the cast", detail:"Nine figures including Bracken the dog and the kiln spider", group:"Models",
    async load(){return (await import("./quest-models.js")).cast();} },
  { id:"tidekeeper", name:"Tidekeeper", detail:"Turn the painted harbour compass", group:"Models",
    async load(){return (await import("./quest-tidekeeper.js")).tidekeeperScene();} },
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
