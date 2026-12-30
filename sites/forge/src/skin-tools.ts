import {buildEnabled,buildMode} from "./build-mode.js";
import {noMaterialYet,track} from "./build-tools.js";
import {kinds,names,perRoom,stair,type Piece,type Placement} from "./voxel/placed.js";
import {outlinePicture} from "./shape-guide.js";
import { roomFittings } from "./new-kinds.js";
import { fittingPicture,labels,setFittings,pointedPiece,setPlaced } from "./room-pieces.js";
import { fittings } from "./voxel/fittings.js";
import { changeCut,localPoint } from "./face-pen.js";
import { roomLooks, colors } from "./room-looks.js";
import { wallName } from "./room-plan.js";
import type { UiAction } from "nswp-sdk/ui";
import { baseColor, type appearance } from "./appearance-tools.js";
import { original } from "./catalog.js";
import type { Forge } from "./forge.js";
import { faceCuts, ownLooks, wallMaterials } from "./new-kinds.js";
import { brickStart, finishFace, neighbor, ownEntrance, shade, sidesOf, sizeEntrance, slideRange, type FinishChange, type Target } from "./room-material.js";
import { sampleBall } from "./sample-ball.js";
import { sliderStep } from "./slider-steps.js";
import { entrance, front, hosts, standardDoor, widestDoor, type Host } from "./voxel/openings.js";
import { MAX_KNOTS } from "./voxel/sketch.js";
import { isFlat, named, ownSkin, patterns, patternsOnWalls, skinOf, type WallSlot } from "./voxel/skins.js";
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
  /** The wall that was chosen, where one was. */
  named?: () => Host | undefined;
  hidden: () => boolean;
  refresh: () => void;
};

export function skinTools(f: Forge, { add, change, environment, wall, named: namedWall, hidden: noRoom, refresh }: SkinTools) {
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
  const pointed = (): Target | undefined => lastWall && lastWall.index === b.pick?.index && lastWall.wall !== lastHit?.on
    ? { on: lastWall.wall, side: "in" } : lastHit;
  /** The face they chose or pointed at. Nothing: none, and only the inspector may then take a wall by itself, which it names. */
  function explicitTarget(): Target | undefined {
    if (lastPick !== b.pick || lastWall !== b.wallTarget || lastHit !== b.materialTarget) {
      lastPick = b.pick;
      lastHit = b.materialTarget;
      lastWall = b.wallTarget;
      choice = pointed();
    }
    if(buildEnabled)choice=b.chosenFace??pointed();
    if (choice && (isFlat(choice.on) ? choice.on === "floor" || room().roof : perimeter().includes(choice.on))) return choice;
    const on = namedWall?.();
    return on === undefined ? undefined : { on, side: "in" };
  }
  const target = (): Target => explicitTarget() ?? { on: wall(), side: "in" };
  // The entrance's wall stands in where no face is chosen, but in Build it gets nothing that was meant for something else.
  const unmeant = () => !buildEnabled ? undefined : b.penFace?.selected ? noMaterialYet : explicitTarget() ? undefined : "Press the wall, floor or ceiling you want first.";
  function choose(next: Target) {
    b.penFace.cancel();
    b.fitOpening=undefined;
    // A direct inspector press can precede the first read of this selection.
    explicitTarget();
    if(buildEnabled)b.chooseFace(next);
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
  const plain = () => hidden() || !!unmeant() || !mine();
  const apply = async (edit: FinishChange) => {
    const why = unmeant();
    return why ? f.refuse(why) : change(s => finishFace(s, b.pick!.index, target(), edit));
  };

  for (let i = 0; i < MAX_KNOTS; i++) {
    const host = () => perimeter()[i];
    add({
      id: "fg-skin-face-" + i, hidden: () => closed() || host() === undefined || !!room().gone?.includes(host()),
      label: () => wallName(room(), host()),
      on: () => !unmeant() && target().on === host(),
      act: () => choose({ on: host(), side: target().side ?? "in" }),
    });
  }
  for (const on of ["floor", "ceiling"] as const) add({
    id: "fg-skin-face-" + on, label: on === "floor" ? "Floor" : "Ceiling",
    hidden: () => closed() || (on === "ceiling" && !room().roof),
    on: () => !unmeant() && target().on === on, act: () => choose({ on }),
  });
  for (const side of ["in", "out", "both"] as const) add({
    id: "fg-skin-side-" + side, label: { in: "Inside", out: "Outside", both: "Both sides" }[side],
    hidden: () => hidden() || !!unmeant() || isFlat(target().on), on: () => target().side === side,
    act: () => choose({ on: target().on, side }),
  });
  const noCut=()=>!faceCuts.open||noRoom()||!!room().sketch||!!room().loft;
  for(const mode of ["Rectangle","Outline"] as const)add({
    id:"fg-skin-draw-"+mode,label:mode,kind:"tile",picture:outlinePicture(mode),hidden:noCut,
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
    act:()=>{b.fitOpening=undefined;return change(s=>{
      const p=s.blocks[b.pick!.index],old=p.fittings??[];
      setFittings(p,old.includes(kind)?old.filter(k=>k!==kind):[...old,kind]);
    });}
  });
  const noPieces=()=>noRoom()||!roomFittings.open||!!room().sketch||!!room().loft;
  let selected:Placement|undefined;
  const selectedPiece=()=>selected&&room().placed?.includes(selected)?selected:undefined;
  function place(kind:Piece,old?:Placement){
    const pick=b.pick;
    selected=undefined;
    b.clearRoomFocus();
    b.fitOpening=(on,at)=>{
      if(!pick||pick!==b.pick||typeof on!=="string")return f.refuse("Point at a wall of this room.");
      const p=room(),item=pointedPiece(p,on,kind,localPoint(p,on,at),old?.length);
      const index=old?p.placed?.indexOf(old):-1;
      if(old&&(index===undefined||index<0))return f.refuse("Choose the piece again.");
      void change(s=>{
        const block=s.blocks[pick.index],list=block.placed??[];
        if(index!==undefined&&index>=0)list[index]=item;
        else list.push(item);
        setPlaced(block,list);
      }).then(refresh);
    };
    b.fitOpening.id=kind;
    b.fitOpening.hint=stair(kind)?"Press the entrance wall on the side of the steps you want":"Press a wall to place the "+names[kind].toLowerCase();
    refresh();
  }
  for(const kind of kinds)add({
    id:"fg-fitting-place-"+kind,label:names[kind],kind:"tile",picture:fittingPicture(kind),
    hidden:()=>noPieces()||stair(kind)&&!room().steps,on:()=>b.fitOpening?.id===kind,
    act:()=>place(kind),
  });
  for(let i=0;i<perRoom;i++){
    const piece=()=>room().placed?.[i];
    add({id:"fg-fitting-existing-"+i,hidden:()=>noPieces()||!piece(),
      label:()=>{
        const p=piece();
        return p?names[p.kind]+" "+(i+1)+(stair(p.kind)?"":" · "+metres(p.y)):"Piece";
      },
      on:()=>!!piece()&&selectedPiece()===piece(),
      act:()=>{b.fitOpening=undefined;selected=piece();refresh();}});
  }
  add({id:"fg-fitting-edit-move",label:"Move",hidden:()=>noPieces()||!selectedPiece(),
    act:()=>{const p=selectedPiece();if(p)place(p.kind,p);}});
  for(const [key,label,delta] of [["less","Shorten", -250],["more","Extend",250],["remove","Remove piece",0]] as const){
    add({id:"fg-fitting-edit-"+key,label,hidden:()=>noPieces()||!(delta?selectedPiece()?.length:selectedPiece()),
      act:async()=>{
        const i=room().placed?.indexOf(selected!)??-1;
        if(i<0)return;
        await change(s=>{
          const block=s.blocks[b.pick!.index],list=block.placed!;
          if(delta)list[i].length!+=delta;
          else list.splice(i,1);
          setPlaced(block,list);
        });
        selected=delta?room().placed?.[i]:undefined;
        refresh();
      }});
  }
  const noSelection=()=>noCut()||!b.penFace.selected;
  add({id:"fg-skin-draw-pull",label:"Pull again",hidden:noSelection,act:()=>{b.penFace.pull();refresh();}});
  add({id:"fg-skin-draw-delete",label:"Delete shape",tone:"warn",hidden:noSelection,act:async()=>{
    const hit=b.penFace.selected;
    if(!hit)return;
    await change(s=>changeCut(s.blocks[hit.room],hit.index));
    refresh();
  }});
  const sample = () => sampleBall(64, b.materialAtlas, refresh);
  // Its name stands on top: a pattern of its own is chosen under More, and one that came with a world shows here too.
  const pattern = () => hidden() ? undefined : shown().pattern;
  add({ id: "fg-skin-own", kind: "line", hidden: () => !pattern(), label: () => "Pattern · " + named(pattern()), act() {} });
  for (const [label, made] of Object.entries(roomLooks)) {
    // Brick is laid as bricks where this page can write them.
    const real = label === "Brick" && ownLooks.open, look = real ? { ...made, ...brickStart, pattern: "brick" as const } : made;
    const draw = sample();
    add({ id:"fg-skin-look-"+label.toLowerCase().replace(" ","-"), label, hidden, kind:"tile",
      picture:()=>look.pattern==="brick"?draw(look.joint,{pattern:"brick",tint:look.tint,mix:80},undefined,false,false,"plain"):draw(look.tint, palette().finishes?.[look.finish]??{},palette().tile,false,false,look.pattern),
      on:()=>{const k=shown();return !unmeant() && (real?k.pattern==="brick":!k.pattern) && k.tint===look.tint && k.finish===look.finish && (k.pattern??k.cladding??"plain")===look.pattern && k.scale===look.scale;},
      act:()=>{if(buildEnabled&&b.building&&!unmeant()){const s=buildMode(f);track(s.looks,label);s.revision++;}return apply(look);} });
  }
  for (const [label,tint] of Object.entries(colors)) {
    add({id:"fg-skin-color-"+label,label,kind:"swatch",color:"#"+tint.toString(16).padStart(6,"0"),hidden,
      on:()=>!unmeant()&&shown().tint===tint,act:()=>apply({tint})});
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
      on: () => !unmeant() && !shown().pattern && (shown().cladding ?? "plain") === pattern, act: () => apply({ pattern }),
    });
  }
  const color = () => { const k = shown(); return k.tint ?? baseColor(palette(), k.finish); }, between = () => shown().joint ?? shade(color());
  // Brick stands with the looks above.
  for (const own of ownLooks.open ? patterns.filter(p => p !== "brick") : []) {
    const draw = sample();
    add({
      id: "fg-skin-pattern-" + own, label: named(own), kind: "tile", hidden: () => hidden() || !more,
      picture: () => draw(between(), { pattern: own, tint: color(), mix: 80 }, undefined, false, false, "plain"),
      on: () => !unmeant() && shown().pattern === own, act: () => apply({ pattern: own }),
    });
  }
  const hex = () => "#" + between().toString(16).padStart(6, "0");
  add({
    id: "fg-skin-joint", kind: "field", fits: "color", hidden: () => !ownLooks.open || !pattern() || !!unmeant(), holds: hex, label: () => "Color between · " + hex(),
    act: value => /^#?[0-9a-f]{6}$/i.test(value?.trim() ?? "") ? apply({ joint: parseInt(value!.trim().replace("#", ""), 16) }) : f.refuse("Enter #RRGGBB."),
  });
  for (const finish of Object.keys(surfaces) as WallSlot[]) {
    const draw = sample();
    add({
      id: "fg-skin-use-" + finish, kind: "tile", hidden:()=>hidden()||!more, label: surfaces[finish],
      picture: () => {
        const p = palette();
        return draw(baseColor(p, finish), p.finishes?.[finish] ?? {}, p.tile, false, false, shown().cladding ?? "plain");
      },
      on: () => !unmeant() && (ownLooks.open || !shown().pattern) && shown().finish === finish && shown().tint === undefined,
      act: () => apply({ finish }),
    });
  }
  if (buildEnabled) for (const [anchor, label] of [["world", "Stays in the world"], ["piece", "Stays on the piece"]] as const) add({
    id: "fg-skin-stay-" + anchor, label, hidden: () => hidden() || !b.building,
    on: () => buildMode(f).anchor === anchor, act: () => { buildMode(f).anchor = anchor; refresh(); },
  });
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
    const { high, low } = slideRange(key, reach, value);
    sliderStep.set(id, step);
    environment.slider(id, label, hidden, value, n => apply({ [key]: n }),
      high, low, words);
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
  // The Library must never paint the inspector's default wall.
  return () => !closed() && !!explicitTarget() && !unmeant();
}
