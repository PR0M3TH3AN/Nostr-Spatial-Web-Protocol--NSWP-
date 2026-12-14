/**
 * Other people, for a world drawn by an engine that isn't JavaScript's (spec §9.4; docs/other-engines.md).
 *
 * Everything about a room that isn't drawing is the very code a Three.js world runs (presence.ts, room-controls.ts):
 * joining and leaving, who is here, where each of them is, their voices from where they stand, chat, the list of
 * people and a card for each, muting and blocking. Their figures, names, pictures and words are made here too, so
 * people look the same in every world, whatever it is made with.
 *
 * What is left for the engine is to draw what it is handed:
 *
 * - **a figure** for each person: three shapes (head, body, a hand), as corners with colours, in the kit's metal;
 * - **boards:** flat pictures that always face the viewer (a name, a picture, a few written words, a light);
 * - and to say where its own visitor's view is, each frame, as it already does.
 *
 *   NSWP.people('{}');                                        // once, after NSWP.menu
 *   const now = JSON.parse(NSWP.frame(JSON.stringify(view)));  // every frame: now.people
 *   NSWP.figure(person.figure);  NSWP.board(board.key);      // once each: what to draw them with
 *
 * **The Docent** (docs/plans/godot-docent.md): an add-on that draws it says so (`people('{"docent":true}')`), takes
 * its file once (`docent()`), and is handed each Docent's place, bones, paint and screens every frame. The kit poses
 * it, as in every Three.js world; the engine only draws it. An add-on that doesn't ask keeps the simple figure.
 */
import * as THREE from "three";
import { DOCENT_LIMITS, DOCENT_SEAT, docentFile, docentFileNow, docentPlan, isDocent, type DocentFigure } from "./docent.js";
import { docentPaint } from "./docent-paint.js";
import { CHEST_DOTS, EYE_DOTS } from "./docent-screens.js";
import { engineParts } from "./engine-menu.js";
import { askDocent, enginePresence, engineItemStore, onEnginePresence } from "./engine-presence.js";
import { addFramePart, base64, engineWorld, read, type EngineWorld } from "./engine-world.js";
import type { Figure } from "./figure.js";
import { arrival } from "./index.js";
import type { PersonDrawn, Presence } from "./presence.js";
import { addRoomControls, type Travelling } from "./room-controls.js";

let on: {
  world: EngineWorld;
  presence: Presence;
  travelling: () => Travelling;
  /** A name for each figure that has been made, and the figure for each name still in use. */
  figureNames: WeakMap<Figure, string>;
  figures: Map<string, Figure>;
  /** A board's picture, for each one still in use. */
  boards: Map<string, THREE.Texture>;
  made: number;
  /** The add-on draws the Docent: each Docent's share of a frame, and the pose last handed for each person. */
  docent: boolean;
  poses: Map<string, string>;
} | null = null;

/**
 * How many floats a Docent's pose starts with (docs/plans/godot-docent.md): each of its 57 bones' turn (x, y, z, w),
 * in the order `docent()` gives, then where its hips are (x, y, z), and one spare. Each bone a size moves comes after
 * these, where it is (x, y, z), in the order `docent()` gives as `fitted`.
 */
export const DOCENT_POSE_FLOATS = 232;

const round = (n: number, places = 3): number => Math.round(n * 10 ** places) / 10 ** places;
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const placed = (o: THREE.Object3D): { p: number[]; q: number[] } => {
  o.getWorldPosition(v);
  o.getWorldQuaternion(q);
  return { p: [round(v.x), round(v.y), round(v.z)], q: [round(q.x, 4), round(q.y, 4), round(q.z, 4), round(q.w, 4)] };
};

/** A flat picture that faces the viewer, as the engine is to draw it. */
interface Board {
  /** Ask `board(key)` for its picture, once. */
  key: string;
  /** Where its middle is, or the middle of its bottom edge where `foot` is true. */
  at: number[];
  /** How wide and tall, in metres. */
  w: number;
  h: number;
  foot: boolean;
  opacity: number;
  /** A colour to draw it in, as #rrggbb, where its picture is plain white light. */
  tint?: string;
}

function boardOf(state: NonNullable<typeof on>, sprite: THREE.Sprite): Board | null {
  const map = sprite.material.map;
  if (!map || !sprite.visible) return null;
  const opacity = sprite.material.opacity;
  sprite.getWorldPosition(v);
  // A picture that is drawn over again (how someone is, as it changes) is a new picture to hand over.
  const key = `${map.uuid}:${map.version}`;
  state.boards.set(key, map);
  const tint = sprite.material.color.getHexString();
  return {
    key,
    at: [round(v.x), round(v.y), round(v.z)],
    w: round(sprite.scale.x),
    h: round(sprite.scale.y),
    foot: sprite.center.y === 0,
    opacity: round(Math.min(1, Math.max(0, opacity)), 2),
    ...(tint === "ffffff" ? {} : { tint: `#${tint}` }),
  };
}

/** The Docent's skinned body in a figure: the one with the most corners, whose skeleton the pose is read from. */
const skins = new WeakMap<DocentFigure, THREE.SkinnedMesh | null>();
function skinOf(f: DocentFigure): THREE.SkinnedMesh | null {
  if (skins.has(f)) return skins.get(f)!;
  let best: THREE.SkinnedMesh | null = null;
  let most = 0;
  f.model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.geometry.attributes.position!.count > most) {
      most = m.geometry.attributes.position!.count;
      best = m;
    }
  });
  if (best) skins.set(f, best);
  return best;
}
/** The Docent's file as loaded here: its bones in its skin's order, and the bones a size moves (each side's). */
let fileBones: { bones: string[]; fitted: string[] } | null = null;
const bonesNow = (): { bones: string[]; fitted: string[] } | null => {
  if (fileBones) return fileBones;
  const loaded = docentFileNow();
  if (!loaded) return null;
  let skin: THREE.SkinnedMesh | null = null;
  let most = 0;
  loaded.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && m.geometry.attributes.position!.count > most) [most, skin] = [m.geometry.attributes.position!.count, m];
  });
  if (!skin) return null;
  const fitted = new Set<string>();
  for (const r of Object.values(loaded.ranges)) for (const m of r.moves) for (const side of ["left", "right"]) fitted.add(m.replace("<side>", side));
  return (fileBones = { bones: (skin as THREE.SkinnedMesh).skeleton.bones.map((b) => b.name), fitted: [...fitted] });
};
/** A Docent's pose (`DOCENT_POSE_FLOATS`, then the fitted bones' places), as little-endian 32-bit floats in base64. */
export function docentPose(skin: THREE.SkinnedMesh, fitted: readonly string[]): string {
  const bones = skin.skeleton.bones;
  const out = new Float32Array(DOCENT_POSE_FLOATS + fitted.length * 3);
  bones.forEach((b, i) => {
    if (i * 4 + 3 >= 228) return;
    out.set([b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 4);
  });
  const hips = bones.find((b) => b.name === "hips") ?? bones[0];
  if (hips) out.set([hips.position.x, hips.position.y, hips.position.z], 228);
  fitted.forEach((name, i) => {
    const b = bones.find((x) => x.name === name);
    if (b) out.set([b.position.x, b.position.y, b.position.z], DOCENT_POSE_FLOATS + i * 3);
  });
  return base64(new Uint8Array(out.buffer));
}
/** What a Docent's eye or chest panel shows: a picture to ask for by its board key, or a tile of the faces' atlas. */
function screenOf(state: NonNullable<typeof on>, f: DocentFigure, material: string): Record<string, unknown> | null {
  type Led = { ledAtlas: { value: THREE.Texture | null }; ledCols: { value: number }; ledTile: { value: number } };
  // The figure's own material of that name: its meshes no longer draw with it (a Docent's body, eye and chest are one
  // mesh at every level, painted by one material reading the eye's and the chest's uniforms), but it holds the picture.
  const led = f.materials.find((m) => m.name === material && m.userData.led)?.userData.led as Led | undefined;
  const shown = led?.ledAtlas.value ?? null;
  if (!led || !shown) return null;
  const image = shown.image as { toDataURL?: unknown } | undefined;
  if (typeof image?.toDataURL === "function") {
    const key = `${shown.uuid}:${shown.version}`;
    state.boards.set(key, shown);
    return { key };
  }
  return { tile: led.ledTile.value, columns: led.ledCols.value };
}
/** A Docent's share of a person in a frame: where it stands, its pose where it changed, its paint, screens, level and hat. */
function docentOf(state: NonNullable<typeof on>, p: PersonDrawn, f: DocentFigure, level: 0 | 1 | 2): Record<string, unknown> {
  const skin = skinOf(f);
  const paint = docentPaint(f.look);
  // Its body as the file made it: what the kit walks, turns and sizes (`model` holds it).
  const body = f.model.getObjectByName("docent") ?? f.model;
  const out: Record<string, unknown> = {
    figure: "docent",
    root: { ...placed(body), s: round(body.scale.x, 4), ...(f.seatUnder.visible ? { seat: { ...placed(f.seatUnder), size: [round(f.seatUnder.scale.x), round(f.seatUnder.scale.y), round(f.seatUnder.scale.z)] } } : {}) },
    // What is on its head beside: its look's own accessory, or none where a hat is worn (drawn as `hat`).
    paint: { shell: `#${paint.shell.getHexString()}`, trim: `#${paint.trim.getHexString()}`, glow: `#${paint.glow.getHexString()}`, finish: paint.finish, accessory: f.showing.head === "accessory" ? f.look.accessory : "none" },
    screens: { eye: screenOf(state, f, "eye"), chest: screenOf(state, f, "screen") },
    level,
  };
  // Its pose only where it changed since the last frame: a far one is posed a few times a second, a still one not at all.
  if (skin) {
    const pose = docentPose(skin, bonesNow()?.fitted ?? []);
    if (state.poses.get(p.pubkey) !== pose) out.pose = pose;
    state.poses.set(p.pubkey, pose);
  }
  const hat = p.wearing && p.worn ? engineItemStore().known(p.wearing) : null;
  if (hat && p.worn) out.hat = { id: p.wearing, model: hat.model.sha256, size: hat.size, tints: Object.fromEntries(hat.tints.map((t) => [t.slot, p.wornTints[t.slot] ?? t.color])), ...placed(p.worn) };
  return out;
}

function personOf(state: NonNullable<typeof on>, p: PersonDrawn, level: 0 | 1 | 2 = 0): Record<string, unknown> {
  // The Docent, where the add-on draws it: no shapes to hand over, its file's bones instead.
  const docent = state.docent && isDocent(p.figure) ? docentOf(state, p, p.figure, level) : null;
  let name = state.figureNames.get(p.figure);
  if (!name) {
    name = `f${++state.made}`;
    state.figureNames.set(p.figure, name);
  }
  state.figures.set(name, p.figure);
  // Everything flat that is over their head: their name, their picture, what they wrote, a light while they
  // record, a column of light while they are pointed out, and how they are where items are in play.
  const boards = p.figure.head.children
    .filter((c): c is THREE.Sprite => (c as THREE.Sprite).isSprite === true)
    .map((sprite) => boardOf(state, sprite))
    .filter((b): b is Board => b !== null);
  // What they hold, where this world draws what people carry and it has been read and checked.
  const item = p.holding && p.held ? engineItemStore().known(p.holding) : null;
  return {
    key: p.pubkey,
    name: p.name,
    figure: name,
    ...(docent ?? {}),
    opacity: round(p.opacity, 2),
    head: placed(p.figure.head),
    body: placed(p.figure.torso),
    hands: p.figure.hands.map((h) => (h.visible ? placed(h) : null)),
    boards,
    ...(item && p.held ? { held: { id: p.holding, model: item.model.sha256, size: item.size, tints: Object.fromEntries(item.tints.map((t) => [t.slot, p.tints[t.slot] ?? t.color])), ...placed(p.held) } } : {}),
  };
}

/** The people's share of a frame (engine-world.ts, `frame`): `people`, everyone to draw, and `room`, a word on it. */
function peopleFrame(): Record<string, unknown> {
  const state = on;
  if (!state) return {};
  // Only what is on show now is kept to hand over: someone who left takes their figure and their boards with them.
  state.figures.clear();
  state.boards.clear();
  const drawn = state.presence.drawn();
  // Each Docent's level, as the kit steps them (`docentPlan`): from where this visitor's view is.
  const eye = state.world.camera.getWorldPosition(new THREE.Vector3());
  const docents = drawn.flatMap((p, i) => (isDocent(p.figure) ? [{ i, far: p.figure.head.getWorldPosition(v).distanceTo(eye) }] : []));
  const plan = docentPlan(docents.map((d) => d.far));
  const levels = new Map(docents.map((d, k) => [d.i, plan[k]!.level]));
  const people = drawn.map((p, i) => personOf(state, p, levels.get(i) ?? 0));
  // A person gone takes their last pose with them: back again, theirs is handed whole.
  const here = new Set(drawn.map((p) => p.pubkey));
  for (const key of [...state.poses.keys()]) if (!here.has(key)) state.poses.delete(key);
  const session = state.presence.session;
  return { people, room: { joined: !!session, mic: state.presence.micOn, here: session ? state.presence.people().length : 0 } };
}

/**
 * Begin. Call once, after `menu`. `options` is JSON: `sharedMusic` false for a place that wants none of its
 * visitors' music shared. The room's part of the menu is added: Join, the
 * microphone, chat, who is here. Nobody is joined to anything until they ask, having been told what it shows
 * of them, as in every world. Returns `{ ok }`.
 */
export function people(options?: string): string {
  if (on) return JSON.stringify({ ok: true });
  const parts = engineParts();
  const presence = enginePresence();
  if (!parts || !presence) return JSON.stringify({ ok: false, why: "menu-first" });
  const o = read(options);
  const world = engineWorld();
  const { controls, sounds } = parts;
  const room = addRoomControls(controls, presence, {
    arrived: arrival.read().context,
    // A screen someone shares is watched on a panel, and an engine has none of the kit's panels to open one on.
    panels: null,
    sounds,
    presenting: () => world.presenting,
    ...(o.sharedMusic === false ? { sharedMusic: false } : {}),
  });
  onEnginePresence(room.refresh);
  // An add-on that draws the Docent says so: everyone is dressed as it, and its file is fetched now.
  const docent = o.docent === true;
  if (docent) {
    askDocent();
    void docentFile();
    void docentBytes();
  }
  on = { world, presence, travelling: room.travelling, figureNames: new WeakMap(), figures: new Map(), boards: new Map(), made: 0, docent, poses: new Map() };
  addFramePart(peopleFrame);
  return JSON.stringify({ ok: true });
}

/** How the visitor is leaving, for the link that takes them on: joined, their microphone, whom they blocked here. */
export function travellingNow(): Partial<Travelling> {
  return on ? on.travelling() : {};
}

const srgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const packed = (values: ArrayLike<number>, map?: (n: number) => number): string => {
  const f = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) f[i] = map ? map(values[i]!) : values[i]!;
  return base64(new Uint8Array(f.buffer));
};
function shapeOf(mesh: THREE.Mesh): Record<string, unknown> {
  // Triangles' corners, one after another: a shape made with shared corners (the stand-in's capsule) is laid out so.
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const count = g.getAttribute("position")?.count ?? 0;
  const at = (name: string): ArrayLike<number> => (g.getAttribute(name)?.array ?? []) as ArrayLike<number>;
  // A shape not made in the kit's metal (the stand-in) has no tones of its own: its material's colour, and no light.
  const colour = (mesh.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x808080);
  const tone = g.getAttribute("tone") ? at("tone") : Array.from({ length: count * 3 }, (_, i) => [colour.r, colour.g, colour.b][i % 3]!);
  const zeros = (name: string) => (g.getAttribute(name) ? at(name) : new Float32Array(count));
  const shape = {
    count,
    // Each as little-endian 32-bit floats in base64: three for a place, three for which way it faces, three for
    // its tone (as sRGB), and one each for how much of a light it is and how far along its seam.
    position: packed(at("position")),
    normal: packed(at("normal")),
    tone: packed(tone, srgb),
    glow: packed(zeros("glow")),
    flow: packed(zeros("flow")),
  };
  if (g !== mesh.geometry) g.dispose();
  return shape;
}

/**
 * What to draw a figure with, as JSON, by the name a person in a frame gave (`figure`): `head`, `body` and `hand`
 * (the one shape for both), each a list of triangles' corners, and what the kit's metal needs to draw them:
 * `accent`, the colour of its lights, `gloss` and `sheen`. "" for a name no longer in use.
 *
 * A head faces -Z with its origin between the eyes. Each frame says where the head, the body and each hand are.
 */
export function figure(name: unknown): string {
  const f = typeof name === "string" ? on?.figures.get(name) : null;
  if (!f) return "";
  const u = (f.metal as { uniforms?: Record<string, { value: unknown }> }).uniforms ?? {};
  const accent = u.uAccent?.value instanceof THREE.Color ? `#${u.uAccent.value.getHexString()}` : f.look.light;
  const head = f.head.children.find((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh === true);
  return JSON.stringify({
    head: head ? shapeOf(head) : null,
    body: shapeOf(f.torso),
    hand: shapeOf(f.hands[0]),
    accent,
    gloss: typeof u.uGloss?.value === "number" ? u.uGloss.value : 0.7,
    sheen: typeof u.uSheen?.value === "number" ? u.uSheen.value : 0,
  });
}

/** Where the world serves the kit's Docent files, as a Three.js world does (`docent/kit/`): its own site, never another. */
const DOCENT_AT = "/docent/kit/";
let docentGot: Promise<{ file: string; png: string; faces: unknown } | null> | null = null;
let docentHad: { file: string; png: string; faces: unknown } | null | undefined;
/** The Docent's file and its faces' atlas, as bytes in base64, fetched once from the world's own site. */
function docentBytes(): Promise<{ file: string; png: string; faces: unknown } | null> {
  docentGot ??= (async () => {
    try {
      const get = async (name: string) => {
        const res = await fetch(`${DOCENT_AT}${name}`, { credentials: "omit" });
        if (!res.ok) throw new Error(`${name}: ${res.status}`);
        return res;
      };
      const [file, png, faces] = await Promise.all([get("docent.glb").then((r) => r.arrayBuffer()), get("docent-faces.png").then((r) => r.arrayBuffer()), get("docent-faces.json").then((r) => r.json() as Promise<unknown>)]);
      return { file: base64(new Uint8Array(file)), png: base64(new Uint8Array(png)), faces };
    } catch {
      return null;
    }
  })().then((got) => ((docentHad = got), got));
  return docentGot;
}

/**
 * The Docent, for an add-on that draws it, as JSON, once (docs/plans/godot-docent.md). From the world's own site, as a
 * Three.js world takes it: `file`, the GLB's bytes in base64; `faces`, its faces' atlas (`png` in base64, and its
 * `json`); `bones`, the order a person's `pose` gives its bones in; `fitted`, the bones a size moves, in the order
 * their places follow; `screens`, each panel's dots and how much of it is the picture; `seat`, the radius of the seat
 * a seated Docent sits on. `{ ok: false, waiting: true }` while it is fetched (ask again next frame), and
 * `{ ok: false, why }` where it can't be had: then people stay stand-ins.
 */
export function docent(): string {
  void docentFile();
  void docentBytes();
  if (docentHad === undefined) return JSON.stringify({ ok: false, waiting: true });
  if (docentHad === null) return JSON.stringify({ ok: false, why: "not-served" });
  // The bone order is the file's own: read from its skin, as every Docent copied from it has.
  const named = bonesNow();
  if (!named) return JSON.stringify({ ok: false, waiting: true });
  return JSON.stringify({
    ok: true,
    file: docentHad.file,
    faces: { png: docentHad.png, json: docentHad.faces },
    bones: named.bones,
    fitted: named.fitted,
    poseFloats: DOCENT_POSE_FLOATS,
    screens: { eye: { material: "eye", dots: EYE_DOTS, faceU: 0.75 }, chest: { material: "screen", dots: CHEST_DOTS, faceU: 1 } },
    // A plain pedestal a unit tall in the look's glow, narrower at its top: scaled to fit as each frame's `seat` says.
    seat: { top: DOCENT_SEAT.radius, bottom: DOCENT_SEAT.radius * 1.15, height: 1 },
    limits: DOCENT_LIMITS,
  });
}

/** A board's picture, as a PNG in base64, by the key a frame gave. "" for a key no longer in use. */
export function board(key: unknown): string {
  const map = typeof key === "string" ? on?.boards.get(key) : null;
  const image = map?.image as HTMLCanvasElement | undefined;
  try {
    return typeof image?.toDataURL === "function" ? image.toDataURL("image/png").replace(/^data:image\/png;base64,/, "") : "";
  } catch {
    return "";
  }
}

/** What this visitor sees of each person, as JSON: for tests. */
export function peopleInfo(): string {
  return JSON.stringify(on ? { joined: !!on.presence.session, me: on.presence.session?.self.pubkey ?? null, room: on.presence.roomName, people: on.presence.info() } : null);
}
