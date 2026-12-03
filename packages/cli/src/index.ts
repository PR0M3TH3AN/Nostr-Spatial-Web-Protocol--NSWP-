#!/usr/bin/env node
/**
 * nswp — check and author NSWP worlds.
 *
 *   nswp check <url> [--relays wss://a,wss://b] [--json]
 *   nswp validate <file.json>
 *   nswp keygen <key-file>
 *   nswp sign-world <world-input.json> --key-file <path> [--out <file>]
 *   nswp sign-list <list-input.json> --key-file <path> [--out <file>]
 *   nswp sign-world-list <block|allow> <world> [people...] --key-file <path> [--out <file>]
 *   nswp make-item <model.glb> --title <name> --host <https://…/> [--d <name>] [--summary <words>] [--out <file>] [--files <dir>]
 *   nswp sign-item <item-input.json> --key-file <path> [--out <file> | --out-dir <dir>]
 *   nswp worlds [--relays ...] [--verify] [--not-on <list-event.json>] [--json]
 *   nswp publish <event.json> [--relays ...]
 */
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sha256 } from "@noble/hashes/sha2.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  itemListsIssue,
  buildItem,
  howHeld,
  decodeNpub,
  isListSubject,
  ownerListTemplate,
  OWNER_LIST_LIMITS,
  readOwnerList,
  measureGlb,
  MODEL_BUDGET,
  readGlb,
  buildListEvent,
  buildWorldEvent,
  checkDestination,
  coordinate,
  CURATION_SET_KIND,
  decodeNaddr,
  DEFAULT_RELAYS,
  encodeNaddr,
  fetchManifest,
  finalizeEvent,
  getPublicKey,
  hasEventShape,
  latestAddressable,
  parseItem,
  parseListEvent,
  parseManifest,
  parsePortal,
  parseWorldEvent,
  publishEvent,
  queryRelays,
  VERSION,
  verifyEvent,
  verifyOrigin,
  WORLD_KIND,
  type Issue,
  type Item,
  type ItemInput,
  type ListInput,
  type WorldInput,
  kitAge,
  KIT_VERSION,
  servedFresh,
  doorPictureOwed,
} from "@nswp/core";

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const has = (name: string) => argv.includes(`--${name}`);
const positional = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1]!.startsWith("--") && !["json", "verify"].includes(argv[i - 1]!.slice(2))));

const tty = process.stdout.isTTY;
const paint = (code: string) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = paint("32");
const red = paint("31");
const yellow = paint("33");
const dim = paint("2");
const bold = paint("1");
const OK = green("✔");
const BAD = red("✖");
const WARN = yellow("!");

function printIssues(errors: Issue[], warnings: Issue[], indent = "  ") {
  for (const e of errors) console.log(`${indent}${BAD} ${e.message} ${dim(`[${e.code}]`)}`);
  for (const w of warnings) console.log(`${indent}${WARN} ${w.message} ${dim(`[${w.code}]`)}`);
}

function relaysArg(): string[] {
  const r = flag("relays");
  return r ? r.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_RELAYS;
}

async function check(url: string): Promise<number> {
  const json = has("json");
  const report: Record<string, unknown> = { url };
  const out = (s = "") => {
    if (!json) console.log(s);
  };

  const dest = checkDestination(url);
  if (!dest.ok) {
    if (json) console.log(JSON.stringify({ url, error: dest.error }, null, 2));
    else console.log(`${BAD} ${dest.error.message} ${dim(`[${dest.error.code}]`)}`);
    return 1;
  }
  const d = dest.value;
  report.destination = d;
  out(bold(`Destination  ${dim(d.hostPrefix)}${d.registrableDomain ?? d.hostname}`));
  out(dim(`             ${d.url}`));
  printIssues([], dest.warnings);

  let failed = false;
  try {
    const res = await fetch(d.url, { redirect: "manual" });
    report.entryStatus = res.status;
    if (res.status >= 300 && res.status < 400) out(`  ${WARN} Entry URL redirects (HTTP ${res.status}) to ${res.headers.get("location") ?? "?"}.`);
    else if (!res.ok) {
      out(`  ${BAD} Entry URL returned HTTP ${res.status}.`);
      failed = true;
    } else {
      out(`  ${OK} Entry URL responds (HTTP ${res.status}).`);
      // Always the latest: a browser must ask before it uses a copy of the page it kept (NSWP-09).
      const cache = res.headers.get("cache-control");
      report.cacheControl = cache;
      if (servedFresh(cache)) out(`  ${OK} A browser asks for the latest page each time (Cache-Control: ${cache}).`);
      else out(`  ${WARN} A browser may go on using an old copy of this page after you update it (Cache-Control: ${cache ?? "none"}). Serve the page and its scripts with "Cache-Control: no-cache".`);
    }
  } catch {
    out(`  ${BAD} Entry URL is unreachable.`);
    failed = true;
  }

  out();
  out(bold("Manifest"));
  const m = await fetchManifest(d.url);
  report.manifest = { url: m.url, corsHeader: m.corsHeader ?? null, issues: m.issues, warnings: m.warnings };
  out(dim(`  ${m.url}`));
  if (m.manifest) {
    out(`  ${OK} Valid manifest (${Object.keys(m.manifest.worlds).length} world(s), ${Object.keys(m.manifest.publishers).length} publisher(s)).`);
    if (m.corsHeader === "*") out(`  ${OK} Access-Control-Allow-Origin: *`);
    else if (m.corsHeader == null) {
      out(`  ${BAD} Missing Access-Control-Allow-Origin: * (browser clients can't read it).`);
      failed = true;
    }
    if (m.manifest.listing === "deny") out(`  ${WARN} listing: deny — this origin opts out of third-party listings.`);
    // Which kit the site was built with, beside the one this tool is. Never a fault: an older kit still works.
    const age = kitAge(m.manifest.kit);
    report.kit = { site: m.manifest.kit ?? null, tool: KIT_VERSION, age };
    if (age === "unknown") out(`  ${WARN} The manifest doesn't say which kit the site was built with ("kit"). A visitor's client can't tell how old its controls are.`);
    else if (age === "older") out(`  ${WARN} Built with kit ${m.manifest.kit}; this tool is ${KIT_VERSION}. It still works. Update it to get what has been added since.`);
    else out(`  ${OK} Built with kit ${m.manifest.kit}.`);
  }
  // No manifest is normal for a site that hasn't adopted NSWP: it can be
  // listed, just never verified. Anything else wrong with a manifest is a fault.
  const noManifest = !m.manifest && m.issues.length > 0 && m.issues.every((i) => i.code === "manifest_not_found");
  if (noManifest) out(`  ${WARN} No manifest at the well-known path, so nothing here can be verified.`);
  else {
    if (!m.manifest) failed = true;
    printIssues(m.issues, m.warnings);
  }

  out();
  out(bold("Announcements"));
  const relays = [...new Set([...relaysArg(), ...(m.manifest?.relays ?? [])])];
  const byR = await queryRelays(relays, { kinds: [WORLD_KIND], "#r": [d.url] });
  const fromManifest = m.manifest
    ? await queryRelays(relays, { kinds: [WORLD_KIND], authors: Object.keys(m.manifest.publishers), "#d": Object.keys(m.manifest.worlds) })
    : { events: [], relays: {} };
  const events = latestAddressable([...byR.events, ...fromManifest.events]);
  report.relays = byR.relays;
  out(dim(`  relays: ${Object.entries(byR.relays).map(([r, s]) => `${r.replace("wss://", "")} ${s}`).join(", ")}`));
  const found: unknown[] = [];
  if (events.length === 0) out(`  ${WARN} No announcements found on these relays. The world can still be listed by URL, but not shown as verified.`);
  let anyVerified = false;
  for (const e of events) {
    const w = parseWorldEvent(e);
    if (!w.ok) {
      out(`  ${BAD} ${e.id.slice(0, 12)}… invalid announcement`);
      printIssues(w.errors, w.warnings, "      ");
      found.push({ id: e.id, valid: false, errors: w.errors });
      continue;
    }
    const v = m.manifest ? verifyOrigin(w.value, m.manifest, m.url) : null;
    if (v?.verified) anyVerified = true;
    out(`  ${v?.verified ? OK : WARN} ${bold(w.value.title)} ${dim(`by ${e.pubkey.slice(0, 12)}…  d=${w.value.d}`)}`);
    out(`      ${v?.verified ? green("verified for this origin") : yellow("listed, not verified")}`);
    if (v && !v.verified) for (const c of v.checks.filter((x) => !x.ok)) out(`      ${BAD} ${c.message}`);
    printIssues([], w.warnings, "      ");
    out(dim(`      ${encodeNaddr({ kind: WORLD_KIND, pubkey: e.pubkey, identifier: w.value.d, relays: relays.slice(0, 2) })}`));
    found.push({ id: e.id, pubkey: e.pubkey, d: w.value.d, valid: true, verified: v?.verified ?? false, checks: v?.checks ?? [] });
  }
  report.announcements = found;
  report.verified = anyVerified;
  out();
  if (json) console.log(JSON.stringify(report, null, 2));
  else out(failed ? red("Problems found.") : anyVerified ? green("Verified world.") : yellow("Reachable, but not verified."));
  return failed ? 1 : 0;
}

function validateFile(path: string): number {
  const data = JSON.parse(readFileSync(path, "utf8"));
  let kind = "unknown";
  let r: { ok: boolean; errors?: Issue[]; warnings: Issue[] };
  if (typeof data?.kind === "number") {
    kind = data.kind === CURATION_SET_KIND ? "list (kind 30004)" : `event (kind ${data.kind})`;
    r = data.kind === CURATION_SET_KIND ? parseListEvent(data) : parseWorldEvent(data);
    if (hasEventShape(data)) console.log(verifyEvent(data) ? `${OK} signature valid` : `${BAD} signature INVALID`);
  } else if (typeof data?.schema === "string" && data.schema.startsWith("nswp/manifest/")) {
    kind = "manifest";
    r = parseManifest(data, { byteLength: readFileSync(path).length });
  } else if (typeof data?.schema === "string" && data.schema.startsWith("nswp/portal/")) {
    kind = "portal";
    r = parsePortal(data);
  } else {
    console.log(`${BAD} Not a world event, list, manifest or portal.`);
    return 1;
  }
  console.log(`${r.ok ? OK : BAD} ${kind} ${r.ok ? "is valid" : "is invalid"}`);
  printIssues(r.ok ? [] : (r.errors ?? []), r.warnings);
  return r.ok ? 0 : 1;
}

function readKey(path: string): Uint8Array {
  const hex = readFileSync(path, "utf8").trim();
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error(`${path} must contain a 64-character hex secret key`);
  return hexToBytes(hex);
}

function keygen(path: string): number {
  if (existsSync(path)) {
    console.log(`${BAD} ${path} already exists; refusing to overwrite.`);
    return 1;
  }
  const sk = schnorr.utils.randomSecretKey();
  writeFileSync(path, `${bytesToHex(sk)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
  console.log(`${OK} Wrote secret key to ${path} (mode 600). Keep it out of git.`);
  console.log(`  pubkey ${getPublicKey(sk)}`);
  return 0;
}

/**
 * Describe an item from its model, whatever made the model: Godot, Blender, Three.js, anything that writes a
 * binary glTF (protocol/17-items.md). The file is read and counted as every world will count it, measured, and
 * named by its hash; what comes out is a description ready for `sign-item`. An item made this way works in every
 * world that draws items, whatever that world is made with: there is nothing to convert.
 */
function makeItem(path: string): number {
  const title = flag("title");
  const host = flag("host");
  if (!title || !host) {
    console.log(`${BAD} --title and --host are required: what it is called, and the https address its files will be served from (ending in /)`);
    return 1;
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(readFileSync(path));
  } catch {
    console.log(`${BAD} ${path} couldn't be read`);
    return 1;
  }
  const read = readGlb(bytes);
  const measured = measureGlb(bytes);
  if (!read.ok || !measured) {
    const why: Record<string, string> = {
      "not-glb": "it isn't a binary glTF (.glb). Export it as one: in Godot, Scene → Export As → glTF 2.0, with the .glb ending; in Blender, File → Export → glTF 2.0, Format: glTF Binary",
      "too-big": `it is over ${MODEL_BUDGET.bytes / 1_000_000} MB`,
      outside: "it names a file outside itself (a buffer or a picture at an address). Export it with everything packed inside",
      "needs-more": "it needs something a plain reader doesn't have (a compression such as Draco or Meshopt, or a picture that isn't PNG, JPEG or WebP). Export it without",
      "over-budget": `it is over the budget every world counts a carried model against: ${MODEL_BUDGET.triangles} triangles, ${MODEL_BUDGET.meshes} meshes, ${MODEL_BUDGET.materials} materials, pictures ${MODEL_BUDGET.texture} on a side`,
      unreadable: "its contents couldn't be read",
    };
    console.log(`${BAD} ${path} can't be an item's model: ${read.ok ? "it has no shape to measure" : why[read.why]}.`);
    return 1;
  }
  if (measured.size.some((side) => side > 4)) {
    console.log(`${BAD} it is ${measured.size.join(" × ")} metres, and no side of an item may be longer than 4. Scale it down where you made it: one unit is one metre.`);
    return 1;
  }
  const hash = bytesToHex(sha256(bytes));
  const base = host.endsWith("/") ? host : `${host}/`;
  const d =
    flag("d") ??
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  const summary = flag("summary");
  const [w, h, depth] = measured.size;
  const input: ItemInput = {
    d,
    title,
    ...(summary ? { summary } : {}),
    model: { url: `${base}${hash}.glb`, sha256: hash },
    size: measured.size,
    colliders: [{ shape: "box", centre: [0, Math.round((h! / 2) * 1000) / 1000, 0], size: [w!, h!, depth!] }],
    behaviors: ["holdable"],
    fits: ["place", "hand-left", "hand-right"],
    // A material named tint:<slot> is a colour left to whoever holds it: it starts as the colour the material has.
    ...(measured.tints.length ? { tints: measured.tints.map((t) => ({ slot: t.slot, label: t.slot[0]!.toUpperCase() + t.slot.slice(1), color: t.color })) } : {}),
  };
  if (!buildItem({ ...input, now: 0 })) {
    console.log(`${BAD} that doesn't make an item: its name must be lower-case letters, digits and hyphens, and --host an https address.`);
    return 1;
  }
  const files = flag("files");
  if (files) {
    mkdirSync(files, { recursive: true });
    copyFileSync(path, `${files.replace(/\/$/, "")}/${hash}.glb`);
  }
  const text = `${JSON.stringify(input, null, 2)}\n`;
  const outPath = flag("out");
  if (outPath) writeFileSync(outPath, text);
  else process.stdout.write(text);
  const say = outPath ? console.log : console.error;
  say(`${OK} ${title}: ${measured.size.join(" × ")} m, ${measured.count.triangles} triangles, ${measured.count.meshes} meshes, ${measured.count.materials} materials${measured.count.animations.length ? `, animations: ${measured.count.animations.join(", ")}` : ""}${measured.tints.length ? `, colours a holder may choose: ${measured.tints.map((t) => t.slot).join(", ")}` : ""}`);
  say(`  Its file must be served at ${input.model.url}${files ? ` (copied to ${files}/${hash}.glb)` : ""}, with Access-Control-Allow-Origin: * so that any world can fetch it.`);
  say(`  Then: nswp sign-item ${outPath ?? "<this description>"} --key-file <your key>, and nswp publish. Edit the description first if it sits, is worn or does something.`);
  // Read as a reader would, unsigned: a reader doesn't look at the signature to see how a thing is held.
  const guessed = heldGuessed(parseItem({ ...buildItem({ ...input, now: 0 })!, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!);
  if (guessed) say(`${WARN} ${guessed}`);
  return 0;
}

/** How a carry worked out is said, for a maker. */
const CARRIED_AS = { side: "hanging from one hand as by a handle on its top", aimed: "round a handle under its back, the other hand cupped under it, aimed", front: "in two flat hands under it, before the chest", level: "upright before the body", shoulder: "at the shoulder" } as const;

/**
 * What of how a thing that can be held is held is a guess (protocol/17-items.md, "Where it is held from"), for its
 * maker, or null where it says all of it. A warning, never a refusal: most things are held well enough by the guess.
 */
function heldGuessed(item: Item): string | null {
  if (!(item.behaviors.includes("holdable") || item.fits.includes("hand-left") || item.fits.includes("hand-right"))) return null;
  const how = howHeld(item);
  if (!how.guessed) return null;
  const parts: string[] = [];
  if (!item.grips.length) parts.push(`says no grip: held by a guess, ${CARRIED_AS[how.carry]}`);
  else if (!item.carry) parts.push(`says no carry: carried by a guess, ${CARRIED_AS[how.carry]}`);
  if (item.sends.length && !item.muzzle) parts.push("says no muzzle: what it sends leaves from the middle of its front");
  return `${item.title} ${parts.join("; ")}. Add \`grip\` and \`carry\` (protocol/17-items.md, "Where it is held from") where it is held otherwise.`;
}

/**
 * Sign an item's description (protocol/17-items.md), or each of a list of them. The file is what `buildItem`
 * takes: `d`, `title`, `model` with its address and SHA-256, `size`, and whatever else it says of itself. The
 * model's own bytes aren't looked at here: whoever fetches it checks them against the hash.
 */
function signItem(inputPath: string): number {
  const keyFile = flag("key-file");
  if (!keyFile) {
    console.log(`${BAD} --key-file is required`);
    return 1;
  }
  const read = JSON.parse(readFileSync(inputPath, "utf8")) as ItemInput | ItemInput[];
  const inputs = Array.isArray(read) ? read : [read];
  const outPath = flag("out");
  const outDir = flag("out-dir");
  if (inputs.length > 1 && !outDir) {
    console.log(`${BAD} a list of items needs --out-dir: each is written to <d>.event.json there`);
    return 1;
  }
  const key = readKey(keyFile);
  const now = Date.now() / 1000;
  for (const input of inputs) {
    const made = buildItem({ ...input, now });
    const event = made ? finalizeEvent(made, key) : null;
    const item = parseItem(event);
    if (!event || !item) {
      console.log(`${BAD} ${String(input?.d ?? "an item")} isn't an item as it stands: it needs a plain name, a title, a model at an https address with its SHA-256, and a size of at most 4 metres a side.`);
      return 1;
    }
    const text = `${JSON.stringify(event, null, 2)}\n`;
    const to = outDir ? `${outDir.replace(/\/$/, "")}/${item.d}.event.json` : outPath;
    const guessed = heldGuessed(item);
    if (guessed) (to ? console.log : console.error)(`${WARN} ${guessed}`);
    if (to) {
      writeFileSync(to, text);
      console.log(`${OK} Signed ${item.id.slice(0, 14)}…:${item.d} → ${to}`);
    } else process.stdout.write(text);
  }
  return 0;
}

function signWorld(inputPath: string): number {
  const keyFile = flag("key-file");
  if (!keyFile) {
    console.log(`${BAD} --key-file is required`);
    return 1;
  }
  const input = JSON.parse(readFileSync(inputPath, "utf8")) as WorldInput;
  // A world must have the picture its doors show (NSWP-04), so one without isn't signed.
  const owed = doorPictureOwed(input);
  if (owed) {
    console.log(
      owed === "pano"
        ? `${BAD} ${input.d} has no 360° picture for doors to show ("previews", type "pano"), and a world must have one. Take it from where a visitor arrives (capturePanorama in nswp-sdk/three, or NSWP.capturePreview in another engine), then sign.`
        : `${BAD} ${input.d} has no picture for doors to show ("previews"), and a world must have one: for a place that is only a web page, an ordinary picture (type "flat") will do.`,
    );
    return 1;
  }
  // Its own lists of the items it takes (protocol/17-items.md, "A world's lists"): signed only as a reader will take
  // them, every entry an item or a maker and none past the most, and never refusing what it offers itself.
  const listed = itemListsIssue(input);
  if (listed) {
    console.log(`${BAD} ${input.d}: ${listed}`);
    return 1;
  }
  const event = finalizeEvent(buildWorldEvent(input), readKey(keyFile));
  const r = parseWorldEvent(event, { requireSigned: true });
  if (!r.ok) {
    printIssues(r.errors, r.warnings);
    return 1;
  }
  const text = `${JSON.stringify(event, null, 2)}\n`;
  const outPath = flag("out");
  if (outPath) {
    writeFileSync(outPath, text);
    console.log(`${OK} Signed ${input.d} → ${outPath}`);
  } else process.stdout.write(text);
  printIssues([], r.warnings);
  return 0;
}

/** A world named any of the ways people write one down: a coordinate, or an naddr. */
function worldCoordinate(s: string): string {
  if (s.startsWith("naddr1")) {
    const p = decodeNaddr(s);
    if (p.kind !== WORLD_KIND) throw new Error(`${s.slice(0, 24)}… is not a world (kind ${p.kind})`);
    return coordinate(p);
  }
  return s;
}

/**
 * A world owner's list (protocol/10-identity.md, "A world's own lists"): who is kept out of a world, or let into
 * it, in BitGate's shape. The whole list as it should be: everyone named, and nobody else. It is signed here with a
 * key file, and is published apart (`nswp publish`), which for a real world is its owner's word.
 */
function signWorldList(which: string | undefined, world: string | undefined, people: string[]): number {
  const keyFile = flag("key-file");
  const scope = which === "block" ? "user-deny" : which === "allow" ? "user-allow" : null;
  if (!scope || !world || !keyFile) {
    console.log(`${BAD} usage: nswp sign-world-list <block|allow> <world: naddr or 37300:<key>:<d>> [people: npub or hex ...] --key-file <path> [--out <file>]`);
    return 1;
  }
  let subject: string;
  try {
    subject = worldCoordinate(world);
  } catch (e) {
    console.log(`${BAD} ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  if (!subject.startsWith(`${WORLD_KIND}:`) || !isListSubject(subject)) {
    console.log(`${BAD} ${world} is not a world: give its naddr, or 37300:<the key that announced it>:<its d>.`);
    return 1;
  }
  const keys: string[] = [];
  for (const p of people.flatMap((x) => x.split(",")).map((x) => x.trim()).filter(Boolean)) {
    let key = p;
    try {
      if (p.startsWith("npub1")) key = decodeNpub(p);
    } catch {
      key = "";
    }
    if (!/^[0-9a-f]{64}$/.test(key)) {
      console.log(`${BAD} ${p.slice(0, 24)} is not a person's key (npub, or 64 lowercase hex).`);
      return 1;
    }
    keys.push(key);
  }
  const template = ownerListTemplate({ scope, subject, people: keys, createdAt: Math.floor(Date.now() / 1000) });
  if (!template) {
    console.log(`${BAD} A list may name at most ${OWNER_LIST_LIMITS.write} people.`);
    return 1;
  }
  const secret = readKey(keyFile);
  const event = finalizeEvent(template, secret);
  // Read back as any reader will, with the signer as the root: what is written must be what is read.
  const read = readOwnerList(event, { root: [getPublicKey(secret)] });
  if (!read.ok) {
    console.log(`${BAD} The list didn't read back (${read.reason}).`);
    return 1;
  }
  const text = `${JSON.stringify(event, null, 2)}\n`;
  const outPath = flag("out");
  if (outPath) writeFileSync(outPath, text);
  else process.stdout.write(text);
  const who = read.entries.length === 1 ? "1 person" : `${read.entries.length} people`;
  console.error(`${OK} ${scope === "user-deny" ? "Block" : "Guest"} list for ${subject}: ${who}${outPath ? ` → ${outPath}` : ""}`);
  console.error(`${WARN} Anyone can read this list.${scope === "user-deny" ? " A block list shows whom you blocked." : " A guest list shows who is invited."}`);
  console.error(`${WARN} It counts only where the world's own manifest names ${getPublicKey(secret).slice(0, 12)}… in "keepers". It replaces the list before it: whoever isn't named on it is no longer on it.`);
  return 0;
}

function signList(inputPath: string): number {
  const keyFile = flag("key-file");
  if (!keyFile) {
    console.log(`${BAD} --key-file is required`);
    return 1;
  }
  const input = JSON.parse(readFileSync(inputPath, "utf8")) as ListInput;
  if (typeof input.d !== "string" || typeof input.title !== "string" || !Array.isArray(input.worlds)) {
    console.log(`${BAD} A list needs "d", "title" and "worlds" (an array of world addresses).`);
    return 1;
  }
  const worlds = input.worlds.map(worldCoordinate);
  const event = finalizeEvent(buildListEvent({ ...input, worlds }), readKey(keyFile));
  const r = parseListEvent(event, { requireSigned: true });
  if (!r.ok) {
    printIssues(r.errors, r.warnings);
    return 1;
  }
  if (r.value.worlds.length !== new Set(worlds).size) {
    console.log(`${BAD} ${new Set(worlds).size - r.value.worlds.length} of the worlds are not world addresses (37300:<pubkey>:<d>, or an naddr).`);
    return 1;
  }
  const text = `${JSON.stringify(event, null, 2)}\n`;
  const outPath = flag("out");
  if (outPath) {
    writeFileSync(outPath, text);
    console.log(`${OK} Signed "${r.value.title}" (${r.value.worlds.length} world${r.value.worlds.length === 1 ? "" : "s"}) → ${outPath}`);
    console.log(`  Once published, this is the address people follow it by:`);
    console.log(`  ${encodeNaddr({ kind: CURATION_SET_KIND, pubkey: event.pubkey, identifier: input.d, relays: relaysArg().slice(0, 2) })}`);
  } else process.stdout.write(text);
  printIssues([], r.warnings);
  return 0;
}

/** Every world announced on the relays, newest first: what a curator reads to find something to list. */
async function worlds(): Promise<number> {
  const json = has("json");
  const relays = relaysArg();
  const skip = new Set<string>();
  const notOn = flag("not-on");
  if (notOn) {
    // A list event, or a file that holds one under "set" (BitPortal's bundled starter set).
    const file = JSON.parse(readFileSync(notOn, "utf8"));
    const l = parseListEvent(file?.set ?? file);
    if (!l.ok) {
      printIssues(l.errors, l.warnings);
      return 1;
    }
    for (const w of l.value.worlds) skip.add(w);
  }
  const res = await queryRelays(relays, { kinds: [WORLD_KIND], limit: 500 }, 6000);
  const rows: Record<string, unknown>[] = [];
  const events = latestAddressable(res.events).sort((a, b) => b.created_at - a.created_at);
  for (const e of events) {
    const w = parseWorldEvent(e);
    if (!w.ok || !w.value.coordinate || skip.has(w.value.coordinate) || w.value.status === "retired") continue;
    let verified: boolean | null = null;
    if (has("verify")) {
      const m = await fetchManifest(w.value.url);
      verified = m.manifest ? verifyOrigin(w.value, m.manifest, m.url).verified : false;
    }
    const naddr = encodeNaddr({ kind: WORLD_KIND, pubkey: e.pubkey, identifier: w.value.d, relays: relays.slice(0, 2) });
    rows.push({ coordinate: w.value.coordinate, title: w.value.title, url: w.value.url, announced: new Date(e.created_at * 1000).toISOString().slice(0, 10), verified, naddr });
    if (!json) {
      const mark = verified === null ? " " : verified ? OK : WARN;
      console.log(`${mark} ${bold(w.value.title)} ${dim(w.value.url)}`);
      console.log(dim(`    ${new Date(e.created_at * 1000).toISOString().slice(0, 10)}  ${verified === null ? "" : verified ? "verified  " : "not verified  "}${w.value.coordinate}`));
    }
  }
  if (json) console.log(JSON.stringify({ relays: res.relays, worlds: rows }, null, 2));
  else console.log(`\n${rows.length} world${rows.length === 1 ? "" : "s"}${notOn ? " not on that list" : ""}. ${has("verify") ? "" : dim("Add --verify to check each site vouches for its announcement.")}`);
  return 0;
}

async function publish(path: string): Promise<number> {
  const event = JSON.parse(readFileSync(path, "utf8"));
  if (!verifyEvent(event)) {
    console.log(`${BAD} ${path} is not a validly signed event.`);
    return 1;
  }
  const res = await publishEvent(relaysArg(), event);
  let ok = 0;
  for (const [relay, s] of Object.entries(res.relays)) {
    console.log(`  ${s === "ok" ? OK : BAD} ${relay} ${dim(s)}`);
    if (s === "ok") ok++;
  }
  return ok > 0 ? 0 : 1;
}

async function main(): Promise<number> {
  const [cmd, arg] = positional;
  switch (cmd) {
    case "check":
      if (arg) return check(arg);
      break;
    case "validate":
      if (arg) return validateFile(arg);
      break;
    case "keygen":
      if (arg) return keygen(arg);
      break;
    case "sign-world":
      if (arg) return signWorld(arg);
      break;
    case "sign-list":
      if (arg) return signList(arg);
      break;
    case "sign-world-list":
      return signWorldList(arg, positional[2], positional.slice(3));
    case "make-item":
      if (arg) return makeItem(arg);
      break;
    case "sign-item":
      if (arg) return signItem(arg);
      break;
    case "worlds":
      return worlds();
    case "publish":
      if (arg) return publish(arg);
      break;
    case "version":
    case undefined:
      if (has("version") || cmd === "version") {
        console.log(VERSION);
        return 0;
      }
  }
  console.log(`nswp ${VERSION}

  nswp check <url> [--relays wss://a,wss://b] [--json]   check a world: manifest, CORS, announcements, verification
  nswp validate <file.json>                               validate a world event, list, manifest or portal
  nswp keygen <key-file>                                  create a publisher key (hex, mode 600)
  nswp sign-world <input.json> --key-file <f> [--out f]   sign a world announcement from a WorldInput file
  nswp sign-list <input.json> --key-file <f> [--out f]    sign a list of worlds: { "d", "title", "description", "worlds": [addresses] }
  nswp sign-world-list <block|allow> <world> [people...] --key-file <f> [--out f]
                                                          sign a world owner's whole list of who is kept out or let in (anyone can read it)
  nswp make-item <model.glb> --title <name> --host <https://…/> [--d name] [--summary words] [--out f] [--files dir]
                                                          describe an item from a model made in any tool (NSWP-17)
  nswp sign-item <input.json> --key-file <f> [--out f | --out-dir d]
                                                          sign an item's description, or a list of them (NSWP-17)
  nswp worlds [--verify] [--not-on <list.json>] [--json]  every world announced on the relays, newest first
  nswp publish <event.json> [--relays ...]                publish a signed event`);
  return cmd ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(red(err instanceof Error ? err.message : String(err)));
    process.exit(2);
  },
);
