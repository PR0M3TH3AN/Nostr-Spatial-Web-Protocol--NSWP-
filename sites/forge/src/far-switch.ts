// The release before the writer. Nothing here opts an existing or new snapshot in.
declare const __farScenery: boolean;
export const farScenery = typeof __farScenery !== "undefined" && __farScenery;
export const FORMAT_WAITING = 9001;

export function readFit(fit: unknown): { fit?: true } {
  if (fit === undefined) return {};
  if (!farScenery) throw Error("Fitted scenery needs a newer Forge. Reload to get the newest.");
  if (fit !== true) throw Error("Invalid scenery fit.");
  return { fit };
}
