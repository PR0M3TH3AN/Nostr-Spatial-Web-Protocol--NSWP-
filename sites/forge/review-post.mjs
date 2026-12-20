import { doorDetails } from "./src/door-details.ts";
import { verifyDoorMedia } from "./src/release.ts";
// Owner staging of an already public post. Does not sign, upload or trust relay URLs.
// node --import tsx sites/forge/review-post.mjs SLUG NEVENT_OR_HEX_ID KIT "Summary"
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_RELAYS, queryRelays, isHex64 } from "@nswp/core";
import { catalog, verifyLevel } from "./src/doors.ts";
import { openPost, pointer } from "./src/cloud.ts";
import { sceneryMesh } from "./src/scenery.ts";
import { tours } from "./showcase.mjs";
const [slug, input, kit="Forge", supplied] = process.argv.slice(2);
const ref = input && !isHex64(input) ? pointer(input) : undefined;
if (ref && (ref.type !== "nevent" || (ref.data.kind !== undefined && ref.data.kind !== 1)))
  throw Error("Use a public Forge post.");
const id = ref ? ref.data.id : input;
if (
  !/^[a-z][a-z0-9-]{1,38}$/.test(slug) ||
  ["posts", "previews", "sounds", "chunks", "hands", "docent", "index", "forge"].includes(slug) ||
  tours.some((t) => t[0] === slug) ||
  !id || !isHex64(id) ||
  !/^[A-Za-z][A-Za-z0-9-]{1,23}$/.test(kit) ||
  supplied?.length > 150
)
  throw Error("Supply an unused path or the existing project path, public event ID, kit and summary.");
const { events } = await queryRelays(DEFAULT_RELAYS, { kinds: [1], ids: [id] });
const e = events.find((e) => e.id === id && (!ref?.data.author || e.pubkey === ref.data.author));
if (!e) throw Error("No public post on Forge relays");
const doc = await openPost(e);
const details = doorDetails(e);
const summary = details?.summary ?? supplied;
if (!summary || (supplied && supplied !== summary)) throw Error("Check the creator’s summary.");
const { world, name, root } = doc.info;
const prior = catalog.find((row) => row.slug === slug);
if (prior && (prior.author !== e.pubkey || prior.world !== world)) throw Error("Another project owns this door");
const [, items, skins, npc, companion] = e.tags.find((t) => t[0] === "forge-door") ?? [];
const row = {
  slug,
  name,
  kit,
  summary,
  world,
  root,
  ...(doc.recipe.studio?.entities ? {spawn:doc.recipe.studio.entities[0]} : {}),
  author: e.pubkey,
  post: id,
  items,
  skins: skins === "models",
  npc: npc === "guide",
  companion: companion === "follow",
};
await verifyLevel(row, e);
if (details) await verifyDoorMedia(details);
if (doc.recipe.studio?.backdrop) sceneryMesh(doc.recipe.studio.backdrop.source);
const save = (file, data) => writeFileSync(join(import.meta.dirname, "door", file), JSON.stringify(data, null, 2) + "\n");
save("posts/" + id + ".json", e);
save("catalog.json", [...catalog.filter((r) => r.slug !== slug), row]);
console.log("Staged for inspection only", row);
