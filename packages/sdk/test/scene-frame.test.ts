/**
 * One hook a scene for the kit's work each time it is drawn (scene-frame.ts), beside a world's own
 * `scene.onBeforeRender`: set before the hook or after, chained onto what was there or not. 0.166.0 recursed until the
 * stack ran out when a world chained after the kit hooked (COMBATRIG's staticScene: its XR frames stopped).
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { onSceneFrame, onSceneFrameEnd } from "../src/scene-frame.js";

const renderer = {} as THREE.WebGLRenderer;
const camera = new THREE.PerspectiveCamera();
/** As three draws it: once, its scene's `onBeforeRender`. */
const draw = (scene: THREE.Scene) => scene.onBeforeRender(renderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
/** The usual way to chain: keep what was there, set a wrapper that calls it. */
const chain = (scene: THREE.Scene, said: string[], name: string) => {
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function (this: THREE.Scene, ...a: Parameters<THREE.Scene["onBeforeRender"]>) {
    said.push(name);
    previous.apply(this, a);
  };
};

describe("a scene's frame work beside a world's own onBeforeRender", () => {
  it("runs a world's wrapper chained after the hook, and the hook, each once, with no recursion", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    onSceneFrame(scene, () => said.push("kit"));
    chain(scene, said, "world");
    expect(() => draw(scene)).not.toThrow();
    expect(said).toEqual(["world", "kit"]);
    // Two wrappers, one on the other, and a second kit run: each once, the world's newest first.
    chain(scene, said, "world 2");
    onSceneFrame(scene, () => said.push("kit 2"));
    said.length = 0;
    draw(scene);
    expect(said).toEqual(["world 2", "world", "kit", "kit 2"]);
  });

  it("runs a world's wrapper set before the hook, and the hook, each once", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    chain(scene, said, "world");
    onSceneFrame(scene, () => said.push("kit"));
    draw(scene);
    expect(said).toEqual(["world", "kit"]);
  });

  it("keeps the hook through a plain overwrite, and never calls what was overwritten", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    onSceneFrame(scene, () => said.push("kit"));
    scene.onBeforeRender = () => void said.push("first");
    scene.onBeforeRender = () => void said.push("second");
    draw(scene);
    expect(said).toEqual(["second", "kit"]);
  });

  it("goes back to what was there when a world puts its previous back", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    onSceneFrame(scene, () => said.push("kit"));
    const previous = scene.onBeforeRender;
    chain(scene, said, "world");
    scene.onBeforeRender = previous;
    draw(scene);
    expect(said).toEqual(["kit"]);
  });

  it("stands a world's wrapper that throws: the next drawing runs as before", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    onSceneFrame(scene, () => said.push("kit"));
    let fail = true;
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = function (this: THREE.Scene, ...a: Parameters<THREE.Scene["onBeforeRender"]>) {
      previous.apply(this, a);
      if (fail) throw new Error("the world's own");
      said.push("world");
    };
    expect(() => draw(scene)).toThrow("the world's own");
    fail = false;
    draw(scene);
    expect(said).toEqual(["world", "kit"]);
  });

  it("does the same for the end of a drawing (onAfterRender): chained after the hook, before it, or overwritten", () => {
    const scene = new THREE.Scene();
    const said: string[] = [];
    const end = () => scene.onAfterRender(renderer, scene, camera, null as unknown as THREE.WebGLRenderTarget);
    const previousBefore = scene.onAfterRender;
    scene.onAfterRender = function (this: THREE.Scene, ...a: Parameters<THREE.Scene["onAfterRender"]>) {
      said.push("world, set before");
      previousBefore.apply(this, a);
    };
    onSceneFrameEnd(scene, () => said.push("kit"));
    const previous = scene.onAfterRender;
    scene.onAfterRender = function (this: THREE.Scene, ...a: Parameters<THREE.Scene["onAfterRender"]>) {
      said.push("world, chained after");
      previous.apply(this, a);
    };
    expect(() => end()).not.toThrow();
    expect(said).toEqual(["world, chained after", "world, set before", "kit"]);
    said.length = 0;
    scene.onAfterRender = () => void said.push("overwritten");
    end();
    expect(said).toEqual(["overwritten", "kit"]);
  });
});
