import type {Studio} from "./voxel/studio.js";
import {checkRegions,largeLimits} from "./regional-budget.js";
import { track, lift, type Track } from "./timeline.js";
import { designs, type Decal } from "./decal-data.js";
import { cleanTitle, maxLayers, maxOwn, oldShapes, readEffectExtras, readExtras, shapes, type EffectExtras, type LayerExtras } from "./effect-fields.js";
import { usual, type Heights } from "./heights.js";

// Values are integer millimetres, degrees or percentages. Nothing in a kit runs code.
export const surfaces = ["Concrete", "Plaster", "Metal", "Earth", "Water", "Timber", "Glass"] as const;
export const bursts = [
  "Chips",
  "Dust",
  "Sparks",
  "Dirt",
  "Splash",
  "Fire",
  "Smoke",
  "Embers",
  "Steam",
  "Shards",
] as const;
export const tones = ["Knock", "Ring", "Splash", "Crackle", "Off"] as const;
export type Surface = (typeof surfaces)[number];
export type Burst = (typeof bursts)[number];
export type Response = { burst: Burst; mark: Decal["kind"] | "None"; tone: (typeof tones)[number]; size: number };
export const defaults: Record<Surface, Response> = {
  Concrete: { burst: "Chips", mark: "Impact", tone: "Knock", size: 180 },
  Plaster: { burst: "Dust", mark: "Lath", tone: "Knock", size: 720 },
  Metal: { burst: "Sparks", mark: "Scuff", tone: "Ring", size: 140 },
  Earth: { burst: "Dirt", mark: "Damp", tone: "Knock", size: 320 },
  Water: { burst: "Splash", mark: "None", tone: "Splash", size: 420 },
  Timber: { burst: "Chips", mark: "Crack", tone: "Knock", size: 260 },
  Glass: { burst: "Shards", mark: "Crack", tone: "Ring", size: 380 },
};
export { shapes };
export const panes = ["Clear", "Smoked", "Frosted", "Ribbed", "Stained"] as const;
export const sounds = ["Silent", "Fire", "Flow", "Valve", "Sizzle", "Snap", "Motor"] as const;
export type Voice = (typeof sounds)[number];
export const cables = ["Hemp", "Rubber", "Steel"] as const;
export const types = [
  "Crate",
  "Cable",
  "Lift",
  "Sound",
  "Emitter",
  "Probe",
  "Glass",
  "Lamp",
  "Valve",
  "Paint",
  "Mask",
  "Gate",
  "Gust",
] as const;
export const behaviors = ["Loop", "Burst", "Triggered"] as const;
export const volumes = ["Box", "Cylinder", "Sphere"] as const;
export type Site = {
  cue?: Voice;
  gain?: number;
  spin?: number;
  unlock?: number;
  mass?: number;
  buoyancy?: number;
  burn?: number;
  pickup?: number;
  shot?: number;
  onHit?: number;
  fracture?: number;
  boards?: number;
  kick?: number;
  end?: number[];
  pinA?: number;
  pinB?: number;
  hitchA?: number;
  hitchB?: number;
  contact?: number;
  slack?: number;
  gauge?: number;
  braid?: (typeof cables)[number];
  color?: number;
  pulley?: number;
  second?: number[];
  tension?: number;
  winch?: number;
  speed?: number;
  track?: Track;
  feather?: number;
  force?: number;
  shape?: (typeof volumes)[number];
  inside?: boolean;
  path?: number[][];
  growth?: number;
  follow?: number;
  // Outward wall bearing in tenths of a degree. Path offsets are then
  // [along wall, upward, 0] in mm, so stamps turn with their new support.
  wallAngle?: number;
  // One-based support. Attached coordinates are metres converted to mm
  // in its local, unscaled frame. Never carry the id into a kit.
  support?: number;
  studioFace?: { hash: string; copy: number; part: number };
  // Stable placement identity. The rigid body shares the crate simulation and network slot.
  studioBody?: { hash: string; copy: number };
  damage?: number;
  kind: (typeof types)[number];
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  channel: number;
  burst: Burst;
  /** An effect of this world's own, by its number (`Effects.own`). `burst` then says which built-in one is nearest to it. */
  own?: number;
  mode: (typeof behaviors)[number];
};
export function looseProp(hash: string, copy: number): Site {
  // Fire and wooden debris require explicit opt-in, regardless of the finish.
  return { ...site("Crate"), studioBody: { hash, copy }, boards: 0, burn: 0, mass: 3 };
}
export function site(kind: Site["kind"]): Site {
  const [w, h, d] =
    kind === "Lift"
      ? [2400, 200, 2400]
      : kind === "Crate"
        ? [700, 700, 700]
        : kind === "Gate"
          ? [1500, 2200, 140]
          : kind === "Gust"
            ? [2500, 2500, 2500]
            : kind === "Mask"
              ? [1000, 2000, 1000]
              : kind === "Paint"
                ? [1800, 1000, 1800]
                : kind === "Probe"
                  ? [8000, 4000, 8000]
                  : kind === "Glass"
                    ? [1800, 1400, 100]
                    : kind === "Lamp"
                      ? [3000, 5000, 3000]
                      : [700, 700, 700];
  return {
    ...(kind === "Cable" ? { end: [3000, 0, 0] } : {}),
    ...(kind === "Sound" ? { cue: "Flow" as const } : {}),
    ...(kind === "Valve" ? { spin: 360 } : {}),
    ...(kind === "Gate" || kind === "Lift"
      ? { track: { ...lift } }
      : kind === "Gust"
        ? { track: { ...lift, dx: 5000, dy: 0 } }
        : {}),
    kind,
    x: 0,
    y: 0,
    z: 0,
    w,
    h,
    d,
    yaw: 0,
    channel: ["Gate", "Gust", "Lift", "Sound", "Valve"].includes(kind) ? 1 : 0,
    burst: "Fire",
    mode: "Loop",
  };
}
export const maxRate = 576;
export const longestLife = 20000;
export const emitter = {
  stain: "None" as Decal["kind"] | "None",
  sound: "Silent" as Voice,
  volume: 55,
  shape: "Cone" as (typeof shapes)[number],
  rate: 18,
  life: 1100,
  speed: 1400,
  spread: 40,
  gravity: 0,
  drag: 15,
  wind: 18,
  start: 120,
  end: 30,
  tint: 0xff8e32,
  fade: 0xffcf66,
  opacity: 85,
  seed: 1,
};
export function preset(id: Burst): typeof emitter {
  const hot = id === "Fire" || id === "Embers" || id === "Sparks",
    fog = id === "Smoke" || id === "Steam" || id === "Dust";
  const tint = hot
    ? 0xff8721
    : id === "Splash"
      ? 0x7fcfee
      : id === "Dirt"
        ? 0x825437
        : id === "Steam"
          ? 0xf2fcff
          : 0xbcb2a7;
  return {
    ...emitter,
    stain: id === "Fire" ? ("Ash" as const) : ("None" as const),
    sound: id === "Fire" ? ("Fire" as const) : id === "Sparks" ? ("Sizzle" as const) : ("Silent" as const),
    volume: 55,
    tint,
    rate: id === "Fire" ? 192 : emitter.rate,
    fade: id === "Fire" ? 0xcb3109 : hot ? 0xffec89 : fog ? 0xb0b5ba : 0xffffff,
    life: fog ? 2100 : hot ? 860 : 720,
    gravity: fog || hot ? 0 : -7,
    start: id === "Fire" ? 155 : fog ? 170 : 48,
    end: fog ? 570 : 18,
    opacity: fog ? 38 : 90,
    spread: hot ? 24 : 60,
    speed: fog ? 600 : hot ? 1200 : 2600,
  };
}
export const glazing = {
  style: "Clear" as (typeof panes)[number],
  tint: 0xa3d8e6,
  opacity: 24,
  rim: 85,
  rough: 12,
  ripple: 4,
  scale: 6,
  lead: 4,
  seed: 3,
};
export const lighting = { tint: 0xffdb93, power: 75, shadow: 1, falloff: 38, brass: 0xc8903c, shine: 80 };
export type Slot = "gray" | "orange" | "ground";
export const channels = ["Color", "Normal", "Roughness", "Metalness", "Occlusion", "Emission", "Opacity"] as const;
export type Channel = (typeof channels)[number];
export type Pack = { slot: "gray" | "orange"; repeat: number; mix: number; maps: Partial<Record<Channel, string>> };
export function packData(p: Pack) {
  const maps: Pack["maps"] = {};
  for (const c of channels) {
    const code = p.maps[c];
    if (code === undefined) continue;
    const size = c === "Color" || c === "Normal" ? 3072 : 1024;
    if (
      typeof code !== "string" ||
      code.length !== Math.ceil(size / 3) * 4 ||
      atob(code).length !== size ||
      btoa(atob(code)) !== code
    )
      throw Error("Damaged texture channel.");
    maps[c] = code;
  }
  return {
    slot: pick(["gray", "orange"] as const, p.slot),
    repeat: n(p.repeat, 100, 8000),
    mix: n(p.mix, 0, 100),
    maps,
  };
}
type Emitter = typeof emitter;
/** One layer of an effect: what every effect always had, and what the particle editor added (world format 48). */
export type Layer = Omit<Emitter, "stain" | "sound" | "volume"> & LayerExtras;
export type Recipe = Layer & Partial<Pick<Emitter, "stain" | "sound" | "volume">> & EffectExtras & {
  /** Layers that play with the first one. Absent on a built-in effect: the ones it always came with. */
  also?: Layer[];
};
/** An effect a maker built. Its number never changes, so what is placed keeps finding it. */
export type OwnEffect = Recipe & { id: number; name: string };
export type Effects = {
  own?: OwnEffect[];
  marks?: Partial<Record<Decal["kind"], Decal["kind"]>>;
  stamp?: Site;
  pack?: Pack;
  assign?: Partial<Record<Slot, Surface>>;
  responses?: Partial<Record<Surface, Response>>;
  recipes?: Partial<Record<Burst, Recipe>>;
  shade?: { indoor: number; trees: number; contact?: number; fire?: number };
  glass?: typeof glazing;
  light?: typeof lighting;
};
function n(x: number, min: number, max: number) {
  if (!Number.isSafeInteger(x) || x < min || x > max) throw Error("Effect setting outside limits.");
  return x || 0;
}
function pick<T extends string>(names: readonly T[], s: T) {
  if (!names.includes(s)) throw Error("Unknown effect option.");
  return s;
}
const offset = (v: number, axis: number) => axis === 1 ? n(v, -64000, 64000) : n(v, -640000, 640000);
// Only stateless, silent loops can be restarted on regional swaps.
export function decorative(studio:Studio,site:Site) {
  if(site.kind!=="Emitter" || site.burst==="Fire" || site.mode!=="Loop" || site.damage ||
    site.track || site.channel || site.cue && site.cue!=="Silent" ||
    studio.rules?.length || studio.models?.some(a=>a.poses.some(p=>p.track)))return false;
  const own=site.own===undefined ? undefined : studio.paint?.effects?.own?.find(e=>e.id===site.own);
  const style=own??studio.paint?.effects?.recipes?.[site.burst], defaults=preset(site.burst);
  if(style?.light || style?.haze || style?.burns)return false;
  return (style?.stain??defaults.stain)==="None" && (style?.sound??defaults.sound)==="Silent";
}
export function sites(list?: Site[], half = 160000, studio?:Studio, at: Heights = usual) {
  const horizontal = (v: number) => n(v, -half, half);
  if (list === undefined) return;
  const limit=half===320000?largeLimits.loops:24;
  if (!Array.isArray(list) || list.length > limit) throw Error("Use up to "+limit+" effects.");
  if (!list.length) return;
  for (const k of ["Probe", "Lamp"])
    if (list.filter((p) => p.kind === k).length > 1) throw Error("Move the existing " + k + " first.");
  if (list.filter((p) => p.kind === "Mask").length > 8)
    throw Error("Use up to eight masks.");
  if (list.filter((p) => p.kind === "Crate").length > 12) throw Error("Use up to 12 dynamic crates.");
  const result=list.map((p): Site => {
    if (p.kind === "Cable" && (!Array.isArray(p.end) || p.end.length !== 3)) throw Error("Missing cable endpoint.");
    if (p.kind === "Cable" && p.second !== undefined && (!Array.isArray(p.second) || p.second.length !== 3))
      throw Error("Invalid second pulley.");
    if (p.kind === "Crate" && Math.max(p.w, p.d, p.h) > 4000) throw Error("Crates are up to four metres wide.");
    if (
      p.path !== undefined &&
      (!Array.isArray(p.path) || p.path.length > 80 || p.path.some((q) => !Array.isArray(q) || q.length !== 3))
    )
      throw Error("Invalid painted path.");
    if (p.kind === "Paint" && p.support !== undefined &&
        !["Crate", "Gate", "Lift"].includes(list[n(p.support, 1, 24) - 1]?.kind))
      throw Error("Missing particle support.");
    if (p.studioBody !== undefined && (p.kind !== "Crate" ||
        typeof p.studioBody?.hash !== "string" || !/^[a-f0-9]{64}$/.test(p.studioBody.hash)))
      throw Error("Invalid Studio body.");
    if (p.studioFace !== undefined && (p.kind !== "Paint" || p.support !== undefined ||
        typeof p.studioFace?.hash !== "string" || !/^[a-f0-9]{64}$/.test(p.studioFace.hash)))
      throw Error("Invalid Studio paint attachment.");
    if (p.kind === "Paint" && p.support && p.wallAngle !== undefined && p.wallAngle % 900)
      throw Error("Paint one side of the support.");
    if (p.track && !["Gate", "Lift", "Gust", "Valve", "Glass", "Emitter"].includes(p.kind))
      throw Error("Static effect.");
    return {
      ...(p.onHit !== undefined && ["Gate", "Lift", "Glass", "Valve", "Crate"].includes(p.kind)
        ? { onHit: n(p.onHit, 0, 16) }
        : {}),
      ...(p.cue !== undefined ? { cue: pick(sounds, p.cue) } : {}),
      ...(p.gain !== undefined ? { gain: n(p.gain, 0, 100) } : {}),
      ...(p.kind === "Gate" && p.unlock !== undefined ? { unlock: n(p.unlock, 0, 16) } : {}),
      ...(p.spin !== undefined ? { spin: n(p.spin, -1080, 1080) } : {}),
      ...(p.kind === "Crate"
        ? {
            ...(p.shot !== undefined ? { shot: n(p.shot, 0, 8) } : {}),
            ...(p.buoyancy !== undefined ? { buoyancy: n(p.buoyancy, 0, 300) } : {}),
            ...(p.burn !== undefined ? { burn: n(p.burn, 0, 60) } : {}),
            ...(p.pickup !== undefined ? { pickup: n(p.pickup, 0, 1) } : {}),
            mass: n(p.mass ?? 8, 1, 200),
            fracture: n(p.fracture ?? 0, 0, 30),
            ...(p.boards !== undefined ? { boards: n(p.boards, 0, 1) } : {}),
            kick: n(p.kick ?? 6, 0, 20),
          }
        : {}),
      ...(p.kind === "Cable"
        ? {
            end: p.end!.map(offset),
            pinA: n(p.pinA ?? 0, 0, 24),
            pinB: n(p.pinB ?? 0, 0, 24),
            ...(p.hitchA !== undefined ? { hitchA: n(p.hitchA, -100, 100) } : {}),
            ...(p.hitchB !== undefined ? { hitchB: n(p.hitchB, -100, 100) } : {}),
            ...(p.contact !== undefined ? { contact: n(p.contact, 0, 1) } : {}),
            slack: n(p.slack ?? 10, 0, 100),
            gauge: n(p.gauge ?? 22, 5, 200),
            braid: pick(cables, p.braid ?? "Hemp"),
            color: n(p.color ?? 0xb59968, 0, 0xffffff),
            pulley: n(p.pulley ?? 0, 0, 15000),
            ...(p.second !== undefined ? { second: p.second.map((v, i) => i === 1 ? n(v, -32000, 32000) : offset(v, i)) } : {}),
            ...(p.tension !== undefined ? { tension: n(p.tension, 0, 100) } : {}),
            ...(p.winch !== undefined ? { winch: n(p.winch, 0, 16000) } : {}),
            ...(p.speed !== undefined ? { speed: n(p.speed, 50, 5000) } : {}),
          }
        : {}),
      ...(p.track ? { track: track(p.track) } : {}),
      ...(p.kind === "Gust" ? { force: n(p.force ?? 80, 0, 100), feather: n(p.feather ?? 35, 0, 100) } : {}),
      ...(p.kind === "Mask" ? { shape: pick(volumes, p.shape ?? "Box"), inside: p.inside === true } : {}),
      ...(p.kind === "Paint" && p.support !== undefined ? { support: p.support } : {}),
      ...(p.studioBody ? { studioBody: { hash: p.studioBody.hash, copy: n(p.studioBody.copy, 0, 63) } } : {}),
      ...(p.studioFace ? { studioFace: {
        hash: p.studioFace.hash, copy: n(p.studioFace.copy, 0, 63), part: n(p.studioFace.part, 1, 99999999),
      }} : {}),
      ...(p.kind === "Paint" && p.wallAngle !== undefined ? { wallAngle: n(p.wallAngle, 0, 3599) } : {}),
      ...(p.kind === "Paint" && p.follow !== undefined ? { follow: n(p.follow, 0, 1) } : {}),
      ...((p.kind === "Paint" || p.kind === "Emitter") && p.damage !== undefined
        ? { damage: n(p.damage, 0, 100) }
        : {}),
      ...(p.kind === "Paint"
        ? { growth: n(p.growth ?? 1200, 0, 10000), path: (p.path ?? []).map((q) => q.map(offset)) }
        : {}),
      kind: pick(types, p.kind),
      x: horizontal(p.x),
      y: n(p.y, at.low, at.high),
      z: horizontal(p.z),
      yaw: n(p.yaw, 0, 359),
      w: n(p.w, 100, 32000),
      h: n(p.h, 100, 24000),
      d: n(p.d, 100, 32000),
      channel: n(p.channel, 0, 16),
      burst: pick(bursts, p.burst),
      ...(p.own !== undefined && (p.kind === "Emitter" || p.kind === "Paint") ? { own: n(p.own, 1, 9999) } : {}),
      mode: pick(behaviors, p.mode),
    };
  });
  if(result.length>24){
    if(!studio||!result.every(site=>decorative(studio,site)))
      throw Error("Use up to 24 effects when mixing interactive, fire or sound effects.");
    checkRegions(result,24,"emitters");
  }
  return result;
}
function readLayer(p: Layer): Layer {
  return {
    shape: pick(shapes, p.shape),
    rate: n(p.rate, 1, maxRate),
    // Before world format 48 a particle lived five seconds at most.
    life: n(p.life, 100, longestLife),
    speed: n(p.speed, 0, 8000),
    spread: n(p.spread, 0, 100),
    gravity: n(p.gravity, -16, 16),
    drag: n(p.drag, 0, 100),
    wind: n(p.wind, 0, 100),
    start: n(p.start, 5, 1200),
    end: n(p.end, 0, 1200),
    tint: n(p.tint, 0, 0xffffff),
    fade: n(p.fade, 0, 0xffffff),
    opacity: n(p.opacity, 0, 100),
    seed: n(p.seed, 0, 255),
    ...readExtras(p),
  };
}
export function readRecipe(p: Recipe): Recipe {
  if (p.also !== undefined && (!Array.isArray(p.also) || p.also.length >= maxLayers))
    throw Error("Use up to " + maxLayers + " layers in an effect.");
  return {
    ...(p.stain !== undefined ? { stain: pick([...designs, "None"] as const, p.stain) } : {}),
    ...(p.sound !== undefined ? { sound: pick(sounds, p.sound) } : {}),
    ...(p.volume !== undefined ? { volume: n(p.volume, 0, 100) } : {}),
    ...readLayer(p),
    ...readEffectExtras(p),
    ...(p.also !== undefined ? { also: p.also.map(readLayer) } : {}),
  };
}
const added = (p: Layer) => !(oldShapes as readonly string[]).includes(p.shape) || p.life > 5000 || Object.keys(readExtras(p)).length > 0;
/** Whether a kit holds anything that a Forge of before world format 48 would lose. */
export const editedEffects = (e?: Effects) => !!e?.own?.length || !!e?.stamp?.own ||
  Object.values(e?.recipes ?? {}).some((p) => added(p) || p.also !== undefined || Object.keys(readEffectExtras(p)).length > 0);
export function readEffects(o: Effects) {
  if (!o || typeof o !== "object" || Array.isArray(o)) throw Error("Invalid effect kit.");
  const e: Effects = {};
  if (o.shade)
    e.shade = {
      indoor: n(o.shade.indoor, 0, 100),
      trees: n(o.shade.trees, 0, 100),
      ...(o.shade.contact !== undefined ? { contact: n(o.shade.contact, 0, 100) } : {}),
      ...(o.shade.fire !== undefined ? { fire: n(o.shade.fire, 0, 200) } : {}),
    };
  if (o.stamp) {
    const sample = sites([{ ...o.stamp, studioBody: undefined, studioFace: undefined, support: undefined, x: 0, y: 0, z: 0 }])![0];
    if (sample.kind === "Cable") sample.pinA = sample.pinB = 0;
    e.stamp = sample;
  }
  for (const k of designs) {
    const mapped = o.marks?.[k];
    if (mapped !== undefined) (e.marks ??= {})[k] = pick(designs, mapped);
  }
  if (o.pack !== undefined) e.pack = packData(o.pack);
  for (const key of ["gray", "orange", "ground"] as const) {
    const v = o.assign?.[key];
    if (v !== undefined) (e.assign ??= {})[key] = pick(surfaces, v);
  }
  for (const key of surfaces) {
    const r = o.responses?.[key];
    if (r)
      (e.responses ??= {})[key] = {
        burst: pick(bursts, r.burst),
        mark: pick([...designs, "None"], r.mark),
        tone: pick(tones, r.tone),
        size: n(r.size, 100, 5000),
      };
  }
  for (const key of bursts) {
    const p = o.recipes?.[key];
    if (p) (e.recipes ??= {})[key] = readRecipe(p);
  }
  if (o.own?.length) {
    if (!Array.isArray(o.own) || o.own.length > maxOwn) throw Error("Use up to " + maxOwn + " effects of your own.");
    e.own = o.own.map((p) => ({ id: n(p.id, 1, 9999), name: cleanTitle(p.name), ...readRecipe(p) }));
    if (new Set(e.own.map((p) => p.id)).size !== e.own.length) throw Error("Two effects have one number.");
  }
  const g = o.glass,
    l = o.light;
  if (g)
    e.glass = {
      style: pick(panes, g.style),
      tint: n(g.tint, 0, 0xffffff),
      opacity: n(g.opacity, 0, 100),
      rim: n(g.rim, 0, 100),
      rough: n(g.rough, 0, 100),
      ripple: n(g.ripple, 0, 100),
      scale: n(g.scale, 1, 30),
      lead: n(g.lead, 0, 24),
      seed: n(g.seed, 0, 255),
    };
  if (l)
    e.light = {
      tint: n(l.tint, 0, 0xffffff),
      power: n(l.power, 0, 200),
      shadow: n(l.shadow, 0, 1),
      falloff: n(l.falloff, 0, 100),
      brass: n(l.brass, 0, 0xffffff),
      shine: n(l.shine, 0, 100),
    };
  return e;
}
export const pumpKit: Effects = {
  stamp: {
    ...site("Paint"),
    w: 1250,
    growth: 850,
    path: [
      [1300, 0, 0],
      [1900, 0, 350],
      [2700, 0, 0],
      [3500, 0, 0],
    ],
  },
  assign: { gray: "Plaster", orange: "Metal", ground: "Earth" },
  glass: { ...glazing, style: "Stained", opacity: 72 },
  light: lighting,
  recipes: {
    Steam: { ...preset("Steam"), rate: 8, opacity: 24 },
    Fire: { ...preset("Fire"), tint: 0xff8b16, fade: 0xce2403, start: 265, end: 48, life: 1130, rate: 72, speed: 1480 },
  },
};
