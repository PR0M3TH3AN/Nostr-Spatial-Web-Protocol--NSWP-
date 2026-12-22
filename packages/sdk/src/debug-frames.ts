// Works out what a slow frame was doing from three.js's own counts, so a world
// needn't be changed wherever it makes a shader, a texture or a shape.
type Info = {
  programs: { readonly length: number } | null;
  memory: { textures: number; geometries: number };
  render: { calls: number; triangles: number };
};
type Log = {
  readonly on: boolean;
  causeId(name: string): number;
  cause(id: number): void;
  frame(now: number, level?: number, draws?: number, triangles?: number): void;
};

/** Causes this can see. Put them in the app's list, with the app's own. */
export const drawCauses = ["new-shader", "new-texture", "new-shape"] as const;

/** Call once a frame, after the main picture is drawn. Makes no garbage. */
export function watchFrames(log: Log, info: Info) {
  const [shader, texture, shape] = drawCauses.map((c) => log.causeId(c));
  let programs = -1;
  let textures = 0;
  let geometries = 0;
  return (now: number, level = -1, draws = -1, triangles = -1) => {
    if (!log.on) {
      programs = -1; // Count afresh when it's on again.
      return log.frame(now);
    }
    const p = info.programs?.length ?? 0;
    const t = info.memory.textures;
    const g = info.memory.geometries;
    if (programs >= 0) {
      if (p > programs) log.cause(shader!);
      if (t > textures) log.cause(texture!);
      if (g > geometries) log.cause(shape!);
    }
    programs = p;
    textures = t;
    geometries = g;
    log.frame(now, level, draws, triangles);
  };
}
