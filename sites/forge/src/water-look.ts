import * as T from "three";
import { waves, type Waves } from "./environment.js";
import { waters, type Paint, type WaterStyle } from "./catalog.js";
import { beatAt } from "./swell.js";
import type { OwnWater } from "./own-waters.js";

/** How one water looks and moves: the world's, or that of one with settings of its own. Shaders hold on to its parts. */
export class Look {
  readonly still = new T.Vector4();
  readonly current = new T.Vector4();
  /** Where the waves go: with the wind, or where the builder sent them. */
  readonly heading = new T.Vector2();
  readonly foam = new T.Vector2();
  readonly optics = new T.Vector3();
  readonly tint = new T.Color();
  readonly deep = new T.Color();
  readonly calmBeat = new T.Vector4();
  readonly streamBeat = new T.Vector4();
  /** For a sea that rolls. */
  waves: Waves = waves.Lake;
  surf?: number;
  steep?: number;
  style: WaterStyle = "Lagoon";
  private own?: OwnWater;
  private colors?: Paint["finishes"];

  set(p: Pick<Paint, "finishes" | "waterFX" | "water">, heading: number, own?: OwnWater) {
    const fx = { ...p.waterFX, ...own?.fx };
    this.own = own;
    this.colors = p.finishes;
    this.optics.set((fx.clarity ?? 65) / 100, (fx.edge ?? 55) / 100, 0.26 + (fx.reach ?? 40) * 0.038);
    const a = fx.still ?? waves.Lake,
      b = fx.current ?? { ...waves.River, height: 0, size: 5, speed: 100, foam: 0 };
    const set = (v: T.Vector4, w: Waves) => v.set(w.height / 1000, w.size, w.speed / 100, w.noise / 100);
    set(this.still, a);
    this.waves = a;
    this.surf = fx.surf;
    this.steep = fx.steep;
    set(this.current, b);
    this.foam.set(a.foam / 100, b.foam / 100);
    const toward = ((fx.heading ?? heading) * Math.PI) / 180;
    this.heading.set(Math.sin(toward), -Math.cos(toward));
    this.dye(p.water ?? "Lagoon");
  }
  /** The colours of a look. A water's own look stands over the world's colours, and its own colours over both. */
  dye(style: WaterStyle) {
    const { own } = this, finishes = own?.look ? undefined : this.colors;
    this.style = own?.look ?? style;
    const [shallow, deep] = waters[this.style];
    this.tint.setHex(own?.shallow ?? finishes?.water?.color ?? shallow);
    this.deep.setHex(own?.deep ?? finishes?.deep?.color ?? deep);
  }
  /** Moves the waves to where they are at this time, in seconds. */
  roll(seconds: number) {
    beatAt(seconds, this.still, this.heading, this.calmBeat);
    beatAt(seconds, this.current, this.heading, this.streamBeat);
  }
}
