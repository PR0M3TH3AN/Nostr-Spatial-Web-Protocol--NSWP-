import {DISTRICT_MM} from "./district.js";
import type { Recipe, Stroke } from "./recipe.js";
import { contact, fieldReader, valueNoise } from "./field.js";
import { N, patch, limit } from "./flow.js";

// One local storm / thaw / gust. No simulation at render time. Use the
// connected floor near the contact, even if a cave roof is overhead.
export function transport(r: Recipe, s: Stroke) {
  const b = patch(s,r.boundsMm[3]),
    sample = fieldReader(r),
    rad = s.radiusMm,
    p = s.profile!;
  const max = limit(rad),
    count = N * N,
    heights = new Float64Array(count).fill(NaN);
  const delta = new Int16Array(count),
    water = new Float32Array(count),
    grain = new Float32Array(count);
  const active: number[] = [];
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const x = Math.round(b.x + i * b.dx),
        z = Math.round(b.z + j * b.dz),
        k = i + j * N;
      const hit = contact(s, x, z);
      if (!hit || x < r.boundsMm[0] || x > r.boundsMm[3] || z < r.boundsMm[2] || z > r.boundsMm[5]) continue;
      // Search in both directions for the nearest solid-to-air transition.
      const y = Math.round(hit.target),
        dir = sample(x, y, z) > 0 ? -1 : 1;
      let lo = y,
        hi = y,
        found = false;
      for (let d = 100; d <= rad; d += 100) {
        const t = y + dir * d;
        if (t < r.boundsMm[1] || t > r.boundsMm[4]) break;
        const air = sample(x, t, z) > 0;
        if (air === (dir === 1)) {
          lo = dir === 1 ? t - 100 : t;
          hi = lo + 100;
          found = true;
          break;
        }
      }
      if (!found) continue;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (sample(x, mid, z) > 0) hi = mid;
        else lo = mid;
      }
      heights[k] = lo;
      active.push(k);
      water[k] = hit.weight;
      grain[k] = valueNoise(r.seed, x+(r.district?.[0]??0)*DISTRICT_MM, z+(r.district?.[1]??0)*DISTRICT_MM, Math.max(300, Math.round(p.scale * 0.42)), 18) / 65536;
    }
  // Gather runoff from a collar around the stroke. The 33² routing grid is
  // transient worker memory. Only the original signed patch goes on the wire.
  if (s.pattern === "watershed") {
    const pad = 8,
      width = N + 2 * pad;
    const ground = new Float64Array(width * width).fill(NaN);
    const rain = new Float32Array(ground.length);
    const cells: number[] = [];
    const inside = (i: number, j: number) => (i >= 0 && i < N && j >= 0 && j < N ? i + j * N : -1);
    for (let j = -pad; j < N + pad; j++)
      for (let i = -pad; i < N + pad; i++) {
        const x = Math.round(b.x + i * b.dx),
          z = Math.round(b.z + j * b.dz);
        if (x < r.boundsMm[0] || x > r.boundsMm[3] || z < r.boundsMm[2] || z > r.boundsMm[5]) continue;
        const a = i + pad + (j + pad) * width,
          k = inside(i, j);
        if (Number.isFinite(heights[k])) ground[a] = heights[k]!;
        else {
          ground[a] = sample.top(x, z);
          rain[a] = 1;
          cells.push(a);
        }
      }
    cells.sort((a, d) => ground[d]! - ground[a]!);
    for (const a of cells) {
      let best = 0,
        to = a;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const t = a + i + j * width;
          if (t === a || Math.abs((t % width) - (a % width)) > 1) continue;
          const g = (ground[a]! - ground[t]!) / Math.hypot(i * b.dx, j * b.dz);
          if (g > best) {
            best = g;
            to = t;
          }
        }
      if (a === to) continue;
      const k = inside((to % width) - pad, Math.floor(to / width) - pad);
      if (Number.isFinite(heights[k])) water[k] += rain[a]! * Math.min(1, water[k]!);
      else rain[to] += rain[a]!;
    }
  }
  return route(r,s,b,N,active,heights,water,grain,delta,max);
}

// Same sediment rules on a projection of the touched face. Columns that
// belong to another sheet are absent from the routing graph.
export function route(r:Recipe,s:Stroke,b:{dx:number;dz:number},N:number,active:number[],heights:Float64Array,
  water:Float32Array,grain:Float32Array,delta:Int16Array,max:number) {
  const p=s.profile!;
  const wind = [-N, 1 - N, 1, N + 1, N, N - 1, -1, -N - 1][Math.round((r.studio?.wind?.heading ?? 90) / 45) % 8]!;
  const real = (i: number, k: number) => Number.isFinite(heights[i]) && Math.abs((i % N) - (k % N)) <= 1;
  const intensity = (Math.min(max, p.height) * s.strength!) / 3;
  const transfer = (a: number, d: number, v: number) => {
    const m = Math.min(max + delta[a]!, max - delta[d]!, Math.max(0, Math.round(v)));
    delta[a] -= m;
    delta[d] += m;
  };
  // Acyclic downhill routing. Tributaries accumulate before the trunk.
  active.sort((a, d) => heights[d]! - heights[a]!);
  for (const k of active) {
    const h = heights[k]!,
      jitter = 1 + ((grain[k]! - 0.5) * p.noise) / 100;
    let shelter = 0;
    for (let a = k - wind, n = 1; n <= 4 && real(a, a + wind); n++, a -= wind)
      shelter = Math.max(shelter, (heights[a]! - h) / (n * Math.max(b.dx, b.dz)));
    const exposure = 1 / (1 + 4 * shelter);
    if (s.pattern === "wind") {
      const to = k + wind;
      if (real(to, k)) transfer(k, to, intensity * 0.5 * exposure * jitter * (0.35 + 0.65 * grain[k]!));
      continue;
    }
    let to = k,
      slope = 0;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const a = k + di + dj * N;
        if (a === k || !real(a, k)) continue;
        const gradient = (h - heights[a]!) / Math.sqrt((di * b.dx) ** 2 + (dj * b.dz) ** 2);
        if (gradient > slope) {
          to = a;
          slope = gradient;
        }
      }
    if (to === k) continue;
    const drop = h - heights[to]!;
    if (s.pattern === "thermal") {
      // Only loose slopes above the angle of repose slip.
      transfer(k, to, Math.min(intensity * jitter, 0.4 * drop * Math.max(0, 1 - 0.57 / slope)));
    } else if (s.pattern === "frost") {
      const split = Math.max(0, 1 - Math.abs(grain[k]! - 0.5) * 6);
      transfer(k, to, Math.min(0.48 * drop, intensity * (0.07 + 0.93 * split) * Math.min(1, 0.2 + slope)));
    } else {
      if (s.pattern === "rainshadow") water[k] *= exposure;
      const flow = water[k]!;
      water[to] += flow;
      // Carry incoming grains while steep, let them settle in slower reaches.
      const capacity = Math.min(0.45 * drop, intensity * Math.min(1, slope) * Math.sqrt(flow) * 0.54 * jitter);
      transfer(k, to, capacity + Math.max(0, delta[k]!) * Math.min(0.85, slope));
    }
  }
  return Array.from(delta);
}
