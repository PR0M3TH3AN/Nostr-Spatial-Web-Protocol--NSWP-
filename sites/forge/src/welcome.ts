import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

/** Two one-time, world-space shortcuts. Never enter the recipe or follow the visitor's head. */
export function welcome(kit: WorldKit, f: Forge) {
  const x = kit.head.x, z = kit.head.z, y = Math.max(0.95, kit.head.y - 0.16);
  const tools = kit.sign("Forge tools  ›", "Point and press the trigger", [x - 0.49, y, z - 1.55], 0.94);
  const worlds = kit.sign("My Worlds  ›", "Examples and saved worlds", [x + 0.49, y, z - 1.55], 0.94);
  const hint = kit.sign("Move with your stick", "Turn your wrist up to reopen Forge.", [x, y - 0.27, z - 1.55], 1.28);
  const cards = [tools, worlds, hint];
  const targets = kit.controls.means([
    { meaning: "use", says: "Forge tools", things: [tools] },
    { meaning: "choose", says: "My Worlds", things: [worlds] },
  ]);
  let done = false;
  const dismiss = () => {
    if (done) return;
    done = true;
    targets.done();
    for (const card of cards) {
      card.removeFromParent();
      card.material.map?.dispose();
      card.material.dispose();
    }
  };
  const open = (tab: string) => {
    dismiss();
    kit.controls.signal("show:" + tab);
  };
  targets.on("use", (on, thing) => { if (on && thing === tools) open("forge"); });
  targets.on("choose", (on, thing) => { if (on && thing === worlds) open("my-worlds"); });
  return {
    cards,
    update() {
      if (done || !f.inXR || f.editing || f.playing || f.view.active || kit.editingBlocked?.() ||
        (kit.head.x - x) ** 2 + (kit.head.z - z) ** 2 > 0.64) dismiss();
      return !done;
    },
  };
}
