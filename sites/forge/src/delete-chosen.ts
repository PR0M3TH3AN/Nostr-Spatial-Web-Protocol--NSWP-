import { buildEnabled } from "./build-mode.js";
// One Delete for whatever is chosen: a button beside Undo, flat and on the wrist, and the Delete key. Each kind of thing keeps its own
// removal, so there is one way to take it out and one step for Undo.
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { corners } from "./voxel/face-edit.js";
import { freeShape } from "./voxel/free-shapes.js";
import { touches } from "./voxel/shapes.js";
import { toPlan } from "./voxel/frame.js";
import { removeCopy } from "./remove-copy.js";
import { VAN } from "./van-placement.js";
import { removeBrush } from "./voxel/joints.js";
import { piecesOf } from "./voxel/frame.js";
import { chosenCut, hosts, readGone, type Host } from "./voxel/openings.js";
import { dropSkins } from "./voxel/skins.js";
import { contains, knots, nearest } from "./voxel/sketch.js";
import {off} from "./sown.js";
import { isSlot, title as treeName } from "./tree-design.js";
import {specimenKey} from "./voxel/studio.js";
import type { Block, Studio } from "./voxel/studio.js";

/** How far off a face a sign or a decal still hangs on it, in millimetres. */
const reach = 120;

export const brushName = (b?: Block) => (b?.sketch?.width ? "path" : b?.shape?.kind ?? b?.type ?? "piece");

type Place = { x: number; y: number; z: number; soil?: true };
/** Whether something at this place hangs on this piece, or on one wall of a room. What stands inside a room isn't on it. */
function hangsOn(b: Block, p: Place, wall?: Host) {
  if (p.y < b.y - reach || p.y > b.y + b.h + b.thickness + reach) return false;
  const q = toPlan(b.frame, p.x, p.z, true);
  if (b.sketch && b.type === "wall") {
    const line = knots(b), near = b.thickness / 2 + reach;
    return line.slice(1).some((c, i) => { const n = nearest(line[i], c, [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= near; });
  }
  if (b.shape) return touches(freeShape(b, b.shape), [q.x, p.y, q.z], reach);
  const rim = corners(b);
  if (b.type !== "room") return contains(rim, q.x, q.z, reach);
  const all = hosts(b);
  return rim.some((a, i) => { if (wall !== undefined ? all[i] !== wall : b.gone?.includes(all[i])) return false; const n = nearest(a, rim[(i + 1) % rim.length], [q.x, q.z]); return Math.hypot(n[0] - q.x, n[1] - q.z) <= b.thickness / 2 + reach; });
}

/** Takes a piece out, with the signs and decals on it. One that also touches a piece that stays, stays with it. */
export function deletePiece(s: Studio, index: number) {
  // A long path goes as one, with all its pieces.
  const line = piecesOf(s.blocks, index).sort((a, b) => b - a), gone = line.map((i) => s.blocks[i]);
  for (const i of line) removeBrush(s, i);
  unhang(s, (p) => gone.some((b) => hangsOn(b, p)));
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

/** What is chosen now: its plain name, and the row that takes it out. */
export function chosen(f: Forge): { name: string; row?: string } | undefined {
  const b = f.blockout;
  // With a model in hand a press on Delete would take what is behind it.
  if (f.playing || f.exploring || f.placing || f.panel === "studio" || f.panel === "comments" || f.panel === "hud") return;
  if (f.cast?.active) return f.cast.chosen && { ...f.cast.chosen, row: "fg-cast-remove" };
  if (b.tool === "zone") return b.state.zones?.some((z) => z.id === b.zoneSelection) ? { name: "volume", row: "fg-zone-delete" } : undefined;
  if (b.tool === "sign") return f.displays.selected ? { name: "sign", row: "fg-sign-delete" } : undefined;
  if (b.tool === "effect") return f.fx.selected >= 0 ? { name: f.fx.current.studioBody ? "physics" : f.fx.current.kind.toLowerCase(), row: "fg-fx-remove" } : undefined;
  if (b.tool === "land" && b.layer === "road" && !b.pickingRoad && b.selectedRoad) return { name: "road" };
  if (b.tool === "land") return b.pickedRock ? { name: "rock", row: "fg-water-remove" } : undefined;
  if (b.tool === "plant") return b.selectedPlant ? { name: isSlot(b.selectedPlant.kind) ? treeName(b.selectedPlant.kind, b.selectedPlant.form) : b.selectedPlant.kind } : undefined;
  if (b.selectedCopy) return { name: b.copy!.hash === VAN ? "van" : "model" };
  if (b.selectedLight) return { name: "light", row: "fg-lighting-delete" };
  const piece = b.selectedBlock;
  if (!piece) return;
  if(b.penFace?.selected)return {name:"shape",row:"fg-skin-draw-delete"};
  // What was chosen in it went with an Undo: that never makes it the wall or the room.
  if(b.nothingLeft)return;
  // An opening chosen in the list has its own frame around it, so that is what goes. A wall that was pointed at goes as a whole.
  const at = b.tool === "select" && b.wallTarget?.index === b.pick?.index ? b.wallTarget : undefined;
  if(buildEnabled && piece.type==="room"){
    // A material face or unfinished outline is never a whole-room Delete.
    if(b.penFace?.editing || b.chosenFace || (!at && b.building && b.handles.focus==="Face"))return;
    if(at && at.cut>=0 && !piece.openings?.filter(o=>o.wall===at.wall)[at.cut])return;
  }
  if (at && piece.gone?.includes(at.wall)) return;
  const cut = at && chosenCut(piece.openings?.filter((o) => o.wall === at.wall), at.cut);
  // Never the whole room for one wall of it.
  if (at && !cut) return { name: "wall", row: "fg-room-wall-delete" };
  return cut ? { name: cut.sill ? "window" : "passage", row: "fg-room-wall-remove" } : { name: brushName(piece), row: "fg-build-delete" };
}

/** A wall's face is chosen, and that is never a whole-room Delete. The press says so. */
export function onlyFace(f: Forge) {
  const b = f.blockout;
  return buildEnabled && b.building && f.panel === "build" && b.selectedBlock?.type === "room" && !b.penFace?.editing && !chosen(f);
}

/** What a press on the wrist's bin takes now, in words beside it: the bin itself has none. */
export function deleteWords(f: Forge): string | undefined {
  const it = chosen(f);
  return it && "Delete: " + (it.row === "fg-room-wall-delete" ? "only this wall" : it.name === "room" ? "the whole room" : "this " + it.name);
}

export function deleteRow(f: Forge, rows: UiAction[], change: (edit: (s: Studio) => void) => unknown, say: (words: string) => void): UiAction {
  return {
    id: "forge-delete", section: "forge", icon: "close", tone: "warn", careful: true,
    label: () => "Delete " + (chosen(f)?.name ?? "what is chosen"),
    hidden: () => !chosen(f) && !onlyFace(f),
    async act() {
      const it = chosen(f), b = f.blockout, before = b.state;
      if (!it && onlyFace(f)) say("Choose the whole room to delete it.");
      if (!it || f.transitioning || f.busyDrawing) return;
      if (it.row) await rows.find((r) => r.id === it.row)?.act();
      else {
        const spot = b.specimen, copy = b.selectedCopy && b.copy;
        const road = it.name === "road" && b.selectedRoad ? before.marks!.indexOf(b.selectedRoad) : -1;
        await change((s) => {
          if (road >= 0) {
            s.marks!.splice(road, 1);
            if (!s.marks!.length) delete s.marks;
            return;
          }
          if (copy && copy.hash === VAN) {
            s.vans!.splice(copy.copy, 1);
            if (!s.vans!.length) delete s.vans;
            return;
          }
          if (copy) {
            const { models, effects } = removeCopy(s, copy.hash, copy.copy);
            if (models) s.models = models; else delete s.models;
            if (effects) s.effects = effects; else delete s.effects;
            return;
          }
          const p=s.plants?.find(q=>q.form&&specimenKey(q)===spot);
          if(!p)return;
          if(p.detached){
            const [x,z]=p.origin??[p.x,p.z];
            for(const m of s.marks??[]){
              if(!m.sow?.plants.some(([k])=>k===p.kind)||off(m,x,z)>m.radius*m.radius)continue;
              if(!m.sow.without?.some(([a,b])=>a===x&&b===z))(m.sow.without??=[]).push([x,z]);
            }
          }
          s.plants=s.plants!.filter(q=>q!==p);
        });
      }
      if ((it.name === "model" || it.name === "van") && b.state !== before) b.copy = undefined;
      if (b.state !== before) say(it.name[0].toUpperCase() + it.name.slice(1) + " deleted · Undo brings it back");
    },
  };
}
