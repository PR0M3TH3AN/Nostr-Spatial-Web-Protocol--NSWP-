/**
 * The Library: eight short notes on the walls about how the open spatial web
 * is put together. It exists so the ideas can be read where they are used.
 */
import { addLamp, addPlant, addTable, addWall } from "nswp-sdk/home";
import { startWorld } from "../../shared/world.js";

const notes: [string, string][] = [
  ["A world is a website", "Whoever runs the site runs the world. There is no platform in between, and nobody to ask before you open one."],
  ["A door is a link", "Anyone can put a door to anywhere. The place it leads to doesn't have to agree, or even know."],
  ["The page between", "Every door leads through a page of your own that checks the real address. If all is well you go straight on. If not, it stops and shows you."],
  ["Signed, not hosted", "A world says it exists with a signed note on public relays. Lists of worlds are signed notes too. There is no index to be taken off."],
  ["Verified means the site agrees", "A world shows as verified when the site itself names the key that announced it. Anything else is only a claim."],
  ["Your room is yours", "The doors you save stay on your own device. Turn on syncing, and your relays keep a copy that only your own key can open."],
  ["Looking is private", "A door's picture is the lobby's own copy, where it has one. Stand at a door in a headset, and the lobby may ask that world's site about it."],
  ["You can arrive unseen", "In most worlds, others there can see you as you arrive, your microphone off. To look round alone, press Leave room, or turn on Arrive unseen in the Room tab."],
];

void startWorld({
  site: "library",
  title: "The Library",
  // What this world offers to put in a visitor's bag (the dart blaster everywhere, the owner's word of 2026-12-02),
  // as its world.json's items_offered says: the build checks the two agree.
  itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:dart-blaster"],
  purpose: "Eight short notes on why the open spatial web is built the way it is. Read them in any order.",
  palette: { ground: 0x05080e, accent: 0xa9c7ff, text: "#eaf1ff" },
  entryPoints: { "main-entrance": { position: [0, 0, 5], yaw: 0, places: [{ position: [-1.2, 0, 5], yaw: 0 }, { position: [1.2, 0, 5], yaw: 0 }, { position: [-2.4, 0, 5], yaw: 0 }, { position: [2.4, 0, 5], yaw: 0 }, { position: [0, 0, 6.2], yaw: 0 }, { position: [-1.2, 0, 6.2], yaw: 0 }, { position: [1.2, 0, 6.2], yaw: 0 }] } },
  doors: [
    { to: "tour", label: "The Tour", position: [-1.9, 0, -12.2], rotation: 0 },
    { to: "observatory", label: "The Observatory", position: [1.9, 0, -12.2], rotation: 0 },
  ],
  middle: [0, -3],
  reach: 20,
  welcome: [0, 3.1, -1.2],
  build(kit) {
    const hall = kit.builder;
    // A long hall: the notes hang down both walls, with somewhere to sit and read in the middle.
    addWall(hall.at([-5.6, 0, -3.5], 90), 18, 4.2);
    addWall(hall.at([5.6, 0, -3.5], -90), 18, 4.2);
    notes.forEach(([heading, text], i) => {
      const side = i % 2 ? 1 : -1;
      const z = 1.4 - Math.floor(i / 2) * 4;
      // The third pair hangs higher, so from the door each note shows past the one before it on its wall.
      const lift = Math.floor(i / 2) === 2 ? 1.05 : 0;
      kit.sign(heading, text, [side * 4.6, 1.75 + lift, z], 2.3);
      // A small light under each note.
      hall.at([side * 5.2, 0, z], side < 0 ? 90 : -90);
      hall.box([1.6, 0.05, 0.14], [0, 0.82 + lift, 0.1], { bevel: 0.015, shade: 1.2 });
      hall.line([-0.7, 0.848 + lift, 0.1], [0.7, 0.848 + lift, 0.1], 0.04, [0, 1, 0], { glow: 0.9 });
    });
    for (const z of [0.9, -7.5]) {
      kit.solid(addTable(hall.at([0, 0, z], 90), kit.soft).footprint);
      // Solid: nobody walks through it (docs/plans/seats.md); a thrown thing still goes over it.
      // And each a seat for two at the table: one press sits a visitor (docs/plans/seats.md).
      for (const [x, facing] of [[-1.15, 90], [1.15, -90]] as const) {
        kit.bench([x, 0, z], { facing, says: "Sit on the bench" });
      }
    }
    for (const [x, z] of [[-4.9, 5.2], [4.9, 5.2], [-4.9, -12.1], [4.9, -12.1]] as const) {
      kit.solid(addLamp(hall.at([x, 0, z])).footprint);
      kit.halo([x, 1.64, z]);
    }
    kit.solid(addPlant(hall.at([0, 0, -3.3]), kit.soft, 4).footprint);
    return { canStand: (x, z) => Math.abs(x) < 5.1 && z < 9 && z > -13 };
  },
});
