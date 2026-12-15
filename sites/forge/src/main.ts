/**
 * The Forge: a proof of concept of the owner's hash-to-world design (v0.2; docs/backlog/forge-hash-to-world.md). A
 * world kept as a recipe (a seed, rolling hills, then sculpt strokes in order), named by the SHA-256 of its canonical
 * form, its terrain made on this device from it. Sculpt with the mouse at a desk or the trigger in a headset; undo and
 * redo; reopen any state from its hash. A listed world (sites.json), built by `npm run build` with the others; its
 * mesher is its own file beside the page (sites.json `workers`).
 *
 * It answers two questions only: can a headset make terrain fast enough while you sculpt, and does sculpting feel good.
 *
 *   ?root=<hex>    reopen the state kept on this device under that hash (checked against it)
 *   ?recipe=<url>  open a recipe from a file (same site), checked and named by its hash
 *   ?seed=<n>      a new world from a seed
 * With none, the last state kept on this device, or a new world from seed 1.
 */
import * as THREE from "three";
import { startWorld } from "../../shared/world.js";
import { Forge, WELCOME_AT } from "./forge.js";
import { normalize, stateRoot, newRecipe, type Recipe } from "./voxel/recipe.js";

/** The recipe to open, from the address or this device, and where it came from. */
async function opening(): Promise<{ recipe: Recipe; from: string; asked?: string; refused?: string }> {
  const q = new URLSearchParams(location.search);
  const root = q.get("root");
  if (root) {
    const text = localStorage.getItem(`forge:${root}`);
    if (!text) return { recipe: newRecipe(1), from: "new", asked: root, refused: "nothing kept on this device under that hash" };
    const recipe = normalize(JSON.parse(text));
    if ((await stateRoot(recipe)) !== root) return { recipe: newRecipe(1), from: "new", asked: root, refused: "what was kept under that hash isn't that world" };
    return { recipe, from: "root" };
  }
  const file = q.get("recipe");
  if (file) {
    const url = new URL(file, location.href);
    if (url.origin !== location.origin) return { recipe: newRecipe(1), from: "new", refused: "a recipe from another site" };
    const recipe = normalize(await (await fetch(url)).json());
    return { recipe, from: "recipe" };
  }
  const seed = q.get("seed");
  if (seed !== null) return { recipe: newRecipe(Number(seed) >>> 0), from: "seed" };
  const last = localStorage.getItem("forge:last");
  const kept = last ? localStorage.getItem(`forge:${last}`) : null;
  return kept ? { recipe: normalize(JSON.parse(kept)), from: "last" } : { recipe: newRecipe(1), from: "new" };
}

let forge: Forge | null = null;
/** Where its doors stand (`doors` below), to hold each on the ground under it. */
const DOORS: [number, number, number][] = [
  [-5.5, 0, 7.5],
  [5.5, 0, 7.5],
];

void startWorld({
  site: "forge",
  title: "The Forge",
  items: "none",
  purpose: "A world kept as a recipe and named by its hash. Choose Add ground or Dig, then drag on the hills (hold the trigger in a headset). Every stroke can be undone: Ctrl+Z, or B or Y in a headset.",
  palette: { ground: 0x0a0d0a, accent: 0x8cff6a, text: "#eaffe0" },
  environment: { skyline: false, constellations: false, dust: false },
  entryPoints: { "main-entrance": { position: [0, 0, 4], yaw: 0, places: [{ position: [-1.2, 0, 4], yaw: 0 }, { position: [1.2, 0, 4], yaw: 0 }, { position: [-2.4, 0, 4], yaw: 0 }, { position: [2.4, 0, 4], yaw: 0 }, { position: [0, 0, 5.2], yaw: 0 }, { position: [-1.2, 0, 5.2], yaw: 0 }, { position: [1.2, 0, 5.2], yaw: 0 }] } },
  // Doors onward, behind and either side of where a visitor arrives, as every world has: each stands on the ground
  // under it however that is sculpted (`holdDoor` below).
  doors: [
    { to: "gallery", label: "The Gallery", position: [-5.5, 0, 7.5] },
    { to: "workshop", label: "The Workshop", position: [5.5, 0, 7.5] },
  ],
  middle: [0, 0],
  reach: 31,
  welcome: [WELCOME_AT[0], 2.4, WELCOME_AT[1]],
  // No music of its own: the kit's recorded pieces, which its build serves with the kit's sounds.
  sounds: { music: ["/sounds/kit/music/default.ogg", "/sounds/kit/music/default-2.ogg"] },
  build(kit) {
    // The kit's own floor is a plane at y = 0 across everything; the Forge's ground is its terrain. Hidden here, as a
    // world can't ask for none (a kit hook to come: `environment: { floor: false }`).
    kit.scene.getObjectByName("environment")?.children.forEach((c) => {
      if (c instanceof THREE.Mesh && c.geometry instanceof THREE.PlaneGeometry && c.geometry.parameters.width >= 900) c.visible = false;
    });
    kit.scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x2a2418, 1.4));
    const sun = new THREE.DirectionalLight(0xfff1d8, 1.6);
    sun.position.set(20, 30, 10);
    kit.scene.add(sun);
    const rows = (f: Forge) => {
      const section = "forge";
      kit.controls.add(
        { id: "forge-add", section, icon: "raise", label: "Add ground", hotbar: true, on: () => f.mode === "add", act: () => f.setMode(f.mode === "add" ? "off" : "add") },
        { id: "forge-dig", section, icon: "dig", label: "Dig", hotbar: true, on: () => f.mode === "dig", act: () => f.setMode(f.mode === "dig" ? "off" : "dig") },
        { id: "forge-undo", section, icon: "rewind", label: "Undo the last stroke", hotbar: true, act: () => void f.undo() },
        { id: "forge-redo", section, icon: "forward", label: "Redo", hotbar: true, act: () => void f.redo() },
        { id: "forge-bigger", section, icon: "size", label: () => `Bigger brush (${f.radiusM} m)`, act: () => f.resize(0.25) },
        { id: "forge-smaller", section, icon: "size", label: "Smaller brush", act: () => f.resize(-0.25) },
      );
    };
    // Its door picture waits for its ground (scripts/capture-previews.mjs): the terrain is made after the kit is ready.
    kit.note("picture-ready", false);
    void opening().then(async (o) => {
      forge = new Forge(kit, o.recipe);
      forge.watch();
      forge.listenDesk();
      forge.listenHeadset();
      rows(forge);
      kit.note("forge-open", { from: o.from, ...(o.asked ? { asked: o.asked } : {}), ...(o.refused ? { refused: o.refused } : {}) });
      await forge.build();
      // The kit's welcome sign (drawn at `welcome`), held above the ground like the hash's: nothing sculpted buries it.
      const welcome = kit.scene.children.find((o) => o instanceof THREE.Sprite && Math.abs(o.position.x - WELCOME_AT[0]) < 1e-6 && Math.abs(o.position.z - WELCOME_AT[1]) < 1e-6);
      if (welcome) forge.holdSign(welcome, WELCOME_AT[0], WELCOME_AT[1]);
      // The kit's doorways, stood after this world's build: found where its doors say, and held on the ground.
      for (const door of DOORS) {
        const gate = kit.scene.children.find((o) => o instanceof THREE.Group && Math.abs(o.position.x - door[0]) < 1e-6 && Math.abs(o.position.z - door[2]) < 1e-6);
        if (gate) forge.holdDoor(gate, door[0], door[2]);
      }
      kit.note("forge-ready", true);
      kit.note("picture-ready", true);
    });
    // A trial's: the terrain's digest, and where a point of the terrain (the recipe's frame, m) is on the screen.
    Object.assign(window, {
      __forge: {
        terrainDigest: () => forge?.terrainDigest() ?? null,
        recipe: () => forge?.recipe() ?? null,
        offset: () => forge?.groundOffset ?? null,
        groundHere: () => forge?.groundHere() ?? null,
        eyeClear: () => forge?.eyeClearNow() ?? null,
        signs: () => forge?.signTops() ?? null,
        doors: () => forge?.doorFeet() ?? null,
      },
    });
    return {
      update(_t, dt) {
        if (!forge) return;
        forge.headsetFrame();
        forge.follow(kit.head, dt);
      },
      canStand: (x, z) => forge?.canStand(x, z) ?? true,
    };
  },
});
