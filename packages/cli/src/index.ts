#!/usr/bin/env node
/**
 * nswp — check and author NSWP worlds.
 *
 *   nswp check <url> [--relays wss://a,wss://b] [--json]
 *   nswp validate <file.json> [--model <file.glb>]
 *   nswp keygen <key-file>
 *   nswp sign-world <world-input.json> --key-file <path> [--out <file>]
 *   nswp world-file <file> --host <https://…/> [--logo] [--alt <words>] [--size <w>x<h>] [--files <dir>]
 *   nswp sign-list <list-input.json> --key-file <path> [--out <file>]
 *   nswp sign-world-list <block|allow> <world> [people...] --key-file <path> [--out <file>]
 *   nswp sign-layout <home.json> --key-file <path> [--out <file>]
 *   nswp make-item <model.glb> --title <name> --host <https://…/> [--kind held|placed|worn] [--d <name>] [--summary <words>] [--out <file>] [--files <dir>]
 *     [--price <sats> --terms <platform-terms.json>[,<another>…] [--days <n>] [--place <percent>] [--policy <service-policy.json>]]   (closed while SELLING_OPEN is false)
 *   nswp sign-item <item-input.json> --key-file <path> [--out <file> | --out-dir <dir>] [--relays ...]
 *   nswp address <event.json> [--relays ...]
 *   nswp worlds [--relays ...] [--verify] [--not-on <list-event.json>] [--json]
 *   nswp publish <event.json> [--relays ...]
 *   nswp music add <work> [--world <dir>] [--from <dir>] [--update]
 *   nswp music make <work> [--world <dir>] [--bitrate <kbit/s>] [--workers <n>] [--kit <dir>]
 *   nswp music make <work> --pieces [--world <dir>]
 *   nswp music make <work> --repin [--world <dir>] [--kit <dir>]
 *   nswp music check <work> [--world <dir>]
 */
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sha256 } from "@noble/hashes/sha2.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { checkItemFiles, fileLine } from "./item-files.js";
import { musicAdd } from "./music-add.js";
import { musicCheckAll, musicMake, musicPieces, musicRepin } from "./music-make.js";
import {
  itemListsIssue,
  stockIssue,
  buildItem,
  itemProblems,
  ITEM_KIND,
  makeItem as makeItemFrom,
  filesAt,
  heldGuessed,
  itemWithFiles,
  MADE_KINDS,
  modelWhy,
  type MadeKind,
  decodeNpub,
  isListSubject,
  ownerListTemplate,
  OWNER_LIST_LIMITS,
  readOwnerList,
  measureGlb,
  readGlb,
  buildLayoutEvent,
  buildListEvent,
  buildWorldEvent,
  discoveryOf,
  gathered,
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
  parseLayoutEvent,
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
  type ItemInput,
  type LayoutInput,
  type ListInput,
  type NostrEvent,
  type WorldInput,
  kitAge,
  KIT_VERSION,
  servedFresh,
  doorPictureOwed,
  softPictureMissing,
  leastSalePrice,
  readPlatformTerms,
  readServiceCharge,
  readThingForSale,
  RECEIPT_ISSUERS,
  checkWorldFileBytes,
  pictureSize,
  worldMediaIssue,
  type LogoType,
  type MediaType,
  type WorldLogo,
  type WorldMedia,
  saleFromTerms,
  saleWords,
  SELLING_OPEN,
  SHARE_LIMITS,
  type PlatformTerms,
  type ReceiptIssuer,
  type ServiceCharge,
} from "@nswp/core";

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const has = (name: string) => argv.includes(`--${name}`);
const positional = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1]!.startsWith("--") && !["json", "verify", "update"].includes(argv[i - 1]!.slice(2))));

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
  /** Where to see a verified world's door: its Airlock (the manifest's own word for it), with its address after `#to=`. */
  let seeDoor: string | null = null;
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
    // Where it may be found, as its maker says (protocol/01-worlds.md, "Found only through doors").
    out(`      ${discoveryOf(w.value) === "doors" ? "found only through doors: left out of search, feeds and other people's lists (the maker's wish, not secrecy)" : "found everywhere"}`);
    if (v && !v.verified) for (const c of v.checks.filter((x) => !x.ok)) out(`      ${BAD} ${c.message}`);
    printIssues([], w.warnings, "      ");
    const naddr = encodeNaddr({ kind: WORLD_KIND, pubkey: e.pubkey, identifier: w.value.d, relays: relays.slice(0, 3) });
    out(dim(`      ${naddr}`));
    const airlock = m.manifest?.worlds[w.value.d]?.airlock;
    if (v?.verified && airlock && !seeDoor) seeDoor = `${airlock}#to=${naddr}`;
    found.push({ id: e.id, pubkey: e.pubkey, d: w.value.d, valid: true, verified: v?.verified ?? false, discovery: discoveryOf(w.value), checks: v?.checks ?? [] });
  }
  report.announcements = found;
  report.verified = anyVerified;
  // The files this folder's signed items name, as a world would fetch them (run where the world is: its signed/items/).
  const files = await checkItemFiles(process.cwd());
  if (files.length) {
    out();
    out(bold("Items' files (signed/items/)"));
    for (const f of files) out(`  ${f.ok ? OK : BAD} ${fileLine(f)}`);
    if (files.some((f) => !f.ok)) failed = true;
    report.itemFiles = files.map(({ note, label, url, status, open, matches, ok }) => ({ note, label, url, status, open, matches, ok }));
  }
  out();
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    out(failed ? red("Problems found.") : anyVerified ? green("Verified world.") : yellow("Reachable, but not verified."));
    // The one link that checks this world whatever a client's limits (docs/start.md, "See your door").
    if (!failed && seeDoor) out(`See your door: ${seeDoor}`);
  }
  return failed ? 1 : 0;
}

function validateFile(path: string): number {
  const data = JSON.parse(readFileSync(path, "utf8"));
  let kind = "unknown";
  let r: { ok: boolean; errors?: Issue[]; warnings: Issue[] };
  if (data?.kind === ITEM_KIND) return validateItemEvent(data as NostrEvent);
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
  } else if (data && typeof data === "object" && !Array.isArray(data) && "d" in data && "model" in data) {
    return validateItemInput(data as ItemInput);
  } else {
    console.log(`${BAD} Not a world event, list, manifest, portal, item or item's description.`);
    return 1;
  }
  console.log(`${r.ok ? OK : BAD} ${kind} ${r.ok ? "is valid" : "is invalid"}`);
  printIssues(r.ok ? [] : (r.errors ?? []), r.warnings);
  return r.ok ? 0 : 1;
}

/** An addressable thing's coordinate and its address (`naddr1…`), as the Bag's "Add by address" takes it, for its maker. */
function addressLines(kind: number, pubkey: string, d: string): string[] {
  return [`  coordinate ${kind}:${pubkey}:${d}`, `  address    ${encodeNaddr({ kind, pubkey, identifier: d, relays: relaysArg().slice(0, 3) })}`];
}


/**
 * An item's description, checked before it is signed (protocol/17-items.md): every word that stops it, and every
 * word a reader would leave out, each said by itself. With `--model <file.glb>`, the model it names too: its hash,
 * within every world's budget, and its measured size against the size it says.
 */
function validateItemInput(input: ItemInput): number {
  const { errors, warnings } = itemProblems(input);
  const modelPath = flag("model");
  if (modelPath) {
    let bytes: Uint8Array | null = null;
    try {
      bytes = new Uint8Array(readFileSync(modelPath));
    } catch {
      errors.push({ code: "model-file", path: "model", message: `model: ${modelPath} couldn't be read` });
    }
    if (bytes) {
      const hash = bytesToHex(sha256(bytes));
      if (input.model?.sha256 !== hash) errors.push({ code: "model-hash", path: "model.sha256", message: `model.sha256 isn't ${modelPath}'s: its hash is ${hash}. A world draws nothing for a file whose hash isn't the one named` });
      const read = readGlb(bytes);
      const measured = measureGlb(bytes);
      if (!read.ok) errors.push({ code: "model-glb", path: "model", message: `model: ${modelPath} can't be an item's model: ${modelWhy(read.why)}` });
      else if (measured && Array.isArray(input.size) && input.size.length === 3 && measured.size.some((side, i) => Math.abs(side - Number(input.size[i])) > 0.002))
        warnings.push({ code: "model-size", path: "size", message: `size says ${input.size.join(" × ")} m, and ${modelPath} measures ${measured.size.join(" × ")} m: it is drawn scaled to the size it says` });
    }
  }
  // A sale's maker share is the signer's: any key stands in for it here.
  const built = errors.length ? null : buildItem({ ...input, now: 0, maker: "0".repeat(64) });
  console.log(built ? `${OK} ${input.title}: its description is ready to sign${modelPath && !errors.length ? `, and ${modelPath} is its model` : ""}` : `${BAD} ${typeof input.d === "string" ? input.d : "this item"} can't be signed as it stands`);
  printIssues(errors, warnings);
  // Read as a reader would, unsigned: how it is held, where that is a guess.
  if (built) {
    const guessed = heldGuessed(parseItem({ ...built, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!);
    if (guessed) console.log(`  ${WARN} ${guessed}`);
    // A thing for sale: the sale as a reader reads it. Its least price needs the service's charge: make-item reads it.
    if (input.sale) {
      console.log(`  ${OK} ${saleWords(input.sale)}`);
      const charge = has("policy") ? chargeFrom(flag("policy")) : null;
      if (typeof charge === "string") console.log(`  ${WARN} ${charge}`);
      else if (charge) {
        const least = leastSalePrice(input.sale, charge, input.sale.sats);
        if (least !== input.sale.sats) return console.log(`  ${BAD} ${tooSmall(input.sale.sats, least, charge)}`), 1;
      }
    }
  }
  return built ? 0 : 1;
}

/** A signed item (kind 37303), checked as a reader takes it: its signature, what is read of it, and its address. */
function validateItemEvent(event: NostrEvent): number {
  const signed = hasEventShape(event) && verifyEvent(event);
  console.log(signed ? `${OK} signature valid` : `${BAD} signature INVALID`);
  const item = parseItem(event);
  if (!item) {
    console.log(`${BAD} item (kind ${ITEM_KIND}) is invalid: it names no usable model, no name, no title or no size`);
    return 1;
  }
  console.log(`${signed ? OK : BAD} item (kind ${ITEM_KIND}) ${signed ? "is valid" : "is unsigned or altered"}: ${item.title}`);
  for (const line of addressLines(ITEM_KIND, event.pubkey, item.d)) console.log(line);
  // A price on it: read as a buyer's kit reads a thing for sale, through the services the kit believes (or a sandbox's).
  if (event.tags.some((t) => t[0] === "price")) {
    const sold = readThingForSale(event, `${ITEM_KIND}:${event.pubkey}:${item.d}`, { issuers: issuersFor() });
    if (sold.ok) {
      const t = sold.thing;
      const place = t.shares.find((x) => x.to === "place")?.parts;
      console.log(`  ${OK} ${saleWords({ sats: t.sats, ...(t.term !== null ? { term: t.term } : {}), ...(place !== undefined ? { place } : {}), platforms: [...t.platforms] })}`);
    } else console.log(`  ${WARN} it has a price, but a buyer's kit doesn't read it as for sale: ${sold.why}`);
  }
  return signed ? 0 : 1;
}

/** The coordinate and address of a signed thing a maker can name: an item, a world, a list. */
function address(path: string): number {
  const event = JSON.parse(readFileSync(path, "utf8")) as NostrEvent;
  if (!hasEventShape(event) || !verifyEvent(event)) {
    console.log(`${BAD} ${path} isn't a signed event: sign it first (nswp sign-item, sign-world or sign-list).`);
    return 1;
  }
  const d = event.tags.find((t) => t[0] === "d")?.[1];
  if (!(event.kind >= 30000 && event.kind < 40000) || typeof d !== "string") {
    console.log(`${BAD} ${path} (kind ${event.kind}) has no address: only an item, a world or a list does.`);
    return 1;
  }
  if (event.kind === ITEM_KIND && !parseItem(event)) {
    console.log(`${BAD} ${path} is an item no reader can use: nswp validate says why.`);
    return 1;
  }
  console.log(`${OK} ${event.kind === ITEM_KIND ? "item" : event.kind === WORLD_KIND ? "world" : event.kind === CURATION_SET_KIND ? "list" : `kind ${event.kind}`} ${d}, by ${event.pubkey.slice(0, 12)}…`);
  for (const line of addressLines(event.kind, event.pubkey, d)) console.log(line);
  return 0;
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
async function makeItem(path: string): Promise<number> {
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
  const kind = flag("kind") ?? "held";
  if (!(MADE_KINDS as readonly string[]).includes(kind)) {
    console.log(`${BAD} --kind is held (the default), placed or worn`);
    return 1;
  }
  // The checks every maker's item meets, at a terminal or on a page: the core's (`makeItem`, make-item.ts).
  const made = makeItemFrom(bytes, { title, ...(flag("d") ? { d: flag("d") } : {}), ...(flag("summary") ? { summary: flag("summary") } : {}), kind: kind as MadeKind });
  if (!made.ok) {
    if (made.why === "item") console.log(`${BAD} that doesn't make an item: its name must be lower-case letters, digits and hyphens, and --host an https address.`);
    else if (made.why === "too-large" || made.why === "over-hat") console.log(`${BAD} ${made.words[0]!.toLowerCase()}${made.words.slice(1)}`);
    else console.log(`${BAD} ${path} can't be an item's model: ${made.why === "no-shape" ? "it has no shape to measure" : modelWhy(made.why as Parameters<typeof modelWhy>[0])}.`);
    return 1;
  }
  const hash = made.files.model.sha256;
  const input: ItemInput = itemWithFiles(made.item, filesAt(host, made.files));
  // Sold through a platform: its price, and the platform's own signed terms (selling-terms.ts).
  const selling = await sellingFrom();
  if (selling === "refused") return 1;
  if (selling) input.sale = selling;
  if (!buildItem({ ...input, now: 0, maker: "0".repeat(64) })) {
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
  say(`${OK} ${title}: ${made.size.join(" × ")} m, ${made.count.triangles} triangles, ${made.count.meshes} meshes, ${made.count.materials} materials${made.count.animations.length ? `, animations: ${made.count.animations.join(", ")}` : ""}${made.item.tints?.length ? `, colours a holder may choose: ${made.item.tints.map((t) => t.slot).join(", ")}` : ""}`);
  say(`  Its file must be served at ${input.model.url}${files ? ` (copied to ${files}/${hash}.glb)` : ""}, with Access-Control-Allow-Origin: *. Every world that allows the item fetches it from there.`);
  say(`  Then: nswp validate ${outPath ?? "<this description>"} --model ${path}, nswp sign-item ${outPath ?? "<this description>"} --key-file <your key>, and nswp publish. Edit the description first if it sits, is worn or does something.`);
  say(`  In a world made from the template, nswp is node vendor/nswp/nswp-cli.js, and its own way is: npm run try-item -- ${outPath ?? "<this description>"}, then npm run sign-item -- ${outPath ?? "<this description>"}.`);
  // Read as a reader would, unsigned: a reader doesn't look at the signature to see how a thing is held.
  const guessed = heldGuessed(parseItem({ ...buildItem({ ...input, now: 0, maker: "0".repeat(64) })!, pubkey: "0".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!);
  if (guessed) say(`${WARN} ${guessed}`);
  if (input.sale) {
    say(`${OK} ${saleWords(input.sale)}`);
    if (input.sale.place !== undefined)
      say(`  A world's share is yours to offer or not (BitPortal suggests 10%). A world is paid only where the selling service lets it be and it stocks the thing; otherwise that share is yours.`);
    say(`  It isn't for sale until it is registered with the selling service: that is "Sell this" on your sign-in address, not this command.`);
    say(`  Signing it again changes its note, and a sale holds to the note registered: register it again after any change.`);
  }
  return 0;
}

/** The selling services believed: the kit's own, or a sandbox's (`--issuer <key> --service <https address>`), for trials. */
function issuersFor(): readonly ReceiptIssuer[] {
  const key = flag("issuer");
  const service = flag("service");
  return key && service ? [{ name: "A sandbox", service: service.replace(/\/$/, ""), pubkey: key }] : RECEIPT_ISSUERS;
}

/** Why a price can't be sold at, and the least one that can. */
const tooSmall = (sats: number, least: number, charge: ServiceCharge): string =>
  Number.isFinite(least)
    ? `${sats.toLocaleString("en-US")} sats can't be the price: the platform's share has to cover the selling service's charge (${charge.bps / 100}%, ${charge.least} sats at least), and everyone paid gets ${SHARE_LIMITS.least} sats or more. The next price that works is ${least.toLocaleString("en-US")} sats.`
    : "the shares are too small to be paid at any price within a million sats of it.";

/** What a selling service charges, from its signed policy in a file: the note itself, or the answer the service gives with the note in it. Words where it can't be read. */
function chargeFrom(path: string | undefined, text?: string): ServiceCharge | string {
  const where = path ?? "the selling service's answer";
  try {
    const said = JSON.parse(text ?? readFileSync(path!, "utf8")) as { event?: unknown } | null;
    const read = readServiceCharge(said?.event ?? said, { issuers: issuersFor() });
    if (read.ok) return read.charge;
    return `${where} ${{ "not-a-policy": "isn't a selling service's policy in force, with what it charges", "not-signed": "isn't signed by the service", "unknown-service": "is from a selling service the kit doesn't believe" }[read.why]}.`;
  } catch {
    return `${where} couldn't be read as a signed note.`;
  }
}

/**
 * The sale make-item writes into a description: from --price (whole sats, 1 or more), --days, --place (a percent) and
 * --terms (each platform's own signed terms note, several with commas between). What the service charges is read from the
 * service itself, or from --policy, so that too low a price is refused here and not at the shop. Closed while the kit's
 * SELLING_OPEN is false, but for a sandbox's service (--issuer and --service), for trials. Null where no price is asked
 * for.
 */
async function sellingFrom(): Promise<ItemInput["sale"] | null | "refused"> {
  const asked = ["price", "days", "place", "terms", "policy"].filter((f) => has(f));
  if (!asked.length) return null;
  const no = (words: string) => (console.log(`${BAD} ${words}`), "refused" as const);
  if (!has("price")) return no(`--${asked[0]} goes with --price: a thing is sold at a price, in whole sats.`);
  const sandbox = !!(flag("issuer") && flag("service"));
  if (sandbox && RECEIPT_ISSUERS.some((i) => i.pubkey === flag("issuer"))) return no("--issuer is for a sandbox's service, never one the kit believes.");
  if (!SELLING_OPEN && !sandbox) return no("Selling isn't open yet: nothing is sold through a platform until the owner opens it. A trial against a sandbox may pass --issuer <its key> --service <its address>.");
  const paths = (flag("terms") ?? "").split(",").filter(Boolean);
  if (!paths.length) return no("--terms <file> is the platform's own signed terms note: what it takes, and the service it sells through. Several platforms: their files with commas between. Nothing is fixed in the kit.");
  const all: PlatformTerms[] = [];
  for (const path of paths) {
    let note: unknown;
    try {
      note = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return no(`${path} couldn't be read as a signed note.`);
    }
    const terms = readPlatformTerms(note, { issuers: issuersFor() });
    if (!terms.ok) {
      const why = { "not-terms": "isn't a platform's terms note (bitunlock:platform-terms:v1, with its rate and policy)", "not-signed": "isn't signed by the platform", "unknown-service": "binds a selling service the kit doesn't believe", withdrawn: "has been withdrawn by its platform: it takes no new things" }[terms.why];
      return no(`${path} ${why}.`);
    }
    all.push(terms.terms);
  }
  // What the service takes: from --policy, or asked of the service the terms name. Never guessed.
  let charge: ServiceCharge | string;
  if (has("policy")) {
    charge = chargeFrom(flag("policy") ?? "");
    if (typeof charge === "string") return no(charge);
  } else {
    const at = `${all[0]!.service.service}/.well-known/bitunlock.json`;
    try {
      const res = await fetch(at, { signal: AbortSignal.timeout(8000) });
      charge = res.ok ? chargeFrom(undefined, await res.text()) : `${at} answered ${res.status}.`;
    } catch {
      charge = `${at} didn't answer.`;
    }
  }
  const sats = Number(flag("price"));
  const days = flag("days") === undefined ? undefined : Number(flag("days"));
  const placePercent = flag("place") === undefined ? undefined : Number(flag("place"));
  const made = saleFromTerms(all, { sats, ...(days !== undefined ? { days } : {}), ...(placePercent !== undefined ? { placePercent } : {}), ...(typeof charge === "string" ? {} : { charge }) });
  if (!made.ok) {
    if (made.why === "too-small") return no(tooSmall(sats, made.least, charge as ServiceCharge));
    const most = Math.min(...all.map((t) => t.placeMax ?? SHARE_LIMITS.whole));
    const why = {
      "not-a-price": "--price is a whole number of sats, 1 or more.",
      "not-a-term": "--days is a whole number of days, 1 to 36,500.",
      "not-a-place": "--place is a percent of the price, more than 0, to two places at most.",
      "place-over-terms": `--place is more than the platform's terms let a world be offered (${most / 100}%).`,
      "no-platform": "--terms names no platform.",
      "platform-twice": "--terms names one platform twice.",
      "too-many-platforms": `--terms names more than ${SHARE_LIMITS.platforms} platforms.`,
      "services-differ": "the platforms in --terms sell through different services, or under different policies: a thing is sold through one.",
      "no-maker-share": "that leaves you nothing: a platform's and a world's shares would be the whole price.",
    }[made.why];
    return no(why);
  }
  // Said beside the description, never in it: without --out the description itself is what is printed.
  if (typeof charge === "string") (flag("out") ? console.log : console.error)(`${WARN} What the selling service charges couldn't be read, so whether this price is high enough isn't checked here: ${charge} The service refuses one too low when the thing is registered.`);
  return made.sale;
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
    const problems = itemProblems(input);
    const made = problems.errors.length ? null : buildItem({ ...input, now, maker: getPublicKey(key) });
    const event = made ? finalizeEvent(made, key) : null;
    const item = parseItem(event);
    if (!event || !item) {
      console.log(`${BAD} ${typeof input?.d === "string" ? input.d : "an item"} can't be signed as it stands. Nothing was signed:`);
      printIssues(problems.errors, problems.warnings);
      return 1;
    }
    // What a reader leaves out alone is said, and the rest signed.
    const tell = outDir || outPath ? console.log : console.error;
    for (const w of problems.warnings) tell(`  ${WARN} ${w.message} ${dim(`[${w.code}]`)}`);
    const text = `${JSON.stringify(event, null, 2)}\n`;
    const to = outDir ? `${outDir.replace(/\/$/, "")}/${item.d}.event.json` : outPath;
    const guessed = heldGuessed(item);
    if (guessed) (to ? console.log : console.error)(`${WARN} ${guessed}`);
    if (to) {
      writeFileSync(to, text);
      console.log(`${OK} Signed ${item.id.slice(0, 14)}…:${item.d} → ${to}`);
    } else process.stdout.write(text);
    // Its address, for the Bag's "Add by address", once it is published: said apart from the note where that is written
    // to the terminal itself.
    for (const line of addressLines(ITEM_KIND, event.pubkey, item.d)) tell(line);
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
  // Its small, soft picture (NSWP-04, `pano-soft`): not owed, so said and signed. A hall shows it on every door.
  if (softPictureMissing(input))
    console.log(`${WARN} ${input.d} has no small, soft copy of its 360° picture ("previews", type "pano-soft", at most 256x128 and 16 KB, from the same capture). It is signed without one: a hall of doors shows its door as water until one is given.`);
  // Its own lists of the items it takes (protocol/17-items.md, "A world's lists"): signed only as a reader will take
  // them, every entry an item or a maker and none past the most, and never refusing what it offers itself.
  const listed = itemListsIssue(input);
  if (listed) {
    console.log(`${BAD} ${input.d}: ${listed}`);
    return 1;
  }
  // What it stocks as a shop (protocol/17-items.md, "What a world stocks"): the same, and never what it refuses.
  const stocked = stockIssue(input);
  if (stocked) {
    console.log(`${BAD} ${input.d}: ${stocked}`);
    return 1;
  }
  // Its logo, pictures and clips (protocol/01-worlds.md, "Its logo, pictures and clips"): signed only as a reader will
  // take them, so nothing a maker gives is left out where a visitor looks for it.
  const shown = worldMediaIssue(input);
  if (shown) {
    console.log(`${BAD} ${input.d}: ${shown} Nothing was signed. \`nswp world-file <file> --host <address>\` writes an entry that holds up.`);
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
  // Found only through doors (protocol/01-worlds.md): said back, with what it is and isn't. On stderr where the event went to stdout.
  if (discoveryOf(r.value) === "doors") {
    const say = outPath ? console.log : console.error;
    say(`${OK} ${input.d} is found only through doors: left out of search, feeds, ranked halls, starter sets, shops and lists by other keys; shown through a door that names it, lists by your own key, a visitor's Saved Doors and history, and its exact address.`);
    say(dim(`    It is your wish, which compliant clients keep, not secrecy: the announcement is public on relays. A world closed to people is by invitation ("byInvitation").`));
  }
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
    console.log(`  ${encodeNaddr({ kind: CURATION_SET_KIND, pubkey: event.pubkey, identifier: input.d, relays: relaysArg().slice(0, 3) })}`);
  } else process.stdout.write(text);
  printIssues([], r.warnings);
  return 0;
}

/**
 * A home's layout (a template world's home.json), signed as it is written: refused if any part of it would be dropped by
 * a reader, so what is signed is what is drawn. The announcement beside it is not touched.
 */
function signLayout(inputPath: string): number {
  const keyFile = flag("key-file");
  if (!keyFile) {
    console.log(`${BAD} --key-file is required`);
    return 1;
  }
  const input = JSON.parse(readFileSync(inputPath, "utf8")) as LayoutInput;
  if (typeof input.d !== "string" || !input.d || !Array.isArray(input.items)) {
    console.log(`${BAD} A layout needs "d" and "items" (an array of placements).`);
    return 1;
  }
  const template = buildLayoutEvent(input);
  const r = parseLayoutEvent(template);
  if (!r.ok || r.warnings.length || r.value.items.length !== input.items.length) {
    printIssues(r.ok ? [] : r.errors, r.warnings);
    console.log(`${BAD} Part of this layout would not be drawn. Nothing was signed.`);
    return 1;
  }
  const event = finalizeEvent(template, readKey(keyFile));
  const text = `${JSON.stringify(event, null, 2)}\n`;
  const outPath = flag("out");
  if (outPath) {
    writeFileSync(outPath, text);
    console.log(`${OK} Signed the layout "${input.title ?? input.d}" (${input.items.length} placement${input.items.length === 1 ? "" : "s"}) → ${outPath}`);
  } else process.stdout.write(text);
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
  const all = latestAddressable(res.events).sort((a, b) => b.created_at - a.created_at);
  // Worlds found only through doors are gathered by no one else's list (protocol/08-lists.md): left out, and counted.
  const events = gathered(all, "feed");
  const doorsOnly = all.length - events.length;
  for (const e of events) {
    const w = parseWorldEvent(e);
    if (!w.ok || !w.value.coordinate || skip.has(w.value.coordinate) || w.value.status === "retired") continue;
    let verified: boolean | null = null;
    if (has("verify")) {
      const m = await fetchManifest(w.value.url);
      verified = m.manifest ? verifyOrigin(w.value, m.manifest, m.url).verified : false;
    }
    const naddr = encodeNaddr({ kind: WORLD_KIND, pubkey: e.pubkey, identifier: w.value.d, relays: relays.slice(0, 3) });
    rows.push({ coordinate: w.value.coordinate, title: w.value.title, url: w.value.url, announced: new Date(e.created_at * 1000).toISOString().slice(0, 10), verified, naddr });
    if (!json) {
      const mark = verified === null ? " " : verified ? OK : WARN;
      console.log(`${mark} ${bold(w.value.title)} ${dim(w.value.url)}`);
      console.log(dim(`    ${new Date(e.created_at * 1000).toISOString().slice(0, 10)}  ${verified === null ? "" : verified ? "verified  " : "not verified  "}${w.value.coordinate}`));
    }
  }
  if (json) console.log(JSON.stringify({ relays: res.relays, worlds: rows, foundOnlyThroughDoors: doorsOnly }, null, 2));
  else {
    console.log(`\n${rows.length} world${rows.length === 1 ? "" : "s"}${notOn ? " not on that list" : ""}. ${has("verify") ? "" : dim("Add --verify to check each site vouches for its announcement.")}`);
    if (doorsOnly) console.log(dim(`${doorsOnly} more ${doorsOnly === 1 ? "is" : "are"} found only through doors, so left out: ${doorsOnly === 1 ? "its maker asks" : "their makers ask"} not to be listed by anyone else.`));
  }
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

/** What each of a world's files is, from its name's extension. */
const WORLD_FILE_TYPES: Record<string, LogoType | MediaType> = { png: "png", webp: "webp", jpg: "jpeg", jpeg: "jpeg", mp4: "mp4", webm: "webm", glb: "glb" };

/**
 * A world's logo, picture or clip, ready for its WorldInput (protocol/01-worlds.md, "Its logo, pictures and clips"):
 * its hash, its type, its size (read from a picture's own first bytes; a clip's is --size), and the address it will be
 * served from (--host, by its hash). Checked against the same ceilings a reader holds it to. With --files, the file
 * is copied there under its hash, ready to put on the host.
 */
function worldFile(path: string): number {
  const host = flag("host");
  if (!host || !/^https:\/\/[^/]+\/(.*\/)?$/.test(host)) {
    console.log(`${BAD} --host is required: the https address the file will be served from, ending in /`);
    return 1;
  }
  const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? "").toLowerCase();
  const type = WORLD_FILE_TYPES[ext];
  if (!type) {
    console.log(`${BAD} ${path}: a world's file is a png, webp, jpeg, mp4, webm or (for a 3D logo) glb`);
    return 1;
  }
  const logo = has("logo") || type === "glb";
  if (logo && (type === "jpeg" || type === "mp4" || type === "webm")) {
    console.log(`${BAD} a logo is a png or webp (transparency allowed), or a glb for a 3D one`);
    return 1;
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(readFileSync(path));
  } catch {
    console.log(`${BAD} ${path} couldn't be read`);
    return 1;
  }
  const hash = bytesToHex(sha256(bytes));
  const url = `${host}${hash}.${ext === "jpg" ? "jpeg" : ext}`;
  const video = type === "mp4" || type === "webm";
  const said = flag("size");
  const size = video ? (said && /^(\d{1,5})x(\d{1,5})$/.exec(said) ? (said.split("x").map(Number) as [number, number]) : null) : type === "glb" ? null : pictureSize(bytes);
  if (video && !size) {
    console.log(`${BAD} a clip's size can't be read from its file here: give it as --size 1920x1080`);
    return 1;
  }
  if (type !== "glb" && !size) {
    console.log(`${BAD} ${path}: its size couldn't be read; is it really a ${type}?`);
    return 1;
  }
  const checked = checkWorldFileBytes({ type, sha256: hash }, bytes, logo ? "logo" : "media");
  if (!checked.ok) {
    console.log(`${BAD} ${path}: ${checked.message}`);
    return 1;
  }
  const entry: WorldLogo | WorldMedia =
    type === "glb" ? { url, type, sha256: hash }
    : logo ? { url, type: type as LogoType, sha256: hash, width: size![0], height: size![1] }
    : { url, type: type as MediaType, sha256: hash, width: size![0], height: size![1], alt: (flag("alt") ?? "").trim() };
  const key = type === "glb" ? "logoModel" : logo ? "logo" : "media";
  const issue = worldMediaIssue(key === "media" ? { media: [entry as WorldMedia] } : { [key]: entry });
  if (issue) {
    console.log(`${BAD} ${path}: ${issue}`);
    return 1;
  }
  if (key === "media" && !(entry as WorldMedia).alt) console.error(`${WARN} it has no words for those who can't see it: --alt "what it shows"`);
  const files = flag("files");
  if (files) {
    mkdirSync(files, { recursive: true });
    copyFileSync(path, `${files.replace(/\/$/, "")}/${hash}.${ext === "jpg" ? "jpeg" : ext}`);
  }
  console.error(`${OK} for its WorldInput, ${key === "media" ? "one of" : "as"} "${key}"${key === "media" ? " (in the order they are shown, at most 12)" : ""}; served at ${url}`);
  process.stdout.write(`${JSON.stringify(entry, null, 2)}\n`);
  return 0;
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
    case "world-file":
      if (arg) return worldFile(arg);
      break;
    case "sign-list":
      if (arg) return signList(arg);
      break;
    case "sign-world-list":
      return signWorldList(arg, positional[2], positional.slice(3));
    case "sign-layout":
      if (arg) return signLayout(arg);
      break;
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
    case "address":
      if (arg) return address(arg);
      break;
    case "music": {
      const work = positional[2];
      if (!work) break;
      const world = flag("world") ?? ".";
      const num = (k: string) => (flag(k) === undefined ? undefined : Number(flag(k)));
      const r =
        arg === "add"
          ? await musicAdd(work, { world, ...(flag("from") ? { from: flag("from")! } : {}), update: has("update") })
          : arg === "check"
            ? musicCheckAll(work, world)
            : arg === "make" && has("repin")
              ? musicRepin(work, world, flag("kit"))
            : arg === "make" && has("pieces")
              ? musicPieces(work, { world })
              : arg === "make"
              ? await musicMake(work, { world, ...(flag("kit") ? { kit: flag("kit")! } : {}), ...(num("bitrate") !== undefined ? { bitrate: num("bitrate")! * 1000 } : {}), ...(num("workers") !== undefined ? { workers: num("workers")! } : {}), say: (line) => console.log(`  ${line}`) })
              : null;
      if (!r) break;
      for (const line of r.said) console.log(`${r.ok ? OK : BAD} ${line}`);
      return r.ok ? 0 : 1;
    }
    case "version":
    case undefined:
      if (has("version") || cmd === "version") {
        console.log(VERSION);
        return 0;
      }
  }
  console.log(`nswp ${VERSION}

  nswp check <url> [--relays wss://a,wss://b] [--json]   check a world: manifest, CORS, announcements, verification
  nswp validate <file.json> [--model <file.glb>]          validate a world event, list, manifest, portal, item, or an item's description
                                                          (with --model, its model too: hash, budget and size)
  nswp keygen <key-file>                                  create a publisher key (hex, mode 600)
  nswp sign-world <input.json> --key-file <f> [--out f]   sign a world announcement from a WorldInput file
  nswp world-file <file> --host <https://…/> [--logo] [--alt words] [--size WxH] [--files dir]
                                                          a world's logo, picture or clip, hashed and checked, as an entry for its
                                                          WorldInput ("logo", "logoModel" or "media")
  nswp sign-list <input.json> --key-file <f> [--out f]    sign a list of worlds: { "d", "title", "description", "worlds": [addresses] }
  nswp sign-world-list <block|allow> <world> [people...] --key-file <f> [--out f]
                                                          sign a world owner's whole list of who is kept out or let in (anyone can read it)
  nswp sign-layout <home.json> --key-file <f> [--out f]   sign a home's layout, and nothing beside it
  nswp make-item <model.glb> --title <name> --host <https://…/> [--kind held|placed|worn] [--d name] [--summary words] [--out f] [--files dir]
                 [--price sats --terms f[,g…] [--days n] [--place percent] [--policy f]]  sell it through platforms (closed until selling is open)
                                                          describe an item from a model made in any tool (NSWP-17)
  nswp sign-item <input.json> --key-file <f> [--out f | --out-dir d] [--relays ...]
                                                          sign an item's description, or a list of them (NSWP-17), and say its address
  nswp address <event.json> [--relays ...]                the coordinate and naddr of a signed item, world or list
  nswp worlds [--verify] [--not-on <list.json>] [--json]  every world announced on the relays, newest first
  nswp publish <event.json> [--relays ...]                publish a signed event
  nswp music add <work> [--world dir] [--from dir] [--update]
                                                          a work of the Thesaurus Musicae Sacrae into the world's music/<work>/,
                                                          pinned, its soundfonts checked, read as a performance (NSWP-18)
  nswp music make <work> [--world dir] [--bitrate kbit/s] [--workers n] [--kit dir]
                                                          each singer's part made once, here, into music/<work>/parts/ (Opus in
                                                          WebM, pinned in parts.json, in pieces), so visitors fetch them instead
                                                          of waiting, and hear each from its opening while the rest comes
  nswp music make <work> --pieces [--world dir]          pin parts already made in pieces, from their files as they are
  nswp music make <work> --repin [--world dir] [--kit dir]
                                                          its made parts, as they are, pinned to the engine files that make
                                                          them (only where those files made them, byte for byte)
  nswp music check <work> [--world dir]                  whether its files, and any made parts, still match their pins, every
                                                         performer has its notes and every singer its words ("rests": true for
                                                         one that rests the whole work), and a served work fits the first one's
                                                         cast (world.json "musicCast": "every" to skip, "singers" for the choir alone)`);
  return cmd ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(red(err instanceof Error ? err.message : String(err)));
    process.exit(2);
  },
);
