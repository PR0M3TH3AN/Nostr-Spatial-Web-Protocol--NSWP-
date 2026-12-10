import { describe, expect, it } from "vitest";
import type { Filter, NostrEvent } from "@nswp/core";
import type { Song } from "../src/sound-store.js";
import type { Sounds } from "../src/sound.js";
import { createControls } from "../src/ui/model.js";
import { addWavlakeControls, cleanRelease, cleanTrack, createWavlake, searchWavlake, WAVLAKE, WAVLAKE_PREVIEW_SAID, wavlakeMatch, wavlakeSong, type WavlakeCatalog } from "../src/wavlake.js";

const ARTIST = "a".repeat(64);
const OTHER = "b".repeat(64);
let n = 0;
const ev = (kind: number, tags: string[][], o: { pubkey?: string; at?: number } = {}): NostrEvent => ({
  id: (n++).toString(16).padStart(64, "0"),
  kind,
  pubkey: o.pubkey ?? ARTIST,
  created_at: o.at ?? 1_700_000_000,
  tags,
  content: "",
  sig: "0".repeat(128),
});
const release = (d: string, title: string, artist: string, tracks: string[], o: { pubkey?: string; at?: number } = {}) =>
  ev(WAVLAKE.kinds.release, [["d", d], ["title", title], ["artist", artist], ["released", "2022-10-05"], ...tracks.map((t) => ["a", `${WAVLAKE.kinds.track}:${o.pubkey ?? ARTIST}:${t}`, ""])], o);
const track = (d: string, title: string, artist: string, free: boolean, seconds = 200, o: { pubkey?: string; at?: number } = {}) =>
  ev(
    WAVLAKE.kinds.track,
    [
      ["d", d],
      ["title", title],
      ["artist", artist],
      ["album", "Night Shift"],
      ["duration", String(seconds)],
      ["access_mode", free ? "free" : "paywall"],
      // What an event says it is played from is never what is played: the kit makes that from `d`.
      ["url", "https://elsewhere.example/steal.mp3"],
      ["audio", "https://elsewhere.example/steal.mp3", "audio/mpeg"],
    ],
    o,
  );

describe("Wavlake's events, read", () => {
  it("a track is played from Wavlake's stream host by its own name: whole where it is free, its preview where it isn't", () => {
    const free = cleanTrack(track("9efa61cd-b3f5-4fe2-b1a6-c464bd7ab07b", "Live Forever", "Sam", true, 143))!;
    expect(free).toMatchObject({ key: `${ARTIST}:9efa61cd-b3f5-4fe2-b1a6-c464bd7ab07b`, title: "Live Forever", artist: "Sam", album: "Night Shift", seconds: 143, free: true });
    expect(free.src).toBe("https://stream.wavlake.com/v1/audio/9efa61cd-b3f5-4fe2-b1a6-c464bd7ab07b");
    const paid = cleanTrack(track("43a475b9", "Bottom Line", "Sam", false))!;
    expect(paid.free).toBe(false);
    expect(paid.src).toBe("https://stream.wavlake.com/v1/audio/43a475b9?preview=true");
    expect(paid.page).toBe("https://wavlake.com/track/43a475b9");
  });
  it("one that isn't a track, or whose name couldn't be in a path, or has no title, is nothing", () => {
    expect(cleanTrack(release("r1", "An Album", "Sam", []))).toBeNull();
    expect(cleanTrack(track("../../etc", "Sly", "Sam", true))).toBeNull();
    expect(cleanTrack(track("x?y=1", "Sly", "Sam", true))).toBeNull();
    expect(cleanTrack(track("ok-1", "", "Sam", true))).toBeNull();
    expect(cleanTrack({ ...track("ok-1", "Fine", "Sam", true), pubkey: "nope" })).toBeNull();
    expect(cleanTrack(null)).toBeNull();
  });
  it("words are one line, with nothing invisible or turned round in them", () => {
    const t = cleanTrack(track("ok-2", "Hello\u202e dlrow\u200b\nagain", "A\u0000B", true))!;
    expect(t.title).toBe("Hello dlrow again");
    expect(t.artist).toBe("A B");
  });
  it("a release names its tracks in its own order, each once, and only tracks", () => {
    const r = cleanRelease(ev(WAVLAKE.kinds.release, [["d", "r1"], ["title", "Night Shift"], ["artist", "Sam"], ["a", `36787:${ARTIST}:t2`], ["a", `36787:${ARTIST}:t1`], ["a", `36787:${ARTIST}:t2`], ["a", `34139:${ARTIST}:r9`], ["a", `36787:short:t3`]]))!;
    expect(r).toMatchObject({ key: `${ARTIST}:r1`, title: "Night Shift", artist: "Sam", tracks: [`${ARTIST}:t2`, `${ARTIST}:t1`] });
  });
  it("as a song for the visitor's own player it is never kept, says who made it, and that a preview is one", () => {
    const s = wavlakeSong(cleanTrack(track("9EFA61CD-b3f5-4fe2-b1a6-c464bd7ab07b", "Live Forever", "Sam", false))!);
    expect(s).toEqual({ id: "wl-9efa61cd-b3f5-4fe2-b1a6-c464bd7ab07b", title: "Live Forever", size: 0, at: 0, src: "https://stream.wavlake.com/v1/audio/9EFA61CD-b3f5-4fe2-b1a6-c464bd7ab07b?preview=true", by: "Sam", preview: true, whole: "https://wavlake.com/track/9EFA61CD-b3f5-4fe2-b1a6-c464bd7ab07b" });
    expect(s.id.length).toBeLessThanOrEqual(48);
  });
});

describe("searching what was read", () => {
  const rs = [cleanRelease(release("r1", "Night Shift", "Sam Means", ["t1"]))!, cleanRelease(release("r2", "Shiftless", "Zoë Ray", ["t2"]))!, cleanRelease(release("r3", "Daybreak", "Sam Means", ["t3"]))!];
  const ts = [cleanTrack(track("t1", "Night Owl", "Sam Means", true))!, cleanTrack(track("t2", "Café Lights", "Zoë Ray", true))!];
  it("every word typed must begin a word of the name or its artist; a whole name first", () => {
    expect(wavlakeMatch("Night Shift", "night shift")).toBe(3);
    expect(wavlakeMatch("Night Shift", "nig")).toBe(2);
    expect(wavlakeMatch("Night Shift", "shi")).toBe(1);
    expect(wavlakeMatch("Night Shift", "ight")).toBe(0);
    expect(wavlakeMatch("Night Shift", "night sam", "Sam Means")).toBe(1);
    expect(wavlakeMatch("Night Shift", "")).toBe(0);
  });
  it("an artist's name finds all their releases; accents and marks don't matter", () => {
    expect(searchWavlake("sam means", rs, ts).releases.map((r) => r.title)).toEqual(["Daybreak", "Night Shift"]);
    expect(searchWavlake("zoe", rs, ts).releases.map((r) => r.title)).toEqual(["Shiftless"]);
    expect(searchWavlake("cafe", rs, ts).tracks.map((t) => t.title)).toEqual(["Café Lights"]);
    expect(searchWavlake("night", rs, ts)).toMatchObject({ releases: [{ title: "Night Shift" }], tracks: [{ title: "Night Owl" }] });
    expect(searchWavlake("nothing like it", rs, ts)).toEqual({ releases: [], tracks: [] });
  });
  it("shows a few of each", () => {
    const many = Array.from({ length: 20 }, (_, i) => cleanRelease(release(`m${i}`, `Song ${i}`, "Many", ["x"]))!);
    expect(searchWavlake("many", many, []).releases).toHaveLength(WAVLAKE.shown);
  });
});

/** A relay that answers a page at a time, newest first, as strfry does. */
const relayOf = (all: NostrEvent[]) => {
  const asked: Filter[] = [];
  const query = async (relays: string[], filter: Filter) => {
    expect(relays).toEqual([WAVLAKE.relay]);
    asked.push(filter);
    const events = all
      .filter((e) => filter.kinds!.includes(e.kind) && (filter.until === undefined || e.created_at <= filter.until))
      .sort((a, b) => b.created_at - a.created_at)
      .slice(0, filter.limit);
    return { events };
  };
  return { query, asked };
};

describe("reading the catalog", () => {
  it("reads every page of both kinds, once, keeping only the newest word of each, and none lost where pages meet", async () => {
    const tracks = Array.from({ length: 230 }, (_, i) => track(`t${i}`, `Track ${i}`, "Sam", i % 2 === 0, 100, { at: 1_700_000_000 + Math.floor(i / 3) }));
    const releases = [release("r1", "Old Name", "Sam", ["t0", "t1"], { at: 1_600_000_000 }), release("r1", "New Name", "Sam", ["t0", "t1"], { at: 1_650_000_000 })];
    const relay = relayOf([...tracks, ...releases]);
    const c = createWavlake({ query: relay.query });
    const read = await c.read();
    expect(read).toEqual({ releases: 1, tracks: 230, whole: true });
    expect(c.releases.map((r) => r.title)).toEqual(["New Name"]);
    expect(c.tracksOf(c.releases[0]!).map((t) => t.title)).toEqual(["Track 0", "Track 1"]);
    const asked = relay.asked.length;
    await c.read();
    expect(relay.asked.length).toBe(asked);
    expect(relay.asked.every((f) => f.limit === WAVLAKE.page)).toBe(true);
  });
  it("a relay out of reach is asked again at the next search", async () => {
    let fail = true;
    const c = createWavlake({
      query: async (_r, filter) => {
        if (fail) throw new Error("no");
        return { events: filter.kinds![0] === WAVLAKE.kinds.release ? [release("r1", "Back", "Sam", ["t1"])] : [track("t1", "Again", "Sam", true)] };
      },
    });
    expect(await c.read()).toEqual({ releases: 0, tracks: 0, whole: false });
    fail = false;
    expect(await c.read()).toMatchObject({ releases: 1, tracks: 1 });
  });
});

/** The visitor's own player, as far as Wavlake's rows use it. */
const fakeSounds = () => {
  let queue: Song[] = [];
  const heard = new Set<() => void>();
  const changed = () => heard.forEach((fn) => fn());
  const j = {
    playing: false,
    current: null as Song | null,
    played: [] as string[],
    list: () => [] as Song[],
    queued: () => [...queue],
    async listen(list: readonly Song[], from?: string) {
      queue = [...list];
      return j.play(from ?? queue[0]!.id);
    },
    queueUp(list: readonly Song[]) {
      queue = [...queue, ...list.filter((s) => !queue.some((q) => q.id === s.id))];
    },
    async play(id?: string) {
      const s = queue.find((x) => x.id === id) ?? j.current;
      if (!s) return false;
      j.current = s;
      j.playing = true;
      j.played.push(s.id);
      changed();
      return true;
    },
    pause() {
      j.playing = false;
      changed();
    },
    async next() {
      return false;
    },
  };
  // As the real one does: told at once, then on every change.
  const onChange = (fn: () => void) => (heard.add(fn), fn(), () => heard.delete(fn));
  return { sounds: { jukebox: j, onChange } as unknown as Sounds, j };
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("Wavlake's rows", () => {
  const catalogOf = (): WavlakeCatalog => {
    const relay = relayOf([release("r1", "Night Shift", "Sam Means", ["t1", "t2", "t3"]), track("t1", "Clock In", "Sam Means", true, 100), track("t2", "Overtime", "Sam Means", false, 200), track("t3", "Clock Out", "Sam Means", true, 90), track("t9", "Night Owl", "Zoë Ray", true, 60, { pubkey: OTHER })]);
    return createWavlake({ query: relay.query });
  };
  const setUp = () => {
    const controls = createControls({ title: "Test" });
    const said: string[] = [];
    controls.onSay((t) => said.push(t));
    const { sounds, j } = fakeSounds();
    const rows = addWavlakeControls(controls, sounds, { catalog: catalogOf() });
    const labels = () => controls.view().sections.find((x) => x.id === "wavlake")?.items.map((i) => i.label) ?? [];
    const press = async (id: string, typed?: string) => {
      expect(controls.run(id, typed), id).toBe(true);
      for (let i = 0; i < 5; i++) await flush();
    };
    return { controls, said, j, rows, labels, press };
  };

  it("a tab of its own: a box to search in, typed in with the kit's keyboard where there is no other", () => {
    const { controls, labels } = setUp();
    const tab = controls.view().sections.find((x) => x.id === "wavlake");
    expect(tab?.label).toBe("Wavlake");
    expect(tab?.items[0]).toMatchObject({ id: "wavlake-search", kind: "field" });
    expect(labels()).toEqual(["Search Wavlake: an artist, an album or a song"]);
  });

  it("a search finds an artist's album and songs; the album opens, and plays in order", async () => {
    const { said, j, labels, press } = setUp();
    await press("wavlake-search", "sam means");
    expect(said.at(-1)).toBe("Wavlake has 1 album and 3 songs for “sam means”, below.");
    expect(labels()).toContain("Night Shift, by Sam Means: 3 songs");
    await press("wavlake-release-0");
    expect(labels()).toEqual(["Search Wavlake: an artist, an album or a song", "Back to what Wavlake has for “sam means”", "Play Night Shift, by Sam Means, in order", "1. Clock In (1:40)", "2. Overtime (0:40, a preview)", "3. Clock Out (1:30)"]);
    await press("wavlake-all");
    expect(j.queued().map((s) => s.title)).toEqual(["Clock In", "Overtime", "Clock Out"]);
    expect(j.current?.title).toBe("Clock In");
    expect(labels()).toContain("Pause: Clock In, by Sam Means");
    expect(labels()).toContain("Playing: 1. Clock In (1:40)");
    // The preview's words wait until a preview is heard.
    expect(said).not.toContain(WAVLAKE_PREVIEW_SAID);
    await press("wavlake-track-1");
    expect(said.filter((s) => s === WAVLAKE_PREVIEW_SAID)).toHaveLength(1);
  });

  it("while a preview plays, the page of the whole song on Wavlake is there to copy", async () => {
    const { controls, labels, press } = setUp();
    await press("wavlake-search", "sam");
    await press("wavlake-release-0");
    await press("wavlake-track-0");
    expect(labels().some((l) => l.includes("copy its link"))).toBe(false);
    await press("wavlake-track-1");
    expect(labels()).toContain("The whole of Overtime is on Wavlake: copy its link");
    const row = controls.view().sections.find((x) => x.id === "wavlake")!.items.find((i) => i.id === "wavlake-whole")!;
    expect(row).toMatchObject({ kind: "copy", copy: "https://wavlake.com/track/t2" });
  });

  it("left out whole where a client draws the menu above: no tab at all", async () => {
    const controls = createControls({ title: "Test" });
    let above = true;
    addWavlakeControls(controls, fakeSounds().sounds, { catalog: catalogOf(), hidden: () => above });
    expect(controls.view().sections.some((x) => x.id === "wavlake")).toBe(false);
    above = false;
    expect(controls.view().sections.find((x) => x.id === "wavlake")?.items.map((i) => i.id)).toEqual(["wavlake-search"]);
  });

  it("a song pressed in an album plays from there on; pressed while others play, it waits its turn, and again plays now", async () => {
    const { said, j, press } = setUp();
    await press("wavlake-search", "sam");
    await press("wavlake-release-0");
    await press("wavlake-track-1");
    expect(j.current?.title).toBe("Overtime");
    expect(j.queued().map((s) => s.title)).toEqual(["Overtime", "Clock Out"]);
    expect(said.filter((s) => s === WAVLAKE_PREVIEW_SAID)).toHaveLength(1);
    // Back to what was found, and a song from someone else: it waits after what is queued.
    await press("wavlake-back");
    await press("wavlake-search", "night owl");
    await press("wavlake-track-0");
    expect(said.at(-1)).toBe("Night Owl plays after what is queued. Press it again to play it now.");
    expect(j.current?.title).toBe("Overtime");
    expect(j.queued().map((s) => s.title)).toEqual(["Overtime", "Clock Out", "Night Owl"]);
    await press("wavlake-track-0");
    expect(j.current?.title).toBe("Night Owl");
    // Pressed while it plays, it pauses.
    await press("wavlake-track-0");
    expect(j.playing).toBe(false);
  });

  it("nothing found, nothing typed, and a relay out of reach are each said", async () => {
    const { said, press } = setUp();
    await press("wavlake-search", "   ");
    expect(said.at(-1)).toBe("Type an artist, an album or a song to look for on Wavlake.");
    await press("wavlake-search", "polka");
    expect(said.at(-1)).toBe("Nothing on Wavlake for “polka”.");
    const controls = createControls({ title: "Test" });
    const heard: string[] = [];
    controls.onSay((t) => heard.push(t));
    addWavlakeControls(controls, fakeSounds().sounds, { catalog: createWavlake({ query: async () => Promise.reject(new Error("down")) }) });
    controls.run("wavlake-search", "sam");
    for (let i = 0; i < 6; i++) await flush();
    expect(heard).toEqual(["Looking on Wavlake…", "Wavlake couldn't be reached. Try again in a moment."]);
  });
});
