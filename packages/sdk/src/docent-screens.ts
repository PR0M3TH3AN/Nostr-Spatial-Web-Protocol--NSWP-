/**
 * The Docent's two screens, its eye and its chest, as panels of lit dots (docs/plans/docent-figure.md, slice 2;
 * bitportal-art `assets/robot/docent/eye-faces.md` and `PLAYER.md`). After the 3D artist's reference
 * (`preview/led-screen.js`) and the playground's `src/docent/screens-three.ts`.
 *
 * - **The eye** (material `eye`): its face area is u 0 to 0.75 of its picture, 24 by 24 dots; the rest is the ring,
 *   which glows the look's `light`. It shows, first that applies: an emoji they are showing just now (slice 3); their
 *   profile picture; a face from the artist's set, chosen by their mark (`PERSON_FACES`).
 * - **The chest** (material `screen`): 36 by 24 dots. Their banner, cropped from its middle to 3:2, with their mark
 *   small in its corner; else their mark, large.
 *
 * Each pixel is one round dot with dark gaps round it, so a picture is a pixel portrait, never a photo. A picture is a
 * texture of its own, 24 by 24 or 36 by 24, given to the panel whole (`cols` 1, `tile` 0); a face of the set is one
 * tile of the artist's atlas, one picture for everyone. Every Docent's panels are the same program.
 */
import * as THREE from "three";
import { markGrid } from "@nswp/core";
import { docentPlainPicture } from "./docent-paint.js";

/** The faces of the artist's set a person's mark chooses among, until the artist draws a set for people. */
export const PERSON_FACES = ["idle", "smile", "happy", "curious", "thoughtful", "wink", "ok", "star"] as const;

/** The eye's and the chest's dots, across and down. */
export const EYE_DOTS = [24, 24] as const;
export const CHEST_DOTS = [36, 24] as const;

/** The artist's face atlas: its picture and which tile each face starts at. */
export interface FaceAtlas {
  texture: THREE.Texture;
  columns: number;
  first: Record<string, number>;
}

/** A panel of lit dots on one of the Docent's materials. */
export interface LedPanel {
  /** Show one tile of an atlas of `columns` square columns: a face of the set. */
  tile(atlas: THREE.Texture, columns: number, tile: number): void;
  /** Show one picture whole, a dot to a pixel. */
  picture(texture: THREE.Texture): void;
}

/**
 * Make a material a panel of lit dots, in place: `dots` across and down, the picture filling u 0 to `faceU` and the
 * rest a ring that glows `rim`, where there is one.
 */
export function ledPanel(material: THREE.MeshStandardMaterial, dots: readonly [number, number], faceU = 1, rim: THREE.Color | null = null): LedPanel {
  const u = {
    ledAtlas: { value: null as THREE.Texture | null },
    ledGrid: { value: new THREE.Vector2(dots[0], dots[1]) },
    ledCols: { value: 1 },
    ledTile: { value: 0 },
    ledFaceU: { value: faceU },
    ledRim: { value: rim ? rim.clone() : new THREE.Color(0, 0, 0) },
    ledRimOn: { value: rim ? 1 : 0 },
  };
  material.userData.led = u;
  // Where its dots fall is read from where on its picture each point is: a picture it must have, if only a plain one.
  material.map ??= docentPlainPicture();
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform sampler2D ledAtlas; uniform vec2 ledGrid; uniform float ledCols, ledTile, ledFaceU, ledRimOn; uniform vec3 ledRim;
vec4 ledTexel(vec2 cell) {
  vec2 t = vec2(mod(ledTile, ledCols), floor(ledTile / ledCols));
  vec2 uv = (t + (cell + 0.5) / ledGrid) / vec2(ledCols);
  return texture2D(ledAtlas, uv);
}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `vec2 fuv = vec2(vMapUv.x / ledFaceU, vMapUv.y);
if (fuv.x <= 1.0) {
  vec2 p = fuv * ledGrid;
  vec2 cell = floor(p);
  vec4 c = ledTexel(cell);
  float dot_ = 1.0 - smoothstep(0.36, 0.48, length(fract(p) - 0.5));
  vec3 led = c.rgb * c.a * (0.25 + 0.75 * dot_);
  diffuseColor.rgb = led * 0.35;
  totalEmissiveRadiance = led * dot_ * 1.6;
} else {
  diffuseColor.rgb = mix(vec3(0.05), ledRim, ledRimOn);
  totalEmissiveRadiance = ledRim * ledRimOn * 1.2;
}`,
      );
  };
  material.customProgramCacheKey = () => "nswp-docent-led";
  const show = (texture: THREE.Texture, columns: number, tile: number) => {
    const first = u.ledAtlas.value === null;
    u.ledAtlas.value = texture;
    u.ledCols.value = columns;
    u.ledTile.value = tile;
    // The first picture compiles the panel's program (once for every Docent); after that, only its uniforms change.
    if (first) material.needsUpdate = true;
  };
  return {
    tile: (atlas, columns, tile) => show(atlas, columns, tile),
    picture: (texture) => show(texture, 1, 0),
  };
}

/** A canvas as a panel's picture: a dot to a pixel, never smoothed. */
export function dotsTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  return t;
}

/** Which face of the set a mark chooses: the same face for the same person, everywhere. */
export function personFace(mark: string): (typeof PERSON_FACES)[number] {
  const n = Number.parseInt(mark, 16);
  return PERSON_FACES[(Number.isFinite(n) ? n : 0) % PERSON_FACES.length]!;
}

/** The mark's five rows of five cells, drawn on a canvas in `colour`: each cell `cell` dots square, at `x`, `y`. */
function drawMark(g: CanvasRenderingContext2D, mark: string, colour: string, x: number, y: number, cell: number): void {
  g.fillStyle = colour;
  markGrid(mark).forEach((row, r) => row.forEach((on, c) => on && g.fillRect(x + c * cell, y + r * cell, cell, cell)));
}

/**
 * The chest's picture: their banner (already cropped to 36 by 24, `loadPictureDots`) with their mark small in its
 * lower right corner on a dark tile, so a person's chest always carries it; or, with no banner, their mark large.
 * An agent's (`designation`, from the world that draws it) shows its designation's emoji and no mark: that is the
 * tell between an agent and a person, who are both Docents.
 */
export function chestPicture(mark: string, light: string, banner: CanvasImageSource | null, designation = ""): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = CHEST_DOTS;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#0a0f15";
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (designation) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `20px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.fillText(designation, canvas.width / 2, canvas.height / 2 + 1);
  } else if (banner) {
    g.drawImage(banner, 0, 0, canvas.width, canvas.height);
    // Seven dots square in the corner: the mark's five, with a dark dot round them.
    g.fillStyle = "#0a0f15";
    g.fillRect(canvas.width - 7, canvas.height - 7, 7, 7);
    drawMark(g, mark, light, canvas.width - 6, canvas.height - 6, 1);
  } else drawMark(g, mark, light, (canvas.width - 20) / 2, (canvas.height - 20) / 2, 4);
  return canvas;
}

const atlases = new Map<string, Promise<FaceAtlas | null>>();
/** The artist's face atlas, from where the world serves the kit's Docent files: fetched once. Null where it can't be had. */
export function faceAtlas(at: string): Promise<FaceAtlas | null> {
  let got = atlases.get(at);
  if (!got) {
    got = Promise.all([
      fetch(`${at}docent-faces.json`, { credentials: "omit" }).then((r) => (r.ok ? (r.json() as Promise<unknown>) : null)),
      new THREE.TextureLoader().loadAsync(`${at}docent-faces.png`),
    ])
      .then(([data, texture]) => {
        const faces = (data as { faces?: Record<string, { tiles?: number[] }>; columns?: number } | null)?.faces;
        if (!faces) return null;
        texture.magFilter = texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        const first = Object.fromEntries(Object.entries(faces).flatMap(([name, f]) => (typeof f.tiles?.[0] === "number" ? [[name, f.tiles[0]]] : [])));
        return { texture, columns: (data as { columns?: number }).columns ?? 16, first };
      })
      .catch(() => null);
    atlases.set(at, got);
  }
  return got;
}

/** For tests: forget the atlases fetched. */
export function resetFaceAtlases(): void {
  atlases.clear();
}

/**
 * An emoji as a screen's dots: drawn by this viewer's own emoji font, as tall as the screen, in its middle, on the dark
 * of the lens. The eye's 24 by 24 unless `dots` says the chest's (`CHEST_DOTS`). Nothing is fetched for it. Null where
 * there is no page to draw on.
 */
export function emojiDots(emoji: string, dots: readonly [number, number] = EYE_DOTS): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = dots;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#0a0f15";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `${Math.round(dots[1] * (20 / 24))}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.fillText(emoji, canvas.width / 2, canvas.height / 2 + 1);
  return canvas;
}
