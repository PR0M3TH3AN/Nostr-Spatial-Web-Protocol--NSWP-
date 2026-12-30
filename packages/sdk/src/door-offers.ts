/**
 * What a world offers, drawn beside its door: a column of small tiles, lit
 * for what the world's announcement says and dark for what it doesn't
 * (`worldOffers` in the core; NSWP-01, "What a world offers").
 *
 * One piece for every door there is: the kit's own doorway stands it beside
 * itself (`createPortalGate`), and a client that draws its doors another way
 * adds it to each. So the tiles, their order and their words are the same on
 * every door in every world. The owner, 2026-11-21: "icons that are lit up
 * or dark if not supported. And when the user hovers over one it should
 * display in game text explaining what that icon means."
 *
 * A tile is something to point at, never something to press: pointing says
 * what it means. On a flat screen that goes in the card over the controls,
 * which the page that owns the door fills from `offerOf`; in a headset this
 * shows the words itself, in front of the door (`point`).
 */
import * as THREE from "three";
import { DOOR_OFFERS, type Offer, type OfferId } from "@nswp/core";
import { PORTAL_WIDTH } from "./gate-size.js";
import { ICONS, type IconName } from "./ui/icons.js";
import { OFFER_ICONS } from "./offer-icons.js";
import { textSprite } from "./three.js";
import { copyInFrame } from "./card-copy.js";
import { DRAWS_NOTHING } from "./door-batch.js";
import { batchPut4, batchPutMatrix } from "./batch-put.js";
import { skipWhileHidden } from "./hidden-skip.js";
import { onSceneFrame } from "./scene-frame.js";
import { holdUntilWarm, WARM } from "./warm.js";

export { OFFER_ICONS };

/** A tile's side, in metres: large enough to tell lit from dark across a room. */
export const OFFER_TILE = 0.24;
const GAP = 0.03;
/** How far left of the doorway's middle the column stands: clear of the frame, and inside half the least distance between two doors. */
export const OFFER_COLUMN_X = -(PORTAL_WIDTH / 2 + 0.34);
/** The height of the lowest tile's middle. */
const FOOT = 0.32;

/** Where each tile's middle is, top to bottom in the order given, in the door's own space. */
export function doorOfferPlaces(count: number): [x: number, y: number, z: number][] {
  const n = Math.max(0, Math.floor(count));
  return Array.from({ length: n }, (_, i) => [OFFER_COLUMN_X, FOOT + (n - 1 - i) * (OFFER_TILE + GAP), 0.05]);
}

export interface DoorOffersOptions {
  color?: THREE.ColorRepresentation;
  textColor?: string;
}

export interface DoorOffers {
  /** Add this to the door's own group: the column stands beside the opening, on the floor the door stands on. */
  group: THREE.Group;
  /** Test rays against these. */
  targets: THREE.Mesh[];
  /** Which line a pointed-at thing is, or null if it isn't one of these tiles. */
  offerOf(object: THREE.Object3D | null | undefined): Offer | null;
  /**
   * Say which tile is pointed at, or null for none: it is drawn brighter.
   * With `words` (a headset, where there is no card to read), what it means
   * is shown in front of the door for as long as it is pointed at.
   */
  point(offer: Offer | null, words?: boolean): void;
  /** What the world offers, when it is learned or changes. Only the lines a door shows are drawn. */
  set(offers: readonly Offer[]): void;
  dispose(): void;
}

const tileGeo = new THREE.PlaneGeometry(OFFER_TILE, OFFER_TILE);
/** A tile itself, drawn by nothing: what rays are tested against. Its picture is drawn in the door's column (`drawColumn`). */
const TARGET = new THREE.MeshBasicMaterial({ visible: false });
TARGET.name = "nswp offer tile (ray target)";

/**
 * How many tile pictures no door shows any more are kept, to be shown again without drawing them again. A tile's
 * picture is one of a few (its icon, lit or dark, pointed at or not, in a door's colour), so every door of a colour
 * shares the same ones: a hall of doors stood up and taken away as the visitor walks draws each only once
 * (BitPortal's soak trial, 2026-12-03: 140 to 1,160 new canvases a minute before).
 */
export const OFFER_TILES_KEPT = 64;

/**
 * The tile sheet. Every tile picture a door shows has a cell on a shared page (`SHEET`² pixels, cells of `CELL`²), so
 * a door's whole column is one mesh and one draw, where each tile was a mesh and a draw of its own: eight draws an eye a
 * door, the workshop 57 draws an eye with three doors in view and 36 with this (`npm run budget`, 2026-12-16). A page is made on
 * the graphics card empty and never sent whole: a cell is sent on its own (`copyTextureToTexture`), the first time a
 * column showing it is drawn, as the label atlas sends its rectangles (label-atlas.ts).
 */
const CELL = 128;
const SHEET = 1024;
const PER_ROW = SHEET / CELL;
/** A page of the sheet: its texture, the one material every column drawing from it shares, and its cells not in use. */
interface SheetPage {
  index: number;
  texture: THREE.DataTexture;
  material: THREE.MeshBasicMaterial;
  free: number[];
}
const pages: SheetPage[] = [];
/** A tile picture: its canvas, where it is on the sheet, how many doors show it, and whether its cell has been sent. */
interface Tile {
  canvas: HTMLCanvasElement;
  page: SheetPage;
  cell: number;
  users: number;
  sent: boolean;
}
/** The tile pictures drawn, by what they show: how many doors show each, and those none does, oldest first. */
const tiles = new Map<string, Tile>();
const tileKey = (icon: IconName, on: boolean, color: THREE.Color, pointed: boolean) => `${icon}|${on ? 1 : 0}|${pointed ? 1 : 0}|${color.getHexString()}`;

function newPage(): SheetPage {
  // Made on the graphics card empty, never sent whole: each cell is sent on its own.
  const texture = new THREE.DataTexture(null, SHEET, SHEET, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.unpackAlignment = 4;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.source.dataReady = false;
  texture.name = `nswp offer tiles page ${pages.length}`;
  texture.needsUpdate = true;
  // Drawn for every door at once (`frameTiles`): a quad an instance, its cell on the page read from `aRect`.
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false });
  material.name = "nswp offer tiles";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aRect;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n\tvMapUv = ( mapTransform * vec3( mix( aRect.xy, aRect.zw, uv ), 1.0 ) ).xy;");
  };
  material.customProgramCacheKey = () => "nswp offer tiles, a quad an instance";
  const page: SheetPage = { index: pages.length, texture, material, free: Array.from({ length: PER_ROW * PER_ROW }, (_, i) => i) };
  pages.push(page);
  return page;
}
/** A cell for a new picture: a free one, else the oldest picture no door shows gives up its own, else a new page. */
function takeCell(): { page: SheetPage; cell: number } {
  for (const page of pages) if (page.free.length) return { page, cell: page.free.shift()! };
  for (const [k, t] of tiles) {
    if (t.users > 0) continue;
    tiles.delete(k);
    return { page: t.page, cell: t.cell };
  }
  const page = newPage();
  return { page, cell: page.free.shift()! };
}
function takeTile(icon: IconName, on: boolean, color: THREE.Color, pointed: boolean): { key: string; tile: Tile } {
  const key = tileKey(icon, on, color, pointed);
  let tile = tiles.get(key);
  if (tile) tiles.delete(key); // to the end: the most recently used
  else tile = { canvas: tileCanvas(icon, on, color, pointed), ...takeCell(), users: 0, sent: false };
  tile.users++;
  tiles.set(key, tile);
  return { key, tile };
}
function giveTile(key: string | undefined): void {
  const tile = key ? tiles.get(key) : undefined;
  if (!tile) return;
  tile.users = Math.max(0, tile.users - 1);
  let idle = 0;
  for (const t of tiles.values()) if (t.users === 0) idle++;
  for (const [k, t] of tiles) {
    if (idle <= OFFER_TILES_KEPT) break;
    if (t.users > 0) continue;
    tiles.delete(k);
    t.page.free.push(t.cell);
    idle--;
  }
}
/** A cell's rectangle on its page, in UV (bottom left origin), drawn half a pixel in from its edges. */
function cellUV(cell: number): [u0: number, v0: number, u1: number, v1: number] {
  const x = (cell % PER_ROW) * CELL;
  const y = Math.floor(cell / PER_ROW) * CELL; // from the top, as a canvas counts
  const inset = 0.5;
  return [(x + inset) / SHEET, 1 - (y + CELL - inset) / SHEET, (x + CELL - inset) / SHEET, 1 - (y + inset) / SHEET];
}
/** What copies a cell up: three's renderer (`copyTextureToTexture`), as the label atlas's is. */
interface SheetRenderer {
  copyTextureToTexture(src: THREE.Texture, dst: THREE.Texture, srcRegion?: THREE.Box2 | null, dstPosition?: THREE.Vector2 | null): void;
  domElement?: HTMLCanvasElement;
}
let scratch: THREE.CanvasTexture | null = null;
const at = new THREE.Vector2();
const watched = new WeakSet<object>();
/** Send the cells of these tiles not yet on the graphics card. A lost and restored context sends them all again. */
function sendTiles(renderer: SheetRenderer, shown: Iterable<Tile>): void {
  const canvas = renderer.domElement;
  if (canvas && !watched.has(canvas)) {
    watched.add(canvas);
    canvas.addEventListener?.("webglcontextrestored", () => {
      for (const t of tiles.values()) t.sent = false;
    });
  }
  // Nearly every frame every tile is on the card already: nothing made to find that out.
  let any = false;
  for (const t of shown) if (!t.sent) { any = true; break; }
  if (!any) return;
  const unsent = [...new Set(shown)].filter((t) => !t.sent);
  if (!scratch) {
    const c = document.createElement("canvas");
    c.width = c.height = CELL;
    scratch = new THREE.CanvasTexture(c);
    scratch.colorSpace = THREE.SRGBColorSpace;
    scratch.flipY = true;
    scratch.generateMipmaps = false;
    scratch.minFilter = THREE.LinearFilter;
  }
  const pen = (scratch.image as HTMLCanvasElement).getContext("2d")!;
  copyInFrame(renderer, (copy) => unsent.forEach((t, i) => {
    pen.clearRect(0, 0, CELL, CELL);
    pen.drawImage(t.canvas, 0, 0);
    scratch!.needsUpdate = true;
    // The page's mipmaps are made again once, after its last cell this time.
    t.page.texture.mipmapsAutoUpdate = !unsent.slice(i + 1).some((o) => o.page === t.page);
    const x = (t.cell % PER_ROW) * CELL;
    const y = Math.floor(t.cell / PER_ROW) * CELL;
    // The page is the right way up as a canvas would be (flipY): a cell's bottom row is counted from the bottom.
    copy(scratch!, t.page.texture, at.set(x, SHEET - y - CELL));
    t.page.texture.mipmapsAutoUpdate = true;
    t.sent = true;
  }));
}

// ---- Every door's tiles drawn together.

/**
 * Each door's column was a draw of its own: thirteen draws an eye in a hall of thirteen doors (BitPortal's Cyberspace,
 * the performance session, 2026-12-16). Every column with tiles is listed here; each time a scene it stands in is drawn
 * (`onSceneFrame`, before three chooses what to draw), its tiles go into that scene's mesh for their page: a quad an
 * instance, where the column puts it, its cell on the page (`aRect`). One draw a page, nearly always one, for every door.
 * The columns stay where they were, drawing nothing; the tiles themselves stay for rays (`targets`).
 */
interface LiveColumn {
  column: THREE.Mesh;
  quads: { at: THREE.Vector3; tile: Tile }[];
}
const liveColumns = new Set<LiveColumn>();
const quadShape = new THREE.PlaneGeometry(OFFER_TILE, OFFER_TILE);
const quadReach = Math.SQRT1_2 * OFFER_TILE;

/** A page's tiles in a scene: one instanced mesh, made bigger when full. */
class PageTiles {
  mesh: THREE.InstancedMesh;
  private rects: THREE.InstancedBufferAttribute;
  private readonly box = new THREE.Box3();
  private readonly point = new THREE.Vector3();
  constructor(
    private readonly page: SheetPage,
    private readonly root: THREE.Object3D,
  ) {
    this.mesh = this.make(16);
    this.rects = this.mesh.geometry.getAttribute("aRect") as THREE.InstancedBufferAttribute;
    // Its program made between frames, not inside the frame that first shows a door's tiles, never held past
    // WARM.doorsWithinMs: in its scene first, so the hold finds the scene at once. Only this first mesh is held; a
    // bigger one in its place shares its program.
    root.add(this.mesh);
    holdUntilWarm(this.mesh, { withinMs: WARM.doorsWithinMs });
  }
  private make(size: number): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry();
    g.setIndex(quadShape.getIndex());
    for (const [name, attr] of Object.entries(quadShape.attributes)) g.setAttribute(name, attr);
    g.setAttribute("aRect", new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4));
    const mesh = new THREE.InstancedMesh(g, this.page.material, size);
    mesh.name = "nswp offer tiles";
    mesh.count = 0;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.userData.nswpNoHit = true;
    mesh.raycast = () => {};
    mesh.boundingSphere = new THREE.Sphere();
    return mesh;
  }
  /** These tiles, where these matrices put them, drawn this frame: each buffer sent again only if it changed. */
  write(at: THREE.Matrix4[], cells: number[]): void {
    const n = at.length;
    if (n > this.rects.count) {
      let next = this.rects.count;
      while (next < n) next *= 2;
      const old = this.mesh;
      this.mesh = this.make(next);
      this.rects = this.mesh.geometry.getAttribute("aRect") as THREE.InstancedBufferAttribute;
      old.removeFromParent();
      old.dispose();
    }
    const mesh = this.mesh;
    if (mesh.parent !== this.root) this.root.add(mesh);
    const r = this.rects.array as Float32Array;
    const matrices = mesh.instanceMatrix.array as Float32Array;
    let moved = mesh.count !== n;
    let celled = false;
    for (let i = 0; i < n; i++) {
      if (batchPutMatrix(matrices, i, at[i]!.elements)) moved = true;
      const [u0, v0, u1, v1] = cellUV(cells[i]!);
      if (batchPut4(r, i, u0, v0, u1, v1)) celled = true;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    if (celled) this.rects.needsUpdate = true;
    if (!moved) return;
    mesh.instanceMatrix.needsUpdate = true;
    const box = this.box.makeEmpty();
    for (let i = 0; i < n; i++) box.expandByPoint(this.point.setFromMatrixPosition(at[i]!));
    box.getBoundingSphere(mesh.boundingSphere!);
    mesh.boundingSphere!.radius += quadReach;
  }
}
interface SceneTiles {
  root: THREE.Group;
  pages: Map<SheetPage, PageTiles>;
  /** What its last frame was made from (`tilesSameAsLast`): its numbers, and the things it was made from, in order. */
  drawnFrom: { numbers: number[]; things: unknown[] };
}
const tileScenes = new WeakMap<THREE.Scene, SceneTiles>();
/** Drawn only where three would draw it: it and everything over it visible, up to `scene`. */
function shownIn(o: THREE.Object3D | null, scene: THREE.Scene): boolean {
  let top: THREE.Object3D | null = null;
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    top = o;
  }
  return top === scene;
}
const matrices = new Map<SheetPage, { at: THREE.Matrix4[]; cells: number[] }>();
const spare: THREE.Matrix4[] = [];
/**
 * Whether this scene's tiles would be made just as they were last frame (most frames: nothing moved, no tile
 * changed): every column, whether it is shown, where it stands, and each of its tiles, where in it, its picture and that
 * picture's cell, and every tile sent. The record is brought up to date as it is read.
 */
function tilesSameAsLast(own: SceneTiles, scene: THREE.Scene): boolean {
  const { numbers, things } = own.drawnFrom;
  let n = 0;
  let k = 0;
  let same = true;
  const num = (v: number) => {
    if (n >= numbers.length || !Object.is(numbers[n], v)) {
      same = false;
      numbers[n] = v;
    }
    n++;
  };
  const thing = (v: unknown) => {
    if (k >= things.length || things[k] !== v) {
      same = false;
      things[k] = v;
    }
    k++;
  };
  num(pages.length);
  for (const live of liveColumns) {
    thing(live);
    thing(live.quads);
    const shown = shownIn(live.column, scene);
    num(shown ? 1 : 0);
    if (!shown) continue;
    const e = live.column.matrixWorld.elements;
    for (let i = 0; i < 16; i++) num(e[i]!);
    for (const { at, tile } of live.quads) {
      num(at.x);
      num(at.y);
      num(at.z);
      thing(tile);
      thing(tile.page);
      num(tile.cell);
      if (!tile.sent) same = false;
    }
  }
  if (numbers.length !== n || things.length !== k) same = false;
  numbers.length = n;
  things.length = k;
  return same;
}
const frameTiles = (renderer: THREE.WebGLRenderer, scene: THREE.Scene): void => {
  let own = tileScenes.get(scene);
  if (!own && !liveColumns.size) return;
  if (!own) {
    const root = new THREE.Group();
    root.name = "nswp-offer-tiles";
    root.matrixAutoUpdate = false;
    root.matrixWorldAutoUpdate = false;
    root.userData.nswpNoHit = true;
    own = { root, pages: new Map(), drawnFrom: { numbers: [], things: [] } };
    tileScenes.set(scene, own);
  }
  if (own.root.parent !== scene) scene.add(own.root);
  // Made just as last frame: the meshes already hold it.
  if (tilesSameAsLast(own, scene)) return;
  for (const m of matrices.values()) {
    spare.push(...m.at.splice(0));
    m.cells.length = 0;
  }
  const shown: Tile[] = [];
  for (const { column, quads } of liveColumns) {
    if (!shownIn(column, scene)) continue;
    for (const { at, tile } of quads) {
      let m = matrices.get(tile.page);
      if (!m) matrices.set(tile.page, (m = { at: [], cells: [] }));
      m.at.push((spare.pop() ?? new THREE.Matrix4()).copy(column.matrixWorld).multiply(TRANSLATE.makeTranslation(at.x, at.y, at.z)));
      m.cells.push(tile.cell);
      shown.push(tile);
    }
  }
  sendTiles(renderer as unknown as SheetRenderer, shown);
  for (const page of pages) {
    const m = matrices.get(page);
    let p = own.pages.get(page);
    if (!p && !m?.at.length) continue;
    if (!p) own.pages.set(page, (p = new PageTiles(page, own.root)));
    p.write(m?.at ?? [], m?.cells ?? []);
  }
};
const TRANSLATE = new THREE.Matrix4();
let looking: ReturnType<typeof setInterval> | null = null;
const hookedScenes = new WeakSet<THREE.Scene>();
/** Each scene a column with tiles stands in is watched for its frames; looked for until each is found. */
function lookForScenes(): void {
  const look = (): void => {
    let waiting = false;
    for (const { column } of liveColumns) {
      let top: THREE.Object3D = column;
      while (top.parent) top = top.parent;
      if (!(top as THREE.Scene).isScene) {
        waiting = true;
        continue;
      }
      if (hookedScenes.has(top as THREE.Scene)) continue;
      hookedScenes.add(top as THREE.Scene);
      onSceneFrame(top as THREE.Scene, frameTiles);
    }
    if (!waiting && looking) {
      clearInterval(looking);
      looking = null;
    } else if (waiting && !looking) looking = setInterval(look, 250);
  };
  look();
  // Added to its scene in the same task, as a door usually is: found as that task ends.
  queueMicrotask(look);
}
/** This scene's meshes of tiles, a page each: for tests and the draw-budget trial. */
export function offerTilesOf(scene: THREE.Scene): THREE.InstancedMesh[] {
  return [...(tileScenes.get(scene)?.pages.values() ?? [])].map((p) => p.mesh);
}

/** How many tile pictures are drawn, and how many no door shows: for tests. */
export function offerTilesInfo(): { drawn: number; idle: number } {
  return { drawn: tiles.size, idle: [...tiles.values()].filter((t) => t.users === 0).length };
}

/** A tile's picture: a square with the line drawing in it. Lit, it is the door's own colour; dark, a dim outline. */
function tileCanvas(icon: IconName, on: boolean, color: THREE.Color, pointed: boolean): HTMLCanvasElement {
  const size = CELL;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d")!;
  const css = `#${color.getHexString()}`;
  pen.fillStyle = on ? "rgba(6, 12, 14, 0.86)" : "rgba(6, 10, 12, 0.6)";
  pen.fillRect(0, 0, size, size);
  if (on) {
    pen.globalAlpha = pointed ? 0.34 : 0.2;
    pen.fillStyle = css;
    pen.fillRect(0, 0, size, size);
    pen.globalAlpha = 1;
  }
  pen.lineWidth = on || pointed ? 6 : 3;
  pen.strokeStyle = on ? css : pointed ? "rgba(214, 226, 236, 0.75)" : "rgba(160, 174, 186, 0.34)";
  pen.strokeRect(3, 3, size - 6, size - 6);
  // The drawing is on a 24-unit square: scaled to the tile with a margin.
  const scale = (size * 0.66) / 24;
  pen.translate(size * 0.17, size * 0.17);
  pen.scale(scale, scale);
  pen.lineWidth = on ? 2 : 1.6;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.strokeStyle = on ? (pointed ? "#ffffff" : css) : pointed ? "rgba(214, 226, 236, 0.8)" : "rgba(160, 174, 186, 0.42)";
  pen.stroke(new Path2D(ICONS[icon]));
  return canvas;
}

export function createDoorOffers(offers: readonly Offer[] = [], opts: DoorOffersOptions = {}): DoorOffers {
  const color = new THREE.Color(opts.color ?? 0x4cc9f0);
  const textColor = opts.textColor ?? "#f2f3f6";
  const group = new THREE.Group();
  group.name = "door-offers";
  const targets: THREE.Mesh[] = [];
  let shown: Offer[] = [];
  let pointed: OfferId | null = null;
  let label: THREE.Sprite | null = null;
  let labelled = "";

  // The column as it is drawn: one mesh, every tile a quad in it with its cell on the sheet (a geometry group a page,
  // nearly always one). The tiles themselves stay where they stand, drawn by nothing, for rays to find (`targets`).
  // Drawn by nothing itself: every door's columns in a scene are drawn together, a draw a page (`frameTiles`).
  const column = skipWhileHidden(new THREE.Mesh(new THREE.BufferGeometry(), DRAWS_NOTHING));
  column.name = "offer-tiles";
  group.add(column);
  const live: LiveColumn = { column, quads: [] };
  const drawColumn = () => {
    const quads = targets.map((t) => ({ at: t.position, tile: tiles.get(t.userData.tile as string)! })).filter((q) => q.tile);
    live.quads = quads;
    if (quads.length) liveColumns.add(live);
    else liveColumns.delete(live);
    lookForScenes();
    const used = [...new Set(quads.map((q) => q.tile.page))].sort((a, b) => a.index - b.index);
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const geometry = new THREE.BufferGeometry();
    const h = OFFER_TILE / 2;
    used.forEach((page, g) => {
      const first = index.length;
      for (const { at, tile } of quads) {
        if (tile.page !== page) continue;
        const v = position.length / 3;
        const [u0, v0, u1, v1] = cellUV(tile.cell);
        position.push(at.x - h, at.y - h, at.z, at.x + h, at.y - h, at.z, at.x + h, at.y + h, at.z, at.x - h, at.y + h, at.z);
        uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        index.push(v, v + 1, v + 2, v, v + 2, v + 3);
      }
      geometry.addGroup(first, index.length - first, g);
    });
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    column.geometry.dispose();
    column.geometry = geometry;
    column.visible = quads.length > 0;
  };
  // A tile's picture is shared with every door showing the same (`takeTile`): given back, never disposed here.
  const paint = (mesh: THREE.Mesh, offer: Offer) => {
    const was = mesh.userData.tile as string | undefined;
    const { key } = takeTile(OFFER_ICONS[offer.id as keyof typeof OFFER_ICONS], offer.on, color, offer.id === pointed);
    giveTile(was);
    mesh.userData.tile = key;
  };
  const dropLabel = () => {
    if (!label) return;
    group.remove(label);
    label.material.map?.dispose();
    label.material.dispose();
    label = null;
    labelled = "";
  };

  const api: DoorOffers = {
    group,
    targets,
    offerOf(object) {
      const i = object ? targets.indexOf(object as THREE.Mesh) : -1;
      return i >= 0 ? (shown[i] ?? null) : null;
    },
    point(offer, words = false) {
      const next = offer && shown.some((o) => o.id === offer.id) ? offer.id : null;
      if (next !== pointed) {
        const before = pointed;
        pointed = next;
        shown.forEach((o, i) => {
          if (o.id === before || o.id === next) paint(targets[i]!, o);
        });
        drawColumn();
      }
      const say = words && next ? `${shown.find((o) => o.id === next)!.name}\n${shown.find((o) => o.id === next)!.words}` : "";
      if (say === labelled) return;
      dropLabel();
      if (!say) return;
      // In front of the door at the height of the eyes, where someone pointing at its side is already looking.
      label = textSprite(say, textColor, 1.5);
      label.position.set(0, 1.55, 0.4);
      label.renderOrder = 5;
      label.material.depthTest = false;
      group.add(label);
      labelled = say;
    },
    set(next) {
      const door = new Set<string>(DOOR_OFFERS);
      const lines = next.filter((o) => door.has(o.id));
      // The same tiles, lit the same: nothing drawn again (a page tells a door its offers each time it looks at it).
      if (lines.length === shown.length && lines.every((o, i) => o.id === shown[i]!.id && o.on === shown[i]!.on)) {
        shown = lines;
        return;
      }
      shown = lines;
      for (const mesh of targets.splice(0)) {
        group.remove(mesh);
        giveTile(mesh.userData.tile as string | undefined);
      }
      pointed = null;
      dropLabel();
      doorOfferPlaces(shown.length).forEach((at, i) => {
        const mesh = skipWhileHidden(new THREE.Mesh(tileGeo, TARGET));
        mesh.name = `offer:${shown[i]!.id}`;
        mesh.position.set(...at);
        paint(mesh, shown[i]!);
        targets.push(mesh);
        group.add(mesh);
      });
      drawColumn();
    },
    dispose() {
      api.set([]);
      liveColumns.delete(live);
      column.geometry.dispose();
    },
  };
  api.set(offers);
  return api;
}
