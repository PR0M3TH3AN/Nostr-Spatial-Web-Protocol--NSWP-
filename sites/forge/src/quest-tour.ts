import type { WorldKit } from "../../shared/world.js";
import type { UiAction } from "nswp-sdk/ui";
import type { QuestStop } from "./quest-stops.js";
import { joinedStops } from "./quest-stops.js";
import { defaultEntrance, type Spawn } from "./entities.js";
import { fernRoot } from "./fern.js";
import { testMaps } from "./test-maps.js";
import { hasDevWorld } from "./dev-list.js";
import { DEV_WORLD, noteDevDoor } from "./dev-way.js";

// These addresses come from the build, never from the address bar. opening()
// checks recipe limits, disallows redirects and reports a failed read as a
// recovery drawing. A tour must never pass that drawing off as the destination.
const bundled = (query: string, root?: string): QuestStop["load"] => async () => {
  const { opening } = await import("./opening.js");
  const result = await opening(new URL("/?" + query, location.origin));
  if (result.from !== "recipe" || result.refused ||
      (root && await (await import("./voxel/recipe.js")).stateRoot(result.recipe) !== root))
    throw Error("The tour stop could not be verified.");
  return { recipe: result.recipe };
};

/** A map gets an entrance for this visit, in place of its own. The bundled map stays as it is. */
const entered = (query: string, spawn: Spawn): QuestStop["load"] => async () => {
  const { recipe } = await bundled(query)();
  return { recipe: { ...recipe, studio: { ...recipe.studio!, entities: [spawn] } } };
};

// Beside the river wood. The middle of this map is a gap between cliffs.
const crowdedEntrance: Spawn = { ...defaultEntrance, x: 56000, z: -40000, yaw: 313 };

// Indoors, before what was cut, where all eight places to arrive are clear. The map's own entrance is out on the grass.
const cabinEntrance: Spawn = { ...defaultEntrance, x: -1600, z: -2000, yaw: 40, floor: 100 };

const builtIn: QuestStop[] = [
  { id: "ferry", name: "Ferry Inn", group: "Rooms", detail: "Timber loft and mountain shelter · 640 m",
    async load() { return { recipe: (await import("./ferry-trial.js")).ferryTrial() }; } },
  { id: "bunker", name: "Bunker", group: "Rooms", detail: "Guard room, lab and flooded vault",
    spawn: { ...defaultEntrance, z: 20000 }, load: bundled("example=bunker") },
  { id: "cabin-cuts", name: "Cabin with cut walls", group: "Rooms", detail: "A niche, a window bench and shelves, drawn on the walls and pulled into shape",
    spawn: cabinEntrance, load: entered("example=cabin-cuts", cabinEntrance) },
  { id: "shapes", name: "Stone bridge", group: "Rooms", detail: "A bridge with ramps over a ditch, leaning buttresses, a column and a wedge",
    async load() { return { recipe: (await import("./shape-tour.js")).shapeTour() }; } },
  { id: "pump-house", name: "Pump House", group: "Rooms", detail: "Lights, switches and machinery", load: bundled("recipe=/pump-house.json") },
  { id: "pump-dusk", name: "Pump House at dusk", group: "Rooms", detail: "Evening lighting · Solo visit", load: bundled("recipe=/pump-dusk.json") },
  { id: "orchard", name: "Orchard", group: "Rooms", detail: "Cottage, stairs and garden path", load: bundled("recipe=/orchard.json") },
  { id: "split-falls", name: "Split Falls", group: "Landscapes", detail: "Layered streams and rocks", load: bundled("recipe=/split-falls.json") },
  { id: "fern-falls", name: "Fern Falls", group: "Landscapes", detail: "Waterfall and plant detail", load: bundled("recipe=/examples/fern-falls.json", fernRoot) },
  { id: "oak-grove", name: "Oak Grove", group: "Landscapes", detail: "Three styles of trees", load: bundled("recipe=/oak-grove.json") },
  { id: "woodland", name: "Woodland", group: "Landscapes", detail: "Forest pond and waterfall", load: bundled("recipe=/woodland.json") },
  { id: "ravine", name: "Ravine", group: "Landscapes", detail: "Dry channel, banks and pines", load: bundled("recipe=/ravine.json") },
  { id: "lantern-tarn", name: "Lantern Tarn", group: "Landscapes", detail: "Mountain lake · 640 m",
    spawn: { ...defaultEntrance, x: -45000, z: 63500 }, load: bundled("recipe=/lantern-tarn.json") },
  { id: "highlands", name: "Bellwater Pass", group: "Landscapes", detail: "Lakeside path and tunnel · 320 m",
    async load() {
      const { highlands, highlandGroves } = await import("./highlands.js");
      return { recipe: highlands(), enter: (_, f) => { f.populateGroves(highlandGroves()); } };
    } },
  { id: "bellwater", name: "Bellwater in snow", group: "Landscapes", detail: "Falls and village fires · 320 m",
    async load() { return { recipe: (await import("./stress.js")).stressWorld() }; } },
  { id: "bellwater640", name: "Bellwater", group: "Landscapes", detail: "Road to the watchtower · 640 m",
    async load() { return (await import("./blossom-tiles.js")).BlossomTiles.example("bellwater640"); } },
  { id: "palmbay640-2", name: "Palm Bay", group: "Landscapes", detail: "Lake, river and rolling sea · 640 m",
    spawn: testMaps["palmbay640-2"].entrance,
    async load() { return (await import("./blossom-tiles.js")).BlossomTiles.example("palmbay640-2"); } },
  { id: "woodland-dive", name: "Woodland Dive", group: "Games", detail: "Underwater expedition and game HUD", load: bundled("example=woodland-dive") },
  { id: "crowded-1", name: "Crowded map", group: "Tests", detail: "Overlapping ridges and river wood · 320 m", spawn: crowdedEntrance, load: entered("recipe=/crowded-1.json", crowdedEntrance) },
];

export function catalogue(extra: readonly QuestStop[]) {
  const stops = [...extra, ...builtIn];
  const taken = new Set(["worlds", "return", "empty-room"]);
  for (const { id } of stops) {
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(id) || taken.has(id)) throw Error("Invalid or duplicate tour stop " + id);
    taken.add(id);
  }
  // Keep the joined exhibits together, then the original map collection.
  return stops;
}
export const tour = catalogue(joinedStops);
export type TourPath = `/?tour=${string}` | "/empty-room/?tour=empty-room";
export const tourPath = (stop: QuestStop): TourPath => `/?tour=${stop.id}`;

/** Exact routes only. No authoring, benchmark, invitation or account flags
 * are copied into a visit. The kit consumes its own VR fragment separately. */
export function tourAt({ pathname, search }: Pick<Location, "pathname" | "search">, stops = tour) {
  if (pathname !== "/") return;
  if (search === "?tour=worlds") return "worlds";
  if (search === "?tour=return") return "return";
  return stops.find(stop => search.replace(/&outside=all$/, "").replace(/&light=old$/, "").replace(/^(\?tour=guard)&(extras=off|costs=(1|short))$/, "$1") === "?tour=" + stop.id);
}

type Travel = (path: TourPath | typeof DEV_WORLD, name: string) => void;
const section = "my-worlds";

function position(current: QuestStop, stops: readonly QuestStop[]) {
  const at = stops.indexOf(current);
  const next = stops[(at + 1) % stops.length], previous = stops[(at + stops.length - 1) % stops.length];
  return { previous, next, count: (at + 1) + " of " + stops.length };
}

/** `rows`: every door of the dev world (dev-list.ts), shown on a press. */
export function travelRows(current: QuestStop, go: Travel, rows: UiAction[] = [], stops = tour): UiAction[] {
  const { previous, next, count } = position(current, stops);
  let all = false;
  // "Back to Dev Worlds" is beside the door of the place one is in, however one came there.
  const on = (stop: QuestStop) => () => { noteDevDoor(stop.id); go(tourPath(stop), stop.name); };
  return [
    { id: "fg-tour-position", section, kind: "line", label: `${count} · ${current.name}`, act() {} },
    { id: "fg-tour-all", section, icon: "list", hidden: () => !rows.length, label: () => all ? "Close the list" : "All doors of Dev Worlds", act() { all = !all; } },
    { id: "fg-tour-dev", section, icon: "door", label: "Back to Dev Worlds", hidden: () => !hasDevWorld(), act: () => go(DEV_WORLD, "Dev Worlds") },
    { id: "fg-tour-return", section, icon: "raise", label: "Back to Forge", act: () => go("/?tour=return", "Forge") },
    { id: "fg-tour-next", section, icon: "forward", label: "Next · " + next.name, act: on(next) },
    { id: "fg-tour-previous", section, icon: "previous", label: "Previous · " + previous.name, act: on(previous) },
    ...rows.map(row => ({ ...row, hidden: () => !all || !!row.hidden?.() })),
  ];
}

/** Desktop shortcuts to the wrist's actions. The kit owns the menu, pointer
 * lock and VR, so this strip steps aside whenever one of those takes over. */
export function deskTravel(kit: WorldKit, stop: QuestStop) {
  const host = document.createElement("nav");
  host.setAttribute("aria-label", "Dev Worlds");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host{position:fixed;top:calc(58px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);
      display:flex;gap:4px;max-width:calc(100vw - 32px);padding:4px;border-radius:16px;
      z-index:9;background:#152024ee;box-shadow:0 3px 16px #0004}
    :host([hidden]){display:none}
    button{cursor:pointer;min-height:44px;min-width:44px;padding:0 12px;border:0;border-radius:12px;
      font:550 14px system-ui;color:#f7fbfa;background:#304043;white-space:nowrap}
    button:hover,button:focus-visible{background:#476460;outline:2px solid #88e6cb}
    [data-id=fg-tour-worlds]{overflow:hidden;text-overflow:ellipsis;background:#aceedd;color:#152024}
    small{display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis}
    [data-id=fg-tour-worlds]{min-width:84px}
    [data-id=fg-tour-dev],[data-id=fg-tour-return]{flex:none}
    @media(max-width:420px){button{padding:0 6px}[data-id=fg-tour-dev],[data-id=fg-tour-return]{white-space:normal;max-width:72px}}
    @media(max-width:300px){:host{flex-wrap:wrap;justify-content:center}}
  `;
  root.append(style);
  const c = kit.controls;
  const button = (id: string, name: string, label = name) => {
    const b = document.createElement("button");
    b.dataset.id = id;
    b.title = name;
    b.setAttribute("aria-label", name);
    b.textContent = label;
    b.onclick = () => {
      if (id === "fg-tour-worlds") kit.editMenu?.("my-worlds");
      else c.run(id);
    };
    root.append(b);
    return b;
  };
  const { previous, next, count } = position(stop, tour);
  button("fg-tour-previous", "Previous stop · " + previous.name, "←");
  const worlds = button("fg-tour-worlds", "Worlds · " + stop.name + " · " + count, "Worlds · " + count);
  worlds.append(Object.assign(document.createElement("small"), { textContent: stop.name }));
  button("fg-tour-next", "Next stop · " + next.name, "→");
  if (hasDevWorld()) button("fg-tour-dev", "Back to Dev Worlds", "Dev Worlds");
  button("fg-tour-return", "Back to Forge");
  document.body.append(host);
  return () => {
    const hide = !!document.pointerLockElement || !!kit.editorCovered?.() || !!kit.crossingActive?.();
    if (host.hidden !== hide) host.hidden = hide;
  };
}
