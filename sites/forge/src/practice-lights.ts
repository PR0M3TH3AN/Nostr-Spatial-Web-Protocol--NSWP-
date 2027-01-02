// A local prop uses the same lens validation, glow, moving transforms,
// Forge torch and Kit laser as other held things. Never replace the Bag
// slot ("") or call Presence.setLit, which would announce a Bag change.
import type * as T from "three";
import { heardPad, nextLit, type Lit } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

const owner = "forge-practice-rifle";
const switches = [
  { which: "lamp", label: "Rifle flashlight", code: "KeyO" },
  { which: "laser", label: "Rifle laser", code: "KeyP" },
] as const;
type Side = "left" | "right";

export function practiceLights(kit: WorldKit, forge: Forge, tap: (which: keyof Lit) => void) {
  const { lamps, controls } = kit;
  let model: T.Object3D | null = null;
  let desktop = false;
  let previous: XRInputSource | undefined;
  let down = true;
  const id = (which: keyof Lit) => owner + "-" + which;
  const clear = () => {
    previous = undefined;
    down = true;
    desktop = false;
    if (!model) return;
    model = null;
    lamps.hold(owner, null);
    for (const { which } of switches) controls.remove(id(which));
  };
  const set = (next: Partial<Lit>) => {
    if (!model || kit.crossingActive?.()) return;
    const before = lamps.lit(owner);
    lamps.set(owner, next);
    const after = lamps.lit(owner);
    for (const { which } of switches) if (before[which] !== after[which]) tap(which);
    controls.add();
    controls.say(after.lamp ? after.laser ? "Flashlight and laser on" : "Flashlight on" : after.laser ? "Laser on" : "Rifle lights off");
  };
  function toggle(which: keyof Lit) {
    if (model && lamps.has(owner)[which]) set({ [which]: !lamps.lit(owner)[which] });
  }
  return {
    clear,
    // F and T remain available to Forge use and chat outside the Bag.
    key(code: string) {
      const action = switches.find((s) => s.code === code);
      if (!action || !model || !desktop || kit.editorCovered?.() || kit.editingBlocked?.() || kit.crossingActive?.() || !lamps.has(owner)[action.which]) return false;
      toggle(action.which);
      return true;
    },
    // Bind only the active, loaded replacement. A late load or a second
    // pickup of the cached model follows the same path and starts dark.
    update(held: T.Object3D | null, slot: number, desk: boolean, side?: Side) {
      if (!held || (!desk && slot < 0)) return clear();
      if (held !== model) {
        clear();
        model = held;
        lamps.hold(owner, held, {firstPerson:true});
        const has = lamps.has(owner);
        for (const { which, label } of switches) if (has[which]) {
          controls.add({
            id: id(which), section: "bag", label, on: () => lamps.lit(owner)[which],
            act: () => { if (model === held) toggle(which); },
          });
        }
      }
      desktop = desk;
      if (desk || !side || slot < 0 || slot > 1) {
        previous = undefined;
        return;
      }
      // Never infer handedness from the order of session.inputSources.
      const xr = kit.drawnWith!.renderer.xr;
      const session = xr.getSession();
      const off = side === "left" ? "right" : "left";
      const source = session && Array.from(session.inputSources).find((s) => s.handedness === off && !s.hand);
      const button = off === "left" ? "Y" : "B";
      const other = 1 - slot;
      const inputs = forge.displays.inputs;
      if (!source || !xr.isPresenting || !xr.getControllerGrip(other).visible ||
        kit.editingBlocked?.() || kit.editorPaletteOpen?.() || kit.crossingActive?.() ||
        kit.secondPress?.(other) || inputs.aux?.vr === button || inputs.alt?.vr === button) {
        previous = undefined;
        return;
      }
      const pad = heardPad(session, source as Parameters<typeof heardPad>[1]);
      const pressed = !!pad?.buttons[5]?.pressed;
      if (pad && previous === source && pressed && !down && !kit.editorRayBlocked?.(other)) {
        const has = lamps.has(owner);
        if (has.lamp || has.laser) set(nextLit(lamps.lit(owner), has));
      }
      previous = pad ? source : undefined;
      down = pressed || !!source.gamepad?.buttons[5]?.pressed;
    },
  };
}
