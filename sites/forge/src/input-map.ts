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
