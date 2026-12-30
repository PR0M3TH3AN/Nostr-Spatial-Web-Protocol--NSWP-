// Works out the light of our levels' rooms and saves it beside the source, so that nobody who visits has to:
//   node --import tsx sites/forge/bake-place.ts [level …] [--rooms=0,1] [--threads=4]      without a name: the guard quarters
// Run it again after a change to a place, its lamps or the way light is worked out. The page checks that the light was
// made of the place it has (place-file.ts), and without one it draws the lamps as elsewhere. How long each took and how large it is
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
  const { guardPlace, levelPlace } = await import("./bake-place-scene.js"), { placeFile, writePlace } = await import("./src/place-file.js");
  const list = here("places/index.json"), known: Record<string, object> = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
  mkdirSync(here("places"), { recursive: true });
  for (const level of levels.length ? levels : ["guard"]) {
    const job = level === "guard" ? await guardPlace() : await levelPlace(level), began = performance.now(), rooms: RoomLight[] = [];
    const size = (i: number) => { const { min, max, pitch } = job.rooms[i]!, [w, h, d] = [0, 1, 2].map(k => max[k]! - min[k]!) as [number, number, number]; return (w * h + h * d + d * w) / pitch ** 2; };
    const todo = job.rooms.map((_, i) => i).filter(i => !only || only.includes(i)).sort((a, b) => size(b) - size(a)), total = todo.length;
    console.log(`${level}: ${total} rooms, ${job.lamps.length} lamps`);
    await Promise.all(Array.from({ length: Math.min(total, threads) }, () => new Promise<void>((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: job, execArgv: ["--import", "tsx"] });
      const next = () => { const room = todo.shift(); if (room === undefined) { void worker.terminate(); done(); } else worker.postMessage(room); };
      worker.on("error", fail);
      worker.on("message", ({ room, light }: { room: number; light: RoomLight }) => { rooms[room] = light; console.log(`Room ${room}${job.rooms[room]!.around ? " (around)" : ""}: ${light.sheets.length} walls, ${light.bodies.length} pieces, ${(light.rays / 1e6).toFixed(1)} million rays, ${(light.ms / 1000).toFixed(1)} s`); next(); });
      next();
    })));
    if (only) job.rooms = only.map(i => job.rooms[i]!);
    const lights = only ? only.map(i => rooms[i]!) : rooms, mb = (n: number) => +(n / 1048576).toFixed(2), seconds = +((performance.now() - began) / 1000).toFixed(0);
    job.moods.forEach((mood, m) => {
      const file = placeFile(job, lights, m), raw = writePlace(file), kept = gzipSync(raw, { level: 9 }), chip = file.walls.length + file.furniture.length + file.air.length;
      writeFileSync(here(`places/${level}-${mood}.light`), kept);
      console.log(`${mood}: ${mb(kept.length)} MB to send, ${mb(chip)} MB on the graphics chip (walls ${file.book.walls.join(" x ")}, furniture ${file.book.furniture.join(" x ")}, air ${file.book.air.join(" x ")}), key ${file.book.key}`);
      if (!only) known[`${level}-${mood}`] = { rooms: job.rooms.length, lamps: job.lamps.length, seconds, sendMB: mb(kept.length), chipMB: mb(chip) };
    });
    if (!only) writeFileSync(list, JSON.stringify(known, null, 1) + "\n");
    console.log(`${level} done in ${seconds} s.`);
  }
}
