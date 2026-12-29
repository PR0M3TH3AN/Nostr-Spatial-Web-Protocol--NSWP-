import { canonical } from "./voxel/canonical.js";

/**
 * What is chosen is known by its place in a list, and somebody else's edit can move it to another one. Where the same thing stands
 * now, or -1. `own`: the person's own change may have changed the thing itself, or put it there. It keeps its place then.
 */
export function sameAgain(was: readonly unknown[] = [], now: readonly unknown[] = [], index: number, own = false) {
  if (index < 0) return -1;
  const stays = own && now[index] !== undefined ? index : -1;
  if (was[index] === undefined) return stays;
  if (now[index] === was[index]) return index;
  const words = canonical(was[index]);
  if (now[index] !== undefined && canonical(now[index]) === words) return index;
  const at = now.findIndex((o) => canonical(o) === words);
  return at < 0 ? stays : at;
}
