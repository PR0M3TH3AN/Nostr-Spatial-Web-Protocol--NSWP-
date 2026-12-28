import type { WorldKit } from "../../shared/world.js";
import type { UiAction } from "nswp-sdk/ui";
import type { QuestStop } from "./quest-stops.js";
import { joinedStops } from "./quest-stops.js";
import { defaultEntrance, type Spawn } from "./entities.js";
import { fernRoot } from "./fern.js";
import { testMaps } from "./test-maps.js";
import { DEV_WORLD } from "./dev-way.js";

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

/** A map without an entrance of its own gets one for this visit. The bundled map stays as it is. */
const entered = (query: string, spawn: Spawn): QuestStop["load"] => async () => {
  const { recipe } = await bundled(query)();
  return { recipe: { ...recipe, studio: { ...recipe.studio!, entities: [spawn] } } };
};

// Beside the river wood. The middle of this map is a gap between cliffs.
const crowdedEntrance: Spawn = { ...defaultEntrance, x: 56000, z: -40000, yaw: 313 };

const builtIn: QuestStop[] = [
  { id: "ferry", name: "Ferry Inn", group: "Rooms", detail: "Timber loft and mountain shelter · 640 m",
    async load() { return { recipe: (await import("./ferry-trial.js")).ferryTrial() }; } },
  { id: "bunker", name: "Bunker", group: "Rooms", detail: "Guard room, lab and flooded vault",
    spawn: { ...defaultEntrance, z: 20000 }, load: bundled("example=bunker") },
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
  return stops.find(stop => search.replace(/&light=old$/, "") === "?tour=" + stop.id);
}

type Travel = (path: TourPath | typeof DEV_WORLD, name: string) => void;
const section = "my-worlds";
export function directory(go: Travel, current?: QuestStop, stops = tour): UiAction[] {
  // The route follows the curated order. The directory collects each kind
  // together, even when new exhibits are interleaved with the original maps.
  type Group = QuestStop["group"];
  const groups = new Map<Group, QuestStop[]>();
  for (const stop of stops) {
    const visits = groups.get(stop.group) ?? [];
    visits.push(stop);
    groups.set(stop.group, visits);
  }
  if (!groups.has("Tests")) groups.set("Tests", []);
  let filter: Group | "All" = "All";
  const choose = (name: "All" | Group, count: number): UiAction => ({
    id: "fg-filter-" + name.toLowerCase(), section, label: name + " · " + count,
    on: () => filter === name, act() { filter = name; },
  });
  const rows = [choose("All", stops.length + 1)];
  for (const [name, list] of groups) rows.push(choose(name, list.length + (name === "Tests" ? 1 : 0)));
  for (const [name, list] of groups) {
    const hidden = () => filter !== "All" && filter !== name;
    rows.push({ id: "fg-group-" + name.toLowerCase(), section, kind: "line", label: name, hidden, act() {} });
    for (const stop of list) rows.push({
      id: "fg-visit-" + stop.id, section, icon: "look", label: stop.name, detail: stop.detail, hidden,
      ...(current === stop ? { on: () => true, label: stop.name + " · Here" } : {}),
      act: () => go(tourPath(stop), stop.name),
    });
    if (name === "Tests") rows.push({ id: "fg-visit-empty-room", section, icon: "vr", label: "Empty room",
      detail: "Optional two-minute VR test", hidden, act: () => go("/empty-room/?tour=empty-room", "Empty room") });
  }
  return rows;
}

function position(current: QuestStop, stops: readonly QuestStop[]) {
  const at = stops.indexOf(current);
  const next = stops[(at + 1) % stops.length], previous = stops[(at + stops.length - 1) % stops.length];
  return { previous, next, count: (at + 1) + " of " + stops.length };
}

export function travelRows(current: QuestStop, go: Travel, stops = tour): UiAction[] {
  const { previous, next, count } = position(current, stops);
  let all = false;
  return [
    { id: "fg-tour-position", section, kind: "line", label: `${count} · ${current.name}`, act() {} },
    { id: "fg-tour-all", section, icon: "list", label: () => all ? "Close tour list" : "All tour stops", act() { all = !all; } },
    { id: "fg-tour-dev", section, icon: "door", label: "Back to the dev world", act: () => go(DEV_WORLD, "Dev world") },
    { id: "fg-tour-return", section, icon: "raise", label: "Back to Forge", act: () => go("/?tour=return", "Forge") },
    { id: "fg-tour-next", section, icon: "forward", label: "Next · " + next.name, act: () => go(tourPath(next), next.name) },
    { id: "fg-tour-previous", section, icon: "previous", label: "Previous · " + previous.name, act: () => go(tourPath(previous), previous.name) },
    ...directory(go, current, stops).map(row => ({ ...row, hidden: () => !all || !!row.hidden?.() })),
  ];
}

/** Desktop shortcuts to the wrist's actions. The kit owns the menu, pointer
 * lock and VR, so this strip steps aside whenever one of those takes over. */
export function deskTravel(kit: WorldKit, stop: QuestStop) {
  const host = document.createElement("nav");
  host.setAttribute("aria-label", "Quest tour");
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
  button("fg-tour-dev", "Back to the dev world", "Dev world");
  button("fg-tour-return", "Back to Forge");
  document.body.append(host);
  return () => {
    const hide = !!document.pointerLockElement || !!kit.editorCovered?.() || !!kit.crossingActive?.();
    if (host.hidden !== hide) host.hidden = hide;
  };
}
