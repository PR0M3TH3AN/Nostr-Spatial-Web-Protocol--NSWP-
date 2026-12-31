import "../place-switches.js";
import { readFileSync } from "node:fs";
import * as T from "three";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { guardScene } from "../bake-place-scene.js";
import { gather, readPlace } from "../src/place-file.js";
import { pixelWork } from "../src/pixel-work.js";

let scene: Awaited<ReturnType<typeof guardScene>>;
beforeAll(async () => { scene = await guardScene(); });
afterAll(() => scene.b.coatings.shade.rooms.place.dispose());

it("keeps the X10 tour address while switching only the light comparison", async () => {
  vi.stubGlobal("__x10Try", true);
  vi.stubGlobal("location", { pathname: "/x10/", search: "?light=baseline" });
  try {
    vi.resetModules();
    expect((await import("../src/pixel-work.js")).pixelWork.lightSavings).toBe(false);
    expect((await import("../src/address.js")).pageAddress()?.search).toBe("?tour=guard");
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});

it("keeps the X10 counts beside the moving casters over successive frames", async () => {
  const { b, models } = scene, place = b.coatings.shade.rooms.place;
  const file = gather(await readPlace(readFileSync(new URL("../places/guard-built.light", import.meta.url))));
  place.add(file);
  place.show("built");
  for (let frame = 0; frame < 2; frame++) {
    place.frame(b, {models, list:[], fixtures:new Map()});
    const data = place.uniforms.fgPlaceBook.value!.image.data as unknown as Float32Array;
    file.book.rooms.forEach((_, room) => {
      const first = 4 * (256 * (1 + 2 * (room >> 4)) + 16 * (room & 15));
      let n = 0;
      while (n < 8 && data[first + 8 * n + 3]! > 0) n++;
      const count = data[4 * (512 * (room >> 4) + 80 + (room & 15)) + 2];
      expect(count).toBe(n);
    });
  }
});

function shader(kind: "building" | "loose" | "ceiling", finished = true) {
  const shade = scene.b.coatings.shade;
  const s = { ...(kind === "loose" ? T.ShaderLib.physical : T.ShaderLib.lambert), uniforms: {},
    defines: { FG_ROOMS: 1, FG_PROBES: 1, ...(finished && { FG_FINISHED: 1 }) } } as T.WebGLProgramParametersWithUniforms;
  if (kind === "ceiling") shade.ceiling(s);
  else shade.bind(s, undefined, kind);
  return s;
}

it("skips only discarded probe light after a hit, retaining diagnostic, live and fading paths", () => {
  const guard = "fgPlaceHit && fgPlaceK<8 && fgRoomFade>=1. && fgProbeEye.w==1.";
  for (const kind of ["building", "loose", "ceiling"] as const) {
    const code = shader(kind).fragmentShader;
    expect(code).toContain(guard);
    expect(code.indexOf(guard)).toBeGreaterThan(code.indexOf("fgPlaceRead(fgRoomP,fgRoomN)"));
    expect(code.indexOf(guard)).toBeLessThan(code.indexOf("vec4 fgSeen=fgProbeLight"));
    expect(shader(kind,false).fragmentShader).not.toContain(guard);
  }
});

it("restores the full loop and probe reads for exact image comparisons", () => {
  const fast = shader("loose");
  try {
    pixelWork.lightSavings = false;
    const old = shader("loose");
    expect(old.fragmentShader).not.toContain("fgGleams");
    expect(old.fragmentShader).not.toContain("fgRoomFade>=1. && fgProbeEye.w");
    expect(fast.fragmentShader).toContain("fgGleams");
    expect(fast.fragmentShader.indexOf("fgGleams")).toBeLessThan(fast.fragmentShader.indexOf("vec4 bulb=texelFetch"));
    const inputs = (s: string) => s.match(/(?:uniform|varying) [^;]+;/g);
    expect(inputs(fast.vertexShader)).toEqual(inputs(old.vertexShader));
    expect(inputs(fast.fragmentShader)).toEqual(inputs(old.fragmentShader));
  } finally { pixelWork.lightSavings = true; }
});

it("only removes unreachable bulbs on actual X10 pieces, in both moods", async () => {
  const { b, models } = scene, place = b.coatings.shade.rooms.place;
  for (const mood of ["built","evening"]) {
    const file = gather(await readPlace(readFileSync(new URL("../places/guard-"+mood+".light",import.meta.url))));
    place.add(file); place.show(mood);
    place.frame(b,{models, list:[], fixtures:new Map()});
    const u = place.uniforms, data = u.fgPlaceBook.value!.image.data as unknown as Float32Array;
    const groups: string[][] = file.book.rooms.map(() => []);
    let removed = 0;
    for (let k=0;k<256;k++) {
      const at = 4*(u.fgPlaceAt.value.z+2*k), id = data[at+3]!;
      if (!id) continue;
      const room = (id&127)-1, first = 4*(256+16*room);
      let count = 0;
      while(count<8 && data[first+8*count+3]!>0) count++;
      const code = -data[at+7]!, mask = code>0 ? id>>7 : (1<<count)-1;
      const kept = mask.toString(2).replaceAll("0","").length;
      groups[room]!.push(count+"→"+kept);
      if (kept===count) continue;
      const half = [0,1,2].map(j=>((code>>(8+5*j))&31)/8);
      for (let i=0;i<count;i++) if (!(mask&(1<<i))) {
        const o = first + i*8, delta = half.map((_,j)=>data[at+j]!-data[o+j]!);
        const closest = Math.hypot(...delta.map((v,j)=>Math.max(0,Math.abs(v)-half[j]!)));
        const path = -data[o+7]!;
        let blocked = false;
        for (let l=0;l<path%16;l++) {
          const p = 4*(Math.floor(path/16)+l);
          // An entire box beyond the same plane, including all eight corners.
          blocked ||= Array.from({length:8}, (_,c) => delta.reduce((d,v,j)=>d+(v+((c>>j)&1?1:-1)*half[j]!)*data[p+j]!,0)>data[p+3]!).every(Boolean);
        }
        expect(closest>=data[o+3]! || blocked).toBe(true);
        removed++;
      }
    }
    console.log(mood, removed, groups.map((g,i)=>i+" "+g.join(" ")).join("\n"));
    expect(removed).toBeGreaterThan(0);
  }
});
