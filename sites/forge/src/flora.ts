/** Every plant the Forge can grow. Saved worlds hold these names, so none is ever renamed or taken out. */
export type Flora = {
  /** Low plants cover the ground: no trunk, no far crown, and a count of their own. */
  low: boolean;
  /** Metres between two of them under the plant brush. */
  spacing: number;
  /** Metres tall at full size, to keep them under a world's ceiling. */
  height: number;
  name: string;
  /** What its button says. */
  action: string;
};
export const flora = {
  oak: { low: false, spacing: 2.5, height: 6, name: "Oak", action: "Plant oak" },
  pine: { low: false, spacing: 1.8, height: 6, name: "Pine", action: "Plant pine" },
  grass: { low: true, spacing: 0.64, height: 0.5, name: "Grass", action: "Paint grass" },
  fern: { low: true, spacing: 0.62, height: 0.5, name: "Fern", action: "Plant fern" },
} as const satisfies Record<string, Flora>;
export type Species = keyof typeof flora;
export const species = Object.keys(flora) as Species[];
export const isSpecies = (kind: unknown): kind is Species => typeof kind === "string" && Object.hasOwn(flora, kind);
/** A row that has not been checked yet may hold any name. It counts as a tree, and the check refuses it later. */
export const isLow = (kind: Species): boolean => isSpecies(kind) && flora[kind].low;
