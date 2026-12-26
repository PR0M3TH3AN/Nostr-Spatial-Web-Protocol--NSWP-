/**
 * nswp-sdk/home — draws a home layout (spec §4.5) with Three.js, and the
 * standard portal that homes and worlds both use.
 *
 *   import { createHome } from "nswp-sdk/home";
 *   const home = createHome(layout);
 *   scene.add(home.group);
 *   // each frame: home.update(t, dt)
 *   // home.portals are the doors: send a visitor through with portal.go(p.destination)
 *
 * This is one renderer. A layout is data, so any other renderer can draw the
 * same home differently. Only the built-in catalogue is drawn here; a
 * published item (§10.4) appears as a marker of its place.
 */
import * as THREE from "three";
import { categoryWords, itemsWords, checkDestination, checkPictureBytes, encodeNaddr, LAYOUT_LIMITS, portalTarget, WORLD_KIND, type Layout, type Placement, type PortalDestination } from "@nswp/core";
import { createAlloy, type Alloy } from "./alloy.js";
import { createEnvironment } from "./environment.js";
import { MeshBuilder } from "./mesh.js";
import { DOOR_GLOW_FADE_S, DOOR_GLOW_STRENGTH, MAIN_DOOR_HEIGHT, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_NEON, MAIN_DOOR_SIGN_HEIGHT, MAIN_DOOR_SPRING, PORTAL_SIGN_HEIGHT, PORTAL_SPRING as SPRING } from "./gate-size.js";
import { leadsToMainPlace, mainDoorDetail, mainDoorGeometry, mainDoorMaterial, mainDoorStill } from "./main-door.js";
import { addArchFrame, addBench, addLamp, addPictureFrame, addPlant, addPlinth, addTable, addWall, metalTone, PORTAL_HEIGHT, PORTAL_WIDTH } from "./models.js";
import { createPortalWindow, textSprite, type PortalWindowOptions } from "./three.js";
import { batchPortalWindows } from "./window-batch.js";
import { makeLabel, setLabelText, type LabelMaker } from "./label-atlas.js";
import { createDoorOffers, type DoorOffers } from "./door-offers.js";
import { batchDoor, DRAWS_NOTHING, noticeDoor, unbatchDoor, type BatchedDoor } from "./door-batch.js";
import { skipWhileHidden } from "./hidden-skip.js";
import type { Offer } from "@nswp/core";
import { mayFetchUnasked } from "./unasked.js";
import type { Footprint, Seat } from "./solids.js";

export interface PortalGateOptions {
  /** First line of the sign above the portal. The address is always shown beneath it. */
  label?: string;
  /**
   * What kind of place it leads to, as that place's own announcement says: one of the core's `CATEGORIES`. The
   * sign then reads "A game at example.com". Left out, or anything else, and the sign says only the address.
   */
  category?: string | null;
  color?: THREE.ColorRepresentation;
  textColor?: string;
  /**
   * What the place it leads to offers, as that place's own announcement says: the core's `worldOffers`. The door
   * shows the eight a door shows, lit and dark, beside its frame. Left out, the door shows none: nothing is known.
   */
  offers?: readonly Offer[];
  /**
   * How the doorway's frame is drawn: `"alloy"`, the polished metal arch (the default), or `"wire"`, its edges as lit
   * lines on dark, for a place with a neon look. The opening, its glow and its sign are the same either way.
   */
  frame?: "alloy" | "wire";
  /**
   * Whether this is the door to the visitor's main place (main-door.ts): taller, warm neon round it, hyperspace inside,
   * the same in every world, whatever `color` and `frame` say. Left out: whether its address is the main place the kit
   * offers (`arrival.mainPlace()`).
   */
  main?: boolean;
}

export interface PortalGate {
  /** Place and turn this. The doorway stands on the floor at the group's origin and faces its local +Z. */
  group: THREE.Group;
  /** The surface to aim at: test rays against this. */
  target: THREE.Mesh;
  destination: PortalDestination;
  /** Whether it is the door to the visitor's main place, drawn as that door (`PortalGateOptions.main`). */
  readonly main: boolean;
  /** 1 while a visitor is aiming at the portal, 0 otherwise. The glow follows it. */
  aimed: number;
  setLabel(label: string): void;
  /** Say what kind of place it leads to, on the sign: one of the core's `CATEGORIES`. Anything else says nothing. */
  setCategory(category: string | null | undefined): void;
  /**
   * Say what the people this visitor has reason to trust thought of the place, under the address: "★ 4.5 from 3"
   * (protocol/13-ratings.md). "" says nothing, which is what a door says when nobody they know has rated it.
   */
  setRating(mark: string): void;
  /**
   * Say on the sign what the place does with the things visitors carry, as its own announcement says
   * (protocol/17-items.md): "Items are part of play here", "No items here", or "Only some items here" where it has
   * lists of its own. A visitor is told before they go in. `allowed`, and a place that said nothing, says nothing: it
   * is the ordinary rule. `rule` is its rule's word, or the world itself (`items`, `items_only`, `items_refused`).
   */
  setItems(rule: string | { items?: string; items_only?: string[]; items_refused?: string[] } | null | undefined): void;
  /**
   * The tiles beside the door that say what its world offers (door-offers.ts). Test rays against `offers.targets`,
   * ask `offers.offerOf` what a pointed-at tile means, and tell it with `offers.point` which one is pointed at.
   */
  offers: DoorOffers;
  /** Say what the place offers, when it is learned or changes: the core's `worldOffers`. */
  setOffers(offers: readonly Offer[]): void;
  /**
   * Show a preview of the destination through the portal (spec §5.8), clear glass unless water is asked for
   * (`PortalWindowOptions`: `surface`, `picture`, `motion`). Returns the window, for a world that needs to hide it
   * while it photographs itself, or ripple it where someone crosses (`ripplePortal`).
   *
   * The picture is given back with the doorway, unless `keepPicture`: then it stays the caller's, for a caller that
   * keeps pictures to show again (a hall of doors keeps the last few by their hash). A window taken out of the doorway
   * (`removeFromParent`) is the caller's to dispose; the doorway forgets it at its next `showThrough`.
   */
  showThrough(pano: THREE.Texture | null, opts?: Pick<PortalWindowOptions, "surface" | "picture" | "motion" | "field"> & { keepPicture?: boolean }): THREE.Mesh;
  /**
   * The colour of the light the doorway gives off (the glow round its arch and the pool on the floor in front of it):
   * a door's own, as its picture gives it (`doorGlowOf`, docs/plans/door-glow-from-its-picture.md), or null for its
   * colour as made. Eased there over `fade` seconds (`DOOR_GLOW_FADE_S`); 0 is at once. The frame, its veil, its sign
   * and its tiles keep the colour it was made with.
   */
  setGlow(color: THREE.ColorRepresentation | null, opts?: { fade?: number }): void;
  /** The colour its light is now, as `"#rrggbb"`: for tests and trials. */
  readonly glowColor: string;
  update(t: number, dt: number): void;
  /**
   * Take the doorway away for good: out of whatever holds it, and everything it made given back to the GPU (its sign,
   * its veil and glow, its offers, its frame's material, and the window and picture `showThrough` was handed). The
   * shapes every doorway shares are kept. For a place whose doors come and go (a hall of doors). Nothing it does after
   * this does anything.
   */
  dispose(): void;
}

/**
 * Where a destination leads, as a visitor should read it: the registrable domain, never a name alone. With what
 * kind of place it is, when the door was told: "A game at example.com".
 */
function addressLine(dest: PortalDestination, category?: string | null): string {
  const kind = categoryWords(category);
  if (!dest.url) return kind ? `${kind} on Nostr` : "A world on Nostr";
  const chk = checkDestination(dest.url);
  if (!chk.ok) return "invalid address";
  const at = chk.value.registrableDomain ?? chk.value.hostname;
  return kind ? `${kind} at ${at}` : at;
}


let archMask: THREE.Texture | null = null;
/** The doorway's opening as a cut-out, for a preview to be seen through. */
function archMaskTexture(): THREE.Texture {
  if (archMask) return archMask;
  const canvas = document.createElement("canvas");
  canvas.width = 500;
  canvas.height = 700;
  const g = canvas.getContext("2d")!;
  const k = canvas.height / PORTAL_HEIGHT; // pixels per metre
  g.beginPath();
  g.moveTo(0, canvas.height);
  g.lineTo(0, canvas.height - SPRING * k);
  g.arc(canvas.width / 2, canvas.height - SPRING * k, canvas.width / 2, Math.PI, 0);
  g.lineTo(canvas.width, canvas.height);
  g.closePath();
  g.fillStyle = "#ffffff";
  g.fill();
  archMask = new THREE.CanvasTexture(canvas);
  return archMask;
}

let frameGeometry: THREE.BufferGeometry | null = null;
/** The doorway's modelled frame, built once and shared by every doorway. Draw it in alloy (alloy.ts). */
export function archFrameGeometry(): THREE.BufferGeometry {
  if (!frameGeometry) {
    const b = new MeshBuilder().at();
    addArchFrame(b);
    frameGeometry = b.geometry();
  }
  return frameGeometry;
}

let glowGeometry: THREE.BufferGeometry | null = null;
/**
 * The shape of a doorway's light, every doorway's (`gateGlow`): two upright sheets round the arch, a hand's width in
 * front and behind, and the pool on the floor (its corners laid on the floor by the shader, `floor`), in one shape, so
 * a doorway's light is one thing drawn, not three (the performance session: a hall of fifteen neon doors drew 45, the
 * floor's fifteen every frame, wherever the visitor looked, since its corners move in the shader and it was never left
 * out). Its bounds are where the shader puts it, so a doorway behind the visitor isn't drawn at all.
 */
export function gateGlowGeometry(): THREE.BufferGeometry {
  if (glowGeometry) return glowGeometry;
  const [w, h] = [PORTAL_WIDTH + 2.6, PORTAL_HEIGHT + 1.7];
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [0.125, -0.125]) {
    const sheet = new THREE.PlaneGeometry(w, h);
    sheet.translate(0, h / 2 - 0.2, z);
    sheet.setAttribute("floor", new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
    parts.push(sheet);
  }
  const [pw, pd] = [3.4, 4.8];
  const pool = new THREE.PlaneGeometry(pw, pd);
  pool.setAttribute("floor", new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
  parts.push(pool);
  // One shape of the three: each a plane of four corners and two triangles.
  const names = ["position", "normal", "uv", "floor"] as const;
  const merged = new THREE.BufferGeometry();
  for (const name of names) {
    const size = parts[0]!.getAttribute(name).itemSize;
    merged.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((g) => Array.from(g.getAttribute(name).array as Float32Array)), size));
  }
  merged.setIndex(parts.flatMap((g, k) => Array.from(g.getIndex()!.array).map((i) => i + k * 4)));
  for (const g of parts) g.dispose();
  // Where it is drawn: the sheets, and the pool as the shader lays it (x across, z along the floor).
  merged.boundingBox = new THREE.Box3(new THREE.Vector3(-Math.max(w, pw) / 2, -0.2, -pd / 2), new THREE.Vector3(Math.max(w, pw) / 2, h - 0.2, pd / 2));
  merged.boundingSphere = merged.boundingBox.getBoundingSphere(new THREE.Sphere());
  glowGeometry = merged;
  return merged;
}

/**
 * Where a doorway's light stands (a soft glow round its arch and a pool on the floor in front and behind): drawn by its
 * scene's one light for every doorway (door-batch.ts, `doorGlowMaterial`), so its own mesh draws nothing.
 */
function gateGlow(): { group: THREE.Group; mesh: THREE.Mesh } {
  const group = new THREE.Group();
  const mesh = skipWhileHidden(new THREE.Mesh(gateGlowGeometry(), DRAWS_NOTHING));
  mesh.name = "gate-glow";
  group.add(mesh);
  return { group, mesh };
}

/**
 * The main place's door's light and its sign as one thing drawn (the orchestrator, 2026-12-15: a door the kit stands in
 * every world should cost as little as it can; with its frame and hyperspace as one, the door is two draws). The light
 * is `gateGlow`'s, the sign a quad over the door turned to face whoever looks, as a sprite is, showing the sign's
 * picture (`setSign`). Drawn with premultiplied alpha, so the light still adds and the sign still covers.
 */
function mainDoorLight(color: THREE.Color, pool: THREE.Color): { group: THREE.Group; material: THREE.ShaderMaterial; setSign(map: THREE.Texture, w: number, h: number): void } {
  const glow = gateGlowGeometry();
  const n = glow.getAttribute("position").count;
  const g = new THREE.BufferGeometry();
  const join = (name: string, size: number, extra: number[]) => new THREE.Float32BufferAttribute([...Array.from(glow.getAttribute(name).array as Float32Array), ...extra], size);
  // The sign's quad: corners of a unit square, sized and turned to the eye in the shader.
  g.setAttribute("position", join("position", 3, [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]));
  g.setAttribute("uv", join("uv", 2, [0, 0, 1, 0, 1, 1, 0, 1]));
  g.setAttribute("floor", join("floor", 1, [0, 0, 0, 0]));
  g.setAttribute("part", new THREE.Float32BufferAttribute([...new Array(n).fill(0), 1, 1, 1, 1], 1));
  // The sign last, so it covers the light behind it.
  g.setIndex([...Array.from(glow.getIndex()!.array), n, n + 1, n + 2, n, n + 2, n + 3]);
  // Where it is drawn: the light's bounds, and the sign's however it is turned.
  const box = glow.boundingBox!.clone();
  box.expandByPoint(new THREE.Vector3(-1.4, MAIN_DOOR_SIGN_HEIGHT + 0.8, -1.4)).expandByPoint(new THREE.Vector3(1.4, MAIN_DOOR_SIGN_HEIGHT + 0.8, 1.4));
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: color },
      uPool: { value: pool },
      uAim: { value: 0 },
      uSpring: { value: MAIN_DOOR_SPRING },
      uRadius: { value: PORTAL_WIDTH / 2 + 0.09 },
      uStrength: { value: DOOR_GLOW_STRENGTH },
      uSign: { value: null as THREE.Texture | null },
      uSignSize: { value: new THREE.Vector2(0, 0) },
      uSignY: { value: MAIN_DOOR_SIGN_HEIGHT },
    },
    vertexShader: `attribute float floor; attribute float part; uniform vec2 uSignSize; uniform float uSignY;
      varying vec2 vAt; varying float vFloor; varying float vPart; varying vec2 vUv;
      void main(){
        vAt = position.xy; vFloor = floor; vPart = part; vUv = uv;
        if (part > 0.5) {
          // The sign: its middle over the door, its corners laid out across the view, as a sprite's are.
          vec4 mid = modelViewMatrix * vec4(0.0, uSignY, 0.0, 1.0);
          mid.xy += position.xy * uSignSize;
          gl_Position = projectionMatrix * mid;
        } else {
          vec3 p = floor > 0.5 ? vec3(position.x, 0.014, position.y) : position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      }`,
    fragmentShader: `uniform vec3 uColor; uniform vec3 uPool; uniform float uAim; uniform float uSpring; uniform float uRadius; uniform float uStrength; uniform sampler2D uSign;
      varying vec2 vAt; varying float vFloor; varying float vPart; varying vec2 vUv;
      void main(){
        if (vPart > 0.5) {
          vec4 s = texture2D(uSign, vUv);
          vec3 c = s.rgb;
          #ifdef TONE_MAPPING
            c = toneMapping(c);
          #endif
          // Covers what is behind it, as the sign's sprite did: in the output's colours first, then by how solid it is.
          gl_FragColor = vec4(linearToOutputTexel(vec4(c, 1.0)).rgb * s.a, s.a);
        } else {
          float a;
          vec3 col = uColor;
          if (vFloor > 0.5) {
            col = uPool;
            vec2 q = vAt / vec2(1.7, 2.4);
            a = pow(max(1.0 - dot(q, q), 0.0), 2.0) * 0.2;
          } else {
            float d = vAt.y < uSpring ? abs(abs(vAt.x) - uRadius) : abs(length(vAt - vec2(0.0, uSpring)) - uRadius);
            a = (exp(-d * 5.0) * 0.16 + exp(-d * 18.0) * 0.2) * smoothstep(-0.02, 0.5, vAt.y);
          }
          // Added to what is behind it, as the light always was (in the output's colours, then by how strong): no cover.
          gl_FragColor = vec4(linearToOutputTexel(vec4(col, 1.0)).rgb * a * (0.8 + 0.6 * uAim) * uStrength, 0.0);
        }
      }`,
  });
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = "gate-glow";
  group.add(mesh);
  return {
    group,
    material,
    setSign(map, w, h) {
      material.uniforms.uSign!.value = map;
      (material.uniforms.uSignSize!.value as THREE.Vector2).set(w, h);
    },
  };
}

/**
 * The standard portal: an arched doorway standing on the floor, with a sign
 * above it saying where it leads. It is the same shape wherever a visitor
 * meets one, so a way out is always recognisable.
 */
let wireGeometry: THREE.BufferGeometry | null = null;
/**
 * A wire doorway's frame: thin lit tubes along the arch's inner and outer edges, front and back, and across its feet.
 * One shape for every wire doorway; each has its own colour.
 */
export function wireFrameGeometry(): THREE.BufferGeometry {
  if (wireGeometry) return wireGeometry;
  const tube = 0.014;
  /** Sides round each tube: four reads as round at a visitor's distance, and keeps a hall of them light. */
  const sides = 4;
  const parts: THREE.BufferGeometry[] = [];
  const line = (a: THREE.Vector3, b: THREE.Vector3) => parts.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, tube, sides, false));
  // Each edge: two straight posts, one segment each, and the round head in twenty.
  const arch = (r: number, z: number) => {
    line(new THREE.Vector3(-r, 0, z), new THREE.Vector3(-r, SPRING, z));
    line(new THREE.Vector3(r, 0, z), new THREE.Vector3(r, SPRING, z));
    const arc = new THREE.EllipseCurve(0, SPRING, r, r, Math.PI, 0, true);
    const head = new THREE.CatmullRomCurve3(arc.getPoints(20).map((p) => new THREE.Vector3(p.x, p.y, z)));
    parts.push(new THREE.TubeGeometry(head, 20, tube, sides, false));
  };
  const inner = PORTAL_WIDTH / 2;
  const outer = inner + 0.16;
  for (const z of [0.07, -0.07]) for (const r of [inner, outer]) arch(r, z);
  // Across each foot, front to back, and along the floor between the two edges.
  for (const x of [-inner, inner, -outer, outer]) line(new THREE.Vector3(x, 0.005, 0.07), new THREE.Vector3(x, 0.005, -0.07));
  for (const side of [-1, 1]) for (const z of [0.07, -0.07]) line(new THREE.Vector3(side * inner, 0.005, z), new THREE.Vector3(side * outer, 0.005, z));
  // One shape, so one draw for the whole frame: each tube's triangles, laid end to end.
  const positions: number[] = [];
  const normals: number[] = [];
  for (const g of parts) {
    const flat = g.index ? g.toNonIndexed() : g;
    positions.push(...(flat.getAttribute("position").array as Float32Array));
    normals.push(...(flat.getAttribute("normal").array as Float32Array));
    if (flat !== g) flat.dispose();
    g.dispose();
  }
  wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  wireGeometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  wireGeometry.computeBoundingBox();
  wireGeometry.computeBoundingSphere();
  return wireGeometry;
}

// A door's light: how long it takes to come to its picture's colour, and how strong (gate-size.ts, for every engine).
export { DOOR_GLOW_FADE_S, DOOR_GLOW_STRENGTH } from "./gate-size.js";

export function createPortalGate(destination: PortalDestination, opts: PortalGateOptions = {}): PortalGate {
  // The main place's door is itself everywhere: its own colours, frame and height, whatever this world's are.
  const main = opts.main ?? leadsToMainPlace(destination.url);
  const color = new THREE.Color(main ? MAIN_DOOR_NEON : (opts.color ?? 0x4cc9f0));
  const textColor = main ? "#ffd9a6" : (opts.textColor ?? "#f2f3f6");
  const height = main ? MAIN_DOOR_HEIGHT : PORTAL_HEIGHT;
  const group = new THREE.Group();
  // The frame: polished metal, or (a neon place) its edges as lit lines, unlit and untouched by tone mapping.
  const wire = !main && opts.frame === "wire";
  // The main place's door: its frame, its neon and its hyperspace in one draw (main-door.ts `mainDoorMaterial`).
  const oneDraw = main ? mainDoorMaterial(mainDoorDetail()) : null;
  // Any other doorway's frame is drawn with every other doorway's of its look (door-batch.ts): its own draws nothing.
  const frame = skipWhileHidden(new THREE.Mesh(main ? mainDoorGeometry() : wire ? wireFrameGeometry() : archFrameGeometry(), oneDraw ?? DRAWS_NOTHING));
  // What fills the opening: the veil, drawn by its scene's one veil for every doorway (door-batch.ts); the main place's
  // door draws its hyperspace with its frame. Either way the opening here is only pointed at and walked into, never drawn.
  const still = main ? mainDoorStill() : null;
  const plane = new THREE.PlaneGeometry(PORTAL_WIDTH, height);
  const target = skipWhileHidden(new THREE.Mesh(plane, main ? new THREE.MeshBasicMaterial({ visible: false }) : DRAWS_NOTHING));
  target.name = "portal";
  target.position.y = height / 2;
  // Its light, in a colour of its own (`setGlow`): the colour it was made with until told otherwise. The main place's
  // door keeps its warm neon round the arch and hyperspace's blue on the floor.
  const glowColor = color.clone();
  // The main place's door: its light and its sign in one draw (`mainDoorLight`).
  const mainLight = main ? mainDoorLight(glowColor, new THREE.Color(MAIN_DOOR_HYPERSPACE)) : null;
  const glow = mainLight ?? gateGlow();
  // Drawn with every other doorway's veil, light and frame, its colours and aim read each frame (door-batch.ts).
  const batched: BatchedDoor | null = mainLight ? null : { veil: target, glow: (glow as { mesh: THREE.Mesh }).mesh, frame, frameKind: wire ? "wire" : "alloy", veilColor: color, glowColor, aim: 0 };
  if (batched) batchDoor(batched, { glow: gateGlowGeometry, arch: archFrameGeometry, wire: wireFrameGeometry });
  const glowEase = { from: color.clone(), to: color.clone(), left: 0, s: 0 };
  const offers = createDoorOffers(opts.offers ?? [], { color, textColor });
  // Clear of the main door's wings.
  if (main) offers.group.position.x = -0.32;
  group.add(frame, target, glow.group, offers.group);

  let sign: THREE.Sprite | null = null;
  /** The main door's sign's picture, drawn by its light (`mainDoorLight`): no sprite of its own. */
  let signMap: THREE.Texture | null = null;
  let said = opts.label ?? "Portal";
  let category = opts.category ?? null;
  let rating = "";
  /** What the sign says of items: the core's words (`itemsWords`), or null for the ordinary rule. */
  let items: string | null = null;
  const setLabel = (label: string) => {
    said = label;
    const words = `${label}\n${addressLine(destination, category)}${rating ? `\n${rating}` : ""}${items ? `\n${items}` : ""}`;
    if (mainLight) {
      // The main door's sign is drawn by its light (`mainDoorLight`), from a picture of its own: out of the shared label
      // atlas, whose page would be the whole atlas.
      const made = textSprite(words, textColor, 2.2, { atlas: false });
      signMap?.dispose();
      signMap = made.material.map;
      made.material.dispose();
      mainLight.setSign(signMap!, made.scale.x, made.scale.y);
      return;
    }
    // Drawn again on the same sign: in the label atlas, only its own rectangle is sent again.
    if (sign && setLabelText(sign, words)) return;
    sign = textSprite(words, textColor, 2.2);
    sign.position.set(0, PORTAL_SIGN_HEIGHT, 0);
    group.add(sign);
  };
  setLabel(said);
  /**
   * The sign drawn again for its kind, items or rating: once for all of them a page sets together (a hall's page sets
   * each on every doorway that comes), at the end of what it is doing, not a canvas for each.
   */
  let redrawing = false;
  const redraw = () => {
    if (redrawing) return;
    redrawing = true;
    queueMicrotask(() => {
      redrawing = false;
      if (!gone) setLabel(said);
    });
  };

  let aim = 0;
  let gone = false;
  /** The windows `showThrough` made: theirs and their pictures are given back with the doorway. */
  const windows: THREE.Mesh[] = [];
  const gate: PortalGate = {
    group,
    target,
    destination,
    main,
    aimed: 0,
    setLabel,
    offers,
    setOffers(next) {
      offers.set(next);
    },
    setCategory(next) {
      if ((next ?? null) === category) return;
      category = next ?? null;
      redraw();
    },
    setItems(next) {
      // Kept as the words it makes: the same words, nothing to draw again.
      const words = itemsWords(next ?? undefined);
      if (words === items) return;
      items = words;
      redraw();
    },
    setRating(mark) {
      // One short line of plain text: a star, a number and a count, whatever it was handed.
      const next = typeof mark === "string" ? mark.replace(/\s+/g, " ").trim().slice(0, 24) : "";
      if (next === rating) return;
      rating = next;
      redraw();
    },
    showThrough(pano, opts = {}) {
      const { keepPicture, ...windowOpts } = opts;
      // Windows taken out meanwhile are the caller's: forgotten here, so a doorway shown again and again holds no list.
      for (let i = windows.length - 1; i >= 0; i--) if (windows[i]!.parent !== target) windows.splice(i, 1);
      // Drawn with every other window of water in its scene (window-batch.ts) while it shows no full picture.
      batchPortalWindows(archMaskTexture());
      const through = createPortalWindow(plane, pano, { ...windowOpts, mask: archMaskTexture() });
      if (keepPicture) through.userData.keepPicture = true;
      // The main place's door shows hyperspace, never a picture: the window is kept, for whoever asked, and not drawn.
      if (main) (through.material as THREE.Material).visible = false;
      through.position.z = 0.004; // just in front of the veil, which stays as the fallback and the target
      target.add(through);
      windows.push(through);
      return through;
    },
    setGlow(next, o = {}) {
      // The main place's door keeps its own warm light, whatever its picture's colour.
      if (gone || main) return;
      const to = next === null ? color : new THREE.Color(next);
      const s = Math.max(0, o.fade ?? DOOR_GLOW_FADE_S);
      glowEase.from.copy(glowColor);
      glowEase.to.copy(to);
      glowEase.s = s;
      glowEase.left = s;
      if (s === 0) glowColor.copy(to);
    },
    get glowColor() {
      return `#${glowColor.getHexString()}`;
    },
    update(t, dt) {
      if (gone) return;
      if (glowEase.left > 0) {
        glowEase.left = Math.max(0, glowEase.left - Math.max(0, dt));
        const k = 1 - glowEase.left / glowEase.s;
        glowColor.copy(glowEase.from).lerp(glowEase.to, k * k * (3 - 2 * k));
      }
      aim += (gate.aimed - aim) * Math.min(1, dt * 12);
      // Hyperspace's own clock, held while the visitor wants things still: its turning with the angle stays.
      if (batched) {
        batched.aim = aim;
        noticeDoor(batched, t);
      }
      if (oneDraw && mainLight) {
        if (still && !still()) oneDraw.uniforms.uHyperTime!.value += Math.max(0, Math.min(dt, 0.1));
        oneDraw.uniforms.uAim!.value = aim;
        mainLight.material.uniforms.uAim!.value = aim;
        // The main door's neon pulses on the alloy's clock, as any frame's lights do.
        oneDraw.uniforms.uTime!.value = t;
      }
    },
    dispose() {
      if (gone) return;
      gone = true;
      group.removeFromParent();
      if (sign) {
        sign.material.map?.dispose();
        sign.material.dispose();
      }
      if (batched) unbatchDoor(batched);
      oneDraw?.dispose();
      plane.dispose();
      mainLight?.material.dispose();
      signMap?.dispose();
      if (mainLight) (mainLight.group.children[0] as THREE.Mesh).geometry.dispose();
      offers.dispose();
      if (main) (target.material as THREE.Material).dispose();
      for (const w of windows) {
        const material = w.material as THREE.ShaderMaterial;
        for (const u of Object.values(material.uniforms ?? {}))
          if ((u as { value?: unknown }).value instanceof THREE.Texture && (u as { value: THREE.Texture }).value !== archMask && !(u as { value: THREE.Texture }).value.userData.shared && !(w.userData.keepPicture && ((u as { value: THREE.Texture }).value === material.uniforms.pano?.value || (u as { value: THREE.Texture }).value === material.uniforms.soft?.value))) (u as { value: THREE.Texture }).value.dispose();
        material.dispose();
      }
      windows.length = 0;
      // The frame's shape (`archFrameGeometry`, `wireFrameGeometry`), its light's (`gateGlowGeometry`) and the opening's
      // mask are every doorway's: kept.
    },
  };
  return gate;
}

export interface HomeOptions {
  textColor?: string;
  /** Relay hints written into portal destinations, so an Airlock can find the worlds. */
  relays?: string[];
  /** Add a soft overall light and a key light, for things of your own that need them. The home's own models don't. Default true. */
  lights?: boolean;
  /** Draw the sky, the ground and the skyline. Default true. Pass false to stand the home in a place of your own. */
  environment?: boolean;
}

export interface Home {
  group: THREE.Group;
  /** The home's doors, in layout order. */
  portals: PortalGate[];
  /** Placements this renderer doesn't draw (published items), shown as markers. */
  readonly markers: number;
  /**
   * What stands on the floor (docs/plans/seats.md): each bench, table, lamp, plant and plinth's footprint, in the
   * home's own frame (its group's), for a page to make solid where it puts the home.
   */
  solids: Footprint[];
  /** Where one may sit, in the same frame: each bench's seat, one place for every 0.6 m of it. */
  seats: Seat[];
  /**
   * What stands in the home, changed while it is open: the whole list as it is to be, in a layout's own form. What is
   * in both lists stays as it is; what only stands elsewhere is moved, with its picture and its words; the rest is made
   * or taken away. The walls, the sky and the colours stay. `portals`, `solids` and `seats` are the same arrays after
   * it, with what is there now: a page that handed them on (to its walking, its doors) hands them on again.
   */
  setItems(items: readonly Placement[]): void;
  update(t: number, dt: number): void;
}

function wrapText(text: string, perLine: number): string {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && (line + " " + word).length > perLine) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.slice(0, 8).join("\n");
}

/** Fetch a frame's picture, check it against its hash, and put it on the frame. A failure leaves the frame blank. */
async function hangPicture(url: string, sha256: string, picture: THREE.Mesh, maxW: number, maxH: number, gone: () => boolean): Promise<void> {
  try {
    // A home's layout is its owner's word, and may be a stranger's: a public name, and no redirect followed.
    if (!mayFetchUnasked(url)) return;
    const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    if (!res.ok || Number(res.headers.get("content-length") ?? "0") > LAYOUT_LIMITS.pictureBytes) return;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!checkPictureBytes(sha256, bytes)) return;
    const image = new Image();
    image.src = URL.createObjectURL(new Blob([bytes]));
    await image.decode();
    if (gone()) return;
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const fit = Math.min(maxW / image.naturalWidth, maxH / image.naturalHeight);
    picture.scale.set((image.naturalWidth * fit) / maxW, (image.naturalHeight * fit) / maxH, 1);
    (picture.material as THREE.Material).dispose();
    picture.material = new THREE.MeshBasicMaterial({ map: texture });
  } catch {
    /* the frame stays blank */
  }
}

/** A halo's glow, painted once for each: white, fading out from the middle. Its colour is the sprite's tint. */
const haloLook: LabelMaker = {
  paint(canvas) {
    canvas.width = 128;
    canvas.height = 128;
    const g = canvas.getContext("2d")!;
    const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, "rgba(255,255,255,0.9)");
    fade.addColorStop(0.18, "rgba(255,255,255,0.32)");
    fade.addColorStop(0.5, "rgba(255,255,255,0.07)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
  },
  shape() {},
};
let haloShared: THREE.Texture | null = null;
/** The halo's glow as one picture for every lamp's pool of light on the floor (a mesh, not a sprite). */
function haloPicture(): THREE.Texture {
  if (!haloShared) {
    const canvas = document.createElement("canvas");
    haloLook.paint(canvas, "halo");
    haloShared = new THREE.CanvasTexture(canvas);
  }
  return haloShared;
}
/**
 * A soft round glow, to put round something that gives off light. Drawn from the shared label atlas: added light
 * comes out the same in any order, so a world's halos are one draw together, where each was a draw of its own.
 */
export function createHalo(color: THREE.ColorRepresentation, size: number): THREE.Sprite {
  const halo = makeLabel("halo", haloLook, { color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  halo.scale.setScalar(size);
  return halo;
}

/** The room's walls. The floor is the environment's ground. */
function buildRoom(layout: Layout, b: MeshBuilder): void {
  if (layout.room.template !== "hall") return;
  // "hall": three walls, open towards the visitor. The origin sits 5 m in from the open side.
  const W = 16;
  const D = 14;
  const H = 4.5;
  const mid = -D / 2 + 5;
  addWall(b.at([0, 0, mid - D / 2 - 0.1]), W + 0.6, H);
  addWall(b.at([-W / 2 - 0.1, 0, mid], 90), D, H);
  addWall(b.at([W / 2 + 0.1, 0, mid], -90), D, H);
}

/** One placement as it stands in the home: its part of the home's one mesh, and what of it is an object of its own. */
interface HomePiece {
  placement: Placement;
  /** `homeThingIs` and `homeThingAt` of it, to know it again in the next list. */
  what: string;
  where: string;
  shape: THREE.BufferGeometry | null;
  solid: Footprint | null;
  seat: Seat | null;
  object: THREE.Object3D | null;
  gate: PortalGate | null;
  gone: boolean;
}

/** What a thing is, wherever it stands; and with where it stands. */
const homeThingIs = (p: Placement): string => JSON.stringify([p.source, p.type, p.args]);
const homeThingAt = (p: Placement): string => JSON.stringify([p.position, p.rotation]);

/** A piece's part of the home's one mesh, where it stands, with its footprint and its seat. */
function homeShapeOf(piece: HomePiece, tone: THREE.Color, soft: THREE.Color): void {
  const p = piece.placement;
  piece.shape = piece.solid = piece.seat = null;
  if (p.source === "published") return;
  const b = new MeshBuilder();
  b.tone = tone;
  b.at(p.position, p.rotation);
  switch (p.type) {
    case "frame":
      addPictureFrame(b, HOME_FRAME_W, HOME_FRAME_H);
      break;
    case "plant":
      // Every plant grows the same way: one that is put away, or moved in the list, changes no other.
      piece.solid = addPlant(b, soft).footprint;
      break;
    case "lamp":
      piece.solid = addLamp(b).footprint;
      break;
    case "bench": {
      const bench = addBench(b, soft);
      piece.solid = bench.footprint;
      piece.seat = bench.seat;
      break;
    }
    case "table":
      piece.solid = addTable(b, soft).footprint;
      break;
    case "plinth":
      piece.solid = addPlinth(b).footprint;
      break;
  }
  if (b.triangles > 0) piece.shape = b.geometry();
}

const HOME_FRAME_W = 1.2;
const HOME_FRAME_H = 0.9;

/** What of a piece isn't part of the home's one mesh: a picture, a sign, a doorway, a lamp's glow. */
function homeObjectOf(piece: HomePiece, layout: Layout, opts: HomeOptions): THREE.Object3D | null {
  const p = piece.placement;
  const accent = new THREE.Color(layout.room.accent);
  const textColor = opts.textColor ?? "#f2f3f6";
  const g = new THREE.Group();
  if (p.source === "published") {
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.5, 0.5, 0.5)), new THREE.LineBasicMaterial({ color: accent }));
    box.position.y = 0.25;
    g.add(box);
    return g;
  }
  switch (p.type) {
    case "frame": {
      const picture = new THREE.Mesh(new THREE.PlaneGeometry(HOME_FRAME_W, HOME_FRAME_H), new THREE.MeshBasicMaterial({ color: 0x0d1620 }));
      picture.position.z = 0.012;
      g.add(picture);
      void hangPicture(p.args[0]!, p.args[1]!, picture, HOME_FRAME_W, HOME_FRAME_H, () => piece.gone);
      return g;
    }
    case "portal": {
      const target = portalTarget(p.args[0]);
      if (!target) return null;
      const destination: PortalDestination =
        "url" in target ? { url: target.url } : { naddr: encodeNaddr({ kind: WORLD_KIND, pubkey: target.pubkey, identifier: target.d, relays: (opts.relays ?? []).slice(0, 2) }) };
      piece.gate = createPortalGate(destination, { label: p.args[1] || ("url" in target ? "Portal" : target.d), color: accent, textColor });
      g.add(piece.gate.group);
      return g;
    }
    case "note": {
      g.add(textSprite(wrapText(p.args[0]!, 30), textColor, 2.2));
      return g;
    }
    case "lamp": {
      // Nothing here is lit by lights, so a lamp's light is drawn: a glow round the lantern and a pool on the floor.
      const halo = createHalo(accent, 1.5);
      halo.position.y = 1.64;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), new THREE.MeshBasicMaterial({ map: haloPicture(), color: accent, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.012;
      g.add(halo, disc);
      return g;
    }
    default:
      return null;
  }
}

/** A piece taken away: what only it held is given back. */
function homePieceAway(piece: HomePiece): void {
  piece.gone = true;
  piece.object?.removeFromParent();
  if (piece.gate) return piece.gate.dispose();
  piece.object?.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    if (!material) return;
    // A sprite's shape is every sprite's, and the glow on the floor is every lamp's picture.
    if (!(o as THREE.Sprite).isSprite) geometry.dispose();
    const map = (material as THREE.MeshBasicMaterial).map;
    if (map && map !== haloShared) map.dispose();
    (material as THREE.Material).dispose();
  });
}

/** The parts of the home as one shape, in their order. All come from the same builder, so they carry the same things. */
function joinHomeShapes(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const joined = new THREE.BufferGeometry();
  for (const [name, first] of Object.entries(parts[0]!.attributes)) {
    const all = new Float32Array(parts.reduce((n, g) => n + g.getAttribute(name).array.length, 0));
    let at = 0;
    for (const g of parts) {
      const some = g.getAttribute(name).array as Float32Array;
      all.set(some, at);
      at += some.length;
    }
    joined.setAttribute(name, new THREE.BufferAttribute(all, first.itemSize));
  }
  joined.computeBoundingSphere();
  return joined;
}

/**
 * Draw a home layout. Positions are metres from the home's origin, which is
 * where the returned group sits. The home stands under its own sky, and
 * everything built in is modelled metal with seams of light in the room's accent.
 */
export function createHome(layout: Layout, opts: HomeOptions = {}): Home {
  const group = new THREE.Group();
  group.name = `home:${layout.d}`;
  const accent = new THREE.Color(layout.room.accent);
  const ground = new THREE.Color(layout.room.color);
  if (opts.lights !== false) {
    group.add(new THREE.HemisphereLight(0xffffff, ground, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 0.8);
    key.position.set(3, 9, 5);
    group.add(key);
  }
  const environment = opts.environment === false ? null : createEnvironment(accent, { ground });
  if (environment) group.add(environment.group);

  const b = new MeshBuilder();
  // What things are made of: a metal a few shades up from the ground. Seats, tabletops and leaves take some of the accent.
  b.tone = metalTone(ground);
  const soft = b.tone.clone().lerp(accent, 0.03);
  buildRoom(layout, b);
  if (layout.room.template === "open") {
    // A ring of light on the floor, marking the middle of an open place.
    const edge = new THREE.Mesh(new THREE.RingGeometry(11.94, 12, 96), new THREE.MeshBasicMaterial({ color: accent }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.012;
    group.add(edge);
  }
  const walls = b.triangles > 0 ? b.geometry() : null;
  const portals: PortalGate[] = [];
  const solids: Footprint[] = [];
  const seats: Seat[] = [];
  let pieces: HomePiece[] = [];
  let alloy: Alloy | null = null;
  let mesh: THREE.Mesh | null = null;
  const setItems = (items: readonly Placement[]): void => {
    // What stands as it stood is kept first, then what only moved. The rest is made, and what is left over put away.
    const left = new Set(pieces);
    const find = (what: string, where?: string): HomePiece | undefined => {
      for (const piece of left)
        if (piece.what === what && (where === undefined || piece.where === where)) {
          left.delete(piece);
          return piece;
        }
      return undefined;
    };
    const next: (HomePiece | undefined)[] = items.map((p) => find(homeThingIs(p), homeThingAt(p)));
    items.forEach((p, i) => {
      if (next[i]) return;
      // A copy: the page may go on writing in its own list.
      const placement: Placement = { ...p, position: [...p.position], args: [...p.args] };
      const [what, where] = [homeThingIs(p), homeThingAt(p)];
      let piece = find(what);
      if (piece) Object.assign(piece, { placement, where });
      else {
        piece = { placement, what, where, shape: null, solid: null, seat: null, object: null, gate: null, gone: false };
        piece.object = homeObjectOf(piece, layout, opts);
        if (piece.object) group.add(piece.object);
      }
      homeShapeOf(piece, b.tone, soft);
      piece.object?.position.set(...p.position);
      if (piece.object) piece.object.rotation.y = THREE.MathUtils.degToRad(p.rotation);
      next[i] = piece;
    });
    left.forEach(homePieceAway);
    pieces = next as HomePiece[];
    portals.splice(0, portals.length, ...pieces.flatMap((x) => x.gate ?? []));
    solids.splice(0, solids.length, ...pieces.flatMap((x) => x.solid ?? []));
    seats.splice(0, seats.length, ...pieces.flatMap((x) => x.seat ?? []));
    // One mesh, whatever changed: a home of many things stays one draw.
    const shapes = [walls, ...pieces.map((x) => x.shape)].filter((x) => x !== null);
    if (mesh) mesh.visible = shapes.length > 0;
    if (!shapes.length) return;
    const shape = joinHomeShapes(shapes);
    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = shape;
      return;
    }
    alloy = createAlloy(accent, { ground, gloss: 0.55 });
    mesh = new THREE.Mesh(shape, alloy);
    group.add(mesh);
  };
  setItems(layout.items);
  return {
    group,
    portals,
    get markers() {
      return pieces.filter((x) => x.placement.source === "published").length;
    },
    solids,
    seats,
    setItems,
    update(t, dt) {
      environment?.update(t);
      alloy?.tick(t);
      for (const gate of portals) gate.update(t, dt);
    },
  };
}

export { PORTAL_WIDTH, PORTAL_HEIGHT } from "./models.js";
// The door to the visitor's main place, where a world placed none (docs/backlog/the-cyberspace-door.md).
export { leadsToMainPlace } from "./main-door.js";
export { halfViewOf, itemInReach, NOT_SHOWN, reachSpot, REACH_ROOM, REACH_SPOTS, type ItemInReach, type ItemInReachOptions, type ReachSpotOptions } from "./item-in-reach.js";
export { centrepieceSetting, mainDoorCandidates, mainDoorSetting, mainDoorSpot, mainDoorTries, MAIN_DOOR_ROOM, MAIN_DOOR_SPOTS, type Centrepiece, type MainDoorCandidate, type MainDoorSpot, type MainDoorSpotOptions, type MainDoorTry, type MainDoorWhy } from "./main-door-spot.js";
export { createDoorOffers, doorOfferPlaces, OFFER_COLUMN_X, OFFER_ICONS, OFFER_TILE, OFFER_TILES_KEPT, offerTilesInfo, offerTilesOf, type DoorOffers, type DoorOffersOptions } from "./door-offers.js";
export { createEnvironment, GROUND, type Environment, type EnvironmentOptions } from "./environment.js";
// Glowing walls where a place ends (docs/backlog/cyberspace-glowing-walls-and-detail.md): light only, for any world.
export { createGlowWalls, GLOW_MOTES_MOST, GLOW_RUN_SHORTEST, GLOW_WALL_COLOR, GLOW_WALL_DENSITY, GLOW_WALL_FADE, GLOW_WALL_HEIGHT, GLOW_WALL_LANE, type GlowRun, type GlowSegment, type GlowWalls, type GlowWallsOptions } from "./glow-walls.js";
export { MeshBuilder, type Paint, type BoxOptions, type Frame, type V3, type P2 } from "./mesh.js";
export { createAlloy, type Alloy, type AlloyOptions } from "./alloy.js";
export { addArchFrame, addBench, addStool, STOOL_HEIGHT, addCrystal, BENCH_LENGTH, BENCH_LONGEST, BENCH_SHORTEST, addGyro, addHelix, addKnot, addLamp, addPictureFrame, addPlant, addPlinth, addSpiral, addTable, addTree, addWall, bandProfile, loopFrames, metalTone, mouldingPaint, mouldingProfile } from "./models.js";
// Solid things and seats, as data (docs/plans/seats.md): what the kit's pieces hand back, and the one list walking refuses.
export { BODY_RADIUS, cleanFootprint, cleanSeat, createSeats, createSolids, FOOTPRINT_MOST, inFrame, onFootprint, SEAT_PLACE, seatPlaces, type Footprint, type Seat, type Seats, type Solids } from "./solids.js";
export { facingStep, freePlace, frontOf, placesOf, routeTo, throughDoorway, SEAT_FRONT_M, SEAT_NEAR_M, SEAT_TAKEN_M, seatWords, taken, type SeatPlace } from "./seating.js";
