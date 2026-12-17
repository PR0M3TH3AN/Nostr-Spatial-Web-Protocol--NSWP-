// Worlds bind intent. Device codes stay in this adapter and never enter a signal.
export const USER_ACTION = "USER_ACTION";
export const defaults = { desktop: "E / F", vr: "Trigger", touch: "Use", placement: "Center" } as const;
export type Inputs = {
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
export function readInputs(value: unknown): Inputs {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Expected world inputs.");
  const inputs: Inputs = {};
  for (const [key, v] of Object.entries(value)) {
    if (!Object.hasOwn(choices, key) || !(choices[key as keyof Inputs] as readonly unknown[]).includes(v))
      throw Error("Unknown action binding.");
    Object.assign(inputs, { [key]: v });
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
      this.local = readInputs(JSON.parse(localStorage.getItem(DeviceInputs.key) ?? "{}"));
    } catch {
      /* missing storage or a stale/invalid preference */
    }
  }
  get overrides(): Readonly<Inputs> {
    return this.local;
  }
  resolve(world?: Inputs) {
    if (this.dirty || this.last !== world) {
      this.last = world;
      this.dirty = false;
      this.resolved = { ...defaults, ...world, ...this.local };
    }
    return this.resolved;
  }
  set(next: Inputs) {
    this.local = readInputs(next);
    this.dirty = true;
    try {
      if (Object.keys(this.local).length) localStorage.setItem(DeviceInputs.key, JSON.stringify(this.local));
      else localStorage.removeItem(DeviceInputs.key);
    } catch {
      /* use for this session when storage is unavailable */
    }
  }
}
