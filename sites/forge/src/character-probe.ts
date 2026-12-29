import * as T from "three";
import { ChrSkin, type ChrLevel } from "./character-skin.js";
import { chrExample } from "./character-examples.js";

// A two-joint swatch for the sealed browser trial. Eight columns have
// different bends. The skin must move the blue edge and keep the red edge.
export function chrSkinProbe(renderer: T.WebGLRenderer) {
  const rig = chrExample("villager").rig;
  const level: ChrLevel = {
    position: new Float32Array([-0.25, -0.45, 0, 0.25, -0.45, 0, -0.25, 0.45, 0, 0.25, 0.45, 0]),
    normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    color: new Uint8Array([255, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 255]),
    surface: new Uint8Array(4),
    index: new Uint16Array([0, 1, 2, 2, 1, 3]),
    joint: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0]),
    weight: new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 64, 191, 0, 0, 64, 191, 0, 0]),
  };
  const joints = rig.bones.slice(0, 2);
  const skin = new ChrSkin(
    { id: "trial", height: 1, forward: "+Z", joints, levels: [level, level, level], materials: [{ emissive: 1 }] },
    rig,
    8,
  );
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4, 4, 1, -1, 0.1, 8);
  camera.position.z = 3;
  scene.background = new T.Color(0);
  scene.add(...skin.meshes);
  const target = new T.WebGLRenderTarget(256, 64),
    pixels = new Uint8Array(256 * 64 * 4);
  const xr = renderer.xr.enabled,
    original = renderer.getRenderTarget();
  const transforms = [new T.Matrix4(), new T.Matrix4()],
    root = new T.Matrix4();
  const frame = (sign: number) => {
    skin.begin();
    for (let i = 0; i < 8; i++) {
      root.makeTranslation(i - 3.5, 0, 0);
      for (let j = 0; j < 2; j++) {
        const p = joints[j].rest;
        transforms[j].makeTranslation(p.x + sign * j * (i % 2 ? 1 : -1) * 0.32, p.y, p.z);
      }
      skin.draw(i % 3, transforms, root);
    }
    skin.finish();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, 256, 64, pixels);
    const edges = [];
    for (let i = 0; i < 8; i++) {
      const edge = (y: number, channel: number) => {
        let sum = 0,
          count = 0;
        for (let x = 0; x < 32; x++)
          if (pixels[4 * (256 * y + 32 * i + x) + channel] > 100) {
            sum += x;
            count++;
          }
        if (!count) throw Error("Missing skin pixels at copy " + i);
        return sum / count;
      };
      edges.push([edge(20, 0), edge(43, 2)]);
    }
    return edges;
  };
  try {
    renderer.xr.enabled = false;
    renderer.setRenderTarget(target);
    const a = frame(1),
      b = frame(-1);
    const shifts = a.map(([lo, hi], i) => {
      const low = Math.abs(lo - b[i][0]),
        high = (hi - b[i][1]) * (i % 2 ? 1 : -1);
      if (low > 3 || high < 9) throw Error("Unexpected skin motion on copy " + i);
      return high;
    });
    return { copies: 8, draws: skin.meshes.filter((m) => m.visible).length, shifts };
  } finally {
    renderer.setRenderTarget(original);
    renderer.xr.enabled = xr;
    target.dispose();
    skin.dispose();
  }
}
