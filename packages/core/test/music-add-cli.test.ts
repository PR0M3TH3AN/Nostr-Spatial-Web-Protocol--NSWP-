// `nswp music add` (protocol/18-performances.md, "Where the sound comes from"): a work of the Thesaurus Musicae Sacrae
// into a world's own files, pinned, and read back as a performance by core. Run as a builder runs it, in a folder of
// its own, the work's four files given with --from (no network): a work made here by hand in the archive's own layout,
// one soprano on a line of Thomas Ken's Doxology (1674, in the public domain) and an organ given as note events, its
// singers' table packed as the archive packs one. Nothing is fetched.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parsePerformance, PERFORMANCE_FORMAT } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const CLI = join(root, "packages", "cli", "dist", "nswp.mjs");
let dir = "";
const nswp = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
const said = (r: { stdout: string; stderr: string }) => `${r.stdout}${r.stderr}`;
const WORK = "hymns-a-line-of-ken";

/** The archive's four files for the work, in its own layout. */
function archive(at: string, title = "A line of Ken") {
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, "work.json"), JSON.stringify({ id: WORK, title, composer: { name: "" }, sources: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] }));
  writeFileSync(join(at, "timeline.json"), JSON.stringify({ beats_per_bar: 4, bar_starts: [0, 3.6], tempo: [[0, 0, 0.9]], total_seconds: 5 }));
  writeFileSync(join(at, "render.json"), JSON.stringify({ choir: { parts: [{ id: "S", label: "Soprano", singers: [{ id: "S1" }] }] }, orchestra: { parts: [{ id: "organ", label: "Organ", instruments: ["msg-church-organ"] }] } }));
  const syllables = { $t: ["text", "nucleus", "wordEnd", "phraseEnd"], c: [["Praise", "God", "flow"], [{ ipa: "e", stress: 1 }, { ipa: "a", stress: 1 }, { ipa: "o" }], [true, true, true], [false, false, true]] };
  writeFileSync(
    join(at, "data.json"),
    JSON.stringify({
      singers: { S: { shared: { syllables }, own: { S1: { seed: 1101, notes: [[0, 0.5], [67, 0.9], [69, 1], [71, 1.8]] } } } },
      choir: { parts: { vsoprano: { label: "Soprano" } } },
      curves: { ref: 104, curves: { vsoprano: [[0, 104], [2.5, 130]] } },
      events: { sample_rate: 48000, parts: [{ id: "organ", events: [[0, 0, 0, 43, 90], [0, 0, 0, 55, 90], [96000, 1, 0, 43, 0], [96000, 1, 0, 55, 0]] }] },
    }),
  );
}

/** The newest change to the CLI's source or core's, which it is built from. */
const newestSource = () =>
  Math.max(...["packages/cli/src", "packages/core/src"].flatMap((d) => readdirSync(join(root, d), { recursive: true }).map((f) => statSync(join(root, d, String(f))).mtimeMs)));

beforeAll(() => {
  // This runs the built CLI (packages/cli/dist), so a build older than its source tests the old code: it failed a
  // reviewer with the reader's old error after NSWP 1293 changed the source. It stops here instead, saying so; it never
  // builds itself, as tests run side by side and two could build at once.
  if (!existsSync(CLI) || statSync(CLI).mtimeMs < newestSource())
    throw new Error("packages/cli/dist is missing or older than its source: run `npm run build -w @nswp/cli` first, then this test.");
  dir = mkdtempSync(join(tmpdir(), "music-add-"));
  archive(join(dir, "from"));
}, 120000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("nswp music add", () => {
  it("brings a work into the world's music/<work>/, pinned, and its performance reads back by core", () => {
    const r = nswp("music", "add", WORK, "--world", "world", "--from", "from");
    expect(r.status, said(r)).toBe(0);
    const at = join(dir, "world", "music", WORK);
    for (const f of ["work.json", "timeline.json", "render.json", "data.json", "fetched.json", "performance.json"]) expect(existsSync(join(at, f)), f).toBe(true);
    const pins = JSON.parse(readFileSync(join(at, "fetched.json"), "utf8")) as { files: { file: string; sha256: string; bytes: number }[] };
    expect(pins.files.map((f) => f.file)).toEqual(["work.json", "timeline.json", "render.json", "data.json"]);
    for (const f of pins.files) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    const read = parsePerformance(JSON.parse(readFileSync(join(at, "performance.json"), "utf8")));
    expect(read.ok, JSON.stringify(read)).toBe(true);
    if (!read.ok) return;
    expect(read.warnings).toEqual([]);
    expect(read.value.format).toBe(PERFORMANCE_FORMAT);
    const [s, organ] = read.value.parts;
    // The soprano: its first pair a rest; its words one to each note; its dynamics at its usual level, then louder.
    expect(s!.performers[0]!.notes).toEqual([[0.5, 0.9, 67], [1.4, 1, 69], [2.4, 1.8, 71]]);
    expect(s!.performers[0]!.syllables.map((x) => `${x.text}:${x.vowel}:${x.stress}`)).toEqual(["Praise:e:1", "God:a:1", "flow:o:0"]);
    expect(s!.dynamics).toEqual([[0, 0.8], [2.5, 1]]);
    // The organ: a chord held two seconds, read from its events.
    expect(organ!.sound).toBe("church-organ");
    expect(organ!.performers[0]!.notes).toEqual([[0, 2, 43], [0, 2, 55]]);
  });

  it("checks a work against its pins, and refuses one that changed unless told to take it", () => {
    expect(nswp("music", "check", WORK, "--world", "world").status).toBe(0);
    archive(join(dir, "changed"), "A line of Ken, retitled");
    const refused = nswp("music", "add", WORK, "--world", "world", "--from", "changed");
    expect(refused.status).toBe(1);
    expect(said(refused)).toMatch(/work\.json changed since it was pinned/);
    const taken = nswp("music", "add", WORK, "--update", "--world", "world", "--from", "changed");
    expect(taken.status, said(taken)).toBe(0);
    writeFileSync(join(dir, "world", "music", WORK, "data.json"), "{}");
    const broken = nswp("music", "check", WORK, "--world", "world");
    expect(broken.status).toBe(1);
    expect(said(broken)).toMatch(/data\.json not as pinned/);
  });

  it("brings in a work with no fixed bar length, its packings nested as the archive's newer works pack them", () => {
    // As the Rose ("M:none"): no beats to a bar; the beat each bar begins on, and each bar's length. Its organ's events a column of running
    // totals (`$d`), and its singers' automation a column that is itself a table.
    const rose = join(dir, "rose");
    archive(rose);
    writeFileSync(join(rose, "timeline.json"), JSON.stringify({ beats_per_bar: null, bar_beats: [0, 2, 5], total_beats: 5.5, bar_durations: [1.8, 2.7, 0.45], tempo: [[0, 0, 0.9]], total_seconds: 5 }));
    const data = JSON.parse(readFileSync(join(rose, "data.json"), "utf8"));
    data.events.parts[0].events = { $c: [{ $d: [0, 0, 96000, 0] }, [0, 0, 1, 1], [0, 0, 0, 0], [43, 55, 43, 55], [90, 90, 0, 0]] };
    data.singers.S.shared.automation = { $c: [{ $t: ["t", "v"], c: [{ $d: [0, 1, 1] }, [0.2, 0.4, 0.6]] }, [1, 2, 3]] };
    writeFileSync(join(rose, "data.json"), JSON.stringify(data));
    const r = nswp("music", "add", "christmas-a-rose-by-hand", "--world", "world", "--from", "rose");
    expect(r.status, said(r)).toBe(0);
    const read = parsePerformance(JSON.parse(readFileSync(join(dir, "world", "music", "christmas-a-rose-by-hand", "performance.json"), "utf8")));
    expect(read.ok, JSON.stringify(read)).toBe(true);
    if (!read.ok) return;
    expect(read.value.timeline).toEqual({ beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 0.5], tempo: [[0, 0, 0.9]] });
    expect(read.value.parts[1]!.performers[0]!.notes).toEqual([[0, 2, 43], [0, 2, 55]]);
  });

  it("refuses a work that doesn't read as a performance, and writes nothing", () => {
    const bad = join(dir, "bad");
    archive(bad);
    writeFileSync(join(bad, "timeline.json"), JSON.stringify({ beats_per_bar: 4, bar_starts: [0], tempo: [], total_seconds: 5 }));
    const r = nswp("music", "add", "hymns-not-a-performance", "--world", "world", "--from", "bad");
    expect(r.status).toBe(1);
    expect(said(r)).toMatch(/timeline_invalid/);
    expect(existsSync(join(dir, "world", "music", "hymns-not-a-performance"))).toBe(false);
  });
});
