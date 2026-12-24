/**
 * A menu's sheet in a headset is one large picture, and sending it to the graphics chip anew takes longer than a frame.
 * So what changes often on it, the row a hand is on or the words being typed, is a small picture of its own, which the
 * sheet's surface shows in its place. The large one stays as it was sent, and there is no seam and no draw more.
 */
import * as THREE from "three";

/** One place on a sheet, shown from a small picture of its own. */
export interface SheetPlace {
  /** Show it: `at` is its place, in the units `of` gives the sheet's size in. The same canvas each time. */
  show(canvas: HTMLCanvasElement, at: { x: number; y: number; w: number; h: number }, of: { width: number; height: number }): void;
  clear(): void;
}

/** A canvas as a texture: a new one where its size has changed, the same one told to load again where not. */
export function canvasTexture(had: THREE.Texture | null, canvas: HTMLCanvasElement): THREE.Texture {
  if (had && had.image === canvas && had.userData.w === canvas.width && had.userData.h === canvas.height) {
    had.needsUpdate = true;
    return had;
  }
  had?.dispose();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData = { w: canvas.width, h: canvas.height };
  return texture;
}

/** The canvas as this thing's picture. */
export function paintOn(mesh: THREE.Mesh, canvas: HTMLCanvasElement): void {
  const material = mesh.material as THREE.MeshBasicMaterial;
  const had = material.map;
  material.map = canvasTexture(had, canvas);
  if (!had) material.needsUpdate = true;
}

/** Give a sheet its two places, the second over the first. */
export function sheetPlaces(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>): readonly [SheetPlace, SheetPlace] {
  // Left, low, right, high, in the large picture's own measure; nothing while it is empty.
  const at = [new THREE.Vector4(), new THREE.Vector4()];
  const maps: { value: THREE.Texture | null }[] = [{ value: null }, { value: null }];
  mesh.material.onBeforeCompile = (shader) => {
    at.forEach((value, i) => {
      shader.uniforms[`nswpPlaceAt${i}`] = { value };
      shader.uniforms[`nswpPlace${i}`] = maps[i]!;
    });
    const each = (i: number) => `
  if (all(greaterThan(vMapUv, nswpPlaceAt${i}.xy)) && all(lessThan(vMapUv, nswpPlaceAt${i}.zw))) {
    vec2 nswpSize = nswpPlaceAt${i}.zw - nswpPlaceAt${i}.xy;
    diffuseColor = vec4(diffuse, opacity) * textureGrad(nswpPlace${i}, (vMapUv - nswpPlaceAt${i}.xy) / nswpSize, nswpDx / nswpSize, nswpDy / nswpSize);
  }`;
    shader.fragmentShader = `uniform vec4 nswpPlaceAt0, nswpPlaceAt1;\nuniform sampler2D nswpPlace0, nswpPlace1;\n${shader.fragmentShader}`
      .replace("#include <map_fragment>", `#include <map_fragment>\n#ifdef USE_MAP\n  vec2 nswpDx = dFdx(vMapUv), nswpDy = dFdy(vMapUv);${each(0)}${each(1)}\n#endif`);
  };
  mesh.material.customProgramCacheKey = () => "nswp-sheet-places";
  const place = (i: number): SheetPlace => ({
    show(canvas, p, of) {
      maps[i]!.value = canvasTexture(maps[i]!.value, canvas);
      at[i]!.set(p.x / of.width, 1 - (p.y + p.h) / of.height, (p.x + p.w) / of.width, 1 - p.y / of.height);
    },
    clear: () => void at[i]!.set(0, 0, 0, 0),
  });
  return [place(0), place(1)];
}
