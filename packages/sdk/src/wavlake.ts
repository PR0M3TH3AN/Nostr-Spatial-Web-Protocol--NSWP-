/**
 * Wavlake in the visitor's own music (docs/backlog/wavlake-radio.md): search its catalog for an artist, an album or a
 * song, and play what is found through the same player as their own songs, heard only by them.
 *
 * The catalog is read from Wavlake's own relay, signed (`wavlake-store.ts` says what its events hold), once, at the
 * first search, then searched in the page: the relay itself has no search. Songs are played from Wavlake's stream
 * host, the one address a world's content rules let for it (`media-src https://stream.wavlake.com`). A song Wavlake
 * asks a cent a play for plays its preview here, and says so: nothing here pays.
 *
 *   const sounds = createSounds({ … });
 *   addSoundControls(controls, sounds);
 *   addWavlakeControls(controls, sounds);   // a world that leaves Wavlake out doesn't call this
 *
 * Its rows are a tab of their own, "Wavlake", beside Sound: what a search finds is a long list, and the visitor's own
 * songs are listed in Sound. The player's rows in Sound (the place in the song, next, back, shuffle, repeat, the bar's
 * key) play these as they play the visitor's own.
 */
import { queryRelays, type Filter, type NostrEvent } from "@nswp/core";
import type { Sounds } from "./sound.js";
import type { Controls, UiAction } from "./ui/model.js";
import {
  cleanRelease,
  cleanTrack,
  releaseTracks,
  searchWavlake,
  WAVLAKE,
  wavlakeClock,
  wavlakeSong,
  wavlakeWords,
  type WavlakeFound,
  type WavlakeRelease,
  type WavlakeTrack,
} from "./wavlake-store.js";

export * from "./wavlake-store.js";

export interface WavlakeOptions {
  /** Its relay. Left out, `WAVLAKE.relay`. */
  relay?: string;
  /** How a page of the catalog is asked for. Left out, core's `queryRelays`. For tests. */
  query?: (relays: string[], filter: Filter, timeoutMs: number) => Promise<{ events: NostrEvent[] }>;
}

export interface WavlakeCatalog {
  /** Read the catalog: once, and again only after a reading that found nothing. What was read, and whether all of it. */
  read(): Promise<{ releases: number; tracks: number; whole: boolean }>;
  readonly reading: boolean;
  readonly releases: readonly WavlakeRelease[];
  /** Find releases and tracks by the words typed, in what has been read. */
  search(words: string): WavlakeFound;
  /** A release's tracks, in its order. */
  tracksOf(r: WavlakeRelease): WavlakeTrack[];
}

/** Wavlake's catalog, read from its relay. */
export function createWavlake(o: WavlakeOptions = {}): WavlakeCatalog {
  const relay = o.relay ?? WAVLAKE.relay;
  const query = o.query ?? ((relays, filter, ms) => queryRelays(relays, filter, ms));
  const releases = new Map<string, { at: number; r: WavlakeRelease }>();
  const tracks = new Map<string, { at: number; t: WavlakeTrack }>();
  let reading: Promise<{
    releases: number;
    tracks: number;
    whole: boolean;
  }> | null = null;
  let busy = false;

  /** Every event of a kind, a page at a time, newest first, each page from the oldest moment of the last. */
  const readKind = async (kind: number, take: (e: NostrEvent) => void): Promise<boolean> => {
    const seen = new Set<string>();
    let until: number | undefined;
    for (let page = 0; page < WAVLAKE.pages; page++) {
      let got: NostrEvent[];
      try {
        got = (
          await query(
            [relay],
            {
              kinds: [kind],
              limit: WAVLAKE.page,
              ...(until !== undefined ? { until } : {}),
            },
            6000,
          )
        ).events;
      } catch {
        return false;
      }
      // Pages meet at a moment, so that two of the same second are never lost between them: what was had is skipped.
      const fresh = got.filter((e) => e.kind === kind && !seen.has(e.id));
      if (!fresh.length) return page > 0 || got.length === 0;
      for (const e of fresh) {
        seen.add(e.id);
        take(e);
      }
      const oldest = Math.min(...fresh.map((e) => e.created_at));
      if (got.length < WAVLAKE.page / 2 || until === oldest) return true;
      until = oldest;
    }
    return true;
  };

  const read = () => {
    if (reading) return reading;
    busy = true;
    reading = Promise.all([
      readKind(WAVLAKE.kinds.release, (e) => {
        const r = cleanRelease(e);
        // A release is kept by its key, and only its newest word is: an artist may have said it again.
        if (r && (releases.get(r.key)?.at ?? -1) < e.created_at) releases.set(r.key, { at: e.created_at, r });
      }),
      readKind(WAVLAKE.kinds.track, (e) => {
        const t = cleanTrack(e);
        if (t && (tracks.get(t.key)?.at ?? -1) < e.created_at) tracks.set(t.key, { at: e.created_at, t });
      }),
    ]).then(([a, b]) => {
      busy = false;
      const done = {
        releases: releases.size,
        tracks: tracks.size,
        whole: a && b,
      };
      // Nothing came: the next search asks again.
      if (!releases.size && !tracks.size) reading = null;
      return done;
    });
    return reading;
  };

  const trackMap = () => new Map([...tracks].map(([k, v]) => [k, v.t]));
  return {
    read,
    get reading() {
      return busy;
    },
    get releases() {
      return [...releases.values()].map((v) => v.r);
    },
    search: (words) =>
      searchWavlake(
        words,
        [...releases.values()].map((v) => v.r).filter((r) => r.tracks.length > 0),
        [...tracks.values()].map((v) => v.t),
      ),
    tracksOf: (r) => releaseTracks(r, trackMap()),
  };
}

export interface WavlakeControlsOptions {
  /** The catalog to search. Left out, Wavlake's own (`createWavlake()`). */
  catalog?: WavlakeCatalog;
  /** The section its rows are in. Left out, a tab of its own, "Wavlake". */
  section?: string;
  /**
   * Leave the whole of it out while this returns true: in a world whose client draws the menu above it, where the
   * client's page plays the visitor's music (BitPortal's shell), and so is where Wavlake belongs.
   */
  hidden?: () => boolean;
}

/** What the rows under the search show: what was found, or one release's tracks. */
type Shown =
  | { t: "none" }
  | { t: "found"; words: string; found: WavlakeFound }
  | {
      t: "release";
      words: string;
      found: WavlakeFound;
      release: WavlakeRelease;
      tracks: WavlakeTrack[];
    };

/** The words said when a song plays only its preview: once a visit. */
export const WAVLAKE_PREVIEW_SAID = `Wavlake asks a cent a play for that song. Here, its first ${WAVLAKE.previewSeconds} seconds play. The whole song is on Wavlake: its link is in the Wavlake tab while the preview plays.`;

/**
 * Wavlake's rows, in the visitor's own music: a box to search it in (the kit's keyboard in a headset), what was found,
 * and a release's tracks. The same rows at a desk, on a phone and in a headset. What plays is played by the visitor's
 * own player (`sounds.jukebox`): its rows (play and pause, the place in the song, next, back) work for these too.
 */
export function addWavlakeControls(controls: Controls, sounds: Sounds, opts: WavlakeControlsOptions = {}): { refresh(): void; readonly shown: Shown } {
  const catalog = opts.catalog ?? createWavlake();
  const section = opts.section ?? "wavlake";
  const juke = sounds.jukebox;
  let shown: Shown = { t: "none" };
  let listed: string[] = [];
  let toldPreview = false;

  const playingThis = (t: WavlakeTrack) => juke.playing && juke.current?.id === wavlakeSong(t).id;
  const trackWords = (t: WavlakeTrack, n?: number) =>
    `${n ? `${n}. ` : ""}${t.title}${n ? "" : t.artist ? `, by ${t.artist}` : ""}${t.seconds ? ` (${wavlakeClock(t.free ? t.seconds : Math.min(t.seconds, WAVLAKE.previewSeconds))}${t.free ? "" : ", a preview"})` : t.free ? "" : " (a preview)"}`;

  const played = (ok: boolean, t: WavlakeTrack) => {
    if (!ok) controls.say(`${t.title} couldn't be played. Wavlake may be out of reach; try again in a moment.`);
  };

  /**
   * A song pressed: playing, it pauses; while other Wavlake songs play, it is put after them (pressed again, it plays
   * now); otherwise it plays, and the songs it was listed with after it (an album's, from this one on).
   */
  const press = async (t: WavlakeTrack, withThese: readonly WavlakeTrack[]) => {
    const song = wavlakeSong(t);
    if (playingThis(t)) return juke.pause();
    const queued = juke.queued().some((s) => s.id === song.id);
    if (queued) return played(await juke.play(song.id), t);
    if (juke.playing && juke.current?.src) {
      juke.queueUp([song]);
      return controls.say(`${t.title} plays after what is queued. Press it again to play it now.`);
    }
    played(await juke.listen(withThese.map(wavlakeSong), song.id), t);
  };

  const trackRow = (id: string, t: WavlakeTrack, withThese: readonly WavlakeTrack[], n?: number): UiAction => ({
    id,
    section,
    icon: () => (playingThis(t) ? "pause" : "note"),
    on: () => playingThis(t),
    label: () => (playingThis(t) ? `Playing: ${trackWords(t, n)}` : trackWords(t, n)),
    act: () => press(t, withThese),
  });

  const away = () => opts.hidden?.() === true;
  // Why only its first seconds play, said once, when a preview is first heard: pressed, or come to in its turn.
  // (onChange calls it at once, so it comes after everything it reads.)
  sounds.onChange(() => {
    if (toldPreview || away() || !juke.playing || !juke.current?.src || !juke.current.preview) return;
    toldPreview = true;
    controls.say(WAVLAKE_PREVIEW_SAID);
  });
  /** Every row is left out while the whole of it is. */
  const gated = (row: UiAction): UiAction => ({
    ...row,
    hidden: () => away() || row.hidden?.() === true,
  });
  const refresh = () => {
    for (const id of listed) controls.remove(id);
    const rows: UiAction[] = [];
    if (shown.t === "found") {
      const { found } = shown;
      found.releases.forEach((r, i) =>
        rows.push({
          id: `wavlake-release-${i}`,
          section,
          icon: "music",
          label: `${r.title}${r.artist ? `, by ${r.artist}` : ""}: ${r.tracks.length === 1 ? "1 song" : `${r.tracks.length} songs`}`,
          act: () => {
            if (shown.t !== "found") return;
            shown = {
              t: "release",
              words: shown.words,
              found: shown.found,
              release: r,
              tracks: catalog.tracksOf(r),
            };
            refresh();
          },
        }),
      );
      found.tracks.forEach((t, i) => rows.push(trackRow(`wavlake-track-${i}`, t, [t])));
    } else if (shown.t === "release") {
      const { release: r, tracks: list, words } = shown;
      rows.push(
        {
          id: "wavlake-back",
          section,
          icon: "previous",
          label: `Back to what Wavlake has for “${words}”`,
          act: () => {
            if (shown.t !== "release") return;
            shown = { t: "found", words: shown.words, found: shown.found };
            refresh();
          },
        },
        {
          id: "wavlake-all",
          section,
          icon: "play",
          hidden: () => list.length === 0,
          label: `Play ${r.title}${r.artist ? `, by ${r.artist}` : ""}, in order`,
          act: async () => {
            const firstOne = list[0];
            if (firstOne) played(await juke.listen(list.map(wavlakeSong)), firstOne);
          },
        },
        {
          id: "wavlake-after",
          section,
          icon: "list",
          hidden: () => list.length === 0 || !(juke.playing && juke.current?.src),
          label: `Play ${r.title} after what is queued`,
          act: () => {
            juke.queueUp(list.map(wavlakeSong));
            controls.say(`${r.title} plays after what is queued.`);
          },
        },
      );
      list.forEach((t, i) => rows.push(trackRow(`wavlake-track-${i}`, t, list.slice(i), i + 1)));
    }
    listed = rows.map((r) => r.id);
    if (rows.length) controls.add(...rows.map(gated));
  };

  const search = async (typed?: string) => {
    const words = wavlakeWords(typed ?? "", WAVLAKE.searchChars);
    if (!words) return controls.say("Type an artist, an album or a song to look for on Wavlake.");
    if (!catalog.releases.length) controls.say("Looking on Wavlake…");
    const read = await catalog.read();
    if (!read.releases && !read.tracks) return controls.say("Wavlake couldn't be reached. Try again in a moment.");
    const found = catalog.search(words);
    shown = { t: "found", words, found };
    refresh();
    const n = found.releases.length + found.tracks.length;
    controls.say(
      n
        ? `Wavlake has ${[found.releases.length && (found.releases.length === 1 ? "1 album" : `${found.releases.length} albums`), found.tracks.length && (found.tracks.length === 1 ? "1 song" : `${found.tracks.length} songs`)].filter(Boolean).join(" and ")} for “${words}”, below.`
        : `Nothing on Wavlake for “${words}”.${read.whole ? "" : " Not all of it could be read: try again in a moment."}`,
    );
  };

  if (!opts.section)
    controls.addSection({
      id: "wavlake",
      label: "Wavlake",
      icon: "music",
      // No note while it is left out, so the tab isn't shown with nothing in it.
      note: () =>
        away()
          ? ""
          : `Music from Wavlake, heard only by you, as your own music is. A song Wavlake asks a cent a play for plays its first ${WAVLAKE.previewSeconds} seconds here; the whole song is on Wavlake.`,
    });
  const fromHere = () => !!juke.current?.src;
  const own: UiAction[] = [
    {
      id: "wavlake-search",
      section,
      kind: "field",
      fits: "plain",
      about: "search",
      icon: "music",
      label: "Search Wavlake: an artist, an album or a song",
      short: "Wavlake",
      act: (typed) => search(typed),
    },
    // What plays from Wavlake now, to pause and play again, and the next of what is queued: here as well as in Sound.
    {
      id: "wavlake-playing",
      section,
      icon: () => (juke.playing ? "pause" : "play"),
      on: () => juke.playing,
      hidden: () => !fromHere(),
      label: () => {
        const c = juke.current;
        const what = c ? `${c.title}${c.by ? `, by ${c.by}` : ""}${c.preview ? " (a preview)" : ""}` : "";
        return juke.playing ? `Pause: ${what}` : `Play: ${what}`;
      },
      act: async () => {
        if (juke.playing) return juke.pause();
        if (!(await juke.play())) controls.say("That couldn't be played. Wavlake may be out of reach; try again in a moment.");
      },
    },
    {
      id: "wavlake-next",
      section,
      icon: "next",
      hidden: () => !fromHere() || juke.queued().length < 2,
      label: "Next song",
      act: () => void juke.next(),
    },
    // A preview playing: the page where the whole song is, on Wavlake, to copy. Copied, not opened: nobody is taken
    // out of the world to a flat page.
    {
      id: "wavlake-whole",
      section,
      kind: "copy",
      icon: "link",
      hidden: () => !fromHere() || !juke.current?.whole,
      label: () => `The whole of ${juke.current?.title ?? "this song"} is on Wavlake: copy its link`,
      copy: () => juke.current?.whole ?? "",
      act: () => controls.say("The link to the whole song on Wavlake is copied."),
    },
  ];
  controls.add(...own.map(gated));
  return {
    refresh,
    get shown() {
      return shown;
    },
  };
}
