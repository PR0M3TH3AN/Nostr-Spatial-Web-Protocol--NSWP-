// These are shortcuts for visible game controls, never signals. Avoid M
// (kit menu), T (chat), movement, C (crouch), Z (look closer) and E/F/H/J/K (world actions).
export const gameKeys = {menu:"L",inventory:"I",map:"N",craft:"X",toolbar:"B"} as const;
export function gameKey(id:string, slot = -1){
  if(slot >= 0) return slot<9 ? String(slot+1) : "";
  return Object.hasOwn(gameKeys,id) ? gameKeys[id as keyof typeof gameKeys] : "";
}
export function gameHelp(pieces: readonly {id: string; label: string}[] = []) {
  const labels = pieces.filter(p => gameKey(p.id)).map(p => gameKey(p.id) + " " + p.label);
  if (pieces.some(p => p.id === "toolbar")) labels.push("1–9 Select item");
  return labels;
}
export const gameWristHelp = "VR · Palm up → Game → page or item · Point and trigger";

// Worlds bind intent. Device codes stay in this adapter and never enter a signal.
export const USER_ACTION = "USER_ACTION";
export const defaults = { desktop: "E / F", vr: "Trigger", touch: "Use", placement: "Center" } as const;
export const slots = ["aux", "alt"] as const;
export type Slot = (typeof slots)[number];
export type ActionBinding = { name: string; desktop: "E" | "F" | "H" | "J" | "K"; vr: "B" | "Y" };
export const actionKeys = ["E", "F", "H", "J", "K"] as const;
export const faceKeys = ["B", "Y"] as const;
export type Inputs = Partial<Record<Slot, ActionBinding>> & {
  desktop?: "E" | "F" | "E / F";
  vr?: "Trigger" | "A";
  touch?: "Use" | "Interact" | "Tap";
  placement?: "Center" | "Right" | "Left";
};
export const choices = {
  desktop: ["E / F", "E", "F"],
  vr: ["Trigger", "A"],
  touch: ["Use", "Interact", "Tap"],
  placement: ["Center", "Left", "Right"],
} as const;
export function readActionName(input: unknown) {
  if (typeof input !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,17}$/u.test(input) || input.trim() !== input)
    throw Error("Use a short action name of up to 18 letters or numbers.");
  return input;
}
export function readInputs(value: unknown): Inputs {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Expected world inputs.");
  const inputs: Inputs = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === "aux" || key === "alt") {
      if (!v || typeof v !== "object" || Array.isArray(v) ||
          Object.keys(v).some(k => !["name", "desktop", "vr"].includes(k))) throw Error("Invalid action.");
      const { name, desktop, vr } = v as ActionBinding;
      if (!actionKeys.includes(desktop) || !faceKeys.includes(vr)) throw Error("Unsupported action binding.");
      inputs[key] = { name: readActionName(name), desktop, vr };
      continue;
    }
    if (!Object.hasOwn(choices, key) || !(choices[key as keyof typeof choices] as readonly unknown[]).includes(v))
      throw Error("Unknown action binding.");
    Object.assign(inputs, { [key]: v });
  }
  const names = new Set([USER_ACTION, "USE", "INTERACT", "TAP"]);
  const keys = new Set([...(inputs.desktop ?? defaults.desktop).split(" / ")]);
  for (const id of slots) {
    const bind = inputs[id];
    if (!bind) continue;
    if (names.has(bind.name.toUpperCase())) throw Error("Choose a different action name.");
    names.add(bind.name.toUpperCase());
    for (const key of [bind.desktop, bind.vr]) {
      if (keys.has(key)) throw Error(key + " is already bound. Change its current action first.");
      keys.add(key);
    }
  }
  return inputs;
}
export function desktopUse(inputs: Inputs | undefined, code: string) {
  const key = inputs?.desktop ?? defaults.desktop;
  return (code === "KeyE" && key !== "F") || (code === "KeyF" && key !== "E");
}

// Player preferences must not dirty the project, cross devices with a save,
// or alter the controls shown to other people in the same room.
export class DeviceInputs {
  private static key = "forge.useBindings.v1";
  private local: Inputs = {};
  private resolved: Inputs = {};
  private last?: Inputs;
  private dirty = true;
  constructor() {
    try {
      this.local = this.preferences(JSON.parse(localStorage.getItem(DeviceInputs.key) ?? "{}"));
    } catch {
      /* missing storage or a stale/invalid preference */
    }
  }
  private preferences(o: unknown) {
    const inputs = readInputs(o);
    if (inputs.aux || inputs.alt) throw Error("Actions are authored by the current world.");
    return inputs;
  }
  get overrides(): Readonly<Inputs> {
    return this.local;
  }
  resolve(world?: Inputs) {
    if (this.dirty || this.last !== world) {
      this.last = world;
      this.dirty = false;
      this.resolved = { ...defaults, ...world, ...this.local };
      // A different world may already use a preferred key. Keep its action
      // reachable and retain the preference for the next compatible world.
      for (const slot of slots) {
        const key = world?.[slot]?.desktop;
        if (key && desktopUse(this.resolved, "Key" + key)) this.resolved.desktop = world?.desktop ?? defaults.desktop;
      }
    }
    return this.resolved;
  }
  set(next: Inputs) {
    this.local = this.preferences(next);
    this.dirty = true;
    try {
      if (Object.keys(this.local).length) localStorage.setItem(DeviceInputs.key, JSON.stringify(this.local));
      else localStorage.removeItem(DeviceInputs.key);
    } catch {
      /* use for this session when storage is unavailable */
    }
  }
}
