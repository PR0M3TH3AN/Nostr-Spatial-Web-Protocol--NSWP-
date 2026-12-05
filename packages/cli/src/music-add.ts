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
import { parsePerformance, PERFORMANCE_FORMAT, type Performance, type PerformanceNote, type PerformancePart, type PerformancePerformer, type PerformanceSyllable } from "@nswp/core";

export const ARCHIVE = "https://music.theologyinsights.org";
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** A work's four files, by the archive's addresses. */
export const workFiles = (id: string, site = ARCHIVE): [file: string, url: string][] => [
  ["work.json", `${site}/data/works/${id}.json`],
  ["timeline.json", `${site}/data/works/${id}/timeline.json`],
  ["render.json", `${site}/data/works/${id}/render/render.json`],
  ["data.json", `${site}/data/works/${id}/render/data.json`],
];

/** The archive's packed JSON, unpacked: tables (`$t`, `c`) to objects, columns (`$c`) to rows, runs (`$r`) to repeats. */
export function unpack(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(unpack);
  if (!x || typeof x !== "object") return x;
  const o = x as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 1 && keys[0] === "$r" && Array.isArray(o.$r)) {
    const r = o.$r;
    const out: unknown[] = [];
    for (let i = 0; i + 1 < r.length; i += 2) for (let k = 0; k < Number(r[i + 1]); k++) out.push(unpack(r[i]));
    return out;
  }
  if (keys.length === 1 && keys[0] === "$c" && Array.isArray(o.$c)) {
    const cols = (o.$c as unknown[]).map((c) => unpack(c) as unknown[]);
    return (cols[0] ?? []).map((_, i) => cols.map((c) => c[i]));
  }
  if (keys.length === 2 && "$t" in o && "c" in o && Array.isArray(o.$t)) {
    const names = o.$t as string[];
    const cols = (o.c as unknown[]).map((c) => unpack(c) as unknown[]);
    return (cols[0] ?? []).map((_, i) => Object.fromEntries(names.map((n, k) => [n, cols[k]![i]])));
  }
  return Object.fromEntries(keys.map((k) => [k, unpack(o[k])]));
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
  const work = (workIn ?? {}) as { id?: string; title?: string; composer?: { name?: string }; sources?: { role: string; title: string; license: string }[] };
  const tl = (timelineIn ?? {}) as { beats_per_bar?: number; bar_starts?: number[]; tempo?: [number, number, number][]; total_seconds?: number };
  const render = (renderIn ?? {}) as { choir?: { parts: { id: string; label: string; singers: { id: string }[] }[] }; orchestra?: { parts: { id: string; label: string; instruments: string[] }[] } };
  const data = unpack(dataIn) as {
    singers?: Record<string, { shared: { syllables: SiteSyllable[] }; own: Record<string, { notes: [number, number][]; seed?: number }> }>;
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
    const performers: PerformancePerformer[] = p.singers.map((s) => {
      const notes: PerformanceNote[] = [];
      let t = 0;
      for (const [midi, len] of site.own[s.id]?.notes ?? []) {
        if (midi > 0) notes.push([round(t), round(len), midi]);
        t += len;
      }
      const seed = site.own[s.id]?.seed;
      return { id: s.id, notes, syllables: syllablesOver(notes, site.shared.syllables), ...(seed !== undefined ? { seed } : {}) };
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
    timeline: { beatsPerBar: tl.beats_per_bar ?? 0, barStarts: tl.bar_starts ?? [], tempo: tl.tempo ?? [] },
    parts,
  };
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
