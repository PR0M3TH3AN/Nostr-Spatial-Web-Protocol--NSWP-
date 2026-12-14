/**
 * The view the kit's Docents are seen in, so that their size on the screen can choose their mesh (docent.ts,
 * `DOCENT_MESH`). Apart from docent.ts so that the view controls can name it without the Docent's code.
 */
import type * as THREE from "three";

/** The view watched (`watchDocentView`, which `addViewControls` calls), or none. */
let docentView: { renderer: THREE.WebGLRenderer; camera: THREE.Camera } | null = null;

/** The renderer and camera every Docent here is seen through: their size on the screen chooses their mesh. */
export function watchDocentView(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
  docentView = { renderer, camera };
}

/**
 * How many pixels tall a metre is, one metre from the eye, in the view watched (`watchDocentView`): in a headset its
 * eye buffer's height and its eye's own field of view, else the page's view in CSS pixels. 0 where there is no view.
 */
export function docentPixelsPerMetre(view: { renderer: THREE.WebGLRenderer; camera: THREE.Camera } | null = docentView): number {
  if (!view) return 0;
  const { renderer, camera } = view;
  const xr = renderer.xr;
  if (xr.isPresenting) {
    const eye = xr.getCamera().cameras[0];
    const layer = xr.getBaseLayer?.() as { framebufferHeight?: number; textureHeight?: number } | null | undefined;
    const tall = layer?.framebufferHeight ?? layer?.textureHeight ?? 0;
    const p = eye?.projectionMatrix.elements[5] ?? 0;
    return p > 0 && tall > 0 ? (p * tall) / 2 : 0;
  }
  const p = (camera as THREE.PerspectiveCamera).projectionMatrix?.elements[5] ?? 0;
  const tall = renderer.domElement?.clientHeight ?? 0;
  return p > 0 && tall > 0 ? (p * tall) / 2 : 0;
}
