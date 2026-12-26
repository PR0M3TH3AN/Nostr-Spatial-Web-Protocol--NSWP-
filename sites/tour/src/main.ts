/**
 * The Tour: five stops along a path, each teaching one thing.
 * It exists for someone's first minute on the spatial web.
 */
import "./usage-client.js";
import * as THREE from "three";
import { addArchFrame, addLamp, createAlloy, MeshBuilder } from "nswp-sdk/home";
import { createDocent, DOCENT_STANDING_EYES } from "nswp-sdk/three";
import { checkConversation } from "nswp-sdk/dialogue";
import { GUIDE } from "./guide.js";
import { countLevel, type LevelCounts } from "../../shared/level-counts.js";
import { startWorld } from "../../shared/world.js";
import { hypot } from "@nswp/core";

const stops: [string, string][] = [
  ["1 of 5: Looking", "Drag to look around. In a headset, just look."],
  ["2 of 5: Moving", "Walk with W, A, S, D. Or point at the floor and select, and you step there. Step to the next ring."],
  ["3 of 5: Doors", "Every way out of a place is an arch like the one on your left. The sign above it says where it leads."],
  ["4 of 5: Before you go", "Going through a door first shows a plain page with the real address. Nothing loads from the other place until you agree."],
  ["5 of 5: Home", "The menu always has a way back to the room you came from. Your headset's own button always gets you out, too."],
];
const at = (i: number) => 1 - i * 4.2; // how far along the path each stop is
/**
 * Where the guide stands: left of the path, beside the first ring, in sight at a desk from where visitors arrive
 * (about 31° to the left of straight on; nearer the start, it was out of a desk's view).
 */
const GUIDE_AT: [number, number] = [-2.2, 1.4];
/** Each stop, as the daily counts name it. */
const AREAS = ["looking", "moving", "doors", "before-you-go", "home"];
let counts: LevelCounts | null = null;
/** Which way a head at (x, z) faces to look at (tx, tz): radians about Y, 0 facing -Z. */
const facingTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));
/**
 * Where each stop's sign hangs beside its ring (across, up): staggered, so that from where a visitor arrives the
 * first is read whole and each one after shows past the one before it, instead of all five in one line, each
 * hiding the next.
 */
const SIGN_AT: [number, number][] = [
  [2.7, 1.4],
  [3.2, 2.4],
  [3.2, 1.4],
  [3.2, 2.7],
  [2.7, 2.05],
];

void startWorld({
  site: "tour",
  title: "The Tour",
  // What this world offers to put in a visitor's bag (the dart blaster everywhere, the owner's word of 2026-12-02),
  // as its world.json's items_offered says: the build checks the two agree.
  itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster"],
  purpose: "Five stops that teach looking, moving, doors and the way home. Follow the rings.",
  palette: { ground: 0x070b05, accent: 0xb6f24a, text: "#f1fbdc" },
  entryPoints: { "main-entrance": { position: [0, 0, 5], yaw: 0, places: [{ position: [-1.2, 0, 5], yaw: 0 }, { position: [1.2, 0, 5], yaw: 0 }, { position: [-2.4, 0, 5], yaw: 0 }, { position: [2.4, 0, 5], yaw: 0 }, { position: [0, 0, 6.2], yaw: 0 }, { position: [-1.2, 0, 6.2], yaw: 0 }, { position: [1.2, 0, 6.2], yaw: 0 }] } },
  doors: [
    { to: "gallery", label: "The Gallery", position: [-2, 0, -20.6], rotation: 0 },
    { to: "arcade", label: "The Arcade", position: [2, 0, -20.6], rotation: 0 },
  ],
  middle: [0, -8],
  reach: 30,
  onLeave: (to) => counts?.next(to),
  build(kit) {
    counts = countLevel(kit, "tour", [
      { at: GUIDE_AT, half: 0.4, high: 1.8 },
      { at: [0, at(0)], half: 1.05, flat: true },
    ]);
    const path = kit.builder;
    path.at();
    // The path: two lines of light, and a ring to stand in at every stop.
    for (const x of [-1.5, 1.5]) path.line([x, 0.012, 7], [x, 0.012, -19.5], 0.05, [0, 1, 0], { glow: 0.8 });
    stops.forEach(([heading, text], i) => {
      const z = at(i);
      path.lathe([[1.05, 0.014], [0.9, 0.014]], [0, 0, z], 32, () => ({ glow: 0.45 }));
      kit.sign(heading, text, [SIGN_AT[i][0], SIGN_AT[i][1], z - 0.4], 2.2);
      for (const x of [-3.9, 3.9]) {
        kit.solid(addLamp(path.at([x, 0, z + 2.1])).footprint);
        kit.halo([x, 1.64, z + 2.1], 1.2);
      }
      path.at();
    });
    // A doorway's frame on its own, for the stop about doors. It leads nowhere: the real ones are at the end.
    addArchFrame(path.at([-2.9, 0, at(2) - 0.3], 35));

    // The guide: a Docent by the start that talks (kit.talk), turned to where visitors arrive, and to whoever it talks
    // with. A Docent is posed from its head in the room, its group left where the scene's origin is (as every Docent
    // the kit draws), so the head goes where it stands, at a standing visitor's eyes.
    const problems = checkConversation(GUIDE);
    if (problems.length) console.warn(`[nswp] the Tour's guide: ${problems.join("; ")}`);
    const guide = createDocent("tour-guide", { designation: { emoji: "👋", title: "Guide" } });
    guide.group.name = "tour-guide-docent";
    guide.head.position.set(GUIDE_AT[0], DOCENT_STANDING_EYES, GUIDE_AT[1]);
    guide.head.rotation.y = facingTo(GUIDE_AT[0], GUIDE_AT[1], 0, 5);
    kit.scene.add(guide.group);
    // What a click, a tap or the trigger meets, standing where the guide stands: an unseen body its size, round it.
    const body = new THREE.Group();
    body.name = "tour-guide";
    body.position.set(GUIDE_AT[0], 0, GUIDE_AT[1]);
    const reach = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 2, 8), new THREE.MeshBasicMaterial({ visible: false }));
    reach.position.y = 0.85;
    body.add(reach);
    kit.scene.add(body);
    // Heard as well as shown (kit.talk's `voice`, the kit's voice made in the page): the Tour is the first world that
    // switches it on (sites.json `"voice": true`, the owner's yes of 2026-12-15). The voice "Guide" draws, the same every visit.
    const talk = kit.talk({ who: body, name: "Guide", conversation: GUIDE, face: guide, voice: true });
    let last: number | null = null;

    // What lights up when a stop is reached: a marker over its ring.
    const marker = new MeshBuilder().at();
    marker.lathe([[0.0005, -0.22], [0.16, 0], [0.0005, 0.22]], [0, 0, 0], 4, () => ({ glow: 1 }));
    const shape = marker.geometry();
    const light = createAlloy(kit.accent);
    const reached = stops.map(() => false);
    const markers = stops.map((_, i) => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(shape, light), kit.halo([0, 0, 0], 1.6));
      group.position.set(0, 2.9, at(i));
      group.visible = false;
      kit.scene.add(group);
      return group;
    });
    return {
      canStand: (x, z) => Math.abs(x) < 4.6 && z < 8 && z > -21.4,
      update(t) {
        light.tick(t);
        counts?.update();
        const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
        last = t;
        if (talk.isOpen) {
          // Turned to whoever it is talking with, easing round.
          const want = facingTo(GUIDE_AT[0], GUIDE_AT[1], kit.head.x, kit.head.z);
          const turn = Math.atan2(Math.sin(want - guide.head.rotation.y), Math.cos(want - guide.head.rotation.y));
          guide.head.rotation.y += turn * (1 - Math.exp(-dt * 4));
        }
        guide.step(dt);
        stops.forEach((_, i) => {
          markers[i]!.rotation.y = t * 1.2;
          if (reached[i] || hypot(kit.head.x, kit.head.z - at(i)) > 1.05) return;
          reached[i] = true;
          markers[i]!.visible = true;
          const done = reached.filter(Boolean).length;
          kit.note("stops", done);
          counts?.area(`tour.${AREAS[i]}`);
          if (done === stops.length) counts?.finished();
          kit.controls.say(done === stops.length ? "That's all five. The doors ahead lead on." : `${done} of ${stops.length} done.`);
        });
      },
    };
  },
});
