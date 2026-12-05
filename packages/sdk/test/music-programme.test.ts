import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_LINES, hostProgramme, ProgrammeRunner, type MusicEvent, type Programme } from "../src/music.js";

/**
 * A programme, hosted with no runtime of its own (nswp-sdk/music, NSWP-18, "A programme"): two works, the host's
 * lines between them, its intervals in real seconds, and a world's own director taking a step over with "mine".
 */
const programme: Programme = { id: "evening", title: "An evening", works: ["doxology", "luise"], interval: 8 };
let begun: string[];
let heard: MusicEvent[];
const make = (p: Programme = programme, o: Parameters<typeof hostProgramme>[1] = {}) => {
  const runner = new ProgrammeRunner(p, { begin: (w) => begun.push(w) });
  const host = hostProgramme(runner, { onEvent: (e) => void heard.push(e), ...o });
  return { runner, host };
};

beforeEach(() => {
  vi.useFakeTimers();
  begun = [];
  heard = [];
});
afterEach(() => vi.useRealTimers());

describe("a programme, hosted", () => {
  it("waits with its line while nothing is ready, and begins the moment a work is", () => {
    const { runner, host } = make();
    host.begin();
    expect(host.line).toBe(HOST_LINES.waiting);
    expect(begun).toEqual([]);
    runner.progress("doxology", 0.5);
    expect(begun).toEqual([]);
    runner.progress("doxology", 1);
    expect(begun).toEqual(["doxology"]);
    expect(host.line).toBeNull();
    expect(heard.map((e) => e.name)).toEqual(["music.waiting", "music.generating", "music.generating", "music.ready", "music.begun"]);
    expect(heard[1]).toEqual({ name: "music.generating", who: "doxology", value: 50 });
    host.dispose();
  });

  it("between works says its line, and begins the next after its interval in real seconds, not before", () => {
    const { runner, host } = make();
    runner.progress("doxology", 1);
    runner.progress("luise", 1);
    host.begin();
    expect(begun).toEqual(["doxology"]);
    runner.ended();
    // Not over the last words sung, which linger a moment: then its line.
    expect(host.line).toBeNull();
    vi.advanceTimersByTime(1700);
    expect(host.line).toBe(HOST_LINES.interval);
    vi.advanceTimersByTime(6200);
    expect(begun).toEqual(["doxology"]);
    vi.advanceTimersByTime(200);
    expect(begun).toEqual(["doxology", "luise"]);
    expect(host.line).toBeNull();
    // The last ended: its last line, and nothing more begun.
    runner.ended();
    vi.advanceTimersByTime(9000);
    expect(host.line).toBe(HOST_LINES.finished);
    expect(heard.filter((e) => e.name === "music.interval").length).toBe(2);
    host.dispose();
  });

  it("begins again after the last where the programme loops, and takes the world's own interval and lines", () => {
    const { runner, host } = make({ ...programme, loop: true }, { intervalSec: 3, lines: { interval: "A moment, please." } });
    runner.progress("doxology", 1);
    runner.progress("luise", 1);
    host.begin();
    runner.ended();
    vi.advanceTimersByTime(1700);
    expect(host.line).toBe("A moment, please.");
    vi.advanceTimersByTime(1300);
    runner.ended();
    vi.advanceTimersByTime(3000);
    expect(begun).toEqual(["doxology", "luise", "doxology"]);
    host.dispose();
  });

  it("leaves a step to the world that answers 'mine': no line said for it, nothing begun by the host", () => {
    const { runner, host } = make(programme, { onEvent: (e) => (heard.push(e), e.name === "music.ended" ? "mine" : undefined) });
    runner.progress("doxology", 1);
    runner.progress("luise", 1);
    host.begin();
    runner.ended();
    expect(host.line).toBeNull();
    vi.advanceTimersByTime(20000);
    expect(begun).toEqual(["doxology"]);
    // The world begins the next itself, as its director's call music.next does.
    runner.next();
    expect(begun).toEqual(["doxology", "luise"]);
    host.dispose();
  });

  it("disposed, it says and begins nothing more", () => {
    const { runner, host } = make();
    runner.progress("doxology", 1);
    runner.progress("luise", 1);
    host.begin();
    runner.ended();
    host.dispose();
    vi.advanceTimersByTime(20000);
    expect(begun).toEqual(["doxology"]);
  });
});
