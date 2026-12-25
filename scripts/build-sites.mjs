// Builds the reference sites into sites/<name>/dist as plain static files.
import { linkPictureOf, withLinkTags } from "./link-preview.mjs";
import { build } from "esbuild";
import { copySitePages } from "./site-pages.mjs";
import { sitesAsked } from "./site-names.mjs";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { KIT_VERSION, ITEM_BOX_HTML, itemBoxCsp, CARRY_HTML, CARRY_CSP, carryScript, cleanMove, withCarryTag, stampBuild, stampPage, loadedAtStart, preloadCode, cleanLightningAddress, cleanAccess, paidWorldReaches, cleanRoot, checkEntryPlaces, itemsOffered, itemListsIssue } = await import(join(root, "packages/core/dist/index.js"));
const { serveMusic } = await import("./music-site.mjs");
const { scriptSrc, voiceOf, webassemblyOf, VOICE_FROM_CHIMERA } = await import("./site-webassembly.mjs");
const { connectSrc } = await import("./site-connect.mjs");
const { keptForGood, KEPT_FOR_GOOD } = await import(join(root, "packages/core/dist/index.js"));
const config = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8"));
// Every world in sites.json, and the reference Airlock. Pass names to build only those.
const asked = sitesAsked(process.argv.slice(2), [...Object.keys(config.worlds), "airlock"]);
// A door says what kind of place it leads to, from sites.json. That must be the place's own word, in its world.json.
for (const [name, file] of [...Object.keys(config.worlds).map((n) => [n, join(root, "sites", n, "world.json")]), ["starter", join(root, "sites", "template-demo", "world.json")], ["foundry", join(root, "engines", "godot", "world.json")]]) {
  const said = (config.worlds[name] ?? config.elsewhere[name])?.category;
  // The Starter Home's file is the template's, which keeps a world's own details under "world".
  const read = JSON.parse(readFileSync(file, "utf8"));
  const own = (read.world ?? read).category;
  if (said !== own) throw new Error(`sites.json says ${name} is "${said}", and its own world.json says "${own}". They must agree.`);
  // And what it does with the things visitors carry (protocol/17-items.md): a door warns of a place where items
  // are part of play, so that word must be the place's own too.
  // A place that says nothing has items: `none` is the word that turns them off.
  const carried = (config.worlds[name] ?? config.elsewhere[name])?.items ?? "allowed";
  const ownCarried = (read.world ?? read).items ?? "allowed";
  if (carried !== ownCarried) throw new Error(`sites.json says ${name} does "${carried}" with items, and its own world.json says "${ownCarried}". They must agree.`);
  // And what it offers (NSWP-01, "What a world offers"): a door shows lit and dark tiles for the place it leads to,
  // from what its own site was told, so that must be the place's own word, exactly: the same modes, the same
  // capabilities, and the same word for items or the same silence. Saying nothing is not saying `allowed` here.
  const place = config.worlds[name] ?? config.elsewhere[name];
  const world = read.world ?? read;
  for (const key of ["modes", "capabilities"]) {
    if (JSON.stringify(place?.[key] ?? null) !== JSON.stringify(world[key] ?? null))
      throw new Error(`sites.json says ${name}'s ${key} are ${JSON.stringify(place?.[key] ?? null)}, and its own world.json says ${JSON.stringify(world[key] ?? null)}. They must agree: copy the world's own.`);
  }
  if ((place?.items ?? null) !== (world.items ?? null))
    throw new Error(`sites.json says ${name}'s items are ${JSON.stringify(place?.items ?? null)}, and its own world.json says ${JSON.stringify(world.items ?? null)}. They must agree, word for word or both silent.`);
  // And every world has the picture its doors show (protocol/04-previews.md): a 360° still, which is required.
  // `--before-pictures` builds without, which is how a new world's first one gets taken (`npm run previews`).
  if (!((read.world ?? read).previews ?? []).some((p) => p.type === "pano") && !process.argv.includes("--before-pictures"))
    throw new Error(`${name} has no 360° picture for doors to show, and a world must have one. Take it: npm run build -- --before-pictures, then npm run previews -- --only ${name}, then npm run build.`);
  // What it offers to put in a bag: a list of items, each written as one, at most 60; and its page offers the same.
  if (world.items_offered !== undefined) {
    const offered = itemsOffered(world);
    if (!Array.isArray(world.items_offered) || offered.length !== world.items_offered.length) throw new Error(`${name}: "items_offered" in its world.json must be a list of items' coordinates (37303:<maker>:<name>) or naddrs naming items, each once, at most 60.`);
    if (config.worlds[name]) {
      const text = readFileSync(join(root, "sites", name, "src", "main.ts"), "utf8");
      const inCode = /itemsOffered:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? "";
      const named = [...inCode.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      if (JSON.stringify(named) !== JSON.stringify(world.items_offered)) throw new Error(`${name}: its world.json offers ${JSON.stringify(world.items_offered)} and its src/main.ts \`itemsOffered\` ${JSON.stringify(named)}. They must agree, in the same order.`);
    }
  }
  // Its own lists of the items it takes (protocol/17-items.md, "A world's lists"): as a reader takes them, and never
  // refusing what it offers. `nswp sign-world` refuses the same.
  const listed = itemListsIssue(world);
  if (listed) throw new Error(`${name}: ${listed}`);
  // And the page must do what the announcement says: a reference world's own code names the same rule.
  if (config.worlds[name]) {
    const inCode = /^\s*items: "([a-z]+)",?\s*$/m.exec(readFileSync(join(root, "sites", name, "src", "main.ts"), "utf8"))?.[1] ?? "allowed";
    if (inCode !== carried) throw new Error(`sites.json says ${name} does "${carried}" with items, and its src/main.ts says "${inCode}". They must agree.`);
  }
  // Places to arrive (protocol/01-worlds.md): every entry point a set, at least eight here (every world here has
  // rooms), a metre or more apart. Read from the literal in src/main.ts, where the world writes them.
  const main = join(root, "sites", name, "src", "main.ts");
  const entryAt = config.worlds[name] && existsSync(main) ? readFileSync(main, "utf8").indexOf("entryPoints:") : -1;
  if (entryAt >= 0) {
    const text = readFileSync(main, "utf8");
    const open = text.indexOf("{", entryAt);
    let depth = 0;
    let end = open;
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}" && --depth === 0) break;
    }
    let entryPoints;
    try {
      entryPoints = Function(`"use strict"; return (${text.slice(open, end + 1)});`)();
    } catch {
      throw new Error(`${name}'s src/main.ts: its entryPoints must be written as plain numbers and names, for the build to check them.`);
    }
    const issues = checkEntryPlaces(entryPoints, { capabilities: ["rooms"] });
    const bad = issues.filter((i) => i.level === "error" || i.code === "single_spot");
    if (bad.length) throw new Error(`${name}'s places to arrive:\n  ${bad.map((i) => i.message).join("\n  ")}`);
  }
}
/**
 * What a world is entered by, where it is paid (protocol/01-worlds.md, "A paid world"): the listings its own
 * world.json names under `access`, each sold by the key these worlds are announced with. None of the worlds here
 * names any: they are free, and a test keeps them so until the owner says otherwise (`listing.test.ts`). A listing
 * that isn't this publisher's to sell stops the build: a world must never be built half paid.
 */
const accessOf = (world) => {
  const said = world.access === undefined ? [] : [world.access].flat();
  const listings = cleanAccess(said, [config.publisher]);
  if (listings.length !== said.length) throw new Error(`${world.d}: "access" in its world.json must be listings' coordinates (30078:<pubkey>:<name>), each once, sold by the publisher in sites.json, and at most eight.`);
  return listings;
};
/**
 * A world's own rules for who comes in (protocol/10-identity.md, "A world's own lists"): whose lists count
 * (`keepers`, one to four keys) and whether its rooms show only named people (`named_only`). None of the worlds
 * here says either, and a test keeps them so until the owner says otherwise. A word that doesn't read stops the
 * build: a world must never be built with a rule it didn't mean.
 */
const rulesOf = (world) => {
  const out = {};
  if (world.keepers !== undefined) {
    const keepers = cleanRoot(world.keepers);
    if (!keepers || !Array.isArray(world.keepers) || keepers.length !== world.keepers.length) throw new Error(`${world.d}: "keepers" in its world.json must be a list of one to four keys, each 64 lowercase hex, each once.`);
    out.keepers = keepers;
  }
  if (world.named_only !== undefined) {
    if (typeof world.named_only !== "boolean") throw new Error(`${world.d}: "named_only" in its world.json must be true or false.`);
    if (world.named_only) out.named_only = true;
  }
  if (world.by_invitation !== undefined) {
    if (typeof world.by_invitation !== "boolean") throw new Error(`${world.d}: "by_invitation" in its world.json must be true or false.`);
    if (world.by_invitation) out.by_invitation = true;
  }
  return out;
};
/** Whether a world draws what its visitors carry: then it fetches models from wherever their makers keep them. */
const carries = (s) => {
  return (config.worlds[s.name]?.items ?? "allowed") !== "none";
};
/** The headset test page's sender (sites/shared/xr-test-post.js), built once and written into every world. */
let xrTestPostBuilt = null;
const xrTestPost = async () =>
  (xrTestPostBuilt ??= (
    await build({ entryPoints: [join(root, "sites", "shared", "xr-test-post.js")], bundle: true, format: "iife", target: "es2022", minify: true, write: false, legalComments: "none", logLevel: "warning" })
  ).outputFiles[0].text);
const sites = [...Object.keys(config.worlds).map((name) => ({ name, entry: "src/main.ts", world: true })), { name: "airlock", entry: "src/airlock.ts", world: false }].filter(
  (s) => asked.includes(s.name),
);

// The mark, as each site's page icon: the kit's own `markSvg` (packages/sdk/src/ui/mark.ts), in the site's own accent,
// and the kit's tile for a phone's home screen. Bundled here from the kit's source, so the icon is the same shape as
// the menu's button by construction.
const markModule = await build({ entryPoints: [join(root, "packages", "sdk", "src", "ui", "mark.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const { markSvg } = await import(`data:text/javascript;base64,${Buffer.from(markModule.outputFiles[0].text).toString("base64")}`);
const MARK_TILE_180 = join(root, "packages", "sdk", "assets", "mark", "mark-tile-180.png");
/** A site's own accent, from its entry (`palette: { accent: 0xrrggbb }`), or the kit's where it has none. */
const accentOf = (dir, entry) => {
  const found = readFileSync(join(dir, entry), "utf8").match(/accent:\s*0x([0-9a-fA-F]{6})\b/);
  return found ? `#${found[1].toLowerCase()}` : undefined;
};
const ICON_LINKS = `<link rel="icon" href="mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="mark-tile-180.png">`;

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
/**
 * A world's page: a stage and nothing else. Its controls come from the NSWP controls kit. First in it, before any
 * module, the kit's early listener (packages/sdk/assets/early.js), so a headset session the browser carries is heard
 * however early it says so (docs/controls-kit.md, "However early the grant"). A file of the site's own: the page's
 * policy runs no script written in it.
 */
const page = (world) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script src="./early.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escape(world.title)}</title>
<meta name="description" content="${escape(world.summary)}">
${ICON_LINKS}
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #stage canvas { display: block; touch-action: none; }
  .leaving:not(.wormhole) #stage { opacity: .4; transition: opacity .3s; }
</style>
</head>
<body>
<div id="stage"></div>
<script type="module" src="./app.js"></script>
</body>
</html>
`;
/** What the site says about itself (spec §5.3): which key may announce it, and where it is. */
const manifest = (world) => ({
  schema: "nswp/manifest/0.3",
  // Which kit this build is, so a visitor's client can tell how old a world's controls are without loading it.
  kit: KIT_VERSION,
  listing: "allow",
  publishers: { [config.publisher]: { worlds: [world.d] } },
  // Where a tip to this world goes, if it takes them: a lightning address, which is public. A visitor's sign-in
  // address reads it from here, at this world's own address, and from nowhere else (protocol/10-identity.md).
  ...(cleanLightningAddress(world.tip) ? { tip: cleanLightningAddress(world.tip) } : {}),
  // What this world offers to put in a visitor's bag (BitLogin's `bagAdd` adds only what this file lists): its
  // world.json's `items_offered`, each an item's coordinate or an naddr naming one.
  items_offered: itemsOffered(world),
  worlds: {
    [world.d]: {
      entry: { url: world.url, modes: world.modes },
      entry_points: world.entryPoints,
      capabilities: world.capabilities,
      rooms: { transports: ["mesh"], max_mesh: 8 },
      budgets: { initial_download_mb: 2 },
      airlock: config.airlock,
      // What it is entered by, where it is paid. The world reads this, its visitor's sign-in address reads this,
      // and a client can before anyone crosses. Left out, the world is free.
      ...(accessOf(world).length ? { access: accessOf(world) } : {}),
      // Whose lists count, and whether its rooms show only named people. Left out, as in every world here.
      ...rulesOf(world),
    },
  },
  relays: config.relays,
});

// The clients that may show a world in a frame: the one its Airlock is on, and the others sites.json names
// (`trustedClients`: BitPortal at bitportal.network while it moves there, the owner, 2026-12-05). The same list a world
// believes a client's words from (sites/shared/world.ts, `configure({ trustedClients })`).
const framers = [...new Set([new URL(config.airlock).origin, ...(config.trustedClients ?? []).map((a) => new URL(a).origin)])];
for (const f of framers) if (!/^https:\/\/[a-z0-9.-]+$/.test(f)) throw new Error(`sites.json: a client that may frame a world must be a plain https site, not ${f}`);

// Worlds that have moved to a new address (sites.json `moved`: `{ "to": <new origin>, "from": [<old origins>] }`), each
// handing its visitors' things over once (core carry.ts; docs/backlog/move-to-bitportal-network.md, part 2). Left out
// until the switch. A chain from the client goes through these, by name; and back only to the client's addresses.
const moves = Object.fromEntries(
  Object.entries(config.worlds).flatMap(([name, w]) => {
    if (w.moved === undefined) return [];
    const move = cleanMove(w.moved);
    if (!move) throw new Error(`sites.json: ${name}'s "moved" must be { "to": an https origin, "from": [https origins] }`);
    return [[name, move]];
  }),
);
const chain = Object.fromEntries(Object.entries(moves).map(([name, m]) => [name, m.to]));
const home = (config.trustedClients ?? []).map((a) => new URL(a).origin);

const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

for (const s of sites) {
  const dir = join(root, "sites", s.name);
  const out = join(dir, "dist");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const built = await build({
    entryPoints: { app: join(dir, s.entry) },
    metafile: true,
    absWorkingDir: root,
    bundle: true,
    splitting: true,
    format: "esm",
    target: "es2022",
    // NSWP_MINIFY=0: names kept, so a CPU profile names its functions. Never deployed so.
    minify: process.env.NSWP_MINIFY !== "0",
    sourcemap: false,
    outdir: out,
    chunkNames: "chunks/[name]-[hash]",
    legalComments: "linked",
    logLevel: "warning",
  });
  const world = s.world ? JSON.parse(readFileSync(join(dir, "world.json"), "utf8")) : null;
  if (world) {
    // The files the world starts with are asked for together with its script, not after it (core preload-code.ts).
    const starts = loadedAtStart(built.metafile.outputs, `sites/${s.name}/dist/app.js`).map((file) => `./${file.slice(`sites/${s.name}/dist/`.length)}`);
    // And what a link to it shows, in a chat or on a social site (scripts/link-preview.mjs).
    const picture = linkPictureOf(root, s.name);
    writeFileSync(join(out, "index.html"), preloadCode(withLinkTags(page(world), world, picture), starts));
    cpSync(join(root, "packages", "sdk", "assets", "early.js"), join(out, "early.js"));
  }
  else cpSync(join(dir, "index.html"), join(out, "index.html"));
  // Its own static pages, served as they are (scripts/site-pages.mjs): the Workshop's gpu-check, from BitBrowser.
  copySitePages(join(dir, "pages"), out);
  // Its page icon, in its own accent, and the kit's tile for a phone's home screen.
  writeFileSync(join(out, "mark.svg"), `${markSvg({ accent: accentOf(dir, s.entry), tile: false })}\n`);
  cpSync(MARK_TILE_180, join(out, "mark-tile-180.png"));
  if (s.world) {
    // Sound: the kit's own files, which every world starts with, and this world's own beside them.
    const sound = /\.(ogg|oga|opus|mp3|m4a|aac|wav|webm|flac|json)$/;
    const copySounds = (from, to) => {
      for (const f of readdirSync(from, { withFileTypes: true })) {
        if (f.isDirectory()) copySounds(join(from, f.name), join(to, f.name));
        else if (sound.test(f.name)) {
          mkdirSync(to, { recursive: true });
          cpSync(join(from, f.name), join(to, f.name));
        }
      }
    };
    // A test page for finding out what a headset's browser does at a door (sites/shared/xr-test): on every world,
    // since the question is what happens between two sites. It is linked from nowhere.
    cpSync(join(root, "sites", "shared", "xr-test"), join(out, "xr-test"), { recursive: true });
    // The part of it that sends a guided run's log out: signing needs a library, and the test itself stays without one.
    writeFileSync(join(out, "xr-test", "post.js"), await xrTestPost());
    copySounds(join(root, "packages", "sdk", "sounds"), join(out, "sounds", "kit"));
    // The kit's held hands, for a Quest's controllers (packages/sdk/src/held-hands.ts), beside its sounds: served by the
    // world itself, never fetched from anyone else. Their licence and where they come from go with them.
    cpSync(join(root, "packages", "sdk", "assets", "hands"), join(out, "hands", "kit"), { recursive: true });
    // The kit's Docent, the figure other people are drawn as (packages/sdk/src/docent.ts): served by the world itself
    // the same way, with where it comes from.
    cpSync(join(root, "packages", "sdk", "assets", "docent"), join(out, "docent", "kit"), { recursive: true });
    // The kit's voice (nswp-sdk/voice), in a world that says `"voice": true` and no other: its audio-thread script, and
    // CHIMERA's engine and dictionary from the kit's one copy of them (assets/chimera/60ae9f9, which the kit's other
    // speech uses too), each with its licence beside it (packages/sdk/assets/voice/PROVENANCE.md).
    if (voiceOf(s.name, config.worlds[s.name])) {
      cpSync(join(root, "packages", "sdk", "assets", "voice"), join(out, "voice", "kit"), { recursive: true });
      for (const f of VOICE_FROM_CHIMERA) cpSync(join(root, "packages", "sdk", "assets", "chimera", "60ae9f9", f), join(out, "voice", "kit", f));
    }
    // A world that performs (protocol/18-performances.md): the archive's engine at music/kit/ and the works its
    // world.json names under `music`, each as its pins say (scripts/music-site.mjs). One that names none, none of it.
    serveMusic(s.name, world, dir, out);
    if (existsSync(join(dir, "sounds"))) copySounds(join(dir, "sounds"), join(out, "sounds"));
    // Previews this world mirrors by hash: its own, and those of the worlds its portals lead to.
    mkdirSync(join(out, "previews"), { recursive: true });
    for (const f of readdirSync(join(root, "sites", "previews"))) {
      if (/^[0-9a-f]{64}\.webp$/.test(f)) cpSync(join(root, "sites", "previews", f), join(out, "previews", f));
    }
    const linked = linkPictureOf(root, s.name);
    if (linked) cpSync(join(root, "sites", "previews", `${linked.sha256}.jpg`), join(out, "previews", `${linked.sha256}.jpg`));
    // The starter items' models (protocol/17-items.md), named by hash, kept by one world for every world to fetch.
    if (config.keepsItems === s.name) {
      mkdirSync(join(out, "items"), { recursive: true });
      for (const f of readdirSync(join(root, "sites", "items", "models"))) {
        if (/^[0-9a-f]{64}\.(glb|js|ogg)$/.test(f)) cpSync(join(root, "sites", "items", "models", f), join(out, "items", f));
      }
    }
    // The locked box an item's own logic runs in (protocol/17-items.md): a page of its own, served under rules
    // that let it reach nothing, in a world that draws items. A world with none has no such page.
    if (carries(s)) writeFileSync(join(out, "item-box.html"), ITEM_BOX_HTML);
    // A world that moved: the carry page at both its addresses, and its script first in the world's own page, so the
    // old address hands over before the world loads (core carry.ts). One that hasn't, none of it.
    if (moves[s.name]) {
      mkdirSync(join(out, "carry"), { recursive: true });
      writeFileSync(join(out, "carry", "index.html"), CARRY_HTML);
      writeFileSync(join(out, "carry", "carry.js"), carryScript({ ...moves[s.name], chain, home }));
      writeFileSync(join(out, "index.html"), withCarryTag(readFileSync(join(out, "index.html"), "utf8")));
    }
    mkdirSync(join(out, ".well-known"), { recursive: true });
    writeFileSync(join(out, ".well-known", "nswp.json"), `${JSON.stringify(manifest(world), null, 2)}\n`);
  }
  const csp = [
    "default-src 'self'",
    // A world that runs WebAssembly (an engine: the Cathedral's choir) says so in sites.json; no other changes.
    scriptSrc(webassemblyOf(s.name, config.worlds[s.name])),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    // A visitor's own files, played from where the browser keeps them: their music, and video on a panel. And in a
    // world, music from Wavlake (sdk wavlake.ts, on the owner's ask of 2026-12-09): its stream host, by name, and no
    // other. Its catalog comes from its relay, under the wss: worlds already reach.
    s.world ? "media-src 'self' blob: https://stream.wavlake.com" : "media-src 'self' blob:",
    // Worlds reach Nostr relays (wss) for the room handshake; the Airlock also fetches manifests (https).
    // A world that draws what its visitors carry (protocol/17-items.md) fetches each item's model from wherever its
    // maker keeps it, so it may reach any https address. Every file is checked against the hash its description
    // gives before it is used. A world with no items reaches only itself and relays, as before.
    // A paid world asks the service that signed a receipt whether it was taken back since: that service by name,
    // and nothing else is added for it.
    // And every page reads its models' own pictures from where the browser keeps them (`blob:`): three's loader
    // takes a model's pictures out of its file that way, and in Chromium it fetches them, so without it no picture
    // in any model is had, and the Docent, whose paint is read from its pictures, isn't drawn at all.
    // A world with no items still reaches the room's ICE service, by name (scripts/site-connect.mjs).
    connectSrc({ world: !!s.world, carries: !s.world || carries(s), paid: s.world && !carries(s) ? paidWorldReaches(accessOf(world)) : [] }),
    // A world embeds one thing from elsewhere: its visitor's own client's signer, which it can't read
    // (protocol/10-identity.md, "Signing from a world"). Which client that is, is the visitor's choice.
    ...(s.world ? ["frame-src 'self' https:"] : []),
    "base-uri 'none'",
    "form-action 'none'",
    // A world may be shown inside its visitors' client, where that client keeps the screen filled from world to
    // world by showing each in a frame of its own page (protocol/02-doors.md, "A client that keeps the screen").
    // Only the client these worlds send their visitors through is let: any other page that framed a world could
    // lay something over it. The Airlock is framed by nobody.
    s.world ? `frame-ancestors 'self' ${framers.join(" ")}` : "frame-ancestors 'none'",
  ].join("; ");
  const headers = [
    {
      // Every page but the locked box, which has rules of its own below: this world's rules would stop the one
      // script the box is for, and the box's own are far tighter.
      // And the carry page, of a world that moved, whose rules are its own too.
      source: s.world && (carries(s) || moves[s.name]) ? `/((?!${[...(carries(s) ? ["item-box\\.html$"] : []), ...(moves[s.name] ? ["carry/"] : [])].join("|")}).*)` : "/(.*)",
      headers: [
        ...common,
        { key: "Content-Security-Policy", value: csp },
        { key: "Permissions-Policy", value: s.world ? "xr-spatial-tracking=(self), microphone=(self)" : "xr-spatial-tracking=(self), camera=(), microphone=()" },
      ],
    },
  ];
  // Always the latest (protocol/09-what-a-world-owes.md): a browser asks before it uses a copy of the page or a
  // script it kept. Said outright, and not left to a host's habit. Of two rules that fit, the later one counts: so the
  // files named by their hash are kept for good below, each by its name, and one that is missing is under this rule.
  headers.push({ source: "/((?!\\.well-known/nswp\\.json).*)", headers: [{ key: "Cache-Control", value: "no-cache" }] });
  const keep = (folder) => {
    if (!existsSync(join(out, folder))) return;
    for (const source of keptForGood(folder, readdirSync(join(out, folder)))) headers.push({ source, headers: [{ key: "Cache-Control", value: KEPT_FOR_GOOD }] });
  };
  keep("chunks");
  // An item's files are fetched by every world that draws it, and are the same for ever: each is named by its hash.
  // A script is only ever fetched as text, checked, and handed to the locked box: no page runs it from here.
  if (config.keepsItems === s.name) {
    for (const [ext, type] of [["glb", "model/gltf-binary"], ["js", "text/plain; charset=utf-8"], ["ogg", "audio/ogg"]]) {
      headers.push({
        source: `/items/(.*)\\.${ext}`,
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Content-Type", value: type },
        ],
      });
    }
    keep("items");
  }
  if (s.world && carries(s)) {
    headers.push({ source: "/item-box\\.html", headers: [...common, { key: "Content-Security-Policy", value: itemBoxCsp(framers) }, { key: "Cache-Control", value: "no-cache" }] });
  }
  if (s.world && moves[s.name]) {
    headers.push({ source: "/carry/(.*)", headers: [...common, { key: "Content-Security-Policy", value: CARRY_CSP }, { key: "Cache-Control", value: "no-cache" }] });
  }
  if (s.world) {
    headers.push({
      source: "/previews/(.*)",
      headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
    });
    keep("previews");
    headers.push({
      source: "/.well-known/nswp.json",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Content-Type", value: "application/json; charset=utf-8" },
        { key: "Cache-Control", value: "public, max-age=300" },
      ],
    });
  }
  // A world that has moved sends visitors of its old address on to the new one.
  const was = config.worlds[s.name]?.was;
  const redirects = was ? [{ source: "/(.*)", has: [{ type: "host", value: was }], destination: `${config.worlds[s.name].url}$1`, permanent: false }] : undefined;
  writeFileSync(join(out, "vercel.json"), `${JSON.stringify({ headers, redirects }, null, 2)}\n`);
  // The page is marked with this kit and with everything it is served with, so that it changes whenever either
  // does. A browser keeps a page's old content rules for as long as the page itself is unchanged (core stamp.ts).
  writeFileSync(join(out, "index.html"), stampPage(readFileSync(join(out, "index.html"), "utf8"), KIT_VERSION, headers));
  stampBuild(readdirSync(out, { recursive: true }), n => readFileSync(join(out, n)), (n, data) => writeFileSync(join(out, n), data));
  console.log(`built sites/${s.name}/dist`);
}
