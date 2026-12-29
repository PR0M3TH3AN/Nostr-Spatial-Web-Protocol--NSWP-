import * as T from "three";
import { CAPTION_BOX, IN_SCENE } from "nswp-sdk/music";

/** A text in rows no wider than `width`. A word that is wider by itself is cut. */
export function fold(text: string, width: number, measure: (s: string) => number): string[] {
  const rows: string[] = [];
  let row = "";
  for (let word of text.split(/\s+/u).filter(Boolean)) {
    if (row && measure(row + " " + word) <= width) { row += " " + word; continue; }
    if (row) rows.push(row);
    while (measure(word) > width) {
      const letters = [...word];
      let n = letters.length - 1;
      while (n > 1 && measure(letters.slice(0, n).join("")) > width) n--;
      rows.push(letters.slice(0, n).join(""));
      word = letters.slice(n).join("");
    }
    row = word;
  }
  if (row) rows.push(row);
  return rows;
}

const W = 1024, H = 384, size = 52, step = 64, side = 40;
/**
 * What a character says: beside its head, and once more where it is always in view, at the foot of the screen or low ahead in a headset.
 * One picture for both. It is drawn again for a new line only.
 */
export class StoryWords {
  private readonly canvas = document.createElement("canvas");
  private readonly g = this.canvas.getContext("2d")!;
  private readonly map: T.CanvasTexture;
  private readonly material: T.MeshBasicMaterial;
  readonly head: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  readonly ahead: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  readonly box = document.createElement("div");
  private said = "";
  private placed = false;
  private readonly eye = new T.Vector3();
  private readonly want = new T.Vector3();
  constructor(private readonly group: T.Object3D, private readonly page: { append(e: HTMLElement): void } = document.body) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.map = new T.CanvasTexture(this.canvas);
    this.map.colorSpace = T.SRGBColorSpace;
    this.map.generateMipmaps = false;
    this.map.minFilter = T.LinearFilter;
    this.material = new T.MeshBasicMaterial({ map: this.map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    const make = (name: string) => {
      const m = new T.Mesh(new T.PlaneGeometry(1, H / W), this.material);
      m.name = name;
      m.visible = false;
      m.raycast = () => {};
      group.add(m);
      return m;
    };
    this.head = make("Forge words by the head");
    this.ahead = make("Forge words ahead");
    Object.assign(this.box.style, CAPTION_BOX);
    this.box.className = "forge-story-words";
    // Read out once by a screen reader, when it changes.
    this.box.setAttribute("role", "status");
    this.page.append(this.box);
  }
  /** `at`: the top of the head, in the world's own space. `inside`: worn, where no page is seen over the world. */
  show(name: string, text: string, at: T.Vector3Like, view: { eye: T.Vector3Like; forward: T.Vector3Like; inside: boolean }, dt: number) {
    const said = name + "\n" + text;
    if (said !== this.said) {
      this.said = said;
      this.draw(name, text);
      this.box.textContent = name + ": " + text;
    }
    this.eye.copy(view.eye);
    const away = this.eye.distanceTo(this.want.copy(at)), wide = 0.95 * Math.max(1, away / 3);
    this.head.scale.setScalar(wide);
    // The rows stand at the foot of the picture, so its lower edge is just above the head, however many there are.
    this.head.position.copy(at).y += 0.12 + (wide * H) / W / 2;
    this.turn(this.head);
    this.head.visible = true;
    this.box.style.opacity = view.inside ? "0" : "1";
    this.ahead.visible = view.inside;
    if (!view.inside) { this.placed = false; return; }
    const { x, z } = view.forward, n = Math.hypot(x, z) || 1;
    this.want.set(this.eye.x + (x / n) * IN_SCENE.ahead, this.eye.y - IN_SCENE.below, this.eye.z + (z / n) * IN_SCENE.ahead);
    // It follows gently, and doesn't sway with each small turn of the head.
    if (this.placed) this.ahead.position.lerp(this.want, 1 - Math.exp(-dt / 0.5));
    else this.ahead.position.copy(this.want);
    this.placed = true;
    this.ahead.scale.setScalar(IN_SCENE.width);
    this.turn(this.ahead);
  }
  private turn(m: T.Object3D) {
    const { x, y, z } = m.position;
    m.rotation.set(-Math.atan2(this.eye.y - y, Math.hypot(this.eye.x - x, this.eye.z - z)), Math.atan2(this.eye.x - x, this.eye.z - z), 0, "YXZ");
  }
  hide() {
    this.placed = false;
    this.said = "";
    this.head.visible = this.ahead.visible = false;
    this.box.style.opacity = "0";
    if (this.box.textContent) this.box.textContent = "";
  }
  private draw(name: string, text: string) {
    const { g } = this;
    g.clearRect(0, 0, W, H);
    g.font = `600 ${size}px system-ui, sans-serif`;
    const rows = fold(text, W - 2 * side, (s) => g.measureText(s).width).slice(0, 4);
    const tall = 74 + rows.length * step + 22, top = H - tall;
    g.fillStyle = "rgba(8, 12, 16, 0.78)";
    g.beginPath();
    g.roundRect(4, top + 4, W - 8, tall - 8, 28);
    g.fill();
    g.textAlign = "center";
    g.fillStyle = "#f2f3f6";
    rows.forEach((row, i) => g.fillText(row, W / 2, top + 74 + step * i + size * 0.86));
    g.font = "600 34px system-ui, sans-serif";
    g.fillStyle = "#ffd779";
    g.fillText(name, W / 2, top + 52);
    this.map.needsUpdate = true;
  }
  dispose() {
    this.box.remove();
    for (const m of [this.head, this.ahead]) { m.removeFromParent(); m.geometry.dispose(); }
    this.material.dispose();
    this.map.dispose();
  }
}
