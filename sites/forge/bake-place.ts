// Works out the light of our levels' rooms and saves it beside the source, so that nobody who visits has to:
//   node --import "./place-switches.js";
import tsx sites/forge/bake-place.ts level … [--rooms=0,1] [--threads=4]      `rooms`: only these, the file's others stay
//   … --missing    of all our worlds, only the rooms whose light is missing or was made for other walls
//   … --check      makes nothing, and fails with a sentence where that is so. The build asks this (build.mjs)
// Run it with --missing after a change to a place, its lamps or its furniture. After a change to the way light is worked out, name the
// levels: the keys don't know of that. The page checks that the light was made of the place it has (place-open.ts). How long each took and how large it is
// goes into places/index.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { gzipSync } from "node:zlib";
import type { PlaceJob, RoomLight } from "./src/place-bake.js";

if (!isMainThread) {
  const { bakeRoom } = await import("./src/place-bake.js");
  parentPort!.on("message", (room: number) => parentPort!.postMessage({ room, light: bakeRoom(workerData as PlaceJob, room) }));
} else {
  const here = (path: string) => fileURLToPath(new URL(path, import.meta.url)), option = (name: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const only = option("rooms")?.split(",").map(Number), threads = Number(option("threads") ?? availableParallelism()), levels = process.argv.slice(2).filter(a => !a.startsWith("--"));
  const { levelPlace } = await import("./bake-place-scene.js"), { howTo, lightFile, lightOf, placeLevels, withoutLight, sunsOf } = await import("./place-levels.js");
  const { gather, placeParts, readPlace, writePlace } = await import("./src/place-file.js"), { roomKeys } = await import("./src/place-keys.js"), stale = new Map<string, number[]>();
  if (process.argv.includes("--check") || process.argv.includes("--missing")) {
    const making = process.argv.includes("--missing"), wrong: string[] = [];
    for (const id of levels.length ? levels.splice(0) : await placeLevels()) {
      const light = await lightOf(id);
      if (!light.wrong || !making && withoutLight[id]) continue;
      wrong.push(light.wrong);
      if (making) { levels.push(id); if (existsSync(lightFile(id, "built"))) stale.set(id, light.stale); }
    }
    const later = Object.entries(withoutLight).map(([id, why]) => `${id} (${why})`).join(", ");
    console.log(wrong.length ? wrong.join("\n") + (making ? "" : "\n" + howTo) : `Every room of ours has the light of the walls it has now${later ? ", but for " + later : ""}.`);
    if (!making || !levels.length) process.exit(wrong.length ? 1 : 0);
  }
  if (!levels.length) throw Error("Which level? " + (await placeLevels()).join(", "));
  const list = here("places/index.json"), known: Record<string, object> = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
  mkdirSync(here("places"), { recursive: true });
  for (const level of levels) for (const sun of sunsOf(level)) {
    const job = await levelPlace(level, undefined, sun), keys = roomKeys(job), now = only ?? stale.get(level), began = performance.now(), rooms: RoomLight[] = [];
    const size = (i: number) => { const { min, max, pitch } = job.rooms[i]!, [w, h, d] = [0, 1, 2].map(k => max[k]! - min[k]!) as [number, number, number]; return (w * h + h * d + d * w) / pitch ** 2; };
    const todo = job.rooms.map((_, i) => i).filter(i => !now || now.includes(i)).sort((a, b) => size(b) - size(a)), total = todo.length;
    console.log(`${level}: ${total} of ${job.rooms.length} rooms, ${job.lamps.length} lamps`);
    await Promise.all(Array.from({ length: Math.min(total, threads) }, () => new Promise<void>((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: job, execArgv: ["--import", "tsx"] });
      const next = () => { const room = todo.shift(); if (room === undefined) { void worker.terminate(); done(); } else worker.postMessage(room); };
      worker.on("error", fail);
      worker.on("message", ({ room, light }: { room: number; light: RoomLight }) => { rooms[room] = light; console.log(`Room ${room}${job.rooms[room]!.around ? " (around)" : ""}: ${light.sheets.length} walls, ${light.bodies.length} pieces, ${(light.rays / 1e6).toFixed(1)} million rays, ${(light.ms / 1000).toFixed(1)} s`); next(); });
      next();
    })));
    const mb = (n: number) => +(n / 1048576).toFixed(2), seconds = +((performance.now() - began) / 1000).toFixed(0);
    for (const [m, mood] of job.moods.entries()) {
      // Rooms that weren't asked for keep the light they have, if it is still theirs.
      const had = now ? await readPlace(readFileSync(lightFile(level, mood))) : undefined, blank: RoomLight = { sheets: [], bodies: [], air: { size: [0, 0, 0], light: job.moods.map(() => new Uint8Array()) }, rays: 0, ms: 0 };
      const parts = placeParts(job, job.rooms.map((_, i) => rooms[i] ?? blank), m, keys);
      parts.rooms = parts.rooms.map((r, i) => {
        if (rooms[i]) return r;
        const kept = had?.rooms.find(h => h.key === r.key);
        if (!kept) throw Error(`Room ${i} of ${level} has no light that fits it. Run it without --rooms, or with this one too.`);
        return kept;
      });
      const data = await writePlace(parts, d => gzipSync(d, { level: 9 })), { book, walls, furniture, air } = gather(parts), chip = walls.length + furniture.length + air.length;
      writeFileSync(lightFile(level, mood), data);
      console.log(`${mood}: ${mb(data.length)} MB to send, ${mb(chip)} MB on the graphics chip (walls ${book.walls.join(" x ")}, furniture ${book.furniture.join(" x ")}, air ${book.air.join(" x ")})`);
      known[`${level}-${mood}`] = { rooms: job.rooms.length, lamps: job.lamps.length, ...(now ? { ...known[`${level}-${mood}`] } : { seconds }), sendMB: mb(data.length), chipMB: mb(chip) };
    }
    writeFileSync(list, JSON.stringify(known, null, 1) + "\n");
    console.log(`${level} done in ${seconds} s.`);
  }
}
