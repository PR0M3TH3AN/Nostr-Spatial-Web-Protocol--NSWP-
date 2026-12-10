// A world that performs, as the sites' build serves it (protocol/18-performances.md, "Where the sound comes from"):
// the works its world.json names under `music`, each brought into its music/<work>/ by `nswp music add`. Its built
// site serves the archive's engine at music/kit/ (packages/sdk/assets/music, with its provenance and licences) and
// each work's own files beside it, with the soundfonts they name; each file as its fetched.json pins it. A world that
// names none serves none of it. Used by scripts/build-sites.mjs, and by trials/music-make.mjs on a built site.
import { createHash } from "node:crypto";
import { cpSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { parsePerformance, unheardPerformers } = await import(join(root, "packages/core/dist/index.js"));
export const MUSIC_KIT = join(root, "packages", "sdk", "assets", "music");

/**
 * The works a world performs: `"music": ["<work>", …]` at the top of its world.json, each brought in, every file of it
 * (and every soundfont it names) as its fetched.json pins it. Anything else throws, saying what to do.
 */
export function musicOf(name, world, dir) {
  if (world?.music === undefined) return [];
  const said = world.music;
  if (!Array.isArray(said) || !said.length || said.some((w) => typeof w !== "string" || !/^[a-z0-9-]{3,120}$/.test(w)) || new Set(said).size !== said.length)
    throw new Error(`${name}: "music" in its world.json must be a list of the works it performs, by their ids, each once (nswp music add <work> --world <its folder>).`);
  const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
  return said.map((work) => {
    const pins = join(dir, "music", work, "fetched.json");
    if (!existsSync(pins)) throw new Error(`${name}: its world.json names the work ${work}, and it isn't brought in: nswp music add ${work} --world <its folder>`);
    const record = JSON.parse(readFileSync(pins, "utf8"));
    for (const f of record.soundfonts ?? []) {
      if (!/^music\/kit\/engine\/instruments\/[\w.-]+$/.test(f.file ?? "")) throw new Error(`${name}: music/${work}'s fetched.json names a soundfont outside music/kit/engine/instruments/: ${f.file}`);
    }
    const files = [...(record.files ?? []).map((f) => ({ ...f, at: join(dir, "music", work, f.file) })), ...(record.soundfonts ?? []).map((f) => ({ ...f, at: join(dir, f.file) }))];
    if (!files.length) throw new Error(`${name}: music/${work}'s fetched.json pins no files (nswp music add ${work} --world <its folder>).`);
    for (const f of files) {
      if (!existsSync(f.at) || sha(f.at) !== f.sha256) throw new Error(`${name}: music/${work}'s ${f.file} isn't the file its fetched.json pins (nswp music check ${work} --world <its folder>).`);
    }
    // Every performer heard and seen: none with no notes, no singer with no words, unless it says it rests the whole
    // work (docs/backlog/music-check-refuses-silent-singers.md: three carols went live with every singer so).
    const perfAt = join(dir, "music", work, "performance.json");
    if (existsSync(perfAt)) {
      const back = parsePerformance(JSON.parse(readFileSync(perfAt, "utf8")));
      if (!back.ok) throw new Error(`${name}: music/${work}'s performance.json doesn't read as a performance: ${back.errors.map((e) => `${e.code} at ${e.path}`).join("; ")}.`);
      const unheard = unheardPerformers(back.value);
      if (unheard.length) throw new Error(`${name}: music/${work} has ${unheard.map((u) => `${u.part}/${u.performer} with ${u.why === "no_notes" ? "no notes" : "no words"}`).join(", ")}: nobody would see them perform (nswp music check ${work} --world <its folder>). One that rests the whole work says "rests": true.`);
    }
    return { work, soundfonts: (record.soundfonts ?? []).map((f) => f.file) };
  });
}

/** Into a built site `out`: the kit's engine at music/kit/ and each work the world names, or nothing. The works served. */
export function serveMusic(name, world, dir, out) {
  const works = musicOf(name, world, dir);
  if (!works.length) return [];
  cpSync(MUSIC_KIT, join(out, "music", "kit"), { recursive: true });
  for (const w of works) {
    cpSync(join(dir, "music", w.work), join(out, "music", w.work), { recursive: true });
    for (const f of w.soundfonts) cpSync(join(dir, f), join(out, f));
  }
  return works.map((w) => w.work);
}
