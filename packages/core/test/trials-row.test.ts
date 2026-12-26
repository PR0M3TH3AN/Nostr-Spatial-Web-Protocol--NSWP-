import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { affected, alone, catalogue, measures } from "../../../scripts/trials-plan.mjs";
import { attempt, cool, cpuSample, evidence, exitCode, idlePercent, quietFor, rowTimer, schedule, verdict } from "../../../scripts/trials-run.mjs";
import { oncePerRevision, parse, reportPrefix, tableRow } from "../../../scripts/trials-row.mjs";

const root = join(__dirname, "../../..");
const folders: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(root, ".shots-row-test-"));
  folders.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function put(dir: string, file: string, body: string) {
  const path = join(dir, "trials", file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}
const rowsFor = (names: string[]) => names.map(name => ({
  name, status: "unclear", attempts: [] as any[], reason: name === "meter" ? "timed" : undefined,
}));

describe("trials row", () => {
  it("names trials and bounds the pool and each attempt", () => {
    expect(parse(["a", "trials/b.mjs", "a"])).toMatchObject({ names: ["a", "b"], jobs: 3, against: "origin/main" });
    expect(parse(["--jobs", "1", "--changed", "--timeout", "10"])).toMatchObject({ jobs: 1, timeout: 10000 });
    for (const args of [["../elsewhere"], ["--jobs", "0", "one"], ["--timeout", "-1", "two"], []])
      expect(() => parse(args)).toThrow();
  });

  it("keeps each build and its outcome once for all callers", async () => {
    const calls: string[] = [];
    const build = oncePerRevision(async (id: string) => {
      calls.push(id);
      if (id === "base") throw new Error("not built");
      return id;
    });
    expect(await Promise.all([build("here"), build("here")])).toEqual(["here", "here"]);
    for (let i = 0; i < 2; i++) await expect(build("base")).rejects.toThrow("not built");
    expect(calls).toEqual(["here", "base"]);
  });

  it("fills the pool, drains it before measurements and retries, and compares two quiet runs", async () => {
    const controller = new AbortController();
    const dir = scratch();
    const base = join(dir, "main");
    const ok = 'console.log("OK");';
    const red = 'console.log("FAIL: red button", "hidden"); process.exit(1);';
    const rows = rowsFor(["green", "old", "new", "unsteady", "meter"]);
    for (const { name } of rows) {
      put(dir, name + ".mjs", `
        import { writeFileSync, existsSync } from "node:fs";
        writeFileSync(process.env.SHOTS + "/picture", process.env.TMPDIR);
        ${name === "unsteady" ? 'if (existsSync("tried")) process.exit(0); writeFileSync("tried", "1");' : ""}
        ${["green", "meter"].includes(name) ? ok : red}
      `);
      put(base, name + ".mjs", `
        import { writeFileSync } from "node:fs";
        writeFileSync(process.env.SHOTS + "/picture", process.env.TMPDIR);
        ${name === "old" ? red : ok}
      `);
    }
    let running = 0, peak = 0;
    const order: string[] = [];
    await schedule(rows, 2, async (name: string, phase: string) => {
      if (phase !== "first" || name === "meter") expect(running).toBe(0);
      peak = Math.max(peak, ++running);
      order.push(phase + "/" + name);
      const result = await attempt(phase.startsWith("against") ? base : dir, name, join(dir, name, phase), {
        args: [], signal: controller.signal, timeout: 6000, env: process.env,
      });
      running--;
      expect(readFileSync(join(result.shots, "picture"), "utf8")).toBe(join(dir, name, phase, "tmp"));
      expect(existsSync(result.log)).toBe(true);
      return result;
    }, controller.signal);
    expect(peak).toBe(2);
    expect(order.slice(4)).toEqual(["first/meter", "retry/old", "against-1/old", "against-2/old",
      "retry/new", "against-1/new", "against-2/new", "retry/unsteady"]);
    expect(rows.map(r => r.status)).toEqual(["green", "old", "new", "unsteady", "green"]);
    expect(exitCode(rows)).toBe(1);
    expect(exitCode(rows.filter(r => r.status !== "new"))).toBe(0);
  }, 30000);

  it("reaps even detached descendants of a hanging trial and leaves this worker alive", async () => {
    const dir = scratch();
    put(dir, "hang.mjs", `
      import { spawn } from "node:child_process";
      const c = spawn(process.execPath, ["-e", "setInterval(()=>{}, 1000)"], { detached: true, stdio: "ignore" });
      console.log(c.pid);
      process.on("SIGTERM", () => {});
      setInterval(()=>{}, 1000);
    `);
    const run = await attempt(dir, "hang", join(dir, "hung"), {
      args: [], timeout: 1500, env: process.env, signal: new AbortController().signal,
    });
    expect(run.timedOut).toBe(true);
    const pid = Number(readFileSync(run.log, "utf8").trim());
    expect(pid).toBeGreaterThan(1);
    expect(() => process.kill(pid, 0)).toThrow(/ESRCH/);
    expect(verdict([run, run, run, run])).toBe("unclear");
    expect(exitCode([{ status: "unclear" }])).toBe(1);
  }, 10000);

  it("keeps crashes, inconclusive measurements and inconsistent comparisons unclear", async () => {
    const dir = scratch();
    put(dir, "crash.mjs", 'throw new Error("trial stopped");');
    const crash = await attempt(dir, "crash", join(dir, "crashed"), {
      args: [], timeout: 6000, env: process.env, signal: new AbortController().signal,
    });
    expect(crash.code).toBe(1);
    expect(crash.failure).toBeNull();
    const green = { code: 0 }, red = { code: 1, failure: "FAIL a" }, other = { code: 1, failure: "FAIL b" };
    for (const attempts of [[crash, crash, crash, crash], [crash, crash, green, green], [red, red, green, red],
      [red, other, green, green], [red, red, other, other], [red, red, {}, {}], [{ code: 3 }, green]])
      expect(verdict(attempts)).toBe("unclear");
  });

  it("compares the words and values of failing checks", () => {
    const failed = (value: number) => JSON.stringify({ door: { failed: value } }, null, 1) + "\n1 not as expected";
    expect(evidence(failed(1))).not.toBe(evidence(failed(2)));
    expect(evidence("green 2ms\nFAILED\na\nb")).toBe(evidence("green 3ms\nFAILED\na\nb"));
    expect(evidence("FAIL a\nFAIL b")).not.toBe(evidence("FAIL a\nFAIL c"));
    expect(evidence("FAIL panel {\n  state: 1\n}")).not.toBe(evidence("FAIL panel {\n  state: 2\n}"));
    const assertion = (n: number) => `AssertionError [ERR_ASSERTION]: expected\n+ ${n}\n- 1\n    at fn`;
    expect(evidence(assertion(2))).not.toBe(evidence(assertion(3)));
    expect(evidence("1 failed")).toBeNull();
    expect(evidence("")).toBeNull();
  });

  it("uses idle tick deltas, excludes guest ticks and treats I/O wait as busy", () => {
    const before = cpuSample("cpu  10 20 30 40 50 60 70 80 9 11\ncpu0  1 2 3 4 5 6 7 8");
    const after = cpuSample("cpu  10 20 30 125 65 60 70 80 50 51");
    expect(idlePercent(before, after)).toBe(85);
    expect(() => cpuSample("cpu0  1 2 3 4")).toThrow();
    expect(() => idlePercent(before, before)).toThrow();
  });

  // One hundred ticks per interval. No sleep or dependence on this machine's load.
  function machine(percent: number[], temperatures: number[] = []) {
    let time = 0, interval = 0, idle = 0;
    return {
      now: () => time,
      pause: async (ms: number) => {
        time += ms;
        idle += percent[interval++] ?? 0;
      },
      read: () => ({ idle, total: 100 * interval, cpus: 12, temp: temperatures[interval] ?? null }),
    };
  }

  it("takes a fresh five seconds for solo runs, with the temperature guard and cancellation", async () => {
    const controller = new AbortController();
    const limits = { temp: 80, load: 12, signal: controller.signal };
    expect(await cool(limits, "alone", machine([84, 95, 85], [30, 40, 90, 50]))).toMatchObject({
      idle: 85, seconds: 5, waitMs: 15000,
    });
    expect(await cool({ ...limits, load: 6 }, "pool", machine([49, 50]))).toMatchObject({ waitMs: 2000 });
    expect(quietFor({}, "first", 3)).toBe("pool");
    expect(quietFor({}, "retry", 3)).toBe("alone");
    expect(quietFor({}, "against-2", 3)).toBe("alone");
    controller.abort();
    await expect(cool(limits, "alone")).rejects.toThrow();
  });

  it("requires 95% across twenty seconds and 85% in the last five for measurements", async () => {
    const limits = { temp: 80, load: 12, signal: new AbortController().signal };
    expect(await cool(limits, "measurement", machine([94, 95, 95, 95, 95]))).toMatchObject({
      waitMs: 25000, seconds: 20, idle: 95,
    });
    expect(await cool(limits, "measurement", machine([100, 100, 100, 80, 100]))).toMatchObject({
      waitMs: 25000, idle: 95, recent: 100,
    });
  });

  it("leaves a noisy trial unclear after ten minutes and prints the measured figure", async () => {
    const signal = new AbortController().signal;
    const rows = rowsFor(["meter"]);
    let starts = 0;
    await schedule(rows, 3, async () => {
      const admission = await cool({ temp: 85, signal }, "measurement", machine(Array(120).fill(94)));
      if (admission.error) return { admission, error: admission.error };
      starts++;
      return { code: 0 };
    }, signal);
    expect(starts).toBe(0);
    expect(rows[0].status).toBe("unclear");
    expect(rows[0].attempts).toHaveLength(1);
    expect(rows[0].attempts[0].admission.waitMs).toBe(600000);
    expect(tableRow(rows[0]).detail).toContain("94.00% idle over 20s");
    expect(exitCode(rows)).toBe(1);
  });

  it("prints the changing figures for the same failed check without forgiving it", async () => {
    const red = (n: number) => ({ code: 1, failure: evidence(`FAIL draw time ${n}ms at 90Hz`) });
    const rows = rowsFor(["panel"]);
    const attempts = [red(16.5), red(17), red(11), red(11)];
    await schedule(rows, 3, async () => attempts.shift(), new AbortController().signal);
    expect(rows[0].status).toBe("same check, other figure");
    expect(tableRow(rows[0]).detail).toBe("16.5 / 17 / 11 / 11");
    expect(exitCode(rows)).toBe(1);
    const check = (name: string, x: number) => ({ code: 1, failure: evidence(JSON.stringify({ [name]: { failed: { x } } })) });
    const a = check("door 1", -2), b = check("door 1", 3), c = check("door 2", -2);
    expect(verdict([a, a, b, b])).toBe("same check, other figure");
    expect(verdict([a, a, c, c])).toBe("unclear");
    expect(verdict([a, a, a, a])).toBe("old");
    expect(verdict([a, a, b, { code: 0 }])).toBe("unclear");
    expect(verdict([a, b, { code: 0 }, { code: 0 }])).toBe("unclear");
  });

  it("counts overlapping wall time once and separates waiting, both builds and tests", async () => {
    let now = 0;
    const timer = rowTimer(() => now);
    now += 4;
    await timer.during("buildMs", async () => {
      now += 10;
      await timer.during("waitMs", () => { now += 5; });
    });
    await timer.during("testMs", async () => {
      now += 8;
      await timer.during("testMs", () => { now += 7; });
      await timer.during("waitMs", () => { now += 2; });
    });
    await timer.during("buildMs", () => { now += 6; });
    await timer.during("waitMs", () => { now += 20; });
    await timer.during("testMs", () => { now += 3; });
    expect(timer.read()).toEqual({ waitMs: 25, buildMs: 16, testMs: 20, otherMs: 4, ms: 65 });
    expect(reportPrefix("1234567890abcdef")).toBe("1234567890ab-row-");
  });

  it("reserves every hardware graphics trial, the Forge suite and the timing and sound groups", () => {
    const entries = catalogue(root);
    for (const name of ["voice", "speak-in-a-room", "talk", "first-click-presses", "typing-in-vr", "payment-first",
      "forge-strokes", "forge-offer-time", "forge-water-joints", "forge-beside-caves", "test:forge"]) {
      const entry = entries.find((e: any) => e.name === name);
      expect(entry.reason, name).toBeTruthy();
      expect(quietFor(entry, "against-1", 3)).toBe("measurement");
    }
    expect(parse(["--vulkan", "sites/forge/test", "test:forge"])).toMatchObject({ names: ["test:forge"], vulkan: true });
    expect(affected(entries, ["sites/forge/test/river-edit.test.ts"]).map((e: any) => e.name)).toEqual(["test:forge"]);
    const dir = scratch();
    put(dir, "forge-crowded.mjs", "");
    put(dir, "ground-speed.mjs", "");
    put(dir, "river.mjs", "");
    put(dir, "graphics.mjs", 'process.argv.includes("--vulkan")');
    put(dir, "other.mjs", 'args = [...GRAPHICS]');
    for (const entry of catalogue(dir)) expect(entry.reason, entry.name).toBeTruthy();
  });

  it("follows trial imports through helpers and pages and includes shared changes", () => {
    const dir = scratch();
    put(dir, "first.mjs", 'import "./lib/helper.mjs";');
    put(dir, "lib/helper.mjs", 'import "../page.ts";');
    put(dir, "page.ts", 'join(root, "sites", "gallery", "dist"); performance.now();');
    put(dir, "second.mjs", 'join(root, "sites/forge/dist");');
    put(dir, "live.mjs", "");
    put(dir, "stand-in-relay.mjs", "");
    const entries = catalogue(dir);
    const pick = (path: string) => affected(entries, [path]).map((e: { name: string }) => e.name);
    expect(entries[0].timed).toBe(true);
    expect(pick("trials/page.ts")).toEqual(["first"]);
    expect(pick("sites/gallery/src/game.ts")).toEqual(["first"]);
    expect(pick("sites/forge/world.json")).toEqual(["second"]);
    expect(pick("packages/sdk/src/world.ts")).toEqual(["first", "second"]);
    expect(pick("docs/notes.md")).toEqual([]);
  });

  it("stops admission on cancellation and records incomplete rows", async () => {
    const controller = new AbortController();
    const rows = rowsFor(["one", "two", "meter"]);
    const started: string[] = [];
    await expect(schedule(rows, 1, async (name: string) => {
      started.push(name);
      controller.abort();
      return { code: 0 };
    }, controller.signal)).rejects.toThrow();
    expect(started).toEqual(["one"]);
    expect(exitCode(rows)).toBe(1);
  });

  it("selects the game page, the Forge HUD helper and the bundled echo page", () => {
    const entries = catalogue(root);
    const pick = (file: string) => affected(entries, [file]).map((e: { name: string }) => e.name);
    expect(pick("trials/game-example/game.js")).toContain("game-standard");
    expect(pick("trials/forge-comments.mjs")).toContain("forge-hud");
    expect(pick("trials/echo-check/shared.ts")).toContain("echo-check");
    const forge = pick("sites/forge/src/cloud.ts");
    expect(forge).toContain("forge-taken-down");
    expect(forge).not.toContain("solid-benches");
    for (const excluded of ["live", "turn-live", "stand-in-relay", "forge-comments", "lib"])
      expect(pick("trials/lib.mjs")).not.toContain(excluded);
  });

  it("lists every measurement with a reason, including the bundled page", () => {
    const entries = catalogue(root);
    expect(entries.filter((e: any) => e.timed && !e.reason).map((e: any) => e.name)).toEqual([]);
    for (const [name, reason] of alone) {
      expect(reason).toBeTruthy();
      expect(entries.some((e: any) => e.name === name), name).toBe(true);
    }
    for (const code of ["performance.now()", "Date.now() - start", "drawRate(page)", "process.hrtime.bigint()", "const fps = frames / seconds"])
      expect(measures(code)).toBe(true);
  });
});
