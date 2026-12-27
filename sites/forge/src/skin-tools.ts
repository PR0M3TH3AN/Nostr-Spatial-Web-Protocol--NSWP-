import { roomFittings } from "./new-kinds.js";
import { fittingPicture,labels,setFittings } from "./room-pieces.js";
import { fittings } from "./voxel/fittings.js";
import { changeCut } from "./face-pen.js";
import { roomLooks, colors } from "./room-looks.js";
import { wallName } from "./room-plan.js";
import type { UiAction } from "nswp-sdk/ui";
import { baseColor, type appearance } from "./appearance-tools.js";
import { original } from "./catalog.js";
import type { Forge } from "./forge.js";
import { faceCuts, wallMaterials } from "./new-kinds.js";
import { finishFace, neighbor, ownEntrance, sidesOf, sizeEntrance, type FinishChange, type Target } from "./room-material.js";
import { sampleBall } from "./sample-ball.js";
import { sliderStep } from "./slider-steps.js";
import { entrance, front, hosts, standardDoor, widestDoor, type Host } from "./voxel/openings.js";
import { MAX_KNOTS } from "./voxel/sketch.js";
import { isFlat, ownSkin, patternsOnWalls, placingLimits, skinOf, type WallSlot } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";

const surfaces: Record<WallSlot, string> = {
  gray: "Wall base", orange: "Woodwork", rock: "Rock", cobble: "Cobblestone",
  sidewalk: "Sidewalk", gravel: "Gravel", asphalt: "Asphalt", dirt: "Dirt",
  soil: "Soil", sand: "Sand", accent: "Mineral", shore: "Shore", bed: "Lake bed", grass: "Grass",
};
const metres = (n: number) => n / 1000 + " m";
const nobody: Block = { type: "room", x: 0, y: 0, z: 0, w: 3000, d: 3000, h: 2500, thickness: 200, finish: "gray" };

export type SkinTools = {
  add: (row: UiAction) => void;
  change: (edit: (s: Studio) => void) => Promise<void>;
  environment: Pick<ReturnType<typeof appearance>, "slider" | "openMaterial">;
  wall: () => Host;
  hidden: () => boolean;
  refresh: () => void;
};

export function skinTools(f: Forge, { add, change, environment, wall, hidden: noRoom, refresh }: SkinTools) {
  const b = f.blockout;
  const room = () => b.selectedBlock ?? nobody;
  let current: Block | undefined, walls: Host[] = [];
  function perimeter() {
    if (room() !== current) walls = hosts(current = room());
    return walls;
  }
  const closed = () => !wallMaterials.open || noRoom();
  const palette = () => b.state.paint ?? original;
  // Remember a menu choice only until the next point, even if the same room is picked again.
  let choice: Target | undefined, lastHit: Target | undefined, lastPick: typeof b.pick, lastWall: typeof b.wallTarget;
  function target(): Target {
    if (lastPick !== b.pick || lastWall !== b.wallTarget || lastHit !== b.materialTarget) {
      lastPick = b.pick;
      lastHit = b.materialTarget;
      lastWall = b.wallTarget;
      choice = lastWall && lastWall.wall !== lastHit?.on ? undefined : lastHit;
    }
    if (choice && (isFlat(choice.on) ? choice.on === "floor" || room().roof : perimeter().includes(choice.on))) return choice;
    return { on: wall(), side: "in" };
  }
  function choose(next: Target) {
    b.penFace.cancel();
    b.fitOpening=undefined;
    choice = next;
    refresh();
  }
  const hidden = () => {
    if (closed()) return true;
    const { on } = target();
    return !isFlat(on) && room().gone?.includes(on) === true;
  };
  const mine = () => {
    const t = target();
    for (const side of sidesOf(t)) {
      const k = skinOf(room(), t.on, side);
      if (k) return k;
    }
  };
  const shown = () => mine() ?? ownSkin(room(), target().on, sidesOf(target())[0]);
  const plain = () => hidden() || !mine();
  const apply = (edit: FinishChange) => change(s => finishFace(s, b.pick!.index, target(), edit));

  for (let i = 0; i < MAX_KNOTS; i++) {
    const host = () => perimeter()[i];
    add({
      id: "fg-skin-face-" + i, hidden: () => closed() || host() === undefined || !!room().gone?.includes(host()),
      label: () => wallName(room(), host()),
      on: () => target().on === host(),
      act: () => choose({ on: host(), side: target().side ?? "in" }),
    });
  }
  for (const on of ["floor", "ceiling"] as const) add({
    id: "fg-skin-face-" + on, label: on === "floor" ? "Floor" : "Ceiling",
    hidden: () => closed() || (on === "ceiling" && !room().roof),
    on: () => target().on === on, act: () => choose({ on }),
  });
  for (const side of ["in", "out", "both"] as const) add({
    id: "fg-skin-side-" + side, label: { in: "Inside", out: "Outside", both: "Both sides" }[side],
    hidden: () => hidden() || isFlat(target().on), on: () => target().side === side,
    act: () => choose({ on: target().on, side }),
  });
  for(const mode of ["Rectangle","Outline"] as const)add({
    id:"fg-skin-draw-"+mode,label:mode,hidden:()=>closed()||!faceCuts.open||!!room().sketch||!!room().loft,
    on:()=>b.penFace.mode===mode,act:()=>{
      b.fitOpening=undefined;
      if(b.penFace.mode===mode)b.penFace.cancel();else b.penFace.arm(mode);
      refresh();
    },
  });
  for(const kind of fittings)add({
    id:"fg-fitting-"+kind,label:labels[kind],kind:"tile",picture:fittingPicture(kind),
    hidden:()=>noRoom()||!roomFittings.open||!!room().sketch||!!room().loft||kind==="cornice"&&!room().roof,
    on:()=>!!room().fittings?.includes(kind),
    act:()=>change(s=>{
      const p=s.blocks[b.pick!.index],old=p.fittings??[];
      setFittings(p,old.includes(kind)?old.filter(k=>k!==kind):[...old,kind]);
    })
  });
  const noSelection=()=>closed()||!faceCuts.open||!b.penFace.selected;
  add({id:"fg-skin-draw-pull",label:"Pull again",hidden:noSelection,act:()=>{b.penFace.pull();refresh();}});
  add({id:"fg-skin-draw-delete",label:"Delete shape",tone:"warn",hidden:noSelection,act:async()=>{
    const hit=b.penFace.selected;
    if(!hit)return;
    await change(s=>changeCut(s.blocks[hit.room],hit.index));
    refresh();
  }});
  const sample = () => sampleBall(64, b.materialAtlas, refresh);
  for (const [label, look] of Object.entries(roomLooks)) {
    const draw = sample();
    add({ id:"fg-skin-look-"+label.toLowerCase().replace(" ","-"), label, hidden, kind:"tile",
      picture:()=>draw(look.tint, palette().finishes?.[look.finish]??{},palette().tile,false,false,look.pattern),
      on:()=>{const k=shown();return k.tint===look.tint && k.finish===look.finish && (k.cladding??"plain")===look.pattern && k.scale===look.scale;},
      act:()=>apply(look) });
  }
  for (const [label,tint] of Object.entries(colors)) {
    add({id:"fg-skin-color-"+label,label,kind:"swatch",color:"#"+tint.toString(16).padStart(6,"0"),hidden,
      on:()=>shown().tint===tint,act:()=>apply({tint})});
  }
  let more=false;
  add({id:"fg-skin-more",label:()=>more?"Less":"More",hidden,on:()=>more,act:()=>{more=!more;refresh();}});
  for (const pattern of ["plain", ...patternsOnWalls] as const) {
    const draw = sample();
    add({
      id: "fg-skin-pattern-" + pattern, label: pattern[0].toUpperCase() + pattern.slice(1), kind: "tile", hidden:()=>hidden()||!more,
      picture: () => {
        const p = palette(), k = shown();
        return draw(k.tint ?? baseColor(p, k.finish), p.finishes?.[k.finish] ?? {}, p.tile, false, false, pattern);
      },
      on: () => (shown().cladding ?? "plain") === pattern, act: () => apply({ pattern }),
    });
  }
  for (const finish of Object.keys(surfaces) as WallSlot[]) {
    const draw = sample();
    add({
      id: "fg-skin-use-" + finish, kind: "tile", hidden:()=>hidden()||!more, label: surfaces[finish],
      picture: () => {
        const p = palette();
        return draw(baseColor(p, finish), p.finishes?.[finish] ?? {}, p.tile, false, false, shown().cladding ?? "plain");
      },
      on: () => shown().finish === finish && shown().tint === undefined,
      act: () => apply({ finish }),
    });
  }
  // Looking around the room can involve every other building. Do it once per target and revision.
  let source: { state: Studio; index: number; target: Target; label: string } | undefined;
  function lineLabel() {
    const index = b.pick?.index, t = target();
    if (index === undefined || hidden()) return "Line up with neighbor";
    if (source?.state === b.state && source.index === index && source.target.on === t.on && source.target.side === t.side)
      return source.label;
    const names = new Set<string>();
    for (const side of sidesOf(t)) {
      // A legal offset at the edge of the range can be too far for the next wall.
      // Keep the controls usable. The press reports the validation message.
      let next;
      try { next = neighbor(b.state, index, t.on, side); }
      catch { return "Line up with neighbor"; }
      if (!next) continue;
      const on = next.skin.on;
      const name = isFlat(on) ? on : wallName(b.state.blocks[next.index],on).toLowerCase();
      names.add(name + (index === next.index ? "" : " in room " + (next.index + 1)));
    }
    const label = "Line up with " + ([...names].join(" and ") || "neighbor");
    source = { state: b.state, index, target: t, label };
    return label;
  }
  add({ id: "fg-skin-line", icon: "size", hidden, label: lineLabel, act: () => apply({ lineUp: true }) });
  for (const [key, label, reach, step, words] of [
    ["x", "Move across", 5000, 50, metres], ["y", "Move up or along", 5000, 50, metres],
    ["turn", "Turn pattern", 0, 5, (n: number) => n + "°"], ["scale", "Pattern size", 0, 10, (n: number) => n + "%"],
  ] as const) {
    const id = "fg-skin-" + key, value = () => shown()[key] ?? (key === "scale" ? 100 : 0);
    const [low, high] = placingLimits[key];
    sliderStep.set(id, step);
    environment.slider(id, label, hidden, value, n => apply({ [key]: n }),
      () => (reach ? Math.min(high, Math.max(0, Math.ceil(value() / reach) * reach) + reach) : high),
      () => (reach ? Math.max(low, Math.min(0, Math.floor(value() / reach) * reach) - reach) : low), words);
  }
  add({ id: "fg-skin-reset", icon: "close", hidden: plain, label: "Use room finish", act: () => apply({ reset: true }) });
  add({ id: "fg-skin-link", hidden: plain, label: "Edit shared material…",
    act: () => environment.openMaterial(shown().finish, "room materials") });

  const noDoor = () => noRoom() || !ownEntrance(b.state, b.pick!.index);
  for (const key of ["width", "height"] as const) {
    const id = "fg-room-wall-door-" + key, wide = key === "width";
    sliderStep.set(id, 50);
    environment.slider(id, "Entrance " + key, noDoor, () => entrance(room())[key],
      n => change(s => sizeEntrance(s, b.pick!.index, wide ? { doorWidth: n } : { doorHeight: n })),
      () => wide ? widestDoor(room(), front(room())) : (room().loft?.rise ?? room().h) - 250, wide ? 1000 : 2100, metres);
  }
  add({
    id: "fg-room-wall-door-reset", label: "Standard entrance",
    hidden: () => noDoor() || !(room().doorWidth || room().doorHeight),
    act: () => change(s => sizeEntrance(s, b.pick!.index, { doorWidth: standardDoor.width, doorHeight: standardDoor.height })),
  });
}
