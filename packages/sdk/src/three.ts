/**
 * nswp-sdk/three — shared presence for Three.js worlds (spec §9.4, §9.8).
 *
 *   const presence = createPresence({ scene, camera, rig, renderer, controllers });
 *   attachRoomControls(presence, { roomButton, micButton, inviteButton, status });
 *   // each frame:
 *   presence.update(dt);
 *
 * It draws other members as avatars (head, body, hands), plays their voices
 * from where they stand, sends your own pose, and keeps personal space.
 *
 * This is the Phase 4b spike: guests only. Joining a room shows your IP
 * address to the other members, so join only after the visitor has agreed.
 */
import { keepHandsOff } from "./hands-off.js";
import * as THREE from "three";
import { addPerformanceControl, createPerformanceMonitor, type PerformanceMonitor } from "./performance.js";
export { createPerformanceMonitor, type PerformanceMonitor, type MonitorOptions, type MonitorDetail, type MonitorReading } from "./performance.js";
import { KIT_VERSION, startMeter } from "@nswp/core";

import { faceAsMeant, turnVisitor } from "./turn.js";
import { watchDocentView } from "./docent-view.js";
export { faceAsMeant, headYaw, turnAbout, turnVisitor } from "./turn.js";
export {createChimera,speechVoice,voiceRanges,type SpeechVoice,type SpeechLine} from "./chimera.js";
export { createGameHud, type GameButton } from "./game-hud.js";
export { createConsole, type XrConsole } from "./console.js";
export { readingPlace } from "./board-read.js";
// Which hand leads when both point (also from `nswp-sdk`): plain numbers, for a page that takes this entry only.
export { createLeadHand, LEAD_HAND, type HandPose, type LeadHand } from "./lead-hand.js";
export { createGrabMark, GRAB_MARK, type GrabMark } from "./grab-mark.js";
export { createPressPointer, lastHit, noteHit, pointsTo, PRESS_POINTER, type PointedAt, type PointingFacts, type PressPointer, type RayHit } from "./press-pointer.js";
export { besideButton, boardPoint, createMenuAim, MENU_AIM, offEdge, type Aimable, type AimedMenus, type AimingHand, type MenuAim, type MenuAimFrame, type MenuOn, type MenuSeen } from "./menu-aim.js";
export { SAID_MORE } from "./said-line.js";
export { carefulRow, type PressBoard, type PressBox } from "./press-boxes.js";
export { pressMeans } from "./ui/same-press.js";
import type { Controls } from "./ui/model.js";
import { fullscreenAction } from "./ui/fullscreen.js";
import { PANORAMA_VIEWS, paintPanorama, panoramaWidth, type PanoramaPainter } from "./panorama.js";
import { offerHeadset, whenSessionGranted, type HeadsetOffer } from "./ui/headset.js";
import { sayInputSources, sessionInit, takeArrival } from "./arrive.js";
import { warmPrograms } from "./warm.js";
import { arrivedInSession, timeArrival } from "./arrival-time.js";
import { skipWhileHidden } from "./hidden-skip.js";
import { hostVrAside } from "./ui/vr-aside.js";
import { keepVrAnswer, vrExpected } from "./vr-place.js";
import { sayWhatStayed } from "./carried.js";
import { addDeskControls, watchFov } from "./desk.js";
import { freshAction, sayInVr } from "./ui/fresh.js";
import { noteWorld } from "./noted.js";
import { startWorldLog } from "./world-log.js";
import { accountAction, addSavesControls, filesAction, libraryAction, figureAction, identityAction, identityHost, identitySection, keepGuestAction, otherSignInAction, signerAction, switchAccountAction, walletAction, type Leaving } from "./ui/identity.js";
import { agentsAction, AGENTS_ROW } from "./ui/agents-row.js";
import { addCommentRows } from "./comment-row.js";
import type { CommentToolWorld } from "./comment-tool.js";
import { addVrWayControls } from "./ui/vr-way-controls.js";
import { portal, type GoOptions } from "./index.js";
import { prefersReducedMotion } from "./reduced-motion.js";

// Every label (textSprite, speechSprite) drawn from one shared atlas, one draw a page (label-atlas.ts).
export { AtlasLabel, ATLAS_PAGE, labelAtlas, setLabelText, type LabelOptions } from "./label-atlas.js";
export { createPresence, createRoomIds, speechSprite, textSprite, type AvatarInfo, type OwnHeldDoes, type OwnHold, type Presence, type PresenceOptions, type RoomHead } from "./presence.js";
// The tag over the holding hand that says its presses ("Trigger Fire", "B Reload"), for a world that draws its own
// held thing without the kit's hand (`presence.holdOwn` draws it for you).
export { createHeldTag, heldTagLines, HELD_TAG, type HeldDoes, type HeldTag } from "./held-tag.js";
export { addRoomControls, type RoomFollows, type RoomNotes, type Travelling } from "./room-controls.js";
export { addDoorControls, vouchedWords, type DoorControls, type DoorControlsOptions, type MenuDoor } from "./door-controls.js";
// A world's controls, here too: a world that takes them from this entry and its menu from `nswp-sdk/menu` keeps the
// menu's code in a file of its own (`nswp-sdk/ui` carries the menu with it, for a page that wants both at once).
export { CLICKED_MEANINGS, MEAN_REACH, MEANT_THINGS_MOST, type Means, type MeaningSaid, type MeantThing, type MeantValue } from "./means.js";
export { OFFER_WORDS, type PlaceOffer, type PlaceOffered } from "./offer.js";
export { createControls, type Controls, type ControlsCover, type ControlsMoving, type ControlsOptions } from "./ui/model.js";

export interface CaptureOptions {
  /** Width of the panorama in pixels; the height is half of it. Default 2048, at most 4096. */
  width?: number;
  /** Objects to leave out, such as text that is specific to one visitor. */
  hide?: THREE.Object3D[];
  /** WebP quality from 0 to 1. Default 0.82. */
  quality?: number;
}

/**
 * Capture a world's preview (spec §5.8): a 360° still, twice as wide as tall,
 * taken from `position` (use the default entry point, at eye height). The
 * centre of the image is the view along -Z from there.
 *
 * Returns a WebP file. Publish it by hash; the announcement's `preview` tag
 * carries the address, the type `pano`, the SHA-256 and the dimensions.
 */
export async function capturePanorama(renderer: THREE.WebGLRenderer, scene: THREE.Scene, position: THREE.Vector3, opts: CaptureOptions = {}): Promise<Blob> {
  const width = panoramaWidth(opts.width);
  const hidden = (opts.hide ?? []).filter((o) => o.visible);
  const xrWasEnabled = renderer.xr.enabled;
  const previousTarget = renderer.getRenderTarget();
  const autoClearWas = renderer.autoClear;
  // Fog is worked out per camera direction, so each of the six views would fade
  // differently and leave seams. A preview is taken without it.
  const fog = scene.fog;
  // Six ordinary 90° views, one at a time, each painted onto the part of the
  // panorama it covers (panorama.ts). (Half-float, so dark scenes don't band on the way.)
  const faceTarget = new THREE.WebGLRenderTarget(Math.min(2048, width / 2), Math.min(2048, width / 2), { type: THREE.HalfFloatType });
  const faceCamera = new THREE.PerspectiveCamera(90, 1, 0.05, 700);
  faceCamera.position.copy(position);
  let painter: PanoramaPainter | null = null;
  try {
    for (const o of hidden) o.visible = false;
    scene.fog = null;
    renderer.xr.enabled = false; // a capture is never an XR frame
    painter = paintPanorama(renderer, width);
    PANORAMA_VIEWS.forEach((view, i) => {
      faceCamera.up.fromArray(view.up);
      faceCamera.lookAt(position.clone().add(new THREE.Vector3().fromArray(view.forward)));
      faceCamera.updateMatrixWorld(true);
      renderer.autoClear = true;
      renderer.setRenderTarget(faceTarget);
      renderer.render(scene, faceCamera);
      painter!.paint(faceTarget.texture, i);
    });
    return await painter.blob(opts.quality ?? 0.82);
  } finally {
    for (const o of hidden) o.visible = true;
    scene.fog = fog;
    renderer.xr.enabled = xrWasEnabled;
    renderer.autoClear = autoClearWas;
    renderer.setRenderTarget(previousTarget);
    faceTarget.dispose();
    painter?.dispose();
  }
}

/**
 * A panorama's file made ready for a portal window, decoded off the page's own thread where the browser can
 * (`createImageBitmap`), and at `size` where given (a hall's windows take `HALL_PICTURE_SIZE`). Handing three.js a
 * plain `<img>` instead has it flipped and colour-converted at upload, which decodes the whole picture again on the
 * main thread: 60 to 350 ms for a 2048x1024 panorama (BitPortal's soak trial, 2026-12-03). The bitmap is already the
 * right way up, so the texture is uploaded as it is, and closed when the texture is disposed.
 *
 * Where there is no `createImageBitmap`, an `<img>` as before.
 */
export async function decodePanorama(file: Blob | Uint8Array, size?: { width: number; height: number }): Promise<THREE.Texture> {
  const blob = file instanceof Blob ? file : new Blob([file as Uint8Array<ArrayBuffer>], { type: "image/webp" });
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: "flipY",
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
      ...(size ? { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: "high" as const } : {}),
    });
    const texture = panoramaTexture(bitmap);
    texture.flipY = false;
    texture.addEventListener("dispose", () => bitmap.close());
    return texture;
  }
  const image = new Image();
  const address = URL.createObjectURL(blob);
  try {
    image.src = address;
    await image.decode();
  } finally {
    URL.revokeObjectURL(address);
  }
  return panoramaTexture(image);
}

export { pictureAverage } from "./picture-average.js";

/** Prepare a loaded panorama image for use in a portal window. */
export function panoramaTexture(image: TexImageSource): THREE.Texture {
  const texture = new THREE.Texture(image as HTMLImageElement);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  // No mipmaps: the wrap-around behind the viewer would show as a seam.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export interface PortalWindowOptions {
  /** An alpha texture that cuts the window's shape (an arch, say) out of the geometry. */
  mask?: THREE.Texture;
  /**
   * How far back, at most, the view is taken from, in metres (default 1.5).
   * A true window seen from across a room shows only a sliver of what is
   * behind it, which for a preview is usually nothing recognisable. So the
   * view is worked out as if the viewer stood no further away than this:
   * from a distance they see a wide view, and close up it behaves like a real
   * window. `Infinity` gives a true window at every distance.
   */
  reach?: number;
  /**
   * What the window's surface is. `"glass"`, the default: the 360 picture still and sharp, seen as through a doorway
   * (the owner, 2026-12-16: "Can we go back to our original doors 360 images? I decided that i no longer like that
   * shader over the door images"; docs/backlog/doors-clear-again.md). `"water"`, asked for: what is behind is bent by
   * slow ripples, with a faint shimmer and a soft glow at the edge, calm until touched (`ripplePortal`), and finer,
   * deeper water over a soft picture (`PORTAL_SOFT_WATER`).
   */
  surface?: "water" | "glass";
  /**
   * What the texture is. `"pano"`, the default: a 360 panorama, seen as through a doorway. `"flat"`: a flat picture
   * or a door's own art, laid across the window as it is, for a world with no panorama.
   */
  picture?: "pano" | "flat";
  /**
   * Whether things may move, asked as it is drawn: the kit's own Motion setting (`controls.theme.motion`). Off, the
   * surface is still and a ripple is a brief brightening where it touched. Left out, the browser's own
   * reduced-motion preference.
   */
  motion?: () => boolean;
  /**
   * What shows under the water where there is no picture yet, or none at all (docs/plans/doors-come-to-be-seen.md,
   * "Every door is water at once"): a soft field of this colour, darker at the window's edges and lighter where the
   * arch glows. Left out, a dim blue. A picture fades up over it (`setPortalPicture`).
   */
  field?: THREE.ColorRepresentation;
}

/** How long a picture takes to fade up under a window's water, and back down, in seconds (`setPortalPicture`). */
export const PORTAL_PICTURE_FADE_S = 0.4;

/** How many ripples a window holds at once, and how long each takes to spread and fade, in seconds. */
export const PORTAL_WATER = { ripples: 8, rippleS: 2.5 } as const;
/**
 * On a window of water only (`surface: "water"`; glass, the default since 2026-12-16, has none): the deeper water over
 * a soft picture (`pano-soft`) with no full one over it (the owner, 2026-12-05: "can we make the
 * water shader more pronounced to hide the lower quality?", then "a smaller pattern so we can see the liquid and not
 * notice the blured 360 image so much"): fine ripples, three short wave trains crossing (each a fifth to a tenth of
 * the door's height), bending what is seen along their slope (`bend`, in the picture's own measure, at the most about
 * three times this), shading it with their rise and fall (`light`), and gathering light where the surface lies level
 * into thin lines curving round uneven cells, as at the bottom of a pool (`sparkle`). The eye goes to the liquid, not to the blur; the place still reads through it. Under reduced motion it
 * stands still, as strong.
 */
export const PORTAL_SOFT_WATER = { bend: 0.0045, light: 0.04, sparkle: 0.12 } as const;

/** What `ripplePortal` and `setPortalPicture` need of a window: kept beside the mesh it made. */
interface WaterHold {
  material: THREE.ShaderMaterial;
  clock: () => number;
  /** Where the window's surface lies in its own space, to take a point to its texture. */
  box: THREE.Box3;
  next: number;
  /** How much of its picture shows over its field: from `from` at `at` (its clock) to `to` over `s` seconds. */
  amount: { from: number; to: number; at: number; s: number };
  /** The same for its soft picture, which lies under the full one. */
  soft: { from: number; to: number; at: number; s: number };
  /** Whether its water may move, asked as it is drawn. */
  motion: () => boolean;
}
/** One texture for every window with no picture yet: it is never read, but a sampler wants one. */
let noPicture: THREE.DataTexture | null = null;
const blank = (): THREE.Texture => {
  if (!noPicture) {
    noPicture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    // Every window's: never given back with one.
    noPicture.userData.shared = true;
    noPicture.needsUpdate = true;
  }
  return noPicture;
};
/** How much of a window's picture (or its soft one) shows now, 0 to 1, eased. */
const fadeNow = (hold: WaterHold, a: WaterHold["amount"]): number => {
  const k = a.s <= 0 ? 1 : THREE.MathUtils.clamp((hold.clock() - a.at) / a.s, 0, 1);
  const e = k * k * (3 - 2 * k);
  return a.from + (a.to - a.from) * e;
};
const amountNow = (hold: WaterHold): number => fadeNow(hold, hold.amount);

/**
 * Give a window its picture, or take it away (null): it fades up under the water over `fade` seconds (default
 * `PORTAL_PICTURE_FADE_S`), and back down; 0 is at once. `layer: "soft"` is the small, soft picture (`pano-soft`),
 * which lies under the full one: the full one fades in over it, and back down to it. The texture stays the caller's.
 * Nothing happens on a mesh that isn't a window.
 */
export function setPortalPicture(window: THREE.Object3D, pano: THREE.Texture | null, o: { fade?: number; layer?: "full" | "soft" } = {}): void {
  const hold = waters.get(window);
  if (!hold) return;
  const fade = Math.max(0, o.fade ?? PORTAL_PICTURE_FADE_S);
  const soft = o.layer === "soft";
  const which = soft ? hold.soft : hold.amount;
  const uniform = soft ? hold.material.uniforms.soft! : hold.material.uniforms.pano!;
  const now = fadeNow(hold, which);
  if (pano) uniform.value = pano;
  const next = { from: now, to: pano ? 1 : 0, at: hold.clock(), s: fade };
  if (soft) hold.soft = next;
  else hold.amount = next;
  // Gone at once: nothing of the old picture is read again.
  if (!pano && fade === 0) {
    uniform.value = blank();
    if (hold.material.uniforms.water!.value < 0.5)
      for (const r of hold.material.uniforms.ripples!.value as THREE.Vector4[]) r.w = 0;
  }
  hold.material.uniforms.amount!.value = amountNow(hold);
  hold.material.uniforms.softAmount!.value = fadeNow(hold, hold.soft);
}

/**
 * How much of a window's picture shows now, 0 (its field, or its soft picture, alone) to 1, or of its soft picture
 * (`layer: "soft"`): for tests and trials. Null for a mesh that isn't a window.
 */
export function portalPictureShown(window: THREE.Object3D, layer: "full" | "soft" = "full"): number | null {
  const hold = waters.get(window);
  return hold ? fadeNow(hold, layer === "soft" ? hold.soft : hold.amount) : null;
}
const waters = new WeakMap<THREE.Object3D, WaterHold>();

/**
 * A ripple on a portal window, from the point nearest `at` (a point in the world): rings that spread from there and
 * fade over `PORTAL_WATER.rippleS`. `strength` scales them (1 for someone walking through). Under reduced motion it
 * is a brief brightening where it touched. Nothing happens on a window of glass, or a mesh that isn't a window.
 */
export function ripplePortal(window: THREE.Object3D, at: THREE.Vector3, strength = 1): void {
  const hold = waters.get(window);
  if (!hold || hold.material.uniforms.water!.value < 0.5) return;
  impulse(window, hold, at, strength);
}

/** A confirmed passage through this particular pane. Ordinary water touches never disturb glass. */
export function glassPassage(window: THREE.Object3D, at: THREE.Vector3, motion = true): void {
  const hold = waters.get(window);
  if (!hold || hold.material.uniforms.water!.value > 0.5 || !Number.isFinite(at.x + at.y + at.z)) return;
  impulse(window, hold, at, motion && hold.motion() ? 1 : 0.25);
}

function impulse(window: THREE.Object3D, hold: WaterHold, at: THREE.Vector3, strength: number): void {
  window.updateWorldMatrix(true, false);
  const local = window.worldToLocal(at.clone());
  const { min, max } = hold.box;
  const u = THREE.MathUtils.clamp((local.x - min.x) / Math.max(1e-6, max.x - min.x), 0, 1);
  const v = THREE.MathUtils.clamp((local.y - min.y) / Math.max(1e-6, max.y - min.y), 0, 1);
  if (hold.material.uniforms.water!.value < 0.5) {
    const scale = new THREE.Vector3().setFromMatrixScale(window.matrixWorld);
    const h = Math.max(1e-6, (max.y - min.y) * scale.y);
    hold.material.uniforms.paneHeight!.value = h;
    hold.material.uniforms.aspect!.value = (max.x - min.x) * scale.x / h;
  }
  const slots = hold.material.uniforms.ripples!.value as THREE.Vector4[];
  slots[hold.next % PORTAL_WATER.ripples]!.set(u, v, hold.clock(), Math.max(0, Math.min(3, strength)));
  hold.next++;
}

/** The body of a portal window's fragment shader, shared by its own and the batch's (`windowFragment`). */
const WINDOW_BODY = `      void main(){
        WINDOW_LOCALS
        if (useMask > 0.5 && texture2D(mask, vUv).a < 0.5) discard;
        // The water: slow crossing swells, and the rings of each ripple, as a small bend of where the picture is read.
        vec2 bend = vec2(0.0);
        float light = 0.0;
        // Light added, not multiplied: a ripple shows on a dark picture as well as a bright one.
        float glint = 0.0;
        if (water > 0.5) {
          vec2 p = vec2(vUv.x * aspect, vUv.y);
          // Calm until touched: a slow swell, and a faint shimmer on it. Still water (reduced motion, or a door far down a
          // hall) has neither, and costs nothing for it.
          if (still < 0.5) {
            float t = time;
            bend += 0.0011 * vec2(sin(p.y * 7.0 + t * 0.6) + sin((p.x + p.y) * 4.5 - t * 0.45), sin(p.x * 6.0 - t * 0.5) + sin((p.x - p.y) * 4.0 + t * 0.35));
            light += 0.03 * sin(p.x * 11.0 + p.y * 7.0 + t * 0.9) * sin(p.y * 9.0 - t * 0.8);
          }
          // Over a soft picture with no full one over it, finer, stronger water (\`PORTAL_SOFT_WATER\`): three short wave
          // trains crossing at odd angles, each a little warped so they never fall in a grid. What is seen bends along
          // their slope, their rise and fall shades it, and their crests catch sparkles. Still under reduced motion.
          float deep = softAmount * (1.0 - amount);
          if (deep > 0.001) {
            float tt = still > 0.5 ? 0.0 : time;
            vec2 k1 = vec2(54.0, 21.0);
            vec2 k2 = vec2(-31.0, 47.0);
            vec2 k3 = vec2(13.0, -61.0);
            float f1 = dot(p, k1) + sin(p.y * 17.0 + tt * 0.9) * 1.3 + tt * 2.3;
            float f2 = dot(p, k2) + sin(p.x * 15.0 - tt * 0.7) * 1.3 - tt * 2.0;
            float f3 = dot(p, k3) + sin((p.x + p.y) * 11.0 + tt * 0.6) * 1.1 + tt * 1.7;
            float h = (sin(f1) + sin(f2) + sin(f3)) / 3.0;
            vec2 slope = (k1 * cos(f1) / length(k1) + k2 * cos(f2) / length(k2) + k3 * cos(f3) / length(k3));
            bend += deep * ${PORTAL_SOFT_WATER.bend} * slope;
            light += deep * ${PORTAL_SOFT_WATER.light} * h;
            // Light gathered where the surface is level between its rises (h near nothing), as at the bottom of a pool: thin
            // bright lines that curve round uneven cells, brighter in some places than others.
            float level = 1.0 - min(1.0, abs(h) * 2.2);
            level *= level; level *= level; level *= level;
            float patchy = 0.55 + 0.45 * sin(p.x * 5.0 + p.y * 3.0 + tt * 0.4);
            glint += deep * ${PORTAL_SOFT_WATER.sparkle} * level * patchy;
          }
          // The ripples, only while one is spreading (said from the mesh as it is drawn): nothing to work out otherwise.
          if (rippling > 0.5) for (int i = 0; i < ${PORTAL_WATER.ripples}; i++) {
            vec4 r = ripples[i];
            float age = time - r.z;
            if (age < 0.0 || age > rippleS || r.w <= 0.0) continue;
            vec2 d = p - vec2(r.x * aspect, r.y);
            float dist = length(d);
            float fade = (1.0 - age / rippleS) * min(r.w, 1.5);
            if (still > 0.5) {
              // Under reduced motion: a brief brightening where it touched, and nothing moves.
              // Gentle: light added to a dark picture shows strongly once it is made sRGB.
              glint += 0.05 * fade * exp(-dist * dist * 70.0);
              continue;
            }
            float front = dist - age * 0.45;
            // Two or three rings at the front, bending what is behind more than lighting it.
            float ring = sin(front * 40.0) * exp(-front * front * 160.0) * fade;
            bend += (dist > 1e-4 ? d / dist : vec2(0.0)) * ring * 0.025;
            light += ring * 0.06;
            glint += max(ring, 0.0) * 0.05;
          }
        } else if (rippling > 0.5) {
          for (int i = 0; i < ${PORTAL_WATER.ripples}; i++) {
            vec4 r = ripples[i];
            float age = time - r.z;
            if (r.w <= 0.0 || age < 0.0 || age >= rippleS) continue;
            vec2 d = (vUv - r.xy) * vec2(aspect, 1.) * paneHeight;
            float dist = length(d);
            float fade = 1. - age / rippleS;
            if (still > .5 || r.w < .5) {
              glint += .05 * fade * (1. - smoothstep(0., .22, dist));
            } else {
              float front = dist - age * 1.6;
              float wave = fade * (1. - smoothstep(.0, .045, abs(front)) +
                .28 * (1. - smoothstep(.0, .036, abs(front + .115))));
              glint += .37 * wave;
              bend += .012 * wave * d / max(.001, dist);
            }
          }
        }
        // Under the water before any picture: a soft field of the door's own colour, dim at the foot and the sides and
        // lighter towards the top of the arch, bent by the same water so it reads as depth, not paint.
        vec2 q = vUv + bend * 6.0;
        vec3 under = field * (0.28 + 0.5 * smoothstep(0.0, 1.0, q.y) * (1.0 - 0.6 * abs(q.x - 0.5)));
        vec3 colour = under;
        // Its pictures: the small soft one over the field, and the full one over that. Neither is read where it
        // doesn't show, and the soft one isn't where the full one covers it.
        if (amount > 0.001 || softAmount > 0.001) {
          vec2 at;
          if (flatPicture > 0.5) {
            at = clamp(vUv + bend, 0.0, 1.0);
          } else {
            vec3 eye = cameraPosition;
            if (reach > 0.0) {
              vec3 away = cameraPosition - center;
              eye = center + away * (reach / (length(away) + reach));
            }
            vec3 dir = normalize(toLocal * (vWorld - eye));
            float lon = atan(dir.x, -dir.z);
            float lat = asin(clamp(dir.y, -1.0, 1.0));
            at = vec2(lon / 6.283185307179586 + 0.5, lat / 3.141592653589793 + 0.5) + bend;
          }
          if (softAmount > 0.001 && amount < 0.999) colour = mix(colour, SOFT(at).rgb, softAmount);
          if (amount > 0.001) colour = mix(colour, PANO(at).rgb, amount);
        }
        if (water > 0.5) {
          // A soft glow at the edge: the arch, where there is one, else the window's own border.
          float edge;
          if (useMask > 0.5) {
            // One read of the mask, blurred by reading a smaller copy of it: lower just inside its edge.
            edge = 1.0 - smoothstep(0.55, 1.0, texture2D(mask, vUv, 3.0).a);
          } else {
            vec2 m = min(vUv, 1.0 - vUv);
            edge = 1.0 - smoothstep(0.0, 0.06, min(m.x * aspect, m.y));
          }
          colour = colour * (1.0 + light) + vec3(0.55, 0.8, 1.0) * (edge * 0.4 + max(light, 0.0) * 0.2 + glint);
        }
        if (water < .5) colour += vec3(.42, .74, 1.) * glint;
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`;

/**
 * A portal window's fragment shader: its own (`batched` false), with its uniforms, or the batch's (window-batch.ts),
 * where what is a window's own comes from its instance (`v…` varyings), its soft picture is a layer of one texture
 * array, and there is no full picture and no ripple (a window showing either draws itself). One body, so both draw
 * the same water.
 */
export function windowFragment(batched: boolean): string {
  const own = `uniform sampler2D pano; uniform float amount; uniform sampler2D soft; uniform float softAmount; uniform vec3 field; uniform sampler2D mask; uniform float useMask; uniform mat3 toLocal; uniform vec3 center; uniform float reach;
      uniform float paneHeight; uniform float flatPicture; uniform float water; uniform float still; uniform float time; uniform float aspect; uniform float rippleS; uniform float rippling;
      uniform vec4 ripples[${PORTAL_WATER.ripples}];
      varying vec3 vWorld; varying vec2 vUv;
      #define SOFT(at) texture2D(soft, at)
      #define PANO(at) texture2D(pano, at)
      #define WINDOW_LOCALS
`;
  const shared = `uniform sampler2D mask; uniform float useMask; uniform sampler2DArray softs; uniform float rippleS;
      uniform vec4 ripples[${PORTAL_WATER.ripples}];
      varying vec3 vWorld; varying vec2 vUv; flat varying vec4 vLook; flat varying vec4 vState; flat varying vec3 vField; flat varying vec3 vCenter; flat varying mat3 vToLocal;
      #define SOFT(at) texture(softs, vec3(at, vState.z))
      #define PANO(at) vec4(0.0)
      #define WINDOW_LOCALS float paneHeight = 1.; float aspect = vLook.x; float reach = vLook.y; float flatPicture = vLook.z; float water = vLook.w; float time = vState.x; float still = vState.y; float softAmount = vState.w; float amount = 0.0; float rippling = 0.0; vec3 field = vField; vec3 center = vCenter; mat3 toLocal = vToLocal;
`;
  return `${batched ? shared : own}${WINDOW_BODY}`;
}

/**
 * A window into a panorama: the mesh shows the part of the destination that
 * lies behind it from where the viewer stands, so the view shifts as they
 * move, like looking through a doorway. The mesh's local -Z is "into" the
 * destination and lines up with the centre of the panorama. Its surface is
 * glass unless asked for water (`surface`), and a flat picture can be shown
 * instead of a panorama (`picture`).
 *
 * One material and one pass; its time is kept by the mesh itself as it is
 * drawn, so no world has to tick it.
 */
export function createPortalWindow(geometry: THREE.BufferGeometry, pano: THREE.Texture | null, opts: PortalWindowOptions = {}): THREE.Mesh {
  const reach = opts.reach ?? 1.5;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!.clone();
  const aspect = (box.max.x - box.min.x) / Math.max(1e-6, box.max.y - box.min.y);
  // Glass unless water is asked for (docs/backlog/doors-clear-again.md).
  const water = opts.surface === "water";
  const motion = opts.motion ?? (() => !prefersReducedMotion());
  const material = new THREE.ShaderMaterial({
    uniforms: {
      pano: { value: pano ?? blank() },
      amount: { value: pano ? 1 : 0 },
      soft: { value: blank() },
      softAmount: { value: 0 },
      field: { value: new THREE.Color(opts.field ?? 0x1d3a52) },
      mask: { value: opts.mask ?? null },
      useMask: { value: opts.mask ? 1 : 0 },
      toLocal: { value: new THREE.Matrix3() },
      center: { value: new THREE.Vector3() },
      reach: { value: Number.isFinite(reach) ? reach : 0 },
      flatPicture: { value: opts.picture === "flat" ? 1 : 0 },
      water: { value: water ? 1 : 0 },
      still: { value: 0 },
      time: { value: 0 },
      aspect: { value: aspect },
      paneHeight: { value: 1 },
      rippleS: { value: water ? PORTAL_WATER.rippleS : 0.8 },
      rippling: { value: 0 },
      ripples: { value: Array.from({ length: PORTAL_WATER.ripples }, () => new THREE.Vector4(0, 0, -1e4, 0)) },
    },
    vertexShader: `varying vec3 vWorld; varying vec2 vUv;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: windowFragment(false),
    side: THREE.DoubleSide,
  });
  // Hidden while the shared draw draws it (window-batch.ts): three passes over it then.
  const mesh = skipWhileHidden(new THREE.Mesh(geometry, material));
  const rotation = new THREE.Matrix4();
  // Its own clock, from when it was made: small numbers keep the water smooth however long a world stays open.
  const born = performance.now();
  const clock = () => (performance.now() - born) / 1000;
  const hold: WaterHold = { material, clock, box, next: 0, amount: { from: pano ? 1 : 0, to: pano ? 1 : 0, at: 0, s: 0 }, soft: { from: 0, to: 0, at: 0, s: 0 }, motion };
  waters.set(mesh, hold);
  mesh.onBeforeRender = (renderer, scene) => {
    windowDrawn?.(renderer, scene, mesh);
    material.uniforms.amount!.value = amountNow(hold);
    material.uniforms.softAmount!.value = fadeNow(hold, hold.soft);
    rotation.extractRotation(mesh.matrixWorld);
    (material.uniforms.toLocal!.value as THREE.Matrix3).setFromMatrix4(rotation).invert();
    (material.uniforms.center!.value as THREE.Vector3).setFromMatrixPosition(mesh.matrixWorld);
    const now = clock();
    material.uniforms.time!.value = now;
    material.uniforms.still!.value = motion() ? 0 : 1;
    material.uniforms.rippling!.value = ripplingAt(hold, now) ? 1 : 0;
  };
  return mesh;
}

/** Whether a ripple is spreading on a window now. */
const ripplingAt = (hold: WaterHold, now: number): boolean =>
  (hold.material.uniforms.ripples!.value as THREE.Vector4[]).some((r) => r.w > 0 && now - r.z >= 0 && now - r.z <= hold.material.uniforms.rippleS!.value);

type WindowDrawn = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, window: THREE.Mesh) => void;
let windowDrawn: WindowDrawn | null = null;
/** For the windows' shared draw (window-batch.ts): told each time a window draws itself, and in which scene. */
export function whenWindowDrawn(fn: WindowDrawn): void {
  windowDrawn = fn;
}

/** What a window shows now, for the windows' shared draw (window-batch.ts). Null for a mesh that isn't a window. */
export interface PortalWindowNow {
  material: THREE.ShaderMaterial;
  /** Its full picture, shown or still fading: 0 only where none is, nor is coming or going. */
  full: number;
  soft: THREE.Texture | null;
  softAmount: number;
  time: number;
  still: boolean;
  rippling: boolean;
}
/** Whether this is a window `createPortalWindow` made. */
export const isPortalWindow = (o: THREE.Object3D): o is THREE.Mesh => waters.has(o);
export function portalWindowNow(window: THREE.Object3D): PortalWindowNow | null {
  const hold = waters.get(window);
  if (!hold) return null;
  const time = hold.clock();
  const softAmount = fadeNow(hold, hold.soft);
  const soft = hold.material.uniforms.soft!.value as THREE.Texture;
  return {
    material: hold.material,
    full: Math.max(amountNow(hold), hold.amount.to),
    soft: soft === noPicture ? null : soft,
    softAmount,
    time,
    still: !hold.motion(),
    rippling: ripplingAt(hold, time),
  };
}

/** The scene a world's rig stands in: what its first frame draws. */
function sceneOf(rig: THREE.Object3D): THREE.Object3D {
  let root = rig;
  while (root.parent) root = root.parent;
  return root;
}

export async function addViewControls(
  controls: Controls,
  d: {
    renderer: THREE.WebGLRenderer;
    rig: THREE.Object3D;
    camera: THREE.Camera;
    hud?: { setHidden(hidden: boolean): void };
    onState?: (state: string) => void;
    /**
     * The visitor left a headset session to come here (`arrival.read().context?.immersive`,
     * or however a client knows). They are offered the way back in before anything else.
     */
    arrived?: { title: string };
    /**
     * The offer above has gone up, or been answered. `false` also comes whenever a session starts with no offer up
     * (one asked for at once on arrival, `arriveImmersive`, or a grant), so a world holding its doors for the offer
     * (`crossing.arrive({ hold })`) lets them open: a visitor back in VR is waiting on nothing.
     */
    onOffer?: (showing: boolean) => void;
    /**
     * The visitor's state as they leave to say who they are (in a room, their microphone on, moving the intense
     * way), so they come back as they left. The headset session is added here.
     */
    leaving?: (to: { title: string; address: string }) => GoOptions | Promise<GoOptions>;
    /** False for a world that sets its camera's width itself, and so applies the visitor's own (`watchFov`, `visitorFov`). */
    fov?: boolean;
    /** Share a monitor with world controls, or opt out in a custom render pipeline. */
    monitor?: PerformanceMonitor | false;
    /** A session carried through a door was turned to face the room, by this many degrees (`faceAsMeant`). */
    onFaced?: (degrees: number) => void;
    /** "Comment to an agent" (comment-tool.ts): in every world unless this is false. Or what the world says of itself in one. */
    comments?: false | CommentToolWorld;
    /**
     * When this world says it is ready, for what the kit fetches afterwards (late.ts). Unless said, that waits until
     * the page has loaded and has drawn in peace for a few seconds.
     */
    settled?: PromiseLike<unknown>;
  },
): Promise<boolean> {
  // The latest, always: a visitor is told when the world has been updated since they opened it, and is given it
  // at once on coming back to the tab with nothing in hand (ui/fresh.ts). In every world, since every world has these.
  sayInVr(controls, () => d.renderer.xr.isPresenting);
  if (!controls.has("fresh")) controls.add(freshAction(controls, { busy: () => d.renderer.xr.isPresenting }));
  // A save set aside because another device had gone on too: the way back to it (saves.ts).
  addSavesControls(controls, { presenting: () => d.renderer.xr.isPresenting });
  // What goes wrong here, kept on the visitor's device for them to read or copy from Help (world-log.ts).
  if (startWorldLog(d.renderer, controls)) noteWorld("open", { step: "menu", result: "ok", ms: performance.now() });
  // How long this arrival takes, from the page's start to its first pictures (arrival-time.ts).
  timeArrival(d.renderer, sceneOf(d.rig), d.camera);
  const xr = navigator.xr;
  // The headset meter, only where the address asks for it (`?meter`; core's meter.ts): one measured run per session.
  const meter = startMeter({
    label: () => controls.view().title || location.hostname,
    kit: KIT_VERSION,
    stats: () => d.renderer.info.render,
    gl: d.renderer.getContext(),
  });
  let supported = false;
  const presenting = () => d.renderer.xr.isPresenting;
  // VR's key is there before the browser has answered, faint, where a yes is to be expected (vr-place.ts): so the keys
  // after it keep their places and numbers.
  let vrAnswered = false;
  const vrHeld = vrExpected(xr);
  controls.add({
    id: "vr",
    section: "view",
    icon: "vr",
    tone: "primary",
    hotbar: true,
    hidden: () => (vrAnswered ? !supported : !vrHeld),
    faint: () => !vrAnswered,
    label: () => (presenting() ? "Leave VR" : "Enter VR"),
    short: "VR",
    act: async () => {
      if (!vrAnswered) return controls.say("Still looking for your headset. Press VR again in a moment.");
      if (presenting()) return void (await d.renderer.xr.getSession()?.end());
      // Pressed in a menu drawn by the page above: it takes one more press, in this page.
      if (!pressedHere()) return launch();
      await enter();
    },
  });
  try {
    supported = xr ? await xr.isSessionSupported("immersive-vr") : false;
    if (xr) keepVrAnswer(supported);
  } catch {
    /* stays false */
  }
  vrAnswered = true;
  const root = sceneOf(d.rig);
  if (d.monitor !== false && (d.monitor || root instanceof THREE.Scene)) {
    let menu = false;
    const monitor = d.monitor ?? createPerformanceMonitor(d.renderer, root as THREE.Scene, { blocked: () => menu });
    if (!d.monitor) controls.onSignal((name) => {
      if (name === "menuOpen" || name === "menuClose") menu = name === "menuOpen";
    });
    addPerformanceControl(controls, d.renderer, monitor);
  }
  // The Docents here are seen through this view: their size on its screen chooses their mesh (docent.ts, DOCENT_MESH).
  watchDocentView(d.renderer, d.camera);
  d.renderer.xr.addEventListener("sessionstart", () => d.hud?.setHidden(true));
  d.renderer.xr.addEventListener("sessionend", () => d.hud?.setHidden(false));
  // Point at a spot or draw, say a few words, and lay them ready for one's own agents (comment-row.ts, comment-tool.ts).
  const comments = d.comments === false || controls.has("comment") ? null : addCommentRows(controls, { ...d.comments, renderer: d.renderer, rig: d.rig, camera: d.camera, scene: () => sceneOf(d.rig) }, d.settled ? { after: d.settled } : {});
  let offer: HeadsetOffer | null = null;
  const answered = () => {
    if (!offer) return;
    offer.remove();
    offer = null;
    d.onOffer?.(false);
  };
  // What every session is asked for: the kit's own features, and any the world added (`sessionFeatures`, arrive.ts),
  // read at each ask, so features added after these controls were set up are asked for too.
  const init = () => sessionInit();
  /** How many frames a carried session waits for the head's pose before it is let be. */
  const FACE_FRAMES = 90;
  /**
   * A session carried through a door keeps the way the visitor faced in the world before, so they could arrive
   * looking at the wall behind the arrival place (docs/backlog/arrive-facing-the-room.md). On its first frame with the
   * head's pose, the rig is turned about the head by the head's yaw, once: the room ahead, the door behind.
   */
  const faceRoom = (session: XRSession) => {
    let frames = 0;
    const look = (_t: number, frame: XRFrame) => {
      const space = d.renderer.xr.getReferenceSpace();
      const pose = space ? frame.getViewerPose(space) : null;
      if (pose) return void d.onFaced?.(faceAsMeant(d.rig, pose.transform));
      if (++frames < FACE_FRAMES) session.requestAnimationFrame(look);
    };
    session.requestAnimationFrame(look);
  };
  const begin = async (session: XRSession, carried = false, held = false) => {
    // A session held since arriving (`arriveImmersive`) still shows the kit's quiet room, "Arriving at …": the world's
    // programs are made behind it, before three takes the session, not inside the world's first frame there (warm.ts:
    // 260 to 420 ms of compiling in that frame on BitPortal's Cyberspace arrival). Before the sources are listened for
    // below, so any the session says it added meanwhile are said to three after. Ended meanwhile, it is let go.
    if (held) {
      let over = false;
      const gone = () => void (over = true);
      session.addEventListener("end", gone);
      await warmPrograms(d.renderer, sceneOf(d.rig), d.camera);
      session.removeEventListener("end", gone);
      if (over) return;
    }
    if (carried) arrivedInSession(session);
    // While the headset's own keyboard or menu is in front, no press reaches the world: heard before three hears it.
    keepHandsOff(session);
    comments?.watch(session);
    meter?.watch(session);
    // The sources the session says it added while three takes it over, three hears too: only the others are said again.
    const heard = new Set<XRInputSource>();
    const hear = (e: Event) => void (e as XRInputSourcesChangeEvent).added?.forEach((s) => heard.add(s));
    session.addEventListener("inputsourceschange", hear);
    try {
      await d.renderer.xr.setSession(session);
    } finally {
      session.removeEventListener("inputsourceschange", hear);
    }
    sayInputSources(session, heard);
    if (carried) faceRoom(session);
    d.onState?.("presenting");
    session.addEventListener("end", () => {
      d.onState?.("ended");
      setTimeout(propose, 0);
    });
    // In VR, nothing is waiting on an offer: one up is answered, and where none ever went up (the session asked for at
    // once on arrival, or granted), that is said too, or the Airlock's doors stay held for it (the owner's Quest 3S,
    // 2026-12-15: "all doors not opening at the Airlock").
    if (offer) answered();
    else d.onOffer?.(false);
  };
  // This page's own press across its view, "Launch", for a visitor who pressed "Enter VR" somewhere a browser
  // doesn't count as this page: the menu their client draws above it (protocol/02-doors.md, "The client has the
  // menu"). The same screen a visitor who left a headset to come here is shown.
  const launch = () => {
    if (offer || presenting() || !supported) return;
    offer = offerHeadset(controls.view().title, () => void enter(), answered, { asked: true });
    d.onOffer?.(true);
  };
  /** Whether a press just made counts as a press in this page. Where a browser can't say, it is taken to. */
  const pressedHere = (): boolean => (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive !== false;
  let entering = false;
  const enter = async (carried = false) => {
    if (presenting() || entering) return;
    entering = true;
    try {
      // A session asked for the moment the world began (`arriveImmersive`, arrive.ts) is taken over, never asked
      // for again: the browser gives one at a time. Refused, or ended before now, it is asked for as before.
      const held = takeArrival();
      const arrived = held ? await held : null;
      if (arrived) return void (await begin(arrived, true, true));
      await begin(await xr!.requestSession("immersive-vr", init()), carried);
    } catch (err) {
      d.onState?.(`error: ${err instanceof Error ? err.message : String(err)}`);
      // The offer says so itself, and takes the next press. A browser that refused for want of a press in this
      // page (the press was on a menu drawn above it) is asked again at one: "Launch". Anywhere else, they are told.
      if (offer) offer.failed();
      else if (err instanceof Error && err.name === "SecurityError") launch();
      else controls.say("Couldn't start VR on this device.");
    } finally {
      entering = false;
    }
  };
  // Some headsets' browsers have a control of their own for starting a session, beside the address. It is given
  // this world to start, now and each time a session ends: so that way in is in the same place whatever a world
  // looks like, and needs nothing on the page to be aimed at.
  const propose = () => {
    const offers = xr as unknown as { offerSession?: (mode: string, init: object) => Promise<XRSession> } | undefined;
    if (!supported || presenting() || typeof offers?.offerSession !== "function") return;
    try {
      offers.offerSession("immersive-vr", init()).then(
        (session) => void begin(session).catch(() => {}),
        () => {},
      );
    } catch {
      /* not offered here */
    }
  };
  // Asked for already, before the world was built (`arriveImmersive`): taken over now, before the grant is heard here,
  // so it is never asked for twice. Refused, or ended before now, the visitor is offered the way in as before.
  const arriving = takeArrival();
  if (arriving) {
    entering = true;
    void arriving
      .then((session) => (session && !presenting() ? begin(session, true, true) : undefined))
      .catch((err: unknown) => d.onState?.(`error: ${err instanceof Error ? err.message : String(err)}`))
      .finally(() => {
        entering = false;
        if (presenting()) return;
        propose();
        if (supported && d.arrived && !offer) {
          offer = offerHeadset(d.arrived.title, () => void enter(), answered);
          d.onOffer?.(true);
        }
      });
  }
  // Where a browser lets a headset session carry on from the page before, it says so, and nothing need be asked
  // at all. Few do, and none between two sites: everywhere else, nothing happens. A browser may say so again on this
  // page (BitBrowser, when a sign-in window it opened in VR closes): then it is as if Enter VR were pressed, facing
  // as they were. `enter` does nothing while a session is on.
  whenSessionGranted((again) => void enter(!again));
  if (!arriving) propose();
  // Out of VR for a moment, for BitLogin's own screens, and back in one press (ui/vr-aside.ts).
  const title = () => controls.view().title || "this world";
  const back = (waiting: Promise<void>) => {
    if (!supported) return;
    answered();
    offer = offerHeadset(title(), () => void enter(), answered, { back: true, waiting });
    d.onOffer?.(true);
  };
  // A world that moved says once what stayed at its old address (carried.ts).
  sayWhatStayed(controls);
  hostVrAside(controls, {
    presenting,
    end: async () => {
      await d.renderer.xr.getSession()?.end();
    },
    back,
    openFromHere: (open) => {
      answered();
      offer = offerHeadset(
        title(),
        () => {
          const opened = open();
          if (opened.shown) back(opened.gone);
          else offer?.failed();
        },
        answered,
        { open: true },
      );
      d.onOffer?.(true);
    },
  });
  if (supported && d.arrived && !presenting() && !arriving) {
    offer = offerHeadset(d.arrived.title, () => void enter(), answered);
    d.onOffer?.(true);
  }
  controls.add(
    { id: "turn", section: "view", icon: "turn", label: "Turn around", act: () => turnVisitor(d.rig, d.camera, 180) },
    fullscreenAction(controls, presenting),
  );
  // How fast the view turns under their hand, and how wide they see at a desk: theirs, and the same in every world.
  addDeskControls(controls, { presenting });
  // The camera is kept as wide as they asked. A world that fits its own view to the window keeps its own watch.
  if (d.fov !== false && (d.camera as THREE.PerspectiveCamera).isPerspectiveCamera) watchFov(d.camera as THREE.PerspectiveCamera, { presenting });
  // Who they are here, and the way to sign in: their own client's to ask, so this leaves for it and comes back
  // (ui/identity.ts). A world that has put its own control there keeps it, and a place with no client to go back
  // to (a client's own room, a world opened by itself with no Airlock named) has none.
  // Who they are and how they look are offered only towards a client on a site this page names (`identityHost`): the
  // figure and identity rows hide themselves for any other. The page's own sign-in is offered whatever brought them.
  const leaving: Leaving = async (to) => ({ ...(await d.leaving?.(to)), xrSession: d.renderer.xr.getSession() });
  // Their agents: their own client's to show, over this world where the browser can, else in its room and back (ui/agents-row.ts).
  if (!controls.has("agents") && portal.airlockFor() !== null) controls.add(agentsAction(controls, leaving));
  if (!controls.has("identity") && portal.airlockFor() !== null) {
    controls.addSection(identitySection());
    // In the You tab's order (docs/backlog/you-menu-overhaul.md): the one next step and the other ways under it, then
    // their things, each with its own icon, then how they look.
    const xr = { presenting: () => d.renderer.xr.isPresenting };
    controls.add(
      signerAction(controls, xr),
      otherSignInAction(controls, xr),
      keepGuestAction(controls, xr),
      switchAccountAction(controls, xr),
      accountAction(controls, xr),
      filesAction(controls, xr),
      libraryAction(controls, xr),
      walletAction(controls, xr),
      figureAction(controls, leaving),
      identityAction(controls, leaving),
    );
    // BitLogin inside VR, where the visitor chose it (ui/vr-way.ts): its questions, drawn here, flat and in a headset.
    // And its wallet and Files, where the visitor chose them (ui/vr-wallet.ts): the one way, as a place of its own adds them.
    addVrWayControls(controls, { presenting: () => d.renderer.xr.isPresenting });
  }
  // Leaving fullscreen with the browser's own key changes what the control should say.
  document.addEventListener("fullscreenchange", () => controls.setTarget(""));
  controls.addSection({
    id: "view",
    label: "View",
    icon: "vr",
    note: supported ? "In a headset, raise your wrist or select the small Menu button low in front of you to reach these controls." : "This device can't enter VR. Everything here works without it.",
  });
  return supported;
}

export { createFigure, type Figure, type FigureFacts, type FigureStyle } from "./figure.js";
export { addLookEditor, createLookPreview, LOOK_BESIDE_GAP, type LookBeside, type LookEditorOptions, type LookHats, type LookPreview, type WornHat } from "./look-editor.js";
export { createDocent, DOCENT_LIMITS, DOCENT_MESH, DOCENT_SPEAKING, DOCENT_STANDING_EYES, docentMeshBySize, type DocentDesignation, type DocentFigure, type DocentMoves, type DocentOptions } from "./docent.js";
export { shareSkeletons } from "./skeletons.js";
export { skipWhileHidden } from "./hidden-skip.js";
export { keepStill, STILL_CHECK_EVERY, type KeptStill } from "./still.js";
export { floorIsClear, type FloorClearOptions } from "./floor-clear.js";
export { PERSON_FACES } from "./docent-screens.js";
export { heldModelOn, type HeldModel, type HeldSide } from "./held-hands.js";
export { heldInPalm, heldTurn, holdInHand, howHeld, mirroredGrip, palmOnGrip, HELD_CLOSED, HELD_ONE_HAND, type HowHeld, type HeldCarry, type HeldClose, type HeldGrip } from "./held.js";
export { HELD_HOLD, HELD_HOLD_SHOULDER, HELD_HOLD_TOUCH, HELD_NUDGE_MOST, HELD_SMALLEST, clearParts, partOnView, type HeldCover, type HeldPart, type ViewHold } from "./held-view.js";
export { drawnOver, HELD_OVER, isDrawnOver } from "./held-over.js";
export { addViewCover, viewCovers, type ViewBox } from "./view-covers.js";
export { createTouchPad, PAD_SIZES, RUN_PAST, STICK_REST, type PadButtons, type TouchPad } from "./touch-pad.js";
export { BRISK, closerFov, createBrisk, createBriskBody, createBriskWalk, createBriskZoom, briskPace, briskPress, briskWant, CTRL_W_WORDS, moveInParts, tellOfCtrlW, type Brisk, type BriskBody, type BriskGround, type BriskHeld, type BriskOptions, type Feel } from "./brisk.js";
export { createCrouch, CROUCH_DROP, CROUCH_EASE_S, CROUCH_PACE, type Crouch } from "./crouch.js";
export { createDoorHall, hallMayShow, hallPicturesInfo, HALL_DOORS_MOST, HALL_GATES_KEPT, HALL_WALL_X, HALL_WALLS_PAST_END, HALL_PICTURE_SIZE, HALL_PICTURES_KEPT, HALL_PICTURES_MOST, HALL_WORDS, type DoorHall, type DoorHallOptions, type HallDevice, type HallDoor, type HallPage } from "./door-hall.js";
export { checkHallDoor, followHall, HALL_SECTION, SITE_CHECK_KEPT_MS, type FollowedHall, type HallChecked, type HallPageHooks } from "./follow-hall.js";
export { padMeanings } from "./ui/model.js";
export { createEarlyGrabs, type EarlyGrabs } from "./grab-early.js";
export { createXrInput, type Carried, type GrabOptions, type XrInput, type XrInputInfo, type XrInputOptions } from "./input.js";
export { createFrameGuard, FRAME_GUARD_SAYS, WORLD_PART_STOPPED, type FrameGuard } from "./frame-guard.js";
export { worldPlay, WORLD_BODIES_MOST, type WorldBody, type WorldLanded, type WorldPlay } from "./world-play.js";
export { handsOff, heardPad, keepHandsOff } from "./hands-off.js";
export { CASUAL_COMFORT, DEFAULT_COMFORT, INTENSE_COMFORT, isIntense, readPad, type Comfort, type PadState } from "./actions.js";
export { addPanelControls, createPanels, type Panel, type PanelButton, type PanelContent, type PanelInfo, type Panels, type PanelsOptions } from "./panels.js";
export { LIBRARY_LIMITS, PANEL_LIMITS, PANEL_LOOKS, type LibraryItem, type PanelLook, type PanelPlace, type PanelRecord, type PanelSource } from "./panel-store.js";
export { markReloaded } from "./reloaded.js";
export { createStay, goingToComeBack, markComingBack, STAY_BACK_SEC, wasRefreshed, type Stay, type Stood } from "./stay.js";
export { runningBuild, watchFresh, type Fresh, type FreshOptions } from "./fresh.js";
export { freshAction } from "./ui/fresh.js";
export { worldLog, type WorldLog } from "./world-log.js";
export { noteWorld } from "./noted.js";
export { arrivalWaits, onArrivalTimed, type ArrivalFigure } from "./arrival-time.js";
export { DebugLog, checkReport, checkSchema, describe as describeLog, forgetKept, readKept, type Report as LogReport, type Schema } from "./debug-log.js";
export { drawCauses, watchFrames } from "./debug-frames.js";
export { createDragLook, createStepPace, createStroll, dotsBetween, DOUBLE_TAP, DRAG_LOOK, dragTurn, FACE_RATE, LEVEL_RATE, levelled, TILT_LIMIT, KEY_TURN, PATH_MOST, reachOf, RUN, stepAlong, TAP_REACH, TOP_SPEED, WALK_SPEED, type StepPace, type Stroll } from "./stroll.js";
export { createFloorMarks, type FloorMarks } from "./floor-mark.js";
export { DOOR_REACH, DOOR_SPACING } from "./gate-size.js";
export { hyperspaceMaterial, leadsToMainPlace, mainDoorDetail, mainDoorFrameGeometry, MAIN_DOOR_HEIGHT, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_NEON, MAIN_DOOR_SCALE, MAIN_DOOR_SIGN_HEIGHT, MAIN_DOOR_SPRING, type MainDoorDetail } from "./main-door.js";
export { centrepieceSetting, mainDoorCandidates, mainDoorSetting, mainDoorSpot, mainDoorTries, MAIN_DOOR_ROOM, MAIN_DOOR_SPOTS, type Centrepiece, type MainDoorCandidate, type MainDoorSpot, type MainDoorSpotOptions, type MainDoorTry, type MainDoorWhy } from "./main-door-spot.js";
export { doorArcStep, doorRow, doorsOnArc, doorsTooClose, type DoorPlace } from "./door-layout.js";
export { addJump, createJump, JUMP_GRAVITY, JUMP_HEIGHT, JUMP_SPEED, type AddJumpOptions, type Jump } from "./jump.js";
export { viewScale } from "./sign.js";
export { arrivedSettings, arriveWith, currentSettings, reportSettings, type TravelSettings } from "./settings.js";
export { fullscreenState, fullscreenWaiting, prefersFullscreen, resumeFullscreen } from "./ui/fullscreen.js";
export { DOOR_STAYED, fromDoorway, stepOutOfDoor } from "./door-stayed.js";
/**
 * Run something each time the browser says a headset session may start with no press (`sessiongranted`, as a browser
 * that carries the session from one page to the next says it, and BitBrowser again when a sign-in window it opened
 * in VR closes): at once if it already has. The kit listens from the moment it is loaded, since the event comes
 * early, and for as long as the page lives; a page with its own way into VR (BitPortal's way home) calls this rather
 * than listening itself, so the event is never missed for having come first. Given `again`: false for the first word
 * on the page, true after. Returns how to stop. Starting a session while one is on is the caller's to skip.
 */
export { whenSessionGranted } from "./ui/headset.js";
export { arriveImmersive, arrivalTimes, pauseForStars, sayInputSources, sessionFeatures, sessionInit, starsHeld, STARS_TURN, takeArrival, ARRIVE_CARD, ARRIVE_SESSION_INIT, type ArriveImmersiveOptions, type ArrivalTimes } from "./arrive.js";
export { heldUntilWarm, holdUntilWarm, warmedInPieces, warmPrograms, WARM, type Warmed } from "./warm.js";
export { loadPicture, loadPictureDots, onPicturesChange, PICTURE_LIMITS, setShowsPictures, showsPictures } from "./picture.js";
export { addDeskControls, FOV_STEPS, LOOK_STEPS, lookScale, onDeskChange, setLookScale, setVisitorFov, visitorFov, watchFov } from "./desk.js";
export { agentsAction, AGENTS_ROW };
// "Comment to an agent" comes after the first picture (comment-row.ts): only its types are from here, its parts for a page
// with a card of its own from nswp-sdk/comments.
export type { CommentTool, CommentToolOptions, CommentToolWorld } from "./comment-tool.js";
export type { CommentChoice, CommentResult, CommentTarget } from "./comment-choice.js";
export { addSavesControls, byName, figureAction, hereAs, identityAction, identityHost, identitySection, identityWords, onHereAs, passWait, passWaitWords, type PassWait, seekPass, signerAction, signerNamed, signerWho, useWorldSigner, worldGate, worldPeople, worldPublish, worldSaves, worldSigner, youCard, type Leaving } from "./ui/identity.js";
export { addVrWayControls, VR_WAY_TABS, type VrWayControlsOptions } from "./ui/vr-way-controls.js";
export { OWN_PAGE_WORDS } from "./ui/vr-way.js";
export { addGateControls, createPaidGate, GATE_TIMES, type GateOffer, type GateReason, type GateSigner, type GateState, type PaidGate, type PaidGateOptions } from "./front-room.js";
export { createSaves, OTHER_SAVES, SAVE_NEWS, type OtherSave, type Saved, type SaveResult, type Saves, type SavesOptions } from "./saves.js";
export { foundRelays, publishBacked, queryBacked, relayBackup } from "./relay-book.js";
export { handOverSaves, type HandedSaves, type MayGo, publishWithRoom, savesOwed } from "./relay-room.js";
export type { CommentSent, CommentToSend } from "./spatial-comment.js";
export { createScores, type ScoreHand, type Scores, type ScoresOptions } from "./scores.js";
export { addScoreControls, type Scoring, type ScoringOptions } from "./scoring.js";
export { createItems, fitToSize, ITEM_BUDGET, onItemsChange, overHatLimits, setShowsItems, showsItems, withinBudget, type Items, type ItemsOptions, type Worn } from "./items.js";
export { ADD_REFUSED, createBag, type Bag, type BagHand, type BagOptions, type BagResult } from "./bag.js";
export { offerItemFor, worldBagAdd, type WorldBagAdd } from "./bag-add.js";
export { createItemLayer, type ItemLayer, type ItemLayerOptions, type LaidItem, type LayItemOptions } from "./laid-item.js";
export { itemLight, takesItemLight, type ItemLight } from "./item-light.js";
export { createHeldLamps, lampsOn, nextLit, LAMP_PARTS, type HeldLamp, type HeldLamps, type Lit } from "./held-lamp.js";
// The light those lamps make (own shadows), and the ready-making a page's own way of lighting uses too.
export { castingBodies, createHeldLight, HELD_LIGHT, isSolid, type CastingBodies, type CastingRules, type HeldLight, type HeldLightOptions } from "./held-light.js";
export { createLitReady, type LitReady } from "./lit-ready.js";
export { onSceneFrameEnd } from "./scene-frame.js";
export { FROM_YOUR_PHONE, ONE_MOMENT, PAYMENT_FIRST, PAYMENT_ON_ITS_WAY, refusedForNow, refusedWords } from "./refused.js";
export { itemIn, TRYING_WORDS, type Bagging, type BaggingOptions } from "./bagging.js";
export { forgetReceipts } from "./receipts-kept.js";
export { createSelling, salePrice, type SaleAnswer, type Selling, type SellingOptions, type SellingSigner, type SellingWho } from "./selling.js";
export { createCancelled, fetchCancelled, CANCELLED_FRESH_SECONDS, CANCELLED_RETRY_SEC, type CancelledKeeper, type CancelledOptions, type CancelledRelays, type CancelledSource } from "./cancelled.js";
export { createPaidShown, type PaidShown, type PaidShownOptions, type Shower } from "./paid-shown.js";
export { showsBought, setShowsBought, onBoughtChange } from "./shows-bought.js";
// The Bag with each thing drawn as itself: this entry has the renderer. Without one, `nswp-sdk/bag`.
export { addBagControls } from "./bag-pictures.js";
// What makes those pictures, for a page that draws a thing somewhere of its own (a client's page, beside its menu):
// the very code a world's Bag is drawn with, so a thing looks the same in both.
export { createItemPreviews, type ItemPreviews, type ItemPreviewsOptions } from "./item-preview.js";
export { allowScript, mayHold, scriptAllowed } from "./hold.js";
export { paintHealth } from "./paint-health.js";
// What runs them is a file of its own, fetched when something here first needs it (play-late.ts).
export { latePlay as createPlay } from "./play-late.js";
export type { Landed, Play, PlayBody, PlayInfo, PlayOptions, PlayPerson, PlaySnapshot } from "./play.js";
export { runInBox, type BoxAsk, type BoxRun, type ItemBoxOptions } from "./item-box.js";
export { addItemControls, TAP_MS, type ItemControls, type ItemControlsOptions } from "./item-controls.js";
export { createDoorRatings, type DoorRatings, type DoorRatingsOptions } from "./door-ratings.js";
export { ordinal, someOf, worldPersonLines, type PersonLines } from "./person-lines.js";
export { createAchievements, type AchievementHand, type Achievements, type AchievementsOptions } from "./achievements.js";
export { addAchievementControls, type Achieving, type AchievingOptions } from "./achieving.js";
export { createMessages, type Conversation, type MessageHand, type Messages, type MessagesOptions, type MessagesState } from "./messages.js";
export { addMessagingControls, type Messaging, type MessagingHand, type MessagingOptions } from "./messaging.js";
export { addFollowingControls, keyIn, type Following, type FollowingHand, type FollowingOptions } from "./following.js";
export { createProfiles, readProfile, type Profile, type Profiles } from "./profiles.js";
export { createPeople, type FollowHand, type FollowResult, type FollowWhy, type People, type PeopleOptions } from "./people.js";
export { askOwn, askSoon, askWell, learnFrom, relaysWell, sendWell, type AskedOwn, type SentWell } from "./relay-book.js";
export { BAG_ADD_WAIT_MS, createWorldSigner, type BagAdded, type BuyAnswer, type ItemAsked, type LookAsked, type SignerState, type WorldSigner } from "./signer.js";
export { allowOwnFilesWords, OWN_FILES_WAIT, type OwnFilePut, type OwnFiles, type OwnFilesNo, type OwnRefused, type OwnUnknown } from "./own-files.js";
export { PAY_UNHEARD, type PayAnswer } from "./pay-answer.js";
export { publishLook, type PublishedLook, type PublishLookOptions, type PublishLookRefusal } from "./publish-look.js";
export { publishItem, type PublishedItem, type PublishItemRefusal } from "./publish-item.js";
// For a page shown inside a client that draws the sign-in address's panel over it (protocol/02-doors.md).
export { askClientForSignIn, clientPanelOpen, clientSignsInAt, onClientSignIn, type ClientPanelMode } from "./client-frame.js";
// The same client, with a window of its own over the world: whether the mouse is to be left free for it.
export { clientFreesMouse, onClientFreesMouse } from "./mouse-free.js";
export { currentForm, deviceForms, formFor, startingForm, usedForm, type DeviceForms, type Form } from "./form.js";
export { middleDotWanted, type MiddleDotAsks } from "./middle-dot.js";
export { createFps, heldKey, lookAfter, strideOf, takingMouse, LOOK_SPEED, PITCH_LIMIT, SPRINT, type Fps, type FpsOptions, type Held } from "./fps.js";
export { addSoundControls, createSounds, CUES, type Cue, type Jukebox, type Song, type SoundLevels, type Sounds, type SoundsOptions, type SoundTheme } from "./sound.js";
export { addWavlakeControls, cleanRelease, cleanTrack, createWavlake, releaseTracks, searchWavlake, WAVLAKE, WAVLAKE_PREVIEW_SAID, wavlakeMatch, wavlakeSong, type WavlakeCatalog, type WavlakeControlsOptions, type WavlakeFound, type WavlakeOptions, type WavlakeRelease, type WavlakeTrack } from "./wavlake.js";
export { browserVoice, computerVoice, createVoice, recordVoice, toPcm16, type Hearing, type SpeakRoom, type Voice, type VoiceSource, type VoiceState } from "./speech.js";
export { clipListener, type HeardEnd, type HeardFailure, type HeardWords, type Listener, type Listening } from "./listen.js";
export { createKeyboard, PASTE_SAID } from "./keyboard-late.js";
export type { AskOptions, Keyboard, KeyboardOptions } from "./keyboard.js";
// Out of VR for a moment, for BitLogin's own screens, and back in one press (ui/vr-aside.ts): for a world's own
// presses that need one, as the kit's own do. `addViewControls` hosts it; with no host it just opens.
export { outOfVr, whenWindowGone, type Opened, type VrAsideWhy } from "./ui/vr-aside.js";
export { createLibrary, type Library, type LibraryOptions } from "./library.js";
export { CHAMBER_ORDER, createChamber, createCrossing, laySign, SIGN, type ArriveOptions, type Chamber, type Crossing, type CrossingOptions, type CrossingRead, type CrossingState, type SignRow } from "./chamber.js";
export { HOME_ROW, unableToOpen } from "./crossing-sign.js";
// The client's Airlock card in the chamber (`crossing.ask`): its shape, its answer, and what a trial reads.
export { CARD, type CardRead, type CrossingAnswer, type CrossingCard } from "./crossing-card.js";
export { createDetailsPanel, costWords, DETAILS, detailsAt, detailsFacts, detailsFlatPlace, detailsHeadsetPlace, fetchWorldFile, layDetails, markdownToText, priceWords, type DetailsFetch, type DetailsHandle, type DetailsOpen, type DetailsPanel, type DetailsPanelOptions, type DetailsTarget } from "./world-details-panel.js";

export { addCameraControls, canRecord, isPhoto, recordClip, saveFile, takePicture, takeSelfie, type Camera, type CameraOptions, type Capture, type Clip } from "./camera.js";
export { addTalk, lineSeconds, talkLines, talkHeardFrom, TALK_HINT, TALK_PANEL, WALK_AWAY, OPENING_MS, CLICK_AFTER_MS, ENDED_STAYS_S, type AddTalkOptions, type Talk, type TalkView, type TalkVoice } from "./talk.js";
export { repliesUp } from "./replies-up.js";
export { createPortalThreshold, createPortalProbe, createPortalWalk, type DoorSurface, type Contact, type Sample, type Decision, type Threshold } from "./portal-threshold.js";
