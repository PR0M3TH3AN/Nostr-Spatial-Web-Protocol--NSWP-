/**
 * Pictures copied on the graphics card inside a frame, for the kit's shared draws (window-batch.ts, label-atlas.ts,
 * door-offers.ts). three's `copyTextureToTexture` can leave nothing bound to draw to (it does where it has the picture
 * on the card already), and nothing binds it again before the scene is drawn. On a page that is its canvas either way.
 * In a headset, or drawing into a picture, everything in that frame then went to the canvas and the frame came out empty.
 */
import type * as THREE from "three";

type Copy = Pick<THREE.WebGLRenderer, "copyTextureToTexture">;
type Target = Pick<THREE.WebGLRenderer, "getRenderTarget" | "setRenderTarget" | "getActiveCubeFace" | "getActiveMipmapLevel">;

/** Copy `from` whole into `to` at `at` for each copy `run` asks for, and draw on to what was being drawn to. */
export function copyInFrame(renderer: Copy & Partial<Target>, run: (copy: (from: THREE.Texture, to: THREE.Texture, at: THREE.Vector2 | THREE.Vector3) => void) => void): void {
  let copied = false;
  try {
    run((from, to, at) => {
      copied = true;
      renderer.copyTextureToTexture(from, to, null, at);
    });
  } finally {
    // The very target that is current: three binds it again only when told to. A test's stand-in renderer has none.
    if (copied) renderer.setRenderTarget?.(renderer.getRenderTarget!(), renderer.getActiveCubeFace!(), renderer.getActiveMipmapLevel!());
  }
}
