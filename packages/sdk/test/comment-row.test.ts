import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCommentBook } from "../src/comment-book.js";
import { addCommentRows, COMMENT_BOOK, COMMENT_PRESS_MS, COMMENT_SLOW_MS, COMMENT_ROW_SAYS, type CommentRows } from "../src/comment-row.js";
import { COMMENT_TOOL_WORDS, type CommentTool, type CommentToolOptions } from "../src/comment-tool.js";
import { createControls, type Controls } from "../src/ui/model.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const shelf = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const comment = (id: string) => ({
  type: "spatial-comment", version: 1, id, created: 1_790_000_000, site: "https://world.example", world: { name: "The Mill" }, frame: "world-mm-y-up", anchorMm: [0, 0, 0],
  view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], scale: 1, xr: false },
  marks: [{ mode: "surface", pointsMm: [[0, 0, 0], [10, 0, 0]] }], color: "#ff5a5f", weight: 1, text: "Wider.",
});

let controls: Controls;
let store: ReturnType<typeof shelf>;
let said: string[];
let signals: string[];
let rows: CommentRows | null;
/** What the tool was told, and the file it is in, which comes or fails when the test says so. */
let told: string[];
let loads: { ok: () => Promise<void>; fail: () => Promise<void> }[];
const settle = () => new Promise((ok) => setImmediate(ok));
const add = () => {
  const o = { store, place: () => "/mill", renderer: { info: { render: { frame: 0 } } } as unknown as THREE.WebGLRenderer } as unknown as CommentToolOptions;
  const load = () =>
    new Promise<{ addCommentTool: () => CommentTool }>((ok, no) => {
      loads.push({
        ok: async () => {
          ok({
            addCommentTool: () => {
              told.push("made");
              return {
                start: () => void told.push("start"),
                next: () => void told.push("next"),
                hear: () => ({ selectstart: () => void told.push("selectstart"), select: () => void told.push("select"), selectend: () => void told.push("selectend"), end: () => void told.push("end") }),
                dispose: () => void told.push("disposed"),
              } as unknown as CommentTool;
            },
          });
          await settle();
        },
        fail: async () => {
          no(new Error("offline"));
          await settle();
        },
      });
    });
  return (rows = addCommentRows(controls, o, { load }));
};
const row = (id: string) => controls.view().sections.flatMap((s) => s.items).find((a) => a.id === id);
const press = async (id: string) => {
  controls.run(id);
  await settle();
};

beforeEach(() => {
  controls = createControls({ title: "The Mill" });
  store = shelf();
  [said, signals, told, loads, rows] = [[], [], [], [], null];
  vi.spyOn(controls, "say").mockImplementation((line) => void said.push(String(line)));
  controls.onSignal((s) => void signals.push(s));
});
afterEach(() => {
  rows?.dispose();
  vi.restoreAllMocks();
});

describe("the comments' rows before their tool has come", () => {
  it("stand from the first moment, in the tool's own words, and fetch nothing", () => {
    add();
    expect([row("comment")?.label, row("comment")?.short]).toEqual([COMMENT_TOOL_WORDS.row, "Comment"]);
    expect(row("comments-waiting")).toBeUndefined();
    expect(loads).toHaveLength(0);
  });

  it("count what waits here as the tool counts it, those on their way apart", () => {
    const book = createCommentBook("/mill", store);
    const [one, two] = ["aa".repeat(12), "bb".repeat(12)];
    expect([book.put(comment(one) as never), book.put(comment(two) as never)]).toEqual(["kept", "kept"]);
    add();
    expect(row("comments-waiting")?.label).toBe(COMMENT_TOOL_WORDS.waiting(2));
    book.setWent(one, { name: "Builder" });
    expect(row("comments-waiting")?.label).toBe(COMMENT_TOOL_WORDS.waiting(1));
    book.setWent(two, { name: "Builder" });
    expect(row("comments-waiting")?.label).toBe(COMMENT_TOOL_WORDS.onItsWay(2));
    store.setItem(`${COMMENT_BOOK.key}/mill`, "{not a list");
    expect(row("comments-waiting")).toBeUndefined();
  });

  it("a file that comes at once is answered by the card alone, with no word of loading, then or later", async () => {
    add();
    await press("comment");
    await loads[0]!.ok();
    await new Promise((ok) => setTimeout(ok, COMMENT_SLOW_MS + 50));
    expect([said, told]).toEqual([[], ["made", "start"]]);
  });

  it("a press before it has come isn't lost: it says so, the menu stays, and the pen comes out with it", async () => {
    add();
    await press("comment");
    expect(said).toEqual([]);
    await new Promise((ok) => setTimeout(ok, COMMENT_SLOW_MS + 50));
    expect([said, signals.includes("closeMenu"), told, loads.length]).toEqual([[COMMENT_ROW_SAYS.coming], false, [], 1]);
    await press("comment");
    expect(loads).toHaveLength(1);
    await loads[0]!.ok();
    expect(told).toEqual(["made", "start"]);
  });

  it("each row opens its own", async () => {
    createCommentBook("/mill", store).put(comment("aa".repeat(12)) as never);
    add();
    await press("comments-waiting");
    await loads[0]!.ok();
    expect(told).toEqual(["made", "next"]);
  });

  it("a file that didn't come is said, and asked for again at the next press", async () => {
    add();
    await press("comment");
    await loads[0]!.fail();
    expect(said.at(-1)).toBe(COMMENT_ROW_SAYS.failed);
    await press("comment");
    expect(loads).toHaveLength(2);
    await loads[1]!.ok();
    expect(told).toEqual(["made", "start"]);
  });

  it("much later than the press, the pen doesn't come out by itself: it says that it's ready", async () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    add();
    await press("comment");
    now += COMMENT_PRESS_MS + 1;
    await loads[0]!.ok();
    expect([told, said.at(-1)]).toEqual([["made"], COMMENT_ROW_SAYS.ready]);
  });

  it("a headset's triggers are listened for from its start, before the world does, whenever the tool comes", async () => {
    const r = add();
    const session = new EventTarget() as unknown as XRSession;
    r.watch(session);
    const order: string[] = [];
    session.addEventListener("selectstart", () => void order.push(`world, after ${told.at(-1)}`));
    session.dispatchEvent(new Event("selectstart"));
    expect([told, order]).toEqual([[], ["world, after undefined"]]);
    await press("comment");
    await loads[0]!.ok();
    session.dispatchEvent(new Event("selectstart"));
    expect(order[1]).toBe("world, after selectstart");
    for (const name of ["select", "selectend", "end", "select"]) session.dispatchEvent(new Event(name));
    expect(told).toEqual(["made", "start", "selectstart", "select", "selectend", "end"]);
  });

  it("let go before it has come, it is never made, and its rows are gone", async () => {
    const r = add();
    await press("comment");
    r.dispose();
    await loads[0]!.ok();
    expect([told, row("comment")]).toEqual([[], undefined]);
  });
});

describe("a world's first files", () => {
  it("hold the rows and none of the tool, and the tool is one more file", async () => {
    const built = await build({ stdin: { contents: 'export { addViewControls } from "./packages/sdk/src/three.ts";', resolveDir: root }, bundle: true, splitting: true, format: "esm", target: "es2022", outdir: "out", write: false, metafile: true, logLevel: "silent", external: ["three", "three/*"], absWorkingDir: root });
    const files = Object.entries(built.metafile!.outputs);
    const first = new Set<string>();
    const reach = (name: string) => {
      if (first.has(name)) return;
      first.add(name);
      for (const i of built.metafile!.outputs[name]!.imports) if (i.kind === "import-statement" && !i.external) reach(i.path);
    };
    reach(files.find(([name]) => /stdin/.test(name))![0]);
    const holds = (names: Iterable<string>) => new Set([...names].flatMap((n) => Object.entries(built.metafile!.outputs[n]!.inputs).filter(([, i]) => i.bytesInOutput > 0).map(([f]) => f.replace(/^packages\/sdk\/src\//, ""))));
    const now = holds(first);
    const later = holds(files.map(([n]) => n).filter((n) => !first.has(n)));
    expect(now).toContain("comment-row.ts");
    for (const f of ["comment-tool.ts", "comment-sheet.ts", "comment-choice.ts", "comment-ink.ts", "comment-reach.ts", "comment-words.ts", "comment-book.ts", "spatial-comment.ts"]) {
      expect([f, now.has(f), later.has(f)]).toEqual([f, false, true]);
    }
    expect(readFileSync(join(root, "packages/sdk/src/three.ts"), "utf8")).not.toMatch(/^export \{[^}]*\} from "\.\/(comment-tool|comment-choice|spatial-comment)\.js"/m);
  }, 60_000);
});
