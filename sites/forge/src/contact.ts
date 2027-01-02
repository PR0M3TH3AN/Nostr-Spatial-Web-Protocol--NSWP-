import * as T from "three";
import type { Site } from "./fx-data.js";
import { deep as D, tall as H, wide as W, type AirVolume } from "./air-volume.js";

// Bake distance to nearby structural brushes in recipe space. A surface
// samples a little outside itself, so only a SECOND nearby face should
// make a tight seam. No per-eye depth buffer, UV unwrap or runtime rays.
/** `one`: boxes of the same thing shade once, by the nearest of them, and where it is flush with its wall only as far as the wall doesn't. */
type One = { flush?: true };
type Shape = { one?: One; tint: number; p: T.Vector3; half: T.Vector3; cos: number; sin: number };
const reach = 1.25;
export class Contacts {
  readonly origin = new T.Vector3();
  readonly size = new T.Vector3();
  readonly amount = { value: 0 };
  private strength = 0.85;
  private shapes: Shape[] = [];
  get sources(): readonly Shape[] {return this.shapes;}
  private bounds = new T.Box3();
  private field = new Uint8Array(W * H * D);
  /** `air`: the picture the walls read it from. A worker has none. */
  constructor(private readonly air?: AirVolume) {}
  private visible=true;
  get shown(){return this.visible;}
  set shown(on:boolean){this.visible=on;this.set(this.strength);}
  set(strength: number) {
    this.strength = strength;
    this.amount.value = this.visible && this.shapes.length ? strength : 0;
  }
  clear() {
    this.shapes.length = 0;
    this.bounds.makeEmpty();
    this.amount.value = 0;
  }
  add = (p: T.Vector3, s: T.Vector3, q: T.Quaternion, tint=0x99a1ab, one?: One) => {
    const half = s.clone().multiplyScalar(0.5);
    const cos = 1 - 2 * q.y * q.y,
      sin = 2 * q.w * q.y;
    const extent = new T.Vector3(
      Math.abs(cos) * half.x + Math.abs(sin) * half.z,
      half.y,
      Math.abs(sin) * half.x + Math.abs(cos) * half.z,
    );
    this.bounds.expandByPoint(p.clone().sub(extent)).expandByPoint(p.clone().add(extent));
    this.shapes.push({ p: p.clone(), half, cos, sin, tint, ...(one ? { one } : {}) });
  };
  // A worker can bake this volume before the new buildings are visible.
  // Keep the texture and uniform objects bound to the current material.
  snapshot() {
    return {data:this.field,origin:this.origin.toArray(),size:this.size.toArray()};
  }
  install(snapshot:ReturnType<Contacts["snapshot"]>){
    this.origin.fromArray(snapshot.origin);
    this.size.fromArray(snapshot.size);
    this.field=snapshot.data;
    this.air?.contacts(this.field);
    this.set(this.strength);
  }
  bake(wheels: readonly Site[] = []) {
    if (!this.shapes.length) return;
    this.bounds.getSize(this.size).addScalar(2 * reach).max(new T.Vector3(8, 4, 8));
    this.bounds.getCenter(this.origin).addScaledVector(this.size, -0.5);
    this.field.fill(0);
    const dx = this.size.x / W,
      dy = this.size.y / H,
      dz = this.size.z / D;
    // Bound work even for hundreds of coincident room-sized brushes.
    let remaining = 4 * W * H * D;
    let group: One | undefined, most: Uint8Array | undefined;
    for (const { p, half, cos, sin, one } of this.shapes) {
      if (one && one !== group) most = most?.fill(0) ?? new Uint8Array(this.field.length);
      group = one;
      const x = p.x - this.origin.x,
        y = p.y - this.origin.y,
        z = p.z - this.origin.z;
      const rx = Math.abs(cos) * half.x + Math.abs(sin) * half.z + reach;
      const rz = Math.abs(sin) * half.x + Math.abs(cos) * half.z + reach;
      const x0 = Math.max(0, Math.floor((x - rx) / dx)),
        x1 = Math.min(W, Math.ceil((x + rx) / dx));
      const y0 = Math.max(0, Math.floor((y - half.y - reach) / dy)),
        y1 = Math.min(H, Math.ceil((y + half.y + reach) / dy));
      const z0 = Math.max(0, Math.floor((z - rz) / dz)),
        z1 = Math.min(D, Math.ceil((z + rz) / dz));
      remaining -= (x1 - x0) * (y1 - y0) * (z1 - z0);
      if (remaining < 0) break;
      for (let k = z0; k < z1; k++) {
        const v = (k + 0.5) * dz - z;
        for (let j = y0; j < y1; j++) {
          const h = Math.max(0, Math.abs((j + 0.5) * dy - y) - half.y);
          for (let i = x0; i < x1; i++) {
            const u = (i + 0.5) * dx - x;
            const a = Math.max(0, Math.abs(cos * u - sin * v) - half.x);
            const b = Math.max(0, Math.abs(sin * u + cos * v) - half.z);
            const d = a * a + b * b + h * h;
            if (d >= reach * reach) continue;
            const index = i + W * (j + H * k);
            // Add smooth, rapidly decaying contributions. Subtract the
            // expected response of one isolated plane in the shader.
            const t = 1 - Math.sqrt(d) / reach;
            let add = Math.round(175 * t * t);
            if (one) { const had = one.flush ? this.field[index] : most![index]; if (add <= had) continue; most![index] = add; add -= had; }
            this.field[index] = Math.min(255, this.field[index] + add);
          }
        }
      }
    }
    // Stationary wheels occlude the plate behind them. Approximate
    // hub and rim, not individual rotating spokes. Never enlarge the
    // structural field for a distant prop or leave a moving shadow baked in.
    for (const wheel of wheels) {
      if (wheel.kind !== "Valve" || wheel.track) continue;
      const angle = wheel.yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      const x = wheel.x / 1000 - this.origin.x, y = wheel.y / 1000 - this.origin.y, z = wheel.z / 1000 - this.origin.z;
      const r = Math.min(wheel.w, wheel.h) * .0005, depth = wheel.d * .00011;
      const spread = Math.min(.65, r + .15), pad = r + spread, along = depth + spread;
      const rx = Math.abs(c) * pad + Math.abs(s) * along, rz = Math.abs(s) * pad + Math.abs(c) * along;
      const x0 = Math.max(0, Math.floor((x-rx)/dx)), x1 = Math.min(W, Math.ceil((x+rx)/dx));
      const y0 = Math.max(0, Math.floor((y-pad)/dy)), y1 = Math.min(H, Math.ceil((y+pad)/dy));
      const z0 = Math.max(0, Math.floor((z-rz)/dz)), z1 = Math.min(D, Math.ceil((z+rz)/dz));
      if (x1<=x0 || y1<=y0 || z1<=z0) continue;
      const visits = (x1-x0)*(y1-y0)*(z1-z0);
      if (visits > remaining) continue;
      remaining -= visits;
      for (let k=z0; k<z1; k++) for (let j=y0; j<y1; j++) for (let i=x0; i<x1; i++) {
        const u = (i+.5)*dx-x, v = (k+.5)*dz-z, h = (j+.5)*dy-y;
        const radius = Math.sqrt((c*u-s*v)**2 + h*h);
        const radial = Math.max(0, Math.min(radius-.22*r, Math.abs(radius-.84*r)-.1*r));
        const axial = Math.max(0, Math.abs(s*u+c*v)-depth);
        const falloff = 1 - (radial*radial + axial*axial)/(spread*spread);
        if (falloff <= 0) continue;
        const index = i + W*(j+H*k);
        this.field[index] = Math.min(255, this.field[index]+Math.round(111*falloff*falloff));
      }
    }
    this.air?.contacts(this.field);
    this.set(this.strength);
  }
}
