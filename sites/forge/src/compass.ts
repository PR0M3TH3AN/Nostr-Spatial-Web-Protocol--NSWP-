import * as T from "three";
import { cameraPose } from "./overview.js";

// Both displays project the model axes into the visitor's view. The arm
// carries the display, but rolling the wrist must not rotate the world.
export function compass() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  canvas.className = "compass";
  canvas.setAttribute("aria-label", "World axes");
  canvas.setAttribute("role", "img");
  canvas.hidden = true;
  const g = canvas.getContext("2d")!;
  const view = new T.Quaternion(), pos = new T.Vector3(), last = new T.Quaternion();
  const axes = ["X", "Y", "Z"].map((name, i) => ({
    name, unit: new T.Vector3().setComponent(i, 1), at: new T.Vector3(),
  }));
  const depth = (a: typeof axes[number], b: typeof axes[number]) => a.at.z - b.at.z;
  let painted = false, lastTime = -Infinity;
  let watch: T.Sprite | undefined;
  function update(camera: T.Camera | null, model: T.Group, xr: boolean, arm?: T.Group) {
    const visible = !!camera && (!xr || !!arm?.visible);
    const hidden = !visible || xr;
    if (canvas.hidden !== hidden) canvas.hidden = hidden;
    if (watch) watch.visible = visible && xr;
    if (!visible || !camera) return;
    if (xr && arm && !watch) {
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = T.LinearFilter;
      // Anchor its centre to the arm, but keep text upright in each eye.
      watch = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, fog: false, toneMapped: false }));
      watch.scale.set(.08, .08, 1);
      watch.name = "forge-wrist-axes";
      watch.raycast = () => {};
      arm.add(watch);
    }
    const now = performance.now();
    if (xr && now - lastTime < 1000 / 24) return;
    cameraPose(camera, pos, view);
    view.invert().multiply(model.quaternion);
    if (painted && Math.abs(last.dot(view)) > .99999) return;
    lastTime = now;
    last.copy(view);
    painted = true;
    for (const a of axes) a.at.copy(a.unit).applyQuaternion(view);
    axes.sort(depth);
    g.clearRect(0, 0, 192, 192);
    function disc(x: number, y: number, r: number, color: string) {
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      g.fillStyle = color;
      g.fill();
    }
    disc(96, 96, 93, "#ffffff40");
    disc(96, 96, 91, "#1c1c1cf0");
    g.lineWidth = 3;
    for (const { at } of axes) {
      const x = at.x * 65, y = -at.y * 65;
      g.strokeStyle = "#777";
      g.beginPath(); g.moveTo(96-x,96-y); g.lineTo(96,96); g.stroke();
      disc(96-x,96-y,5,"#aaa");
      g.strokeStyle = "#eee";
      g.beginPath(); g.moveTo(96,96); g.lineTo(96+x,96+y); g.stroke();
    }
    disc(96,96,5,"white");
    g.font = "bold 24px system-ui";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const {name,at} of axes) {
      const x = 96 + at.x*65, y = 96 - at.y*65;
      disc(x,y,19,"#1c1c1c");
      disc(x,y,17,at.z < -.15 ? "#bdbdbd" : "#f6f6f6");
      g.fillStyle = "#181818";
      g.fillText(name,x,y+1);
    }
    if (watch) watch.material.map!.needsUpdate = true;
  }
  return { canvas, update };
}
