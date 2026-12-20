import { doorDetails } from "./src/door-details.ts";
// Offline signing only. Keep the publisher's key outside the site.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { finalizeEvent, getPublicKey, prepareForWorld, buildWorldEvent, verifyEvent, parseWorldEvent } from "@nswp/core";
import { compile } from "./showcase.mjs";
import { publicNote } from "./src/cloud.ts";
import { verifyLevel, origin, publisher } from "./src/doors.ts";
import { policyTag } from "./src/policy.ts";
const dir = join(import.meta.dirname, "door");
const read = (file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const put = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data, null, 2) + "\n");
const prior = read("catalog.json");
const mode = process.argv[2];
if (!["posts", "doors"].includes(mode)) throw Error("Use posts or doors");
const secret = Buffer.from(readFileSync(join(homedir(), ".config/nswp/forge.key"), "utf8").trim(), "hex");
if (getPublicKey(secret) !== publisher) throw Error("Wrong Forge publisher");
const policy = read("policies.json");
const rows = [];
mkdirSync(join(dir, "posts"), { recursive: true });
const now = Math.floor(Date.now() / 1000);
const demos = await compile();
const others = prior.filter((row) => !demos.some((d) => d.slug === row.slug));
for (const { slug, doc, name, kit, summary } of demos) {
  const p = policy[slug],
    tag = policyTag(p);
  const { world, root } = doc.info;
  const last = prior.find((r) => r.slug === slug);
  const url = origin + "/" + slug;
  let post = last && read("posts/" + last.post + ".json");
  if (
    mode === "posts" &&
    (!last ||
      last.root !== root ||
      last.summary !== summary ||
      last.name !== name ||
      last.kit !== kit ||
      JSON.stringify(policyTag(last)) !== JSON.stringify(tag))
  ) {
    if (last && last.world !== world) throw Error("Stable world identity changed");
    if (last && process.argv.includes("--update-live")) doc.info.parent = last.root;
    doc.info.date = now * 1000;
    const note = await publicNote(doc, p);
    note.tags.push(["t", kit.toLowerCase()], ["r", url]);
    note.content = name + " · " + kit + "\n" + summary + "\n" + url + "\n#forge #" + kit.toLowerCase();
    const template = prepareForWorld(note, origin, Math.max(now, (post?.created_at ?? 0) + 1));
    if (!template) throw Error("Signing policy declined " + slug);
    post = finalizeEvent(template, secret);
  }
  const row = { slug, name, kit, summary, world, root, author: publisher, post: post.id, ...(doc.recipe.studio?.entities ? {spawn:doc.recipe.studio.entities[0]} : {}), ...p };
  await verifyLevel(row, post);
  if (mode === "posts") put("posts/" + post.id + ".json", post);
  rows.push(row);
}
for (const row of [...rows, ...others]) {
  const { slug, name, kit, summary, post: id, root } = row;
  const post = read("posts/" + id + ".json");
  await verifyLevel(row, post);
  if (mode === "doors") {
    const url = origin + "/" + slug,
      tag = policyTag(row),
      p = row;
    const base = read("world.json");
    const details = doorDetails(post);
    const capture = details ? { root, previews: details.previews } : read(slug + ".previews.json");
    if (capture.root !== root) throw Error("Retake the panorama for " + slug);
    const previews = capture.previews;
    const input = {
      ...base,
      d: "forge-" + slug,
      title: name,
      url,
      summary,
      ...(details ? { media: details.media } : {}),
      description: details ? (details.description || summary) + "\n#forge" : summary + " Built in The Forge with the " + kit + " kit. Explore or edit a copy. #forge",
      topics: slug === "woodland-dive"
        ? ["forge", kit.toLowerCase(), "game", "diving", "explore", "chimera"]
        : ["forge", kit.toLowerCase(), "explore", "building", "voxel"],
      category: "experience",
      items: p.items,
      previews,
    };
    const file = slug + ".event.json";
    const old = existsSync(join(dir, file)) && read(file);
    const draft = buildWorldEvent(input);
    draft.tags.push(["e", post.id], ["x", root], tag);
    if (
      old &&
      JSON.stringify(draft.tags) === JSON.stringify(old.tags) &&
      old.content === draft.content &&
      verifyEvent(old) &&
      old.pubkey === publisher
    )
      continue;
    draft.created_at = Math.max(now, old ? old.created_at + 1 : 0);
    const event = finalizeEvent(draft, secret);
    if (!parseWorldEvent(event).ok) throw Error("Invalid " + slug);
    put(file, event);
  }
}
if (mode === "posts") put("catalog.json", [...rows, ...others]);
secret.fill(0);
