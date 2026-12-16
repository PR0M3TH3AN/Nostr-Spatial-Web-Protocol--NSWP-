import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { BUDGET, KIT_NAMES, budgetExit, isShaderLine, consoleFaults, consoleRules, facingFigures, formatBudget, judgeBudget, measureFaults, measureRules, perEye, rankCosts } from "../../../trials/lib/draw-budget-judge.mjs";

/**
 * The draw budget's arithmetic (trials/lib/draw-budget-judge.mjs), which `npm run budget` and the starter worlds' trials
 * judge by: 50 draws and 100,000 triangles an eye at the arrival, a frame's figure over the views it drew, the biggest
 * costs by draws, and the console lines that fail a world. The measuring itself is in a browser (trials/lib/draw-budget.mjs).
 */
type Row = { kit: boolean; material: string; mesh: string; id: number; calls: number; tris: number };
type Ranked = { whose: string; material: string; mesh: string; objects: number; calls: number; tris: number; perEye: number };

const frames = (calls: number[], tris = 1000) => calls.map((c) => ({ calls: c, tris: c * tris }));

describe("an eye's figures are a frame's over the views it drew", () => {
  it("is the budget the design gives: 50 draws and 100,000 triangles an eye", () => {
    expect(BUDGET).toEqual({ draws: 50, tris: 100_000 });
  });

  it("halves a frame of a headset that draws both eyes on their own, and leaves a single view as it is", () => {
    expect(perEye(96, 2)).toBe(48);
    expect(perEye(97, 2)).toBe(48.5);
    expect(perEye(40, 1)).toBe(40);
    expect(perEye(40, 0)).toBe(40);
    expect(perEye(40, null)).toBe(40);
    expect(perEye(null, 2)).toBeNull();
  });

  it("takes the middle frame of those that drew, and the most, for a facing", () => {
    const f = facingFigures({ label: "ahead", frames: [{ calls: 0, tris: 0 }, ...frames([100, 96, 98, 120, 96])], views: 2, live: { prog: 31, tex: 42 } });
    expect(f.frames).toBe(5);
    expect(f.calls).toBe(98);
    expect(f.callsMax).toBe(120);
    expect(f.eye).toEqual({ calls: 49, tris: 49_000 });
    expect(f.programs).toBe(31);
    expect(f.textures).toBe(42);
  });
});

describe("the budget is judged in every facing, by its middle frame an eye", () => {
  const facing = (label: string, calls: number[], tris = 1000, views = 2) => facingFigures({ label, frames: frames(calls, tris), views });

  it("passes a world within it in all four facings", () => {
    const v = judgeBudget([facing("ahead", [96, 98]), facing("left", [80]), facing("behind", [60]), facing("right", [100])]);
    expect(v.ok).toBe(true);
    expect(v.faults).toEqual([]);
    expect(v.worst.label).toBe("right");
  });

  it("fails a world over in one facing, by draws or by triangles, and names the facing", () => {
    const draws = judgeBudget([facing("ahead", [96]), facing("left", [104]), facing("behind", [60]), facing("right", [60])]);
    expect(draws.ok).toBe(false);
    expect(draws.worst.label).toBe("left");
    expect(draws.faults).toEqual(["left: 52 draws an eye, over the budget of 50"]);
    const tris = judgeBudget([facing("ahead", [20], 12_000)]);
    expect(tris.ok).toBe(false);
    expect(tris.faults[0]).toMatch(/^ahead: 120,000 triangles an eye, over the budget of 100,000$/);
  });

  it("fails a facing in which nothing was drawn: nothing was measured there", () => {
    const v = judgeBudget([facing("ahead", [40]), facingFigures({ label: "left", frames: [{ calls: 0, tris: 0 }] })]);
    expect(v.ok).toBe(false);
    expect(v.faults).toEqual(["left: no frame was drawn in the window, so nothing was measured"]);
  });

  it("takes a budget of the caller's own", () => {
    expect(judgeBudget([facing("ahead", [96])], { draws: 40, tris: 100_000 }).ok).toBe(false);
    expect(judgeBudget([facing("ahead", [96])], { draws: 48, tris: 100_000 }).ok).toBe(true);
  });
});

describe("the biggest costs, by draws", () => {
  const rows: Row[] = [
    ...Array.from({ length: 12 }, (_, i) => ({ kit: false, material: 'MeshStandardMaterial "stone"', mesh: `pillar-${i} < nave`, id: i, calls: 60, tris: 600 * 12 })),
    { kit: true, material: 'MeshBasicMaterial "glass"', mesh: "Mesh < nswp-menu-sheet < nswp-console", id: 100, calls: 120, tris: 240 },
    { kit: false, material: "MeshBasicMaterial", mesh: "sky", id: 101, calls: 60, tris: 60 * 2000 },
  ];

  it("groups objects alike (the same material, the same name but for its digits), per frame, with how many objects", () => {
    const top: Ranked[] = rankCosts(rows, 60, { views: 2 });
    expect(top[0]).toEqual({ whose: "world", material: 'MeshStandardMaterial "stone"', mesh: "pillar-# < nave", objects: 12, calls: 12, tris: 1440, perEye: 6 });
    expect(top[1]).toEqual({ whose: "kit", material: 'MeshBasicMaterial "glass"', mesh: "Mesh < nswp-menu-sheet < nswp-console", objects: 1, calls: 2, tris: 4, perEye: 1 });
    expect(top[2].mesh).toBe("sky");
    expect(top[2].tris).toBe(2000);
  });

  it("keeps the kit's and a world's apart, even under one name", () => {
    const same: Row[] = [
      { kit: true, material: "MeshBasicMaterial", mesh: "label", id: 1, calls: 10, tris: 20 },
      { kit: false, material: "MeshBasicMaterial", mesh: "label", id: 2, calls: 10, tris: 20 },
    ];
    expect(rankCosts(same, 10).map((r: Ranked) => r.whose).sort()).toEqual(["kit", "world"]);
  });

  it("adds what no three.js object drew as a row of its own, and names at most `top`", () => {
    const many: Row[] = Array.from({ length: 30 }, (_, i) => ({ kit: false, material: `M${String.fromCharCode(65 + (i % 26))}${i >= 26 ? "x" : ""}`, mesh: "thing", id: i, calls: 30 - i, tris: 0 }));
    const top: Ranked[] = rankCosts(many, 1, { loose: { calls: 100, tris: 50 } });
    expect(top).toHaveLength(10);
    expect(top[0].whose).toBe("none");
    expect(top[0].calls).toBe(100);
    expect(top.slice(1).map((r) => r.calls)).toEqual([30, 29, 28, 27, 26, 25, 24, 23, 22]);
    expect(rankCosts(many, 1, { top: 3 })).toHaveLength(3);
  });

  it("tells the kit's own drawing by name", () => {
    for (const name of ["nswp-console", "nswp-on-arm", "nswp-held-hand", "panels", "keyboard", "library", "captions-in-scene", "floor-marks", "door-offers"]) expect(KIT_NAMES.test(name)).toBe(true);
    for (const name of ["pews", "stage", "my-panels", "nswp", "environment"]) expect(KIT_NAMES.test(name)).toBe(false);
  });
});

describe("the console lines and measures that fail a world (settleScenery's, by default)", () => {
  it("fails on a piece of scenery that moved after merging", () => {
    const faults = consoleFaults(['settleScenery: "lamp-3" moved after merging; keepApart() it', "settleScenery: merged 40 meshes into 6"], consoleRules());
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/moved after merging/);
  });

  it("fails on a merge step longer than stepMs, and not on one within it", () => {
    expect(consoleFaults(["settleScenery: merge step 23.4 ms (cell 2,0)"], consoleRules())).toHaveLength(1);
    expect(consoleFaults(["settleScenery: merge step 12 ms (cell 2,0)"], consoleRules())).toEqual([]);
    expect(consoleFaults(["settleScenery: merge step 12 ms (cell 2,0)"], consoleRules(10))).toHaveLength(1);
  });

  it("leaves other lines alone, and a line that only mentions it later", () => {
    expect(consoleFaults(["[nswp] ready", 'a world says settleScenery: "x" moved after merging'], consoleRules())).toEqual([]);
    expect(consoleFaults(['settleScenery: "x" moved after merging'], [])).toEqual([]);
  });

  it("takes rules of the caller's own", () => {
    expect(consoleFaults(["THREE.WebGLProgram: Shader Error 1282"], [{ name: "a shader failed", pattern: /Shader Error/ }])).toEqual(["a shader failed: THREE.WebGLProgram: Shader Error 1282"]);
  });

  it("fails on a settleScenery measure longer than stepMs", () => {
    const measures = [
      { name: "settleScenery", duration: 22.5 },
      { name: "settleScenery cell 1", duration: 9 },
      { name: "something else", duration: 400 },
    ];
    expect(measureFaults(measures, measureRules())).toEqual(['a settleScenery measure longer than 16 ms: "settleScenery" 22.5 ms']);
    expect(measureFaults(measures, [])).toEqual([]);
  });
});

describe("the table a world maker reads", () => {
  const rows: Row[] = [{ kit: false, material: 'MeshStandardMaterial "stone"', mesh: "pillar-1 < nave", id: 1, calls: 3000, tris: 30000 }];
  const facings = ["ahead", "left", "behind", "right"].map((label, i) => facingFigures({ label, frames: frames(i === 2 ? [110, 112] : [80, 82]), views: 2, live: { prog: 30, tex: 40 }, rows }));

  it("says each facing a frame and an eye, the worst, and over budget the biggest costs", () => {
    const verdict = judgeBudget(facings);
    const text = formatBudget({ where: "https://cathedral.test/", facings, verdict });
    expect(text).toMatch(/^draw budget: https:\/\/cathedral\.test\//);
    expect(text).toMatch(/a frame drew 2 views/);
    expect(text).toMatch(/worst: behind, 56 draws/);
    expect(text).toMatch(/FAILED:\n {2}- behind: 56 draws an eye, over the budget of 50/);
    expect(text).toMatch(/biggest costs by draws, facing behind/);
    expect(text).toMatch(/pillar-# < nave/);
  });

  it("says within, with no costs unless asked, and adds the console's faults", () => {
    const within = facings.map((f) => ({ ...f, eye: { calls: 40, tris: 40_000 } }));
    const verdict = judgeBudget(within);
    expect(formatBudget({ where: "x", facings: within, verdict })).toMatch(/within the budget$/);
    expect(formatBudget({ where: "x", facings: within, verdict, costs: true })).toMatch(/biggest costs by draws/);
    expect(formatBudget({ where: "x", facings: within, verdict, faults: ["a line"] })).toMatch(/FAILED:\n {2}- a line/);
  });
});

describe("the run's exit: 3 on a shader or WebGL line, whatever the draws", () => {
  const within = [{ frames: 180 }, { frames: 180 }];
  it("is 3 on any shader or WebGL line, within the budget or over it, and before 'nothing measured'", () => {
    const shaderLines = ["THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported."];
    expect(budgetExit({ shaderLines, facings: within, ok: true })).toBe(3);
    expect(budgetExit({ shaderLines, facings: within, ok: false })).toBe(3);
    expect(budgetExit({ shaderLines, facings: [], ok: false })).toBe(3);
  });

  it("is 0 within, 1 over or failing, and 2 when no facing counted a frame", () => {
    expect(budgetExit({ shaderLines: [], facings: within, ok: true })).toBe(0);
    expect(budgetExit({ shaderLines: [], facings: within, ok: false })).toBe(1);
    expect(budgetExit({ shaderLines: [], facings: [{ frames: 0 }, { frames: 0 }], ok: true })).toBe(2);
    expect(budgetExit({ facings: [] })).toBe(2);
  });

  it("counts three's and the browser's shader and WebGL errors and warnings, never a log line that says 'shader'", () => {
    expect(isShaderLine("THREE.WebGLProgram: Shader Error 1282 - VALIDATE_STATUS false", "error")).toBe(true);
    expect(isShaderLine("THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.", "warning")).toBe(true);
    expect(isShaderLine("[.WebGL-0x1234]GL_INVALID_OPERATION: glDrawElements: Insufficient buffer size.", "warning")).toBe(true);
    expect(isShaderLine("WebGL: INVALID_VALUE: texImage2D: bad image data", "error")).toBe(true);
    expect(isShaderLine("shader programs warmed: 25", "log")).toBe(false);
    expect(isShaderLine("the door's sign is up", "warning")).toBe(false);
  });
});
