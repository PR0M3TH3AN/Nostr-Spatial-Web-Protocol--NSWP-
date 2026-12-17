export const pavements = {
  asphalt: 0x41454b,
  dirt: 0x956d47,
  gravel: 0x958e84,
  cobble: 0x827c72,
  sidewalk: 0xb0ada5,
} as const;
export type Pavement = keyof typeof pavements;
export const streets = Object.keys(pavements) as Pavement[];
export const lines = ["None", "Dashed", "Solid", "Double"] as const;
export type Road = { surface: Pavement; line: (typeof lines)[number]; walk: number };
export function roadSettings(r?: Road): Road {
  if (
    !r ||
    typeof r.surface !== "string" ||
    !Object.hasOwn(pavements, r.surface) ||
    !lines.includes(r.line) ||
    !Number.isSafeInteger(r.walk) ||
    r.walk < 0 ||
    r.walk > 3000
  )
    throw Error("Invalid road design.");
  return { surface: r.surface, line: r.line, walk: r.walk };
}
