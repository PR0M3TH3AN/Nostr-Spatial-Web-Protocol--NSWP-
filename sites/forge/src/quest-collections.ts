import type { Spawn } from "./entities.js";
import type { QuestStop } from "./quest-stops.js";

const section = "my-worlds";

// A tour stop owns its page. Do not tear down a paused page that the
// browser might restore when the visitor goes back.
function onExit(dispose: () => void) {
  function close(event: PageTransitionEvent) {
    if (event.persisted) return;
    removeEventListener("pagehide", close);
    dispose();
  }
  addEventListener("pagehide", close);
}

async function levelGround() {
  const { newRecipe } = await import("./voxel/recipe.js");
  const recipe = newRecipe(1729);
  recipe.terrain.heightMm = 0;
  return recipe;
}

const windowSeat: Spawn = { id: "main-entrance", kind: "spawn", x: 0, z: 900, floor: 100, yaw: 0 };

export const collections: QuestStop[] = [
  {
    id: "movement", name: "Walk with the cast", group: "Models",
    detail: "Follow Bracken, the kiln spider and four villagers around the green",
    async load() {
      const { chrMovementQuest } = await import("./character-quest.js");
      const walk = await chrMovementQuest("/figure-worker.js");
      onExit(() => walk.dispose());
      return walk;
    },
  },
  {
    id: "furniture", name: "Furniture gallery", group: "Models",
    detail: "Turn and compare 42 pieces from the pub, cabin, bunker and village in Worlds",
    async load() {
      const recipe = await levelGround();
      return {
        recipe,
        async enter(kit, forge) {
          const { furnitureGallery } = await import("./store-tour.js");
          const { Group } = await import("three");
          const anchor = new Group();
          anchor.position.set(0, forge.groundBelow(recipe, 0, 2, recipe.boundsMm[4] / 1000) ?? forge.groundOffset, 2);
          forge.group.add(anchor);
          const gallery = furnitureGallery({
            anchor, section, refresh: () => kit.controls.add(), say: text => kit.controls.say(text),
          });
          onExit(() => { gallery.dispose(); anchor.removeFromParent(); });
          // The tour already provides travel. Closing this small gallery just
          // removes the piece from its stand and offers the entrance again.
          kit.controls.add(...gallery.actions.map(row => row.id === "tour-furniture-close"
            ? { ...row, label: "Close gallery" } : row));
          await gallery.open();
        },
      };
    },
  },
  {
    id: "surfaces", name: "Materials up close", group: "Models",
    detail: "Step closer to compare wood, stone, lacquered oak and light through skin",
    async load() {
      const recipe = await levelGround();
      let refresh: (() => void) | undefined;
      return {
        recipe,
        async enter(_, forge) {
          const { createSurfaceStop } = await import("./surface-stop.js");
          const stand = createSurfaceStop(forge.blockout.coatings.fine ?? "standalone", forge.frameBudget.pressure);
          stand.group.position.set(0, forge.groundBelow(recipe, 0, 2.6, recipe.boundsMm[4] / 1000) ?? forge.groundOffset, 2.6);
          forge.group.add(stand.group);
          refresh = () => stand.update(forge.frameBudget.pressure);
          onExit(() => { refresh = undefined; stand.dispose(); });
        },
        frame() { refresh?.(); },
      };
    },
  },
  {
    id: "daylight", name: "Window light", group: "Rooms", spawn: windowSeat,
    detail: "Switch between morning and afternoon in Worlds, then compare the floor and ceiling",
    async load() {
      const { checked } = await import("./library.js");
      const { RoomDaylightStop } = await import("./room-daylight-stop.js");
      // Same one-window comparison as roomDaylight(12, true) in the lighting
      // trial. Pale walls and a closed rear doorway isolate the bounce.
      const wall = { y: 100, h: 3000, thickness: 200, finish: "gray", tint: 0xf6f4eb };
      const recipe = checked({
        seed: 17, terrain: { baseMm: 0, heightMm: 0 }, edits: [],
        studio: {
          surface: "natural", sky: 0xaed2ea, sun: 195, fill: 115, azimuth: 210, elevation: 50,
          atmosphere: { minutes: 720, clouds: 12, scale: 65, speed: 0, haze: 8, shadows: true },
          entities: [windowSeat], lights: [],
          blocks: [
            { ...wall, type: "room", x: -3000, z: -3000, w: 6000, d: 6000, roof: true, roofStyle: "flat",
              openings: [{ wall: "-Z", offset: 0, width: 2700, sill: 700, height: 1750 }],
              // Plain gray faces show the measuring grid, and a ceiling without a material the roof's underside.
              skins: [
                ...(["-X", "+X", "-Z", "+Z"] as const).map((on) => ({ on, side: "in" as const, finish: "sidewalk" as const, scale: 145, tint: 0xf6f4eb })),
                { on: "floor", finish: "gray", cladding: "boards", tint: 0xb99a78 },
                { on: "ceiling", finish: "gray", cladding: "boards", tint: 0xf6f4eb },
              ] },
            // Planks in the doorway, set back so that no two faces lie in one plane.
            { ...wall, type: "wall", x: -1100, z: 2850, w: 2200, d: 100, cladding: "boards", tint: 0xb99a78 },
          ],
        },
      });
      let refresh: (() => void) | undefined;
      return {
        recipe,
        beforeBuild(_, forge) { forge.blockout.coatings.shade.rooms.expect(); },
        enter(kit, forge) {
          const stop = new RoomDaylightStop(forge.blockout, 180);
          let state = stop.toggle();
          kit.controls.add(
            { id: "fg-window-hour", section, kind: "line", label: () => stop.label, detail: stop.hint, act() {} },
            { id: "fg-window-switch", section, label: () => stop.action ?? stop.title, hidden: () => !stop.action,
              act() { state = stop.toggle(); kit.controls.add(); } },
          );
          refresh = () => {
            const next = stop.poll();
            if (next !== state) { state = next; kit.controls.add(); }
          };
          onExit(() => { refresh = undefined; stop.reset(); });
        },
        frame() { refresh?.(); },
      };
    },
  },
];
