// What every trial here shares: where this repository is, and this machine's address on its own network, which is
// where the local sites are served (scripts/serve-local.mjs --lan --https). Nothing in a trial names a machine.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { anyAddress, lanAddress } from "../scripts/lan-address.mjs";
import { headersOf, withLocal } from "../scripts/site-headers.mjs";

/** The repository's own folder. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/**
 * This machine's address on its network: LOCAL_HOST if given, else the one the local sites are served at, chosen the
 * same way (scripts/lan-address.mjs: a private address, never a VPN's).
 */
export const HOST = process.env.LOCAL_HOST ?? lanAddress() ?? anyAddress() ?? "127.0.0.1";
/** Where screenshots go: a folder git doesn't keep. */
export const SHOTS = process.env.SHOTS ?? join(ROOT, ".shots");

/**
 * The content rules and other headers a built site's own host sends, for each path (`siteRules(dist)(url.pathname)`),
 * read from what its build wrote (scripts/site-headers.mjs, as the local server sends them). Every trial that serves
 * a site itself sends them, so it meets the rules the live site has: a trial that met none passed while every
 * Docent's body went undrawn on the live sites (PR 788).
 *
 * `standIns` maps a real address the rules name to the trial's stand-in for it (`{ "https://portal.bitblocks.network":
 * CLIENT }`): the stand-in is named beside the real one, as the local server names its local copies, and nothing else
 * in the rules changes.
 */
const rulesRead = new Map();
export const siteRules = (dist, standIns = {}) => {
  const key = `${dist}\n${JSON.stringify(standIns)}`;
  if (!rulesRead.has(key)) {
    const read = headersOf(dist);
    rulesRead.set(key, (path) => withLocal(read(path), standIns));
  }
  return rulesRead.get(key);
};

/**
 * Answer a routed request the way a host does: a HEAD gets the headers alone. Playwright's `route.fulfill` hands the
 * page whatever body it is given, HEAD or not (tried on Playwright 1.65: a 1.4 MB body came through a HEAD whole),
 * and the kit's freshness check (sdk `fresh.ts`) asks for the page and its script with HEAD a moment after a world
 * starts. Every trial that serves a site through a route answers with this. (A Node server needs nothing: it sends no
 * body to a HEAD, whatever is written.)
 */
export const fulfill = (route, answer = {}) => {
  if (route.request().method() !== "HEAD") return route.fulfill(answer);
  const { body: _body, path: _path, json, ...rest } = answer;
  return route.fulfill({ ...(json !== undefined && !rest.contentType ? { contentType: "application/json" } : {}), ...rest, body: "" });
};

/**
 * The dart blaster's note for a trial: its signed note (sites/items/dart-blaster.event.json) while that names the model
 * sites/items/items.json describes. When the description names a newer model, not signed yet (the official key signs
 * at the owner's word, after the release that carries the file), the description is signed here by a stand-in key
 * made from `who`, and the trial says so: so a trial always meets the model this checkout serves. Nothing is published.
 */
export async function blasterNote(who) {
  const { readFileSync } = await import("node:fs");
  const signed = JSON.parse(readFileSync(join(ROOT, "sites", "items", "dart-blaster.event.json"), "utf8"));
  const described = JSON.parse(readFileSync(join(ROOT, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
  const signedModel = signed.tags.find((t) => t[0] === "model")?.[3];
  if (!described || signedModel === described.model.sha256) return signed;
  const core = await import(`${ROOT}/packages/core/dist/index.js`);
  const { createHash } = await import("node:crypto");
  const standIn = new Uint8Array(createHash("sha256").update(`${who} stand-in maker`).digest());
  console.log(`The blaster's signed note names model ${signedModel?.slice(0, 8)}…, and items.json ${described.model.sha256.slice(0, 8)}…, not signed yet: this trial signs items.json's description with a stand-in key.`);
  return core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
}

/**
 * In the room, as a visitor is now on arriving (protocol/06-rooms.md, "Arriving in the room"): for a page's own
 * `evaluate`, in a page of the kit's own worlds. It waits for the world's own join on arrival (some seconds at most),
 * and presses Join only where that didn't happen: a press while already in the room would leave it.
 */
export const JOIN_ROOM = async () => {
  for (let i = 0; i < 40 && !window.__nswpTest?.state?.room; i++) await new Promise((done) => setTimeout(done, 250));
  if (!window.__nswpTest?.state?.room) window.__nswpTest.controls.run("room-join");
};
