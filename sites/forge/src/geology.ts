// Stable IDs. Slots are resolved inside the kit, so old recipes need no downloads.
export const stones = ["granite", "limestone", "sandstone", "slate", "basalt", "volcanic"] as const;
export const soils = ["gravel", "clay", "mud", "humus", "talus"] as const;
export const covers = ["meadow", "moss", "lichen", "desert", "ice", "snow"] as const;
export const surfaces3D = ["restore", "grass", "soil", "rock", "sand", "mineral"] as const;
export const deposits = [...stones, ...soils, ...covers, "ripples"] as const;
export type Mineral = (typeof deposits)[number];
export type Geology = {
  stone: (typeof stones)[number];
  soil: (typeof soils)[number];
  cover: (typeof covers)[number];
  snow: number;
  damp: number;
  softness: number;
  accent: Mineral;
};
export const highland: Geology = {
  stone: "granite",
  soil: "humus",
  cover: "meadow",
  snow: 13000,
  damp: 35,
  softness: 65,
  accent: "lichen",
};
export function geology(g: Geology): Geology {
  if (
    !g ||
    !stones.includes(g.stone) ||
    !soils.includes(g.soil) ||
    !covers.includes(g.cover) ||
    !deposits.includes(g.accent) ||
    !Number.isSafeInteger(g.snow) ||
    g.snow < -8000 ||
    g.snow > 25000 ||
    ![g.damp, g.softness].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 100)
  )
    throw Error("Invalid terrain palette.");
  return { stone: g.stone, soil: g.soil, cover: g.cover, snow: g.snow, damp: g.damp, softness: g.softness, accent: g.accent };
}
export const mineralColors: Record<Mineral, number> = {
  granite: 0x979ba4,
  limestone: 0xd7c9ab,
  sandstone: 0xc2764b,
  slate: 0x51586b,
  basalt: 0x343945,
  volcanic: 0x502f27,
  gravel: 0x988675,
  clay: 0xaa5739,
  mud: 0x553c2b,
  humus: 0x614329,
  talus: 0x918881,
  meadow: 0x87a756,
  moss: 0x5d7637,
  lichen: 0xb5b572,
  desert: 0xdfae68,
  ice: 0x86c3d9,
  snow: 0xf4f9ff,
  ripples: 0xe4bc75,
};
