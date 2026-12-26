import { doorDetails } from "./src/door-details.ts";
import { verifyDoorMedia } from "./src/release.ts";
import { howItWent } from "./src/relay-words.ts";
// Public operation only with explicit event ids. Never loads a key.
// Verify the whole deployed set first. Read back posts before advertising doors.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildWorldEvent,
  DEFAULT_RELAYS,
  queryRelays,
  publishEvent,
  verifyEvent,
  getTagValue,
  parseWorldEvent,
  parseManifest,
  verifyOrigin,
  WORLD_KIND,
} from "@nswp/core";
import { catalog, origin, publisher, verifyLevel } from "./src/doors.ts";
import { policyTag } from "./src/policy.ts";
import { createHash } from "node:crypto";
const dir = join(import.meta.dirname, "door");
const read = (file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const mode = process.argv[2],
  args = process.argv.slice(3);
if (!["list", "--publish", "--readback"].includes(mode)) throw Error("list | --publish DOOR_ID... | --readback DOOR_ID...");
const entries = [];
const editor = read("forge.event.json");
if (mode === "list" || args.includes(editor.id)) {
  const draft = buildWorldEvent(read("world.json"));
  const world = parseWorldEvent(editor);
  if (!verifyEvent(editor) || editor.pubkey !== publisher || !world.ok || world.value.d !== "forge" ||
      world.value.url !== origin + "/" || !world.value.topics.includes("forge") ||
      editor.content !== draft.content || JSON.stringify(editor.tags) !== JSON.stringify(draft.tags))
    throw Error("Invalid or outdated editor announcement");
  entries.push({ row: { slug: "" }, event: editor, world: world.value });
  console.log("forge", editor.id);
}
for (const row of catalog) {
  const event = read(row.slug + ".event.json"),
    post = read("posts/" + row.post + ".json");
  if (mode !== "list" && !args.includes(event.id)) continue;
  await verifyLevel(row, post);
  const world = parseWorldEvent(event);
  if (
    !verifyEvent(event) ||
    !world.ok ||
    event.pubkey !== publisher ||
    event.kind !== WORLD_KIND ||
    world.value.d !== "forge-" + row.slug ||
    world.value.url !== origin + "/" + row.slug ||
    getTagValue(event, "e") !== post.id ||
    getTagValue(event, "x") !== row.root ||
    !world.value.topics.includes("forge") ||
    !event.tags.some((t) => JSON.stringify(t) === JSON.stringify(policyTag(row)))
  )
    throw Error("Invalid listing");
  entries.push({ row, event, post, world: world.value });
  console.log(row.slug, event.id);
}
if (mode === "list") process.exit(0);
if (!args.length || args.length !== entries.length) throw Error("Give each reviewed door id once");
const fetchLive = async (path) => {
  const r = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(16000) });
  if (!r.ok) throw Error(path + " unavailable");
  return Buffer.from(await r.arrayBuffer());
};
const manifest = parseManifest(JSON.parse(await fetchLive("/.well-known/nswp.json")));
if (!manifest.ok) throw Error("No live manifest");
const page = readFileSync(join(import.meta.dirname, "dist/index.html"));
if (!readFileSync(join(import.meta.dirname, "dist/app.js")).equals(await fetchLive("/app.js"))) throw Error("Wrong live app");
for (const { row, event, post, world } of entries) {
  if (
    !verifyOrigin(world, manifest.value, origin + "/.well-known/nswp.json").verified ||
    !(await fetchLive("/" + row.slug)).equals(page)
  )
    throw Error("Door unavailable " + row.slug);
  if (post) await verifyLevel(row, JSON.parse(await fetchLive("/posts/" + post.id + ".json")));
  const details=post && doorDetails(post);
  if(details){
    if(JSON.stringify(post.tags.filter(t=>["preview","media","summary"].includes(t[0])))!==
      JSON.stringify(event.tags.filter(t=>["preview","media","summary"].includes(t[0]))) ||
      event.content!==(details.description||details.summary)+"\n#forge")throw Error("Mismatched door details");
    await verifyDoorMedia(details);
    continue;
  }
  for (const p of world.previews)
    if (
      createHash("sha256")
        .update(await fetchLive(new URL(p.url).pathname))
        .digest("hex") !== p.sha256
    )
      throw Error("Wrong live panorama");
}
const relays = DEFAULT_RELAYS;
const before = await queryRelays(relays, { kinds: [WORLD_KIND], authors: [publisher], "#d": entries.map((a) => a.world.d) }, 7500);
if (!Object.values(before.relays).includes("eose")) throw Error("No discovery relay reachable");
for (const e of before.events) {
  const entry = entries.find((a) => a.world.d === getTagValue(e, "d"));
  if (entry && entry.event.id !== e.id && e.created_at >= entry.event.created_at)
    throw Error("Newer listing online. Check " + entry.row.slug);
}
const missing = [];
for (const part of ["post", "event"]) {
  const events = entries.map((a) => a[part]).filter(Boolean);
  if (!events.length) continue;
  if (mode === "--publish")
    for (const event of events) {
      if (event.pubkey !== publisher) continue; // creator posts must already be public
      const result = await publishEvent(relays, event, 7000);
      const went = howItWent(result.relays);
      console.log(part, event.id.slice(0, 10), went.took);
      for (const said of went.not) console.log("  not on " + said);
      if (!went.bitrelay) missing.push(event.id);
    }
  const filter = { ids: events.map((e) => e.id), kinds: [part === "post" ? 1 : WORLD_KIND], "#t": ["forge"] };
  const result = await Promise.all(relays.map((r) => queryRelays([r], filter, 8500)));
  for (const event of events) {
    const found = relays.filter((_, i) => result[i].events.some((e) => e.id === event.id && verifyEvent(e)));
    console.log("Verified", part, event.id.slice(0, 10), found.length);
    if (!found.length) throw Error("Could not read back " + event.id);
  }
}
process.exit(0);
// The rest is public and stays so. Whoever runs this has to know that BitRelay hasn't got it.
if (missing.length) throw Error("Not on BitRelay: " + missing.join(", ") + ". Publish them again.");
