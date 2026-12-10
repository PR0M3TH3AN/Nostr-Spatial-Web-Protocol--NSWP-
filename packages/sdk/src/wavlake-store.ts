/**
 * Wavlake's catalog, read (docs/backlog/wavlake-radio.md): what its releases and tracks say, made safe to show and
 * play, and found by the words a visitor types. Nothing here fetches; `wavlake.ts` does that.
 *
 * Wavlake publishes its catalog as signed Nostr events on its own relay (`WAVLAKE.relay`), which takes writes only
 * from Wavlake's publishing service:
 *
 * - a release (an album, an EP, a single) is kind 34139: `title`, `artist`, `released`, and an `a` tag for each of its
 *   tracks, in order (`36787:<pubkey>:<d>`);
 * - a track is kind 36787: `title`, `artist`, `album`, `duration` (seconds), and `access_mode`, "free" or "paywall".
 *
 * A free track plays whole. A paywalled one is paid for by the play from a Wavlake account (a cent a play, 2026-12);
 * nothing here pays, so it plays its preview, the first `WAVLAKE.previewSeconds`, and says so. Where it is played
 * from is made here from the track's own name on the one stream host, never taken from the event, so no event can
 * send the player anywhere else.
 */
import type { Song } from "./sound-store.js";

export const WAVLAKE = {
  /** Wavlake's relay: its catalog, signed. Reads are open, writes are Wavlake's (NIP-11 `restricted_writes`). */
  relay: "wss://relay.wavlake.com",
  /** Where its tracks are played from: the one host a world's content rules let for it (`media-src`). */
  stream: "https://stream.wavlake.com",
  /** Its own site: a track's page is `/track/<d>` there (it answers with the track's page, 2026-12-09). */
  site: "https://wavlake.com",
  kinds: { release: 34139, track: 36787 },
  /** How long a paywalled track's preview plays (its events say `preview_duration` 40). */
  previewSeconds: 40,
  /** How many a page of the relay's answer holds at most (its NIP-11 `max_limit`). */
  page: 100,
  /** How many pages of each kind are read at most: far beyond its catalog today (8 of releases, 18 of tracks). */
  pages: 60,
  /** How many of each are shown for a search. */
  shown: 8,
  /** The longest words a search is made with. */
  searchChars: 80,
} as const;

/** A release: an album, an EP or a single. */
export interface WavlakeRelease {
  /** `<pubkey>:<d>`: the same as its tracks' `a` tags name it by. */
  key: string;
  title: string;
  artist: string;
  /** When it came out, as its event says ("2022-10-05"), or "". */
  released: string;
  /** Its tracks' keys, in order. */
  tracks: string[];
}

/** A track. */
export interface WavlakeTrack {
  /** `<pubkey>:<d>`. */
  key: string;
  /** Its own name (`d`), which its stream is played by. */
  d: string;
  title: string;
  artist: string;
  album: string;
  /** How long it is, in seconds, or 0. */
  seconds: number;
  /** Played whole without paying. Otherwise only its preview plays here. */
  free: boolean;
  /** Where it is played from: on `WAVLAKE.stream`, whole or the preview. */
  src: string;
  /** Its page on Wavlake, where it is heard whole: `WAVLAKE.site`/track/<d>. */
  page: string;
}

interface EventLike {
  kind?: unknown;
  pubkey?: unknown;
  tags?: unknown;
}

const HEX64 = /^[0-9a-f]{64}$/;
// A track's own name is what its stream is played by, in a path: only these letters.
const D = /^[A-Za-z0-9-]{1,64}$/;

/** A line safe to show: one line, nothing invisible, not too long. */
export function wavlakeWords(v: unknown, most = 120): string {
  if (typeof v !== "string") return "";
  const one = v
    .normalize("NFC")
    // Controls, and the marks that are drawn as nothing or turn the words round.
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return one.length > most ? `${one.slice(0, most - 1).trimEnd()}…` : one;
}

const tagsOf = (e: EventLike): string[][] => (Array.isArray(e.tags) ? e.tags.filter((t): t is string[] => Array.isArray(t) && t.every((x) => typeof x === "string")) : []);
const first = (tags: string[][], name: string): string => tags.find((t) => t[0] === name)?.[1] ?? "";

/** A release from its event, or null if it isn't one. */
export function cleanRelease(e: unknown): WavlakeRelease | null {
  if (!e || typeof e !== "object") return null;
  const ev = e as EventLike;
  if (ev.kind !== WAVLAKE.kinds.release || typeof ev.pubkey !== "string" || !HEX64.test(ev.pubkey)) return null;
  const tags = tagsOf(ev);
  const d = first(tags, "d");
  const title = wavlakeWords(first(tags, "title"));
  if (!D.test(d) || !title) return null;
  const tracks: string[] = [];
  for (const t of tags) {
    if (t[0] !== "a") continue;
    const [kind, pubkey, td] = (t[1] ?? "").split(":");
    const key = `${pubkey}:${td}`;
    if (kind === String(WAVLAKE.kinds.track) && HEX64.test(pubkey ?? "") && D.test(td ?? "") && !tracks.includes(key)) tracks.push(key);
    if (tracks.length >= 200) break;
  }
  const released = first(tags, "released");
  return { key: `${ev.pubkey}:${d}`, title, artist: wavlakeWords(first(tags, "artist")), released: /^\d{4}-\d{2}-\d{2}$/.test(released) ? released : "", tracks };
}

/** A track from its event, or null if it isn't one. */
export function cleanTrack(e: unknown): WavlakeTrack | null {
  if (!e || typeof e !== "object") return null;
  const ev = e as EventLike;
  if (ev.kind !== WAVLAKE.kinds.track || typeof ev.pubkey !== "string" || !HEX64.test(ev.pubkey)) return null;
  const tags = tagsOf(ev);
  const d = first(tags, "d");
  const title = wavlakeWords(first(tags, "title"));
  if (!D.test(d) || !title) return null;
  const free = first(tags, "access_mode") === "free";
  const seconds = Number(first(tags, "duration"));
  return {
    key: `${ev.pubkey}:${d}`,
    d,
    title,
    artist: wavlakeWords(first(tags, "artist")),
    album: wavlakeWords(first(tags, "album")),
    seconds: Number.isFinite(seconds) && seconds > 0 && seconds < 86400 ? Math.round(seconds) : 0,
    free,
    src: `${WAVLAKE.stream}/v1/audio/${d}${free ? "" : "?preview=true"}`,
    page: `${WAVLAKE.site}/track/${d}`,
  };
}

/** A track as a song for the visitor's own player: by its key, its artist named, played from Wavlake's stream. */
export function wavlakeSong(t: WavlakeTrack): Song {
  return { id: `wl-${t.d.toLowerCase()}`, title: t.title, size: 0, at: 0, src: t.src, by: t.artist, ...(t.free ? {} : { preview: true, whole: t.page }) };
}

/** What a search found: releases whose title or artist matches, and tracks whose title does. Best first. */
export interface WavlakeFound {
  releases: WavlakeRelease[];
  tracks: WavlakeTrack[];
}

/** Words to match by: small letters, no accents, no marks. */
export function wavlakeFold(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * How well a name matches what was typed: every typed word must begin a word of the name (or of its artist, given
 * with it). 3 where the whole name is what was typed, 2 where it begins with it, 1 where the words are in it, 0 not.
 */
export function wavlakeMatch(name: string, typed: string, artist = ""): number {
  const want = wavlakeFold(typed).split(" ").filter(Boolean);
  if (!want.length) return 0;
  const own = wavlakeFold(name);
  const words = `${own} ${wavlakeFold(artist)}`.split(" ").filter(Boolean);
  if (!want.every((w) => words.some((x) => x.startsWith(w)))) return 0;
  const joined = want.join(" ");
  return own === joined ? 3 : own.startsWith(joined) ? 2 : 1;
}

/** Search what has been read of the catalog. Releases by their title or artist; tracks by their title or artist. */
export function searchWavlake(typed: string, releases: readonly WavlakeRelease[], tracks: readonly WavlakeTrack[], most: number = WAVLAKE.shown): WavlakeFound {
  const words = wavlakeWords(typed, WAVLAKE.searchChars);
  const rank = <T>(all: readonly T[], score: (x: T) => number, name: (x: T) => string): T[] =>
    all
      .map((x) => ({ x, s: score(x) }))
      .filter((m) => m.s > 0)
      .sort((a, b) => b.s - a.s || name(a.x).localeCompare(name(b.x)))
      .slice(0, most)
      .map((m) => m.x);
  // An artist's own name matches all of their releases as well as a title does.
  const ofRelease = (r: WavlakeRelease) => Math.max(wavlakeMatch(r.title, words, r.artist), wavlakeMatch(r.artist, words));
  const ofTrack = (t: WavlakeTrack) => Math.max(wavlakeMatch(t.title, words, t.artist), wavlakeMatch(t.artist, words) - 1);
  return { releases: rank(releases, ofRelease, (r) => r.title), tracks: rank(tracks, ofTrack, (t) => t.title) };
}

/** A release's tracks, in its own order, from those read. Tracks not read are left out. */
export function releaseTracks(r: WavlakeRelease, byKey: ReadonlyMap<string, WavlakeTrack>): WavlakeTrack[] {
  return r.tracks.map((k) => byKey.get(k)).filter((t): t is WavlakeTrack => !!t);
}

/** "3:20". */
export function wavlakeClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
