import * as T from "three";
import { expect, it, vi } from "vitest";
import { Shade } from "../src/shade.js";
import { CloseUp } from "../src/surface-close.js";

vi.mock("../src/quest-budget.js", async (original) => ({
  ...await original<typeof import("../src/quest-budget.js")>(), questBudget: true,
}));

it("keeps full sun on exterior, live, partly finished and specular receivers", () => {
  const shade = new Shade();
  const build = (lib: typeof T.ShaderLib.lambert, receiver: "building" | "traced" | "loose", finished: boolean) => {
    const shader = {
      defines: { FG_ROOMS: 1, ...(finished ? { FG_FINISHED: 1 } : {}) },
      uniforms: T.UniformsUtils.clone(lib.uniforms),
      vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader,
    };
    shade.bind(shader as never, undefined, receiver);
    return shader.fragmentShader;
  };
  for (const receiver of ["building", "traced"] as const) {
    const wall = build(T.ShaderLib.lambert, receiver, true);
    expect(wall).toContain("#define FG_ROOM_RESIDUAL");
    const condition = "fgRoomResidual=fgRoomOn && fgRoomFade>=1. && fgPlaceK>=0 && fgPlaceK<8 && fgRoomBeam==0. && daylight<=.008;";
    expect(wall.indexOf(condition)).toBeGreaterThan(wall.indexOf("daylight+=restored;"));
    expect(wall.indexOf(condition)).toBeLessThan(wall.indexOf("sunHere = sunSolid("));
    expect(wall).toContain("fgPlaceMoving(lamp.xyz,fgRoomP,list)");
    expect(build(T.ShaderLib.lambert, receiver, false)).not.toContain("fgRoomResidual");
    expect(build(T.ShaderLib.standard, receiver, true)).not.toContain("fgRoomResidual");
  }
  expect(build(T.ShaderLib.lambert, "loose", true)).not.toContain("fgRoomResidual");
  const src = T.ShaderChunk.shadowmap_pars_fragment;
  const centre = src.slice(src.indexOf("#ifdef FG_ROOM_RESIDUAL"), src.indexOf("vec2 less = 0.5"));
  expect(centre).toContain("if ( fgRoomResidual )");
  expect(centre.match(/textureLod\(/g)).toHaveLength(1);
  expect(centre).toContain("return textureLod(");
  expect(centre).toContain("dot( slope, point - at.xy )");
  expect(centre).not.toMatch(/uniform|varying/);
  expect(src).toContain("sunFilter(map,whole,sunRegion.z");
});

it("rejects only empty concrete and plaster pixels, leaving all gradients outside the guards", () => {
  const { relief, trowel } = CloseUp;
  expect(relief).toContain("if(fineWeight>0.){closeA=");
  expect(relief).toContain("if(dot(q,q)<.0064){float ring=length(q)");
  expect(.079 ** 2).toBeLessThan(.0064);
  expect(relief).toContain("if((!closeCheap && closeDot<.0014) || max(rim.x,rim.y)<.37 || max(abs(plane.x),abs(plane.y))>512.)");
  expect(trowel).toContain("if(abs(u)<.21 && abs(v)<.06)");
  expect(Math.fround(Math.exp(-1.6 * (.06 * 360) ** 2))).toBe(0);
  // Extremal centres and radii in positive and negative cells. Include corners
  // of the bounding square, so every possible point of the ball fits inside.
  const f = Math.fround;
  let farthest = 0;
  for (let cell = -6170; cell <= 6170; cell++) {
    for (const side of [-1, 1]) {
      const center = f(f(cell + f(.5 + side * .26)) * f(.083));
      const edge = f(center + side * f(.0085));
      farthest = Math.max(farthest, Math.abs(f(edge / f(.083)) - cell - .5));
    }
  }
  expect(farthest).toBeLessThan(.37);
});
