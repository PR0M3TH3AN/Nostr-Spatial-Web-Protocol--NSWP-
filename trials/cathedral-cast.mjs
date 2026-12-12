// The Cathedral's every-work cast (sites/cathedral/src/cast.ts): every part of every work the hall serves, its
// performers with no notes, so the one choir is built with a place for each before ready (the kit's `o.waiting`,
// world.json's "musicCast": "every") with nothing more fetched for it. Made from the served works' own
// performance.json, never by hand. What holds:
//   - the file is what the served works make now (run with --write to make it again, after any `nswp music add`);
//   - every served work fits the cast by the kit's one rule (`castMisfits`, @nswp/core), so none drops out unseen.
// No browser, nothing fetched: it reads the hall's files.
//
//   node trials/cathedral-cast.mjs           (check)
//   node trials/cathedral-cast.mjs --write   (make it again)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP } from "./lib.mjs";

const HALL = join(NSWP, "sites", "cathedral");
const FILE = join(HALL, "src", "cast.ts");
const CORE = join(NSWP, "packages", "core", "dist", "index.js");
if (!existsSync(CORE)) throw new Error("Build @nswp/core first: npm run build -w @nswp/core");
const { castMisfits, castOf } = await import(CORE);
const { music } = JSON.parse(readFileSync(join(HALL, "world.json"), "utf8"));
const works = music.map((w) => JSON.parse(readFileSync(join(HALL, "music", w, "performance.json"), "utf8")));

// Each part once, in the order the works first bring it, with the most performers any work gives it (ids as that work names them).
const parts = new Map();
for (const perf of works)
  for (const p of perf.parts) {
    const key = `${p.kind}:${p.id}`;
    const had = parts.get(key);
    if (had && had.sound !== p.sound) throw new Error(`${p.id} is ${had.sound} in one work and ${p.sound} in ${perf.work.title}: one place can't play both`);
    if (!had || p.performers.length > had.performers.length) parts.set(key, { id: p.id, label: p.label, kind: p.kind, sound: p.sound, performers: p.performers.map((f) => ({ id: f.id, notes: [], syllables: [] })) });
  }
const cast = [...parts.values()];
const text = `/**
 * Every part of every work the Cathedral serves, its performers with no notes: the one choir is built with a place for
 * each (the kit's \`o.waiting\`; world.json's "musicCast": "every"), so the Messiah's band has its seats whatever is
 * sung first, and nothing more is fetched before ready for it. Made by \`node trials/cathedral-cast.mjs --write\` from
 * the served works' performance.json; that trial, without --write, says when it differs. Not by hand.
 */
import type { Performance } from "@nswp/core";

export const EVERY_CAST: Performance["parts"] = ${JSON.stringify(cast, null, 2)};
`;

if (process.argv.includes("--write")) {
  writeFileSync(FILE, text);
  console.log(`cathedral-cast: wrote ${FILE}, ${cast.length} parts`);
}
const fail = [];
const now = existsSync(FILE) ? readFileSync(FILE, "utf8") : null;
if (now !== text) fail.push("sites/cathedral/src/cast.ts differs from what the served works make: node trials/cathedral-cast.mjs --write");
const places = castOf(cast);
for (const perf of works) for (const m of castMisfits(places, perf)) fail.push(m);
console.log(JSON.stringify({ parts: cast.map((p) => `${p.id} (${p.kind === "instrument" ? p.sound : `${p.performers.length} singers`})`), works: works.length }, null, 1));
if (fail.length) {
  console.error(`cathedral-cast: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-cast: as expected, ${works.length} served works fit ${cast.length} parts`);
