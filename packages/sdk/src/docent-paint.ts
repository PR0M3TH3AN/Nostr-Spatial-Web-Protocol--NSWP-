/**
 * The Docent painted in someone's look (docs/plans/docent-figure.md; protocol/05-looks.md): `color` is its shell,
 * `accent` its trim, `light` everything that glows, and `finish` how the shell takes the light. After the 3D artist's
 * reference (bitportal-art `assets/robot/docent/preview/paint.js`) and the playground's `src/docent/paint.ts`.
 *
 * The model's one `body` material sorts every part into a region by the quarter of its picture (bitportal-art
 * `assets/robot/docent/PLAYER.md`): the shell (u < .5, v < .5) takes the look's `color`; the trim (u > .5, v < .5:
 * the neck, the joints' cups and lips, the collars, the strap lines) its `accent`; and everything that glows
 * (v > .5: the bands, the joint balls, the rims, the antenna's ball) its `light`. Mind the names: the look's
 * `accent` is the model's `trim`, and the model's `accent` is the look's `light`.
 */
import * as THREE from "three";
import type { Look } from "@nswp/core";

/** How a shell takes the light, for each of a look's finishes: a few numbers, as the artist set them (`preview/paint.js`). */
const DOCENT_FINISHES = {
  matte: { metalness: 0, roughness: 0.78, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 0 },
  gloss: { metalness: 0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0 },
  sheen: { metalness: 0, roughness: 0.5, clearcoat: 0, clearcoatRoughness: 0.5, sheen: 1 },
} as const;

/** The colours a Docent is painted in. */
export interface DocentPaint {
  shell: THREE.Color;
  trim: THREE.Color;
  glow: THREE.Color;
  finish: keyof typeof DOCENT_FINISHES;
}

/** A look's paint. */
export function docentPaint(look: Look): DocentPaint {
  return { shell: new THREE.Color(look.color), trim: new THREE.Color(look.accent), glow: new THREE.Color(look.light), finish: Object.hasOwn(DOCENT_FINISHES, look.finish) ? (look.finish as DocentPaint["finish"]) : "gloss" };
}

/** A look with each of its three colours the nearest of a world's palette (`FigureStyle.palette`), as `#rrggbb`. */
export function inPalette(look: Look, palette: readonly THREE.ColorRepresentation[]): Look {
  const colours = palette.map((c) => new THREE.Color(c));
  const near = (hex: string): string => {
    const c = new THREE.Color(hex);
    let best = colours[0] ?? c;
    let far = Infinity;
    for (const p of colours) {
      const d = (p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2;
      if (d < far) [best, far] = [p, d];
    }
    return `#${best.getHexString()}`;
  };
  return { ...look, color: near(look.color), accent: near(look.accent), light: near(look.light) };
}

let plainPicture: THREE.DataTexture | null = null;
/**
 * One white dot, for a Docent material whose own picture wasn't had (a page's rules refused it: in Chromium, three's
 * loader fetches a model's pictures through `blob:` addresses, which `connect-src` must let). Its paint and its
 * panels are read from where on its picture each point is, not from the picture, so with this in its place it is
 * drawn all the same. Without it, those shaders failed and the Docent wasn't drawn at all.
 */
export function docentPlainPicture(): THREE.DataTexture {
  if (!plainPicture) {
    plainPicture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    plainPicture.needsUpdate = true;
  }
  return plainPicture;
}

/**
 * A new `body` material in this paint, from the model's own. Every Docent's is the same program with its own
 * colours, so another person in the room compiles nothing.
 */
export function paintedBody(body: THREE.MeshStandardMaterial, paint: DocentPaint): THREE.MeshPhysicalMaterial {
  const f = DOCENT_FINISHES[paint.finish];
  const m = new THREE.MeshPhysicalMaterial({
    map: body.map ?? docentPlainPicture(),
    metalnessMap: body.metalnessMap,
    roughnessMap: body.roughnessMap,
    aoMap: body.aoMap,
    normalMap: body.normalMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: body.emissiveMap,
    metalness: 1,
    roughness: 1,
    clearcoat: f.clearcoat,
    clearcoatRoughness: f.clearcoatRoughness,
    // A soft fabric-like sheen in a pale of the shell's own colour.
    sheen: f.sheen,
    sheenRoughness: 0.35,
    sheenColor: paint.shell.clone().lerp(new THREE.Color(0xffffff), 0.5),
  });
  m.name = "body";
  const u = {
    pShell: { value: paint.shell.clone() },
    pTrim: { value: paint.trim.clone() },
    pGlow: { value: paint.glow.clone() },
    pMetal: { value: f.metalness },
    pRough: { value: f.roughness },
  };
  m.userData.paint = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 pShell, pTrim, pGlow; uniform float pMetal, pRough;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
int region = int(step(0.5, vMapUv.x)) + 2 * int(step(0.5, vMapUv.y)); // 0 shell, 1 trim, 2 and 3 glow
if (region == 0) diffuseColor.rgb = pShell;
else if (region == 1) diffuseColor.rgb = pTrim;
else diffuseColor.rgb = pGlow * 0.3;`,
      )
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif (region == 0) metalnessFactor = pMetal; else if (region >= 2) metalnessFactor = 0.0;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (region == 0) roughnessFactor = pRough; else if (region >= 2) roughnessFactor = 0.25;")
      // The colour of what glows comes mostly from its light: lit surfaces plus a strong glow sum past white, and
      // the tone mapping would wash the hue out to pastel.
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance = region >= 2 ? pGlow * 0.7 : vec3(0.0);");
  };
  m.customProgramCacheKey = () => "nswp-docent-body";
  return m;
}
