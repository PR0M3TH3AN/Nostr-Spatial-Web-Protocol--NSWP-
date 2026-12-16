/**
 * `nswp music add <work>` (protocol/18-performances.md, "Where the sound comes from"): a work from the Thesaurus Musicae
 * Sacrae (https://music.theologyinsights.org/) into a world's own files, once, at build time, never by a visitor's
 * browser:
 *
 * - its four files, as the archive serves them, into `<world>/music/<work>/`: `work.json`, `timeline.json`,
 *   `render.json`, `data.json`;
 * - `fetched.json` beside them: where each came from, its bytes and its SHA-256. These are its pins: added again, a
 *   file that changed is refused unless the builder says `--update`; `--check` says whether the files still match;
 * - the soundfonts its instruments name, each checked against the hash the archive gives for it, into the world's
 *   `music/kit/engine/instruments/`, where the archive's library looks for them, with MuseScore General's licence
 *   beside them (its copyright line as each soundfont itself states it);
 * - `performance.json`, the work read as a performance (`fromThesaurus`), written only if `@nswp/core` reads it back
 *   (`parsePerformance`).
 *
 * The archive's own format is one source's, not the protocol's: its reading stays here. With `--from <folder>` the four
 * files are read from a folder instead of the archive (for a test, or a builder offline).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { castMisfits, castOf, parsePerformance, unheardPerformers, PERFORMANCE_FORMAT, type Performance, type PerformanceNote, type PerformancePart, type PerformancePerformer, type PerformanceSyllable } from "@nswp/core";

export const ARCHIVE = "https://music.theologyinsights.org";
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** A work's four files, by the archive's addresses. */
export const workFiles = (id: string, site = ARCHIVE): [file: string, url: string][] => [
  ["work.json", `${site}/data/works/${id}.json`],
  ["timeline.json", `${site}/data/works/${id}/timeline.json`],
  ["render.json", `${site}/data/works/${id}/render/render.json`],
  ["data.json", `${site}/data/works/${id}/render/data.json`],
];

/**
 * The archive's packed JSON, unpacked exactly as its own engine does (packages/sdk/assets/music/render/data.js,
 * `decode`), each form inside any other to any depth: tables (`{"$t": keys, "c": columns}`) to objects, columns
 * (`{"$c": columns}`) to rows, each as long as its shortest column; running totals (`{"$d": [first, deltas…]}`) to
 * their values; runs (`{"$r": [value, count, …]}`) to repeats.
 */
export function unpack(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(unpack);
  if (x === null || typeof x !== "object") return x;
  const o = x as Record<string, unknown>;
  const rows = (cols: unknown[][]) => (cols.length ? Math.min(...cols.map((c) => c.length)) : 0);
  const columns = (c: unknown) => (Array.isArray(c) ? c : []).map((col) => {
    const u = unpack(col);
    return Array.isArray(u) ? u : [];
  });
  if ("$t" in o) {
    const keys = (Array.isArray(o.$t) ? o.$t : []) as string[];
    const cols = columns(o.c);
    return Array.from({ length: rows(cols) }, (_, i) => Object.fromEntries(keys.map((k, j) => [k, cols[j]?.[i]])));
  }
  if ("$c" in o) {
    const cols = columns(o.$c);
    return Array.from({ length: rows(cols) }, (_, i) => cols.map((c) => c[i]));
  }
  if ("$d" in o) {
    const d = (Array.isArray(o.$d) ? o.$d : []) as number[];
    let acc = 0;
    return d.map((v, i) => (acc = i ? acc + v : v));
  }
  if ("$r" in o) {
    const r = (Array.isArray(o.$r) ? o.$r : []) as unknown[];
    const out: unknown[] = [];
    for (let i = 0; i < r.length; i += 2) for (let k = 0; k < Number(r[i + 1]); k++) out.push(r[i]);
    return out;
  }
  return Object.fromEntries(Object.keys(o).map((k) => [k, unpack(o[k])]));
}

interface SiteSyllable {
  text: string;
  nucleus: { ipa: string; stress?: number };
  wordEnd: boolean;
  phraseEnd: boolean;
  melisma?: boolean;
}

const round = (x: number) => Math.round(x * 1e4) / 1e4;

/**
 * A work read as a performance. A singer's notes are the archive's (pitch, seconds) pairs from the start, a pitch of
 * 0 a rest; its syllables one to each sung note, a melisma's held over the notes it spans. An instrument's notes are
 * read from its events. Each part's dynamics from the archive's curves, its usual level 0.8.
 */
export function fromThesaurus(workIn: unknown, timelineIn: unknown, renderIn: unknown, dataIn: unknown): Performance {
  const work = (workIn ?? {}) as { id?: string; title?: string; text?: string; composer?: { name?: string }; sources?: { role: string; title: string; license: string }[] };
  const tl = (timelineIn ?? {}) as { beats_per_bar?: number | null; bar_starts?: number[]; bar_beats?: number[]; bar_durations?: number[]; tempo?: [number, number, number][]; total_seconds?: number };
  const render = (renderIn ?? {}) as { choir?: { parts: { id: string; label: string; singers: { id: string }[] }[] }; orchestra?: { parts: { id: string; label: string; instruments: string[] }[] } };
  const data = unpack(dataIn) as {
    singers?: Record<string, { keys?: string[]; shared: Record<string, unknown>; own: Record<string, Record<string, unknown>> }>;
    choir?: { parts?: Record<string, { label: string }> };
    curves?: { ref?: number; curves?: Record<string, [number, number][]> };
    events?: { sample_rate?: number; parts?: { id: string; events: [number, number, number, number, number][] }[] };
  };
  const curveFor = (label: string): [number, number][] | undefined => {
    const key = Object.entries(data.choir?.parts ?? {}).find(([, p]) => p.label === label)?.[0];
    const c = key ? data.curves?.curves?.[key] : undefined;
    const ref = data.curves?.ref ?? 104;
    return c?.length ? c.map(([t, v]) => [t, Math.max(0, Math.min(1, (v / Math.max(1, ref)) * 0.8))] as [number, number]) : undefined;
  };
  const parts: PerformancePart[] = [];
  for (const p of render.choir?.parts ?? []) {
    const site = data.singers?.[p.id];
    if (!site) continue;
    // A singer's field is its part's where the part shares it, else its own (the engine's `decodeSingers`).
    const field = <T>(id: string, k: string): T | undefined => (k in (site.shared ?? {}) ? site.shared[k] : site.own?.[id]?.[k]) as T | undefined;
    const performers: PerformancePerformer[] = p.singers.map((s) => {
      const notes: PerformanceNote[] = [];
      let t = 0;
      for (const [midi, len] of field<[number, number][]>(s.id, "notes") ?? []) {
        // Its start and length each to a tenth of a millisecond, never ending past where the next note starts: rounded
        // apart, 6.25 + 0.15625 ended at 6.4063 and the next began at 6.4062 (Messiah No. 7, and five others).
        const start = round(t);
        const end = round(t + len);
        if (midi > 0) notes.push([start, start + round(len) > end ? round(end - start) : round(len), midi]);
        t += len;
      }
      const seed = field<number>(s.id, "seed");
      const syllables = phraseEndsFromText(wordEndsFromText(syllablesOver(notes, field<SiteSyllable[]>(s.id, "syllables") ?? []), work.text ?? ""), work.text ?? "");
      return { id: s.id, notes, syllables, ...(seed !== undefined ? { seed } : {}) };
    });
    const dynamics = curveFor(p.label);
    parts.push({ id: p.id, label: p.label, kind: "singer", sound: p.label.toLowerCase(), performers, ...(dynamics ? { dynamics } : {}) });
  }
  const rate = data.events?.sample_rate ?? 48000;
  for (const p of render.orchestra?.parts ?? []) {
    const rows = data.events?.parts?.find((e) => e.id === p.id)?.events ?? [];
    parts.push({ id: p.id, label: p.label, kind: "instrument", sound: p.instruments[0]?.replace(/^msg-/, "") ?? p.id, performers: [{ id: p.id, notes: notesFromEvents(rows, rate), syllables: [] }] });
  }
  return {
    format: PERFORMANCE_FORMAT,
    work: { id: work.id ?? "", title: work.title ?? "", composer: work.composer?.name ?? "", credits: (work.sources ?? []).map((s) => ({ role: s.role, title: s.title, license: s.license })) },
    seconds: tl.total_seconds ?? 0,
    timeline: timelineOf(tl),
    parts,
  };
}

/**
 * The archive's timeline as a performance's. A metered work's as it always was. One with no fixed bar length ("M:none",
 * `beats_per_bar` null): the archive's `bar_beats` is the beat each bar begins on (0, 2, 6, 12 … for the Rose), so each
 * bar's beats are the next bar's less its own, the last's to `total_beats`. Its bars' starts as given, else summed from
 * their lengths in seconds (`bar_durations`) from the work's second 0.
 */
export function timelineOf(tl: { beats_per_bar?: number | null; bar_starts?: number[]; bar_beats?: number[]; bar_durations?: number[]; total_beats?: number; tempo?: [number, number, number][] }): Performance["timeline"] {
  const tempo = tl.tempo ?? [];
  if (typeof tl.beats_per_bar === "number" || !Array.isArray(tl.bar_beats)) return { beatsPerBar: tl.beats_per_bar ?? 0, barStarts: tl.bar_starts ?? [], tempo };
  const begins = tl.bar_beats;
  const barBeats = begins.map((b, i) => round((begins[i + 1] ?? tl.total_beats ?? Number.NaN) - b));
  let at = 0;
  const barStarts = tl.bar_starts ?? (tl.bar_durations ?? []).map((d) => {
    const start = round(at);
    at += d;
    return start;
  });
  return { beatsPerBar: null, barStarts, barBeats, tempo };
}

function syllablesOver(notes: readonly PerformanceNote[], syl: readonly SiteSyllable[]): PerformanceSyllable[] {
  const out: PerformanceSyllable[] = [];
  let n = 0;
  for (let i = 0; i < syl.length && n < notes.length; i++) {
    const s = syl[i]!;
    const first = notes[n]!;
    n++;
    while (s.melisma && n < notes.length && notes.length - n > syl.length - i - 1) n++;
    const last = notes[n - 1]!;
    out.push({ text: s.text, vowel: s.nucleus.ipa, start: first[0], end: round(last[0] + last[1]), wordEnd: s.wordEnd, phraseEnd: s.phraseEnd, stress: s.nucleus.stress ?? 0 });
  }
  return out;
}

/** A syllable's letters, to match against the work's words: lower case, letters only. */
const lettersOf = (t: string) => t.normalize("NFC").toLowerCase().replace(/[^\p{L}]/gu, "");

/**
 * Where each word ends, where the archive lost it: a syllable held on further notes (each a `~` syllable after it,
 * protocol/18-performances.md) comes with its word's end unsaid, whether it ends its word ("greet" ~ "with") or not
 * ("Em" "man" ~ ~ "u" "el"). There, the work's own words (`work.json`'s `text`) say: it joins the next syllable only
 * where the two begin one of its words; else, where what it has read so far is one of its words, the word ends there.
 * Every other syllable keeps what the archive says. The syllables are new objects; their times and vowels unchanged.
 *
 * Two spellings mended, the archive's own, where it writes letters twice:
 * - **a syllable written again on its next note,** inside the archive's word (no word end between them), where the two
 *   together begin none of the text's words: the Doxology's "Ho" "Ho" "ly", "and" "and", "Ho" "ly" "ly", read
 *   "Hoholy", "andand", "Holyly". It is the syllable held on its further note, a `~`: "Holy", "and";
 * - **a word's last letters written twice** on one more syllable than the word is written with: Messiah No. 4 sings
 *   "re-veal-ed" as "re" "vealed" "led", read "revealed led" or "revealedled". Where what is read so far is one of the
 *   text's words, the next syllable ends the archive's word, its letters are no word of the text's, and what is read
 *   already ends with them, they are taken off this syllable's text: "re" "vea" "led", read "revealed".
 * Only the text: each syllable's vowel, which is what is sung, is the same.
 */
export function wordEndsFromText(syllables: readonly PerformanceSyllable[], text: string): PerformanceSyllable[] {
  const words = new Set(text.split(/\s+/).map(lettersOf).filter(Boolean));
  const begins = new Set<string>();
  for (const w of words) for (let i = 1; i <= w.length; i++) begins.add(w.slice(0, i));
  const out = syllables.map((x) => ({ ...x }));
  let read = "";
  for (let i = 0; i < out.length; i++) {
    const s = out[i]!;
    if (s.text.trim() === "~") {
      if (s.wordEnd) read = "";
      continue;
    }
    read += lettersOf(s.text);
    if (s.wordEnd || !words.size) {
      if (s.wordEnd) read = "";
      continue;
    }
    const after = out.slice(i + 1).find((x) => x.text.trim() !== "~");
    const twice = after ? lettersOf(after.text) : "";
    if (twice && after === out[i + 1] && twice === lettersOf(s.text) && begins.has(read) && !begins.has(read + twice)) {
      after.text = "~";
      continue;
    }
    if (after?.wordEnd && twice && words.has(read) && !words.has(twice) && !begins.has(read + twice) && read.length > twice.length && lettersOf(s.text).endsWith(twice)) {
      s.text = withoutLastLetters(s.text, twice.length);
      read = read.slice(0, -twice.length);
      continue;
    }
    if (out[i + 1]?.text.trim() !== "~") continue;
    const next = out.slice(i + 1).find((x) => x.text.trim() !== "~");
    if (!next || !begins.has(read + lettersOf(next.text))) {
      if (words.has(read) || !next) {
        s.wordEnd = true;
        read = "";
      }
    }
  }
  return out;
}

/** A syllable's text with its last `n` letters taken off (and anything after them, a mark or an apostrophe). */
function withoutLastLetters(text: string, n: number): string {
  const chars = [...text.normalize("NFC")];
  let cut = chars.length;
  for (let seen = 0; cut > 0 && seen < n; cut--) if (/\p{L}/u.test(chars[cut - 1]!)) seen++;
  return chars.slice(0, cut).join("");
}

/**
 * Where each phrase ends, for a singer the archive gave none (Messiah No. 4 and No. 7: every word of a part one line on
 * screen, the whole work long). The captions make a line of each phrase (`music-captions.ts`). Taken from what the
 * work already has, at the end of a word (its last syllable, after any `~` it is held on):
 * - **a rest:** the singer's next syllable starts after this word's last ends (the archive's rests are a half beat or
 *   more in both works);
 * - **the text's stops:** the word is one the text follows with a comma, a colon, a semicolon or a stop, found where
 *   the singer is in the text (each word read on from the last, or back where the text has it);
 * - **the text sung again:** the next word goes back to where one of the text's clauses begins (its first word, or
 *   one after a stop), where the singer wasn't going on with the text: "and he shall purify | and he shall purify".
 * A singer with any phrase end from the archive keeps the archive's, and one with no text to read keeps only the rests.
 * The syllables are new objects; only `phraseEnd` changes.
 */
export function phraseEndsFromText(syllables: readonly PerformanceSyllable[], text: string): PerformanceSyllable[] {
  const out = syllables.map((x) => ({ ...x }));
  if (!out.length || out.some((x) => x.phraseEnd)) return out;
  const held = (x: PerformanceSyllable) => x.text.trim() === "~";
  // The singer's words: each from its first syllable to the last before the next word's (its `~` holds included).
  const words: { letters: string; first: number; last: number }[] = [];
  let open: { letters: string; first: number; last: number } | null = null;
  for (let i = 0; i < out.length; i++) {
    const s = out[i]!;
    if (held(s)) continue;
    if (!open) words.push((open = { letters: "", first: i, last: i }));
    open.letters += lettersOf(s.text);
    if (s.wordEnd) open = null;
  }
  for (let k = 0; k < words.length; k++) words[k]!.last = (words[k + 1]?.first ?? out.length) - 1;
  const tokens = text.split(/\s+/).filter((t) => lettersOf(t));
  const said = tokens.map(lettersOf);
  const stops = new Set(tokens.flatMap((t, j) => (/[,;:.!?]["'’”)\]]*$/.test(t) ? [j] : [])));
  const clauses = [0, ...[...stops].map((j) => j + 1)].filter((j) => j < said.length);
  let at = 0;
  for (let k = 0; k < words.length; k++) {
    const w = words[k]!;
    const next = words[k + 1];
    // Where in the text this word is: going on, else back where a clause begins with it, else wherever it is.
    const on = said[at] === w.letters ? at : (clauses.find((j) => said[j] === w.letters) ?? said.indexOf(w.letters));
    if (on >= 0) at = on + 1;
    const rest = !next || out[next.first]!.start > out[w.last]!.end + 1e-4;
    const stop = on >= 0 && stops.has(on);
    // The next word starts a clause over, where it doesn't go on with the text (its word after it agrees).
    const after = words[k + 2]?.letters;
    const again = !!next && said[at] !== next.letters && clauses.some((j) => said[j] === next.letters && (after === undefined || j + 1 >= said.length || said[j + 1] === after));
    if (rest || stop || again) out[w.last]!.phraseEnd = true;
  }
  return out;
}

/** An instrument's notes from its events (`[sample, kind, channel, a, b]`): each note on paired with its note off. */
export function notesFromEvents(rows: readonly (readonly number[])[], rate: number): PerformanceNote[] {
  const open = new Map<string, number>();
  const out: PerformanceNote[] = [];
  let last = 0;
  for (const [sample, kind, channel, a, b] of rows as number[][]) {
    const t = sample! / rate;
    last = Math.max(last, t);
    const key = `${channel}:${a}`;
    if (kind === 0 && b! > 0) {
      if (open.has(key)) out.push([round(open.get(key)!), round(t - open.get(key)!), a!]);
      open.set(key, t);
    } else if (kind === 1 || (kind === 0 && b === 0)) {
      const on = open.get(key);
      if (on !== undefined) {
        if (t > on) out.push([round(on), round(t - on), a!]);
        open.delete(key);
      }
    }
  }
  for (const [key, on] of open) if (last > on) out.push([round(on), round(last - on), Number(key.split(":")[1])]);
  return out.sort((x, y) => x[0] - y[0] || x[2] - y[2]);
}

/** A soundfont's own description of itself (its INFO list): `INAM`, `ICOP`, `ICMT` and the rest, as the file says. */
export function sf2Info(file: Uint8Array): Record<string, string> {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const tag = (at: number) => String.fromCharCode(file[at]!, file[at + 1]!, file[at + 2]!, file[at + 3]!);
  const out: Record<string, string> = {};
  if (file.length < 12 || tag(0) !== "RIFF" || tag(8) !== "sfbk") return out;
  for (let p = 12; p + 8 <= file.length; ) {
    const size = v.getUint32(p + 4, true);
    if (tag(p) === "LIST" && tag(p + 8) === "INFO") {
      for (let q = p + 12; q + 8 <= Math.min(file.length, p + 8 + size); ) {
        const n = v.getUint32(q + 4, true);
        out[tag(q)] = new TextDecoder("latin1").decode(file.subarray(q + 8, q + 8 + n)).replace(/\0+$/, "");
        q += 8 + n + (n & 1);
      }
      break;
    }
    p += 8 + size + (size & 1);
  }
  return out;
}

export interface MusicAddOptions {
  /** The world's folder: the work goes in its `music/<work>/`. */
  world: string;
  /** Read the four files from this folder instead of the archive. */
  from?: string;
  /** Take a work whose files changed since they were pinned. */
  update?: boolean;
  /** The archive's address. */
  site?: string;
  /** How to fetch, for a test; the platform's own otherwise. */
  fetch?: typeof fetch;
}

export interface MusicAddResult {
  ok: boolean;
  said: string[];
  performance?: Performance;
}

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

/** Adds a work to a world: its files pinned, its soundfonts checked, its performance read back by core. */
export async function musicAdd(id: string, o: MusicAddOptions): Promise<MusicAddResult> {
  const said: string[] = [];
  if (!/^[a-z0-9-]{3,120}$/.test(id)) return { ok: false, said: ["Name a work by its id, as the archive's address has it (work.html?id=…)."] };
  const site = o.site ?? ARCHIVE;
  const get = o.fetch ?? fetch;
  const dir = join(o.world, "music", id);
  const pinsFile = join(dir, "fetched.json");
  const pinned = existsSync(pinsFile) ? (JSON.parse(readFileSync(pinsFile, "utf8")) as { files: { file: string; sha256: string }[] }).files : null;
  const files: { file: string; from: string; bytes: number; sha256: string; body: Uint8Array }[] = [];
  for (const [file, url] of workFiles(id, site)) {
    let body: Uint8Array;
    if (o.from) {
      const at = join(o.from, file);
      if (!existsSync(at)) return { ok: false, said: [`${file}: not in ${o.from}.`] };
      body = new Uint8Array(readFileSync(at));
    } else {
      const r = await get(url, { headers: { accept: "application/json" } });
      if (!r.ok) return { ok: false, said: [`${url}: HTTP ${r.status}.`] };
      body = new Uint8Array(await r.arrayBuffer());
    }
    try {
      JSON.parse(new TextDecoder().decode(body));
    } catch {
      return { ok: false, said: [`${file}: not JSON.`] };
    }
    const hash = sha(body);
    const pin = pinned?.find((p) => p.file === file);
    if (pin && pin.sha256 !== hash && !o.update) return { ok: false, said: [`${file} changed since it was pinned (${pin.sha256.slice(0, 12)}…, now ${hash.slice(0, 12)}…). Say --update to take it.`] };
    files.push({ file, from: o.from ? `${o.from}/${file}` : url, bytes: body.length, sha256: hash, body });
  }
  const read = (f: string) => JSON.parse(new TextDecoder().decode(files.find((x) => x.file === f)!.body)) as unknown;
  const performance = fromThesaurus(read("work.json"), read("timeline.json"), read("render.json"), read("data.json"));
  const back = parsePerformance(performance);
  if (!back.ok) return { ok: false, said: [`The work doesn't read as a performance: ${back.errors.map((e) => `${e.code} at ${e.path}`).join("; ")}.`] };
  mkdirSync(dir, { recursive: true });
  for (const f of files) writeFileSync(join(dir, f.file), f.body);
  writeFileSync(join(dir, "performance.json"), `${JSON.stringify(back.value)}\n`);
  const work = read("work.json") as { title?: string; sources?: unknown[] };
  // The soundfonts its instruments name, each against the archive's own hash for it.
  const render = read("render.json") as { orchestra?: { parts?: { instruments?: string[] }[] } };
  const wanted = [...new Set((render.orchestra?.parts ?? []).flatMap((p) => p.instruments ?? []))];
  const fonts: { file: string; from: string; bytes: number; sha256: string }[] = [];
  if (wanted.length && !o.from) {
    const listUrl = `${site}/engine/instruments/instruments.json`;
    const lr = await get(listUrl);
    if (!lr.ok) return { ok: false, said: [`${listUrl}: HTTP ${lr.status}.`] };
    const list = (await lr.json()) as Record<string, { file: string; sha256: string; source?: string; license?: string }>;
    const out = join(o.world, "music", "kit", "engine", "instruments");
    mkdirSync(out, { recursive: true });
    for (const name of wanted) {
      const i = list[name];
      if (!i || !/^[\w.-]+\.sf2$/.test(i.file)) return { ok: false, said: [`instrument ${name}: not in the archive's instruments.json.`] };
      const url = `${site}/engine/instruments/${i.file}`;
      const r = await get(url);
      if (!r.ok) return { ok: false, said: [`${url}: HTTP ${r.status}.`] };
      const body = new Uint8Array(await r.arrayBuffer());
      if (sha(body) !== i.sha256) return { ok: false, said: [`${i.file}: not the hash the archive gives for it.`] };
      writeFileSync(join(out, i.file), body);
      fonts.push({ file: `music/kit/engine/instruments/${i.file}`, from: url, bytes: body.length, sha256: i.sha256 });
      const info = sf2Info(body);
      if (/MuseScore_General/i.test(info.INAM ?? "") && info.ICOP) {
        const text = new TextEncoder().encode(`MIT License\n\nCopyright (c) ${info.ICOP}\n\n${MIT}`);
        writeFileSync(join(out, "MUSESCORE-GENERAL-LICENSE.txt"), text);
        fonts.push({ file: "music/kit/engine/instruments/MUSESCORE-GENERAL-LICENSE.txt", from: `written here: the MIT licence, the copyright line as ${i.file} states it (ICOP); its ICMT: ${JSON.stringify(info.ICMT ?? "")}`, bytes: text.length, sha256: sha(text) });
      }
    }
  }
  const record = { work: id, title: work.title ?? "", site: o.from ? null : site, added: new Date().toISOString(), files: files.map(({ body: _b, ...f }) => f), soundfonts: fonts, sources: work.sources ?? [] };
  writeFileSync(pinsFile, `${JSON.stringify(record, null, 2)}\n`);
  said.push(`${id}: ${files.map((f) => `${f.file} ${f.bytes} B`).join(", ")}${fonts.length ? `; ${fonts.filter((f) => f.file.endsWith(".sf2")).length} soundfont(s)` : ""}; performance.json read back (${back.value.parts.length} part(s), ${back.warnings.length} warning(s)); pinned in music/${id}/fetched.json.`);
  // The engine that makes the parts on the device is WebAssembly: under a world's own rules without it, refused.
  const worldFile = join(o.world, "world.json");
  const own = existsSync(worldFile) ? (JSON.parse(readFileSync(worldFile, "utf8")) as { webassembly?: unknown; music?: unknown }) : {};
  // Its build serves the kit's engine at music/kit/, and this work beside it, only where world.json names the work.
  if (!(Array.isArray(own.music) && own.music.includes(id))) said.push(`To perform it, name it in this world's world.json, at its top level: "music": [${JSON.stringify(id)}] (the works it performs). Its build then serves it, and the kit's engine at music/kit/.`);
  const wasm = own.webassembly === true;
  if (!wasm) said.push(`To make its parts on the visitor's device, this world's world.json needs "webassembly": true beside "world" (it adds 'wasm-unsafe-eval' to the page's script-src, and nothing else); without it the browser refuses the engine.`);
  return { ok: true, said, performance: back.value };
}

/**
 * Whether every performer of a world's copy of a work is heard and seen (docs/backlog/music-check-refuses-silent-singers.md):
 * none with no notes, and no singer with notes and no words, unless it says it rests the whole work (`"rests": true`).
 * Three of the Cathedral's carols went live with every singer so; they sang from their served parts, and no face moved.
 */
export function musicPerformersHeard(id: string, world: string): MusicAddResult {
  const at = join(world, "music", id, "performance.json");
  if (!existsSync(at)) return { ok: false, said: [`music/${id}: no performance.json.`] };
  const back = parsePerformance(JSON.parse(readFileSync(at, "utf8")));
  if (!back.ok) return { ok: false, said: [`music/${id}: its performance.json doesn't read as a performance: ${back.errors.map((e) => `${e.code} at ${e.path}`).join("; ")}.`] };
  const unheard = unheardPerformers(back.value);
  if (!unheard.length) return { ok: true, said: [`music/${id}: every performer has its notes${back.value.parts.some((p) => p.kind === "singer") ? ", and every singer its words" : ""}.`] };
  const words = { no_notes: "no notes", no_syllables: "notes and no words (syllables)" };
  return {
    ok: false,
    said: [
      `music/${id}: ${unheard.map((u) => `${u.part}/${u.performer} has ${words[u.why]}`).join("; ")}. Nobody would see them perform, and a singer's face wouldn't move.`,
      `Bring the work in again from its source (nswp music add ${id} --world <its folder>). A performer meant to rest the whole work says so in performance.json: "rests": true, with no notes.`,
    ],
  };
}

/** Whether a world's copy of a work still matches its pins. */
export function musicCheck(id: string, world: string): MusicAddResult {
  const dir = join(world, "music", id);
  const pinsFile = join(dir, "fetched.json");
  if (!existsSync(pinsFile)) return { ok: false, said: [`music/${id}: not added (no fetched.json).`] };
  const pins = JSON.parse(readFileSync(pinsFile, "utf8")) as { files: { file: string; sha256: string }[]; soundfonts?: { file: string; sha256: string }[] };
  const bad: string[] = [];
  for (const p of pins.files) {
    const at = join(dir, p.file);
    if (!existsSync(at) || sha(new Uint8Array(readFileSync(at))) !== p.sha256) bad.push(p.file);
  }
  for (const p of pins.soundfonts ?? []) {
    const at = join(world, p.file);
    if (!existsSync(at) || sha(new Uint8Array(readFileSync(at))) !== p.sha256) bad.push(p.file);
  }
  return bad.length ? { ok: false, said: [`music/${id}: ${bad.join(", ")} not as pinned.`] } : { ok: true, said: [`music/${id}: every file as pinned.`] };
}

/**
 * Whether a served work fits the cast of the first work its world serves (world.json's `"music"`, the first named):
 * a choir built with only the first work's cast (as one that fetches the first work alone before it is ready must be)
 * has no place for a part it wasn't built with, more singers in a part, or another instrument, and `Choir.perform`
 * refuses that work, so it would drop out of the jukebox unseen. The kit's one rule (`castMisfits`, @nswp/core). A world
 * that builds its choir with every work's cast (`o.waiting`) says so, `"musicCast": "every"`, and is not held to it. A
 * world that sings its works' choir alone, every instrument part left out of what it performs, says `"musicCast":
 * "singers"`: only the singing parts are held to the first work's.
 * Null where there is nothing to hold it to: the work isn't served, it is the first, or the world builds with every cast.
 */
export function musicCastFit(id: string, world: string): MusicAddResult | null {
  const worldFile = join(world, "world.json");
  if (!existsSync(worldFile)) return null;
  const own = JSON.parse(readFileSync(worldFile, "utf8")) as { music?: unknown; musicCast?: unknown };
  const served = Array.isArray(own.music) ? own.music.filter((w): w is string => typeof w === "string") : [];
  const first = served[0];
  if (own.musicCast === "every" || !first || first === id || !served.includes(id)) return null;
  const read = (w: string): Performance | string => {
    const at = join(world, "music", w, "performance.json");
    if (!existsSync(at)) return `music/${w}: no performance.json.`;
    const back = parsePerformance(JSON.parse(readFileSync(at, "utf8")));
    return back.ok ? back.value : `music/${w}: its performance.json doesn't read as a performance: ${back.errors.map((e) => `${e.code} at ${e.path}`).join("; ")}.`;
  };
  const [cast, next] = [read(first), read(id)];
  if (typeof cast === "string" || typeof next === "string") return { ok: false, said: [typeof cast === "string" ? cast : (next as string)] };
  const singers = own.musicCast === "singers";
  const sung = (perf: Performance): Performance => (singers ? { ...perf, parts: perf.parts.filter((p) => p.kind !== "instrument") } : perf);
  const misfits = castMisfits(castOf(sung(cast).parts), sung(next));
  const whose = singers ? "the singers of" : "the cast of";
  if (!misfits.length) return { ok: true, said: [`music/${id}: fits ${whose} ${first}, the first work this world serves.`] };
  // Only its instruments without places, and the world's instruments silent: "singers" is the way out.
  const onlyPlayers = !singers && castMisfits(castOf(cast.parts.filter((p) => p.kind !== "instrument")), { ...next, parts: next.parts.filter((p) => p.kind !== "instrument") }).length === 0;
  return {
    ok: false,
    said: [
      `music/${id}: a choir built with ${whose} ${first}, the first work this world serves, can't sing it: ${misfits.join("; ")}. Choir.perform refuses it, and it would drop out of the jukebox unseen.`,
      onlyPlayers
        ? `Its singers all have places: only its instruments don't. If this world sings the choir alone, its instruments left out of what it performs, say so in world.json: "musicCast": "singers". Else serve first the work with the largest cast (world.json's "music", first named), or build the choir with every work's cast (o.waiting) and say "musicCast": "every".`
        : `Serve first the work with the largest cast (world.json's "music", first named), or build the choir with every work's cast (o.waiting) and say so in world.json: "musicCast": "every". A world that sings the choir alone, its instruments left out, says "musicCast": "singers".`,
    ],
  };
}
