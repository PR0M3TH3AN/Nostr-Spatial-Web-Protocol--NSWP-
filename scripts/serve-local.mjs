// Serves the built sites on this machine, each on a port of its own, for trying a change before it is deployed.
//
//   node scripts/build-sites.mjs && node scripts/serve-local.mjs          this machine only
//   node scripts/serve-local.mjs --lan                                    other devices on the same network too
//   node scripts/serve-local.mjs --lan --https                            at ONE address each: https, on this network
//   npm run serve:local -- --lan --https --site ../my-world/dist          a builder's own world (or several), alone
//   ... --site ../my-world/dist --all                                     theirs and ours together
//   ... --sessions-relay ws://127.0.0.1:4374                              the owner's Sessions relay, carried too
//
// The first port is 4300, or PORT's; PORT=0 takes a free one from the system for each site. What is served is printed
// once every site is listening, never before: whoever reads "Serving to" can ask at once. A port that something else
// has is said in one sentence, and nothing is left running.
//
// With --site, a builder's own world is served: a built dist/ with its world.json beside it, under the content rules
// its own build wrote (refused where there are none), on the next port. With any --site, only those are served,
// unless --all (docs/backlog/serve-your-own-world-locally.md). Running it with --lan --https stays the owner's own
// step: its first run makes a certificate and its key on their machine.
//
// BitPortal and the world template are served from their own repositories beside this one, if they are built.
// The Godot example is served if it has been exported (node scripts/build-godot-example.mjs, which needs Godot).
//
// Links lead to the copies served here. Each site is built for its real address, and stays that way: what is tried
// here is what gets deployed. But this server publishes a map, real address to local copy, at
// /.well-known/nswp-local.json, and a page that is itself on a local address follows it when it sends the browser
// on (packages/core/src/local.ts). So a door in the Gallery leads to the BitPortal served here, and its Airlock to
// the Grove served here. A site that isn't being served here still leads to the real one. Once deployed, a page asks
// for no map, and every link is the real address.
//
// From another device (--lan), plain http is not a secure address: a browser withholds its cryptography (so nobody
// can sign in), the microphone and a headset session. With --https each site has one address, the same from every
// device, this machine included: https at this machine's address on the network. A request for anything else
// (plain http, localhost, 127.0.0.1) is sent on to it. To a browser two addresses for one site are two sites, with
// a sign-in and a room each; one address is how the real site will be. It is answered with a
// certificate made on this machine and kept in ~/.config/nswp/dev-https/, outside every repository. Nobody vouches
// for that certificate but this machine, so each device shows a warning the first time, and whoever is holding it
// accepts it: that is them trusting their own computer. After that the page is a secure one. A browser still
// refuses passkeys on a page whose certificate it was told to accept.
//
// What an Airlock checks is still the real site and its real announcement, however these copies are served.
//
// Each site says when its build changes, at /.well-known/nswp-build (server-sent events, `built`): a page on a local
// address listens (packages/sdk/src/fresh.ts, localBuilds) and loads the new build at once where the visitor isn't busy,
// put back where they stood; in a headset, or mid-sign-in, it says so and leaves the reload to them. A change is the
// site's built page (dist/index.html, which every build writes again), the same for half a second.
//
// With --sessions-relay (or NSWP_SESSIONS_RELAY), the owner's Sessions relay, which listens on plain ws on this machine
// or its own network, is carried on every site's own address at /sessions-relay, and the map names it
// (`sessionsRelay`): a page's browser would refuse plain ws, and this way it is wss with the certificate already
// accepted (scripts/sessions-relay.mjs; docs/backlog/build-from-inside-a-world.md, part 3).
//
// A trial's pages (trials/pages/, for a real device to open: a headset's browser) are answered under the Gallery's
// local copy at /trial-pages/, with the Gallery's own headers, and under no other site. They are read from
// trials/pages/ as they are asked for and never copied into a build (scripts/trial-pages.mjs).
//
// The kit meter's reports are taken at /.well-known/nswp-meter on every site's address (POST, `NSWP-METER` lines
// only) and saved in ~/.local/state/nswp/meter-inbox/ (scripts/meter-drop.mjs): an https address on this network,
// which a world's content rules let it reach, where the laptop's plain-http drop page is not.
import { execFileSync } from "node:child_process";
import { waitForLanAddress } from "./lan-address.mjs";
import { headersOf, withLocal } from "./site-headers.mjs";
import { servedSites } from "./served-sites.mjs";
import { TRIAL_PAGES_SITE, trialPage, trialPagesIn } from "./trial-pages.mjs";
import { meterDrop, METER_DROP_PATH, meterInbox } from "./meter-drop.mjs";
import { carryUpgrade, relayAsked, relayLists, relayTarget, SESSIONS_RELAY_PATH } from "./sessions-relay.mjs";
import { X509Certificate } from "node:crypto";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { createServer as createSocketServer } from "node:net";
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { homedir, networkInterfaces } from "node:os";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lan = process.argv.includes("--lan");
const wantHttps = process.argv.includes("--https");
const first = Number(process.env.PORT ?? 4300);
const trialPages = join(root, "trials", "pages");
// What is served (scripts/served-sites.mjs): ours, or with --site a builder's own built worlds. A folder that can't be
// served as its own build says is refused, and nothing starts.
const { sites, refused } = servedSites(process.argv.filter((a, i, all) => a !== "--sessions-relay" && all[i - 1] !== "--sessions-relay").slice(2), root);
// The owner's Sessions relay, if one was asked for: refused outright, with nothing started, if it isn't nearby.
const relayWanted = relayAsked(process.argv, process.env);
const relay = relayWanted === null ? null : relayTarget(relayWanted);
if (relay?.refused) refused.push(`--sessions-relay: ${relay.refused}`);
if (refused.length) {
  console.error(`Nothing was started:\n${refused.map((r) => `  - ${r}`).join("\n")}`);
  process.exit(1);
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

// This machine's address on its own network, chosen with care (scripts/lan-address.mjs): never a VPN's, and waited
// for a while at start, since a machine brings its VPN up before its Wi-Fi. LOCAL_HOST says it outright.
const found = !lan ? null : process.env.LOCAL_HOST ? { address: process.env.LOCAL_HOST, fellBack: false } : await waitForLanAddress({ waitMs: Number(process.env.LAN_WAIT_MS ?? 30_000) });
const address = found?.address ?? null;
if (found?.fellBack) console.warn(address ? `\nNo address on a network of this machine's own was found. Serving at ${address}, which may be a VPN's: other devices may not reach it. Set LOCAL_HOST to say which.` : "\nThis machine has no network address yet: serving to this machine only.");

/** An address only this machine or its own network can reach: the same rule a page uses (packages/core/src/local.ts). */
const isPrivate = (a) => /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
/**
 * The certificate this server answers https with: made here, for this machine's own local names and addresses and
 * nothing else, and made again when it is about to run out or this machine's address has changed. It can vouch
 * for no other certificate (it is not an authority), so trusting it trusts this server and nothing more.
 */
function certificate() {
  const dir = join(homedir(), ".config", "nswp", "dev-https");
  const keyFile = join(dir, "key.pem");
  const certFile = join(dir, "cert.pem");
  const mine = [...new Set(["127.0.0.1", ...Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4").map((i) => i.address).filter(isPrivate)])];
  const wanted = ["DNS:localhost", ...mine.map((a) => `IP:${a}`)];
  // What it has to cover to be kept: this machine by name, and the address other devices are told to use. Other
  // addresses come and go (a VPN's changes every time it connects), and a new certificate means a new warning on
  // every device, so they are no reason to make one.
  const needed = ["DNS:localhost", "IP Address:127.0.0.1", ...(address && isPrivate(address) ? [`IP Address:${address}`] : [])];
  const stillGood = () => {
    try {
      const cert = new X509Certificate(readFileSync(certFile));
      const names = (cert.subjectAltName ?? "").split(", ");
      return existsSync(keyFile) && new Date(cert.validTo).getTime() - Date.now() > 7 * 864e5 && needed.every((n) => names.includes(n));
    } catch {
      return false;
    }
  };
  let made = false;
  if (!stillGood()) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const args = ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "365", "-keyout", keyFile, "-out", certFile, "-subj", "/CN=NSWP development server (this machine only)"];
    for (const ext of [`subjectAltName=${wanted.join(",")}`, "basicConstraints=critical,CA:FALSE", "keyUsage=critical,digitalSignature", "extendedKeyUsage=serverAuth"]) args.push("-addext", ext);
    execFileSync("openssl", args, { stdio: "ignore" });
    chmodSync(keyFile, 0o600);
    made = true;
  }
  const cert = readFileSync(certFile);
  return { key: readFileSync(keyFile), cert, made, dir, fingerprint: new X509Certificate(cert).fingerprint256, until: new X509Certificate(cert).validTo };
}
let tls = null;
if (wantHttps) {
  try {
    tls = certificate();
  } catch (err) {
    console.log(`  (no https: a certificate couldn't be made. It needs openssl. ${String(err.message ?? err).split("\n")[0].slice(0, 100)})`);
  }
}
// Which sites are being served, and where: the map every one of them publishes.
const served = sites.map(([name, dist, note, real, headers], i) => ({ name, dist, note, real, headers, port: first === 0 ? 0 : first + i, built: existsSync(join(dist, "index.html")) }));
/** The map for someone who reached this server as `host`: each real address, to its copy at that same host. */
function localMap(host, secure) {
  // The host a browser used is echoed back only if it is this machine by a name this server knows.
  const name = String(host ?? "").replace(/:\d+$/, "");
  const known = name === "localhost" || name === "127.0.0.1" || (address !== null && name === address);
  // And as it came: someone who reached this server over https is sent on over https.
  return Object.fromEntries(served.filter((s) => s.built && s.real).map((s) => [s.real, `${secure ? "https" : "http"}://${known ? name : "localhost"}:${s.port}`]));
}

/** Listens on this site's port, and keeps the one the system gave where none was named. */
const listen = (server, site) =>
  new Promise((ok, no) => {
    server.once("error", no);
    server.listen(site.port, lan ? "0.0.0.0" : "127.0.0.1", () => {
      server.off("error", no);
      site.port = server.address().port;
      ok();
    });
  });
/** Said once every site is listening. */
const lines = [];
for (const site of served) {
  const { name, dist, note, headers, built } = site;
  if (!built) {
    lines.push(`  (not built) ${name}: ${dist}`);
    continue;
  }
  const extra = headersOf(dist, headers);
  // Who is listening for this site's next build, and the watch on it, kept only while someone is.
  const listening = new Set();
  let watching = null;
  const buildMark = () => {
    try {
      const st = statSync(join(dist, "index.html"));
      return `${st.mtimeMs}:${st.size}`;
    } catch {
      return null;
    }
  };
  const watchBuild = () => {
    if (watching) return;
    let last = buildMark();
    let settling = null;
    let beats = 0;
    watching = setInterval(() => {
      const mark = buildMark();
      // A build half written is not a build: the same new mark twice running, half a second apart, is.
      if (mark && mark !== last) {
        if (settling === mark) {
          last = mark;
          settling = null;
          for (const res of listening) res.write("event: built\ndata: {}\n\n");
        } else settling = mark;
      }
      // Now and then a line of nothing, so nothing between closes a quiet connection.
      if (++beats % 50 === 0) for (const res of listening) res.write(": still here\n\n");
    }, 500);
    watching.unref();
  };
  // With --lan --https there is one address for each site, and it is the one every device on the network uses:
  // https at this machine's network address. Anything else (plain http, localhost, 127.0.0.1) is sent on to it.
  // Two addresses for one site were two different sites to a browser: a different sign-in, a different room, and
  // on plain http no signing at all. One address behaves the way the real one will.
  const only = () => (tls && address ? `https://${address}:${site.port}` : null);
  const elsewhere = (req) => only() !== null && (!req.socket.encrypted || String(req.headers.host ?? "").toLowerCase() !== `${address}:${site.port}`);
  const answer = (req, res) => {
    if (elsewhere(req)) {
      return res.writeHead(308, { location: `${only()}${req.url ?? "/"}`, "cache-control": "no-store" }).end(`This site is at ${only()} on this network.\n`);
    }
    let path;
    try {
      path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    } catch {
      return res.writeHead(400).end("bad address");
    }
    if (path === "/.well-known/nswp-local.json") {
      // Where the Sessions relay is, if it is carried: a path on this same address, which a reader of real
      // addresses leaves alone (it is not one).
      const said = { ...localMap(req.headers.host, !!req.socket.encrypted), ...(relay ? { sessionsRelay: SESSIONS_RELAY_PATH } : {}) };
      return res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }).end(JSON.stringify(said, null, 1));
    }
    // A meter report, from any page that sends one here (scripts/meter-drop.mjs).
    if (path === METER_DROP_PATH) return meterDrop(req, res);
    if (path === "/.well-known/nswp-build") {
      res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
      res.write(": watching this site's build\n\n");
      listening.add(res);
      watchBuild();
      req.on("close", () => {
        listening.delete(res);
        if (listening.size === 0 && watching) {
          clearInterval(watching);
          watching = null;
        }
      });
      return;
    }
    // A trial's page, under the one site that answers for them: from trials/pages/, and never from a build.
    const trial = trialPage(name, path, trialPages);
    if (trial?.status) return res.writeHead(trial.status, { "content-type": "text/plain", "cache-control": "no-store" }).end(trial.status === 403 ? "no" : "Not found");
    if (trial?.redirect) return res.writeHead(308, { location: trial.redirect, "cache-control": "no-store" }).end();
    let file = trial ? trial.file : join(dist, path);
    if (!trial) {
      // Nothing outside the built site is ever served.
      if (file !== dist && !file.startsWith(dist + sep)) return res.writeHead(403).end("no");
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
      if (!existsSync(file)) return res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    }
    const body = readFileSync(file);
    const head = { ...withLocal(extra(new URL(req.url, "http://x").pathname), localMap(req.headers.host, !!req.socket.encrypted)), "content-type": types[extname(file)] ?? "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-store" };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      const from = Number(range[1]);
      const to = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      if (from > to) return res.writeHead(416, { "content-range": `bytes */${body.length}` }).end();
      res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${body.length}`, "content-length": to - from + 1 });
      return res.end(body.subarray(from, to + 1));
    }
    res.writeHead(200, { ...head, "content-length": body.length });
    res.end(body);
  };
  // The Sessions relay's upgrade, at its one path, on the one address this site has (as every other request).
  const upgrade = (req, socket, head) => {
    let path = "";
    try {
      path = new URL(req.url, "http://x").pathname;
    } catch {
      /* not an address: refused below */
    }
    if (!relay || path !== SESSIONS_RELAY_PATH || elsewhere(req)) return socket.end("HTTP/1.1 404 Not Found\r\nconnection: close\r\n\r\n");
    carryUpgrade(req, socket, head, relay);
  };
  const plain = createServer(answer);
  plain.on("upgrade", upgrade);
  let server = plain;
  if (tls) {
    // One port, both ways: an https connection always begins with the byte 22, and plain http with a letter.
    const secure = createSecureServer({ key: tls.key, cert: tls.cert }, answer);
    secure.on("upgrade", upgrade);
    server = createSocketServer((socket) => {
      socket.on("error", () => {});
      socket.once("data", (first) => {
        socket.pause();
        socket.unshift(first);
        (first[0] === 22 ? secure : plain).emit("connection", socket);
        process.nextTick(() => socket.resume());
      });
    });
  }
  try {
    await listen(server, site);
  } catch (err) {
    const why = err.code === "EADDRINUSE" ? `port ${site.port} is already in use on this machine` : err.code === "EACCES" ? `this machine doesn't allow it port ${site.port}` : `it can't listen on port ${site.port} (${err.message})`;
    console.error(`Nothing is being served: ${why}, and ${name} needs it. ${err.code === "EADDRINUSE" ? "Stop what is using it, or start" : "Start"} from another port: PORT=5300, for one.`);
    process.exit(1);
  }
  const here = site.port;
  const onNetwork = address ? `   ${tls ? "https" : "http"}://${address}:${here}/` : "";
  lines.push(only() ? `  ${name.padEnd(20)} ${only()}/${note ? `   (${note})` : ""}` : `  ${name.padEnd(20)} http://localhost:${here}/${onNetwork}${note ? `   (${note})` : ""}`);
  // A trial's pages, under this site if it is the one that answers for them. Never deployed: they are not in its build.
  if (name === TRIAL_PAGES_SITE) for (const at of trialPagesIn(trialPages)) lines.push(`  ${"  a trial's page".padEnd(20)} ${only() ?? `http://localhost:${here}`}${at}   (served here only, never deployed)`);
}
for (const line of lines) console.log(line);
console.log(`\n${lan ? "Serving to this network." : "Serving to this machine only (add --lan for other devices)."} Links between these sites lead to the copies here; anything else leads to the real site.`);
if (relay) {
  const lists = relayLists({ https: !!tls, address: tls ? address : null, ports: served.filter((s) => s.built).map((s) => s.port) });
  console.log(`\nThe Sessions relay at ws://${relay.host}:${relay.port}${relay.path} is carried at ${SESSIONS_RELAY_PATH} on each site.${lists ? " For the relay:" : ""}`);
  if (lists) {
    console.log(`  NSWP_RELAY_ORIGINS=${lists.origins}`);
    console.log(`  NSWP_RELAY_URLS=${lists.urls}`);
  } else console.log("  The Sessions tab is only on a secure page: add --https for a page to use it.");
}
if (tls) {
  console.log(`\nhttps is answered on the same ports, with a certificate ${tls.made ? "just made" : "made earlier"} on this machine (${tls.dir}, good until ${tls.until}).`);
  console.log("Another device will warn about it the first time. Before accepting, check the fingerprint it shows is this one:");
  console.log(`  ${tls.fingerprint}`);
  console.log(address ? "Those are the only addresses: http, localhost and 127.0.0.1 are sent on to them, on this machine too." : "On this machine, http://localhost needs no certificate and is already a secure address.");
  console.log(`Meter reports sent to ${METER_DROP_PATH} on any of them are saved in ${meterInbox()}.`);
} else if (lan) {
  console.log("\nOver plain http another device can look but not sign in, use a microphone or enter VR. Add --https for those.");
}
