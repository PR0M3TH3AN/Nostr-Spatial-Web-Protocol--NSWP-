// One Delete for whatever is chosen: a button beside Undo, flat and on the wrist, and the Delete key. Each kind of thing keeps its own
// removal, so there is one way to take it out and one step for Undo.
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { corners } from "./voxel/face-edit.js";
import { toPlan } from "./voxel/frame.js";
import { removeBrush } from "./voxel/joints.js";
import { contains, knots, nearest } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

/** How far off a face a sign or a decal still hangs on it, in millimetres. */
const reach = 120;

export const brushName = (b?: Block) => (b?.sketch?.width ? "path" : (b?.type ?? "piece"));

/** Whether something at this place hangs on this piece. What stands inside a room isn't on it. */
function hangsOn(b: Block, p: { x: number; y: number; z: number }) {
  if (p.y < b.y - reach || p.y > b.y + b.h + b.thickness + reach) return false;
  const q = toPlan(b.frame, p.x, p.z, true);
  if (b.sketch && b.type === "wall") {
    const line = knots(b), near = b.thickness / 2 + reach;
    return line.slice(1).some((c, i) => { const n = nearest(line[i], c, [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= near; });
  }
  const rim = corners(b);
  if (b.type !== "room") return contains(rim, q.x, q.z, reach);
  return rim.some((a, i) => { const n = nearest(a, rim[(i + 1) % rim.length], [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= b.thickness / 2 + reach; });
}

/** Takes a piece out, with the signs and decals on it. One that also touches a piece that stays, stays with it. */
export function deletePiece(s: Studio, index: number) {
  const gone = s.blocks[index];
  removeBrush(s, index);
  const stays = (p: { x: number; y: number; z: number; soil?: true }) => !!p.soil || !hangsOn(gone, p) || s.blocks.some((b) => hangsOn(b, p));
  if (s.signs) s.signs = s.signs.filter(stays);
  if (s.decals) s.decals = s.decals.filter(stays);
}

/** What is chosen now: its plain name, and the row that takes it out. `no`: it can't be, and why. */
export function chosen(f: Forge): { name: string; row?: string; no?: string } | undefined {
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
  // An opening chosen in the list has its own frame around it, so that is what goes.
  const at = b.tool === "select" && b.wallTarget?.index === b.pick?.index ? b.wallTarget : undefined;
  const cuts = at && piece.openings?.filter((o) => o.wall === at.wall), cut = cuts?.[at!.cut] ?? cuts?.[0];
  // Never the whole room for one wall of it.
  if (at && !cut) return { name: "wall", no: "One wall can't be taken out of a room yet. To delete the whole room, point at it and choose it again." };
  return cut ? { name: cut.sill ? "window" : "passage", row: "fg-room-wall-remove" } : { name: brushName(piece), row: "fg-build-delete" };
}

export function deleteRow(f: Forge, rows: UiAction[], change: (edit: (s: Studio) => void) => unknown, say: (words: string) => void): UiAction {
  return {
    id: "forge-delete", section: "forge", icon: "close", tone: "warn", careful: true,
    label: () => "Delete " + (chosen(f)?.name ?? "what is chosen"),
    hidden: () => !chosen(f),
    async act() {
      const it = chosen(f), b = f.blockout, before = b.state;
      if (!it || f.transitioning || f.busyDrawing) return;
      if (it.no) return void say(it.no);
      if (it.row) await rows.find((r) => r.id === it.row)?.act();
      else {
        const spot = b.specimen;
        await change((s) => { s.plants = s.plants?.filter((p) => !p.form || p.x * 1048576 + p.z !== spot); });
      }
      if (b.state !== before) say(it.name[0].toUpperCase() + it.name.slice(1) + " deleted · Undo brings it back");
    },
  };
}
