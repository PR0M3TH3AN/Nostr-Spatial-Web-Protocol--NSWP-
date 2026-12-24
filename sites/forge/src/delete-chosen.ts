// One Delete for whatever is chosen: a button beside Undo, flat and on the wrist, and the Delete key. Each kind of thing keeps its own
// removal, so there is one way to take it out and one step for Undo.
import type { UiAction } from "nswp-sdk/ui";
import { hangingWords, pieces, wouldLose } from "./attach-edit.js";
import type { Forge } from "./forge.js";
import { corners } from "./voxel/face-edit.js";
import { toPlan } from "./voxel/frame.js";
import { removeBrush } from "./voxel/joints.js";
import { chosenCut, hosts, readGone, type Host } from "./voxel/openings.js";
import { dropSkins } from "./voxel/skins.js";
import { contains, knots, nearest } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

/** How far off a face a sign or a decal still hangs on it, in millimetres. */
const reach = 120;

export const brushName = (b?: Block) => (b?.sketch?.width ? "path" : (b?.type ?? "piece"));

type Place = { x: number; y: number; z: number; soil?: true };
/** Whether something at this place hangs on this piece, or on one wall of a room. What stands inside a room isn't on it. */
function hangsOn(b: Block, p: Place, wall?: Host) {
  if (p.y < b.y - reach || p.y > b.y + b.h + b.thickness + reach) return false;
  const q = toPlan(b.frame, p.x, p.z, true);
  if (b.sketch && b.type === "wall") {
    const line = knots(b), near = b.thickness / 2 + reach;
    return line.slice(1).some((c, i) => { const n = nearest(line[i], c, [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= near; });
  }
  const rim = corners(b);
  if (b.type !== "room") return contains(rim, q.x, q.z, reach);
  const all = hosts(b);
  return rim.some((a, i) => { if (wall !== undefined ? all[i] !== wall : b.gone?.includes(all[i])) return false; const n = nearest(a, rim[(i + 1) % rim.length], [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= b.thickness / 2 + reach; });
}

/** Takes a piece out, with the signs and decals on it. One that also touches a piece that stays, stays with it. */
export function deletePiece(s: Studio, index: number) {
  const gone = s.blocks[index];
  removeBrush(s, index);
  unhang(s, (p) => hangsOn(gone, p));
}
function unhang(s: Studio, hung: (p: Place) => boolean) {
  const stays = (p: Place) => !!p.soil || !hung(p) || s.blocks.some((b) => hangsOn(b, p));
  if (s.signs) s.signs = s.signs.filter(stays);
  if (s.decals) s.decals = s.decals.filter(stays);
}

/** Takes one wall out of a room, with its windows and passages and what hangs on it. The room keeps its floor and roof. */
export function deleteWall(s: Studio, index: number, wall: Host) {
  const before = s.blocks[index], room: Block = { ...before, gone: [...(before.gone ?? []), wall], openings: before.openings?.filter((o) => o.wall !== wall) };
  if (!room.openings?.length) delete room.openings;
  dropSkins(room, wall);
  room.gone = readGone(room);
  s.blocks[index] = room;
  unhang(s, (p) => hangsOn(before, p, wall));
}
/** Puts it back, plain. */
export function restoreWall(s: Studio, index: number, wall: Host) {
  const room = s.blocks[index], gone = room.gone?.filter((w) => w !== wall);
  if (gone?.length) room.gone = gone; else delete room.gone;
}

/** How many fastened pieces go with a building piece, one wall or one opening. Worked out once for a layout and a choice: menus ask often. */
let asked: { state: Studio; index: number; wall?: Host; opening?: number; n: number } | undefined;
export function losing(f: Forge, index: number, wall?: Host, opening?: number) {
  const state = f.blockout.state;
  if (asked?.state !== state || asked.index !== index || asked.wall !== wall || asked.opening !== opening) asked = { state, index, wall, opening, n: wouldLose(state, { index, wall, opening }) };
  return asked.n;
}
/** The same for what the chosen thing's own row takes out. */
function takesAlong(f: Forge, row?: string) {
  const b = f.blockout, index = b.pick?.index, at = b.wallTarget;
  if (index === undefined || !f.blockout.selectedBlock) return 0;
  if (row === "fg-build-delete") return losing(f, index);
  if (row === "fg-room-wall-delete") return losing(f, index, at?.wall);
  const all = b.selectedBlock?.openings, cut = row === "fg-room-wall-remove" ? chosenCut(all?.filter((o) => o.wall === at?.wall), at?.cut) : undefined;
  return cut ? losing(f, index, undefined, all!.indexOf(cut)) : 0;
}

/** What is chosen now: its plain name, and the row that takes it out. */
export function chosen(f: Forge): { name: string; row?: string } | undefined {
  const b = f.blockout;
  if (f.playing || f.exploring || f.panel === "studio" || f.panel === "comments" || f.panel === "hud") return;
  if (b.tool === "zone") return b.state.zones?.some((z) => z.id === b.zoneSelection) ? { name: "volume", row: "fg-zone-delete" } : undefined;
  if (b.tool === "sign") return f.displays.selected ? { name: "sign", row: "fg-sign-delete" } : undefined;
  if (b.tool === "effect") return f.fx.selected >= 0 ? { name: f.fx.current.studioBody ? "physics" : f.fx.current.kind.toLowerCase(), row: "fg-fx-remove" } : undefined;
  if (b.tool === "land") return b.pickedRock ? { name: "rock", row: "fg-water-remove" } : undefined;
  if (b.tool === "plant") return b.selectedPlant ? { name: b.selectedPlant.kind } : undefined;
  if (b.selectedLight) return { name: "light", row: "fg-lighting-delete" };
  const piece = b.selectedBlock;
  if (!piece) return;
  // An opening chosen in the list has its own frame around it, so that is what goes. A wall that was pointed at goes as a whole.
  const at = b.tool === "select" && b.wallTarget?.index === b.pick?.index ? b.wallTarget : undefined;
  if (at && piece.gone?.includes(at.wall)) return;
  const cut = at && chosenCut(piece.openings?.filter((o) => o.wall === at.wall), at.cut);
  // Never the whole room for one wall of it.
  if (at && !cut) return { name: "wall", row: "fg-room-wall-delete" };
  return cut ? { name: cut.sill ? "window" : "passage", row: "fg-room-wall-remove" } : { name: brushName(piece), row: "fg-build-delete" };
}

/** What a press on the wrist's bin takes now, in words beside it: the bin itself has none. */
export function deleteWords(f: Forge): string | undefined {
  const it = chosen(f);
  const n = takesAlong(f, it?.row);
  return it && "Delete: " + (it.row === "fg-room-wall-delete" ? "only this wall" : it.name === "room" ? "the whole room" : "this " + it.name) + (n ? " and the " + pieces(n) + " on it" : "");
}

export function deleteRow(f: Forge, rows: UiAction[], change: (edit: (s: Studio) => void) => unknown, say: (words: string) => void): UiAction {
  return {
    id: "forge-delete", section: "forge", icon: "close", tone: "warn", careful: true,
    label: () => {
      const it = chosen(f), n = takesAlong(f, it?.row);
      return "Delete " + (it?.name ?? "what is chosen") + (n ? " · " + hangingWords(n, it!.name === "window" || it!.name === "passage" ? "it" : "this " + it!.name) : "");
    },
    hidden: () => !chosen(f),
    async act() {
      const it = chosen(f), b = f.blockout, before = b.state;
      if (!it || f.transitioning || f.busyDrawing) return;
      const n = takesAlong(f, it.row);
      if (it.row) await rows.find((r) => r.id === it.row)?.act();
      else {
        const spot = b.specimen;
        await change((s) => { s.plants = s.plants?.filter((p) => !p.form || p.x * 1048576 + p.z !== spot); });
      }
      if (b.state !== before) say(it.name[0].toUpperCase() + it.name.slice(1) + (n ? " and " + pieces(n) + " deleted · Undo brings all of it back" : " deleted · Undo brings it back"));
    },
  };
}
