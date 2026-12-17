import * as T from "three";
import type { Inputs } from "./input-map.js";

export function controllerHint(
  inputs: Inputs | undefined,
  crate: boolean,
  held: boolean,
  gripping: boolean,
  itemTakesTrigger: boolean,
) {
  if (crate && (gripping || !held)) return gripping ? "Release grip" : "Grip";
  if (inputs?.vr === "A") return "A";
  if (itemTakesTrigger) return "Stow item";
  return "Trigger";
}
export function obstacle(state: string | undefined) {
  switch (state) {
    case "LOCKED":
      return "Locked";
    case "NO TRACK":
      return "Missing motion track";
    case "BLOCKED":
      return "Step clear of the gate";
    case "JAMMED":
      return "Move the blocking crate";
  }
}

// A single depth-tested sprite in recipe space. Controllers do not hit it.
// Only redraw on a label change. No DOM overlay or per-eye canvas.
export class UseBadge {
  private canvas = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  readonly mesh: T.Sprite;
  private last = "";
  private title = "";
  private state?: string;
  constructor(group: T.Group) {
    this.canvas.width = 512;
    this.canvas.height = 112;
    this.ctx = this.canvas.getContext("2d")!;
    const map = new T.CanvasTexture(this.canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    this.mesh = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, toneMapped: false, fog: false }));
    this.mesh.name = "Forge use hint";
    this.mesh.visible = false;
    this.mesh.raycast = () => {};
    group.add(this.mesh);
  }
  hide() {
    this.mesh.visible = false;
  }
  show(at: T.Vector3, eye: T.Vector3, key: string, title: string, state: string | undefined) {
    const delta = this.mesh.position.subVectors(at, eye);
    const distance = delta.length();
    if (distance < 0.25) {
      this.hide();
      return;
    }
    const d = Math.max(0.4, Math.min(distance - 0.12, 1.6));
    delta.multiplyScalar(d / distance).add(eye);
    delta.y += d * 0.135;
    this.mesh.scale.set(d * 0.38, d * 0.083125, 1);
    this.mesh.visible = true;
    if (this.last === key && this.title === title && this.state === state) return;
    this.last = key;
    this.title = title;
    this.state = state;
    this.mesh.userData.prompt = key + "\n" + title + "\n" + (state ?? "");
    const c = this.ctx;
    const note = obstacle(state);
    c.clearRect(0, 0, 512, 112);
    c.fillStyle = "#101719";
    c.beginPath();
    c.roundRect(1, 1, 510, 110, 23);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = note ? "#ffca6e" : "#9eacae";
    c.stroke();
    c.textBaseline = "middle";
    c.textAlign = "center";
    const face = key === "A" || key === "B" || key === "Y";
    const w = face ? 78 : key.length > 7 ? 176 : 130;
    c.beginPath();
    if (face) c.arc(52, 56, 36, 0, Math.PI * 2);
    else c.roundRect(14, 19, w, 74, 14);
    c.fillStyle = note ? "#ffca6e" : "#f5fbfc";
    c.fill();
    c.fillStyle = "#101719";
    c.font = face ? "bold 44px sans-serif" : "bold 30px sans-serif";
    c.fillText(key, 14 + w / 2, 58, w - 12);
    c.textAlign = "left";
    c.fillStyle = "#ffffff";
    c.font = "bold 34px sans-serif";
    const room = 512 - w - 59;
    const full = title.replace(/\s+/g, " ").trim();
    const chars = Array.from(full);
    let text = full;
    while (chars.length > 1 && c.measureText(text).width > room + 26) {
      chars.pop();
      text = chars.join("") + "…";
    }
    c.fillText(text, w + 32, state ? 38 : 58, room);
    if (state) {
      c.fillStyle = note ? "#ffca6e" : "#aee2ce";
      c.font = "bold 25px sans-serif";
      c.fillText(note ?? state, w + 32, 79, room);
    }
    this.mesh.material.map!.needsUpdate = true;
  }
}
