/**
 * A world that moves to a new address takes its visitors' things with it (protocol/02-doors.md, "A world that
 * moves"; docs/backlog/move-to-bitportal-network.md, part 2).
 *
 * A browser keeps what a world stores by the world's address: a visitor's settings, a guest's saves, and the world's
 * own keys, all at the old one. The new address starts with nothing. So, once, in the visitor's own browser, the old
 * address hands what it keeps to the new one: no server, no press, no popup, and nothing written over anything the
 * new address already has.
 *
 * It is a page of its own, `/carry/`, that a moved world serves at both its addresses, with its script beside it
 * (`/carry/carry.js`, from `carryScript`), and the same script first in the world's own page. Three loads, each by
 * `location.replace`, so nothing is added to the visitor's history:
 *
 * 1. **The old address, any page**, at the top: not handed over yet, it goes to `<new>/carry/#from=<old>&go=<where>`.
 *    Handed over already, or with nothing to hand over, it goes straight to `<new><where>`.
 * 2. **The new `/carry/`** makes a one-time key, keeps its secret half in this tab's own storage, and goes to
 *    `<old>/carry/#k=<the public half>`. Only to an address it was built with, never one a link names.
 * 3. **The old `/carry/`** gathers what it keeps, seals it to that key, marks itself handed over, and goes to
 *    `<new>/carry/#box=<sealed>`. Only to the new address it was built with.
 * 4. **The new `/carry/`** opens the box with the key it kept, forgets the key, writes each thing only where nothing
 *    is kept yet, and goes on to `<where>`, on its own address.
 *
 * - **Never in a frame.** A browser keeps a framed page's storage apart from the same address at the top (storage
 *   partitioning), so a frame would read nothing and write where the visitor never looks. In a frame it does nothing.
 * - **Sealed** with the browser's own cryptography (ECDH on P-256, HKDF, AES-GCM): the page can't load the kit's
 *   library, and needs none. The public half of the key and the box pass through addresses a browser may remember;
 *   the secret half never leaves the tab, and is gone once used, so a box found later opens for nobody.
 * - **What goes:** everything the old address keeps in `localStorage` but what is fetched again on its own
 *   (`CARRY_LEAVES`). Settings first, then saves, then the world's own keys, the smallest first, up to
 *   `CARRY_LIMITS.bytes`. Nothing of identity: a pass and a signer are kept for a tab only, and the guest is BitLogin's
 *   to carry.
 * - **What stays:** a visitor's own music and pictures (the browser's database, `nswp-panels`) are files far bigger
 *   than an address can hold. They're still on the visitor's device. The new address says so once
 *   (`stayedWords`), and anything that didn't fit.
 * - **Never stops anyone.** A box that doesn't open, a key too old, anything that fails: the visitor goes on with
 *   nothing carried.
 *
 * **A chain**, for a client that showed these worlds in its frame, where their own old addresses never were the top
 * page: at its own carry, at the top, it sends the visitor to the first world's `<new>/carry/#start=1&then=<the
 * others' names>&back=<its own path>`. Each world carries and goes to the next, by name, from the list it was built
 * with (`chain`); the last goes back to the client, at an address it was built with (`home`). A world with nothing to
 * hand over is passed in two loads. The whole chain stops at `CARRY_LIMITS.chainMs`, and goes back.
 */

/** Where a world has moved: its new address, and the old ones it hands over from. */
export interface WorldMove {
  /** The new address: an https origin. */
  to: string;
  /** The old addresses, each an https origin. */
  from: string[];
}

/** What the carry script is built with. */
export interface CarryConfig extends WorldMove {
  /** Worlds a chain may go through, by name: each one's new address. A world that moved alone has none. */
  chain?: Record<string, string>;
  /** The addresses a chain may go back to: the client's. */
  home?: string[];
}

/** The most a box may hold, and how long a chain and a kept key last. */
export const CARRY_LIMITS = {
  /** Bytes of what is carried, before it is sealed. A box is about a third larger again, in an address. */
  bytes: 65535,
  /** The whole of a chain, from its first world. After it, the rest are passed and the chain goes back. */
  chainMs: 20_000,
  /** A one-time key older than this isn't used. */
  keyMs: 120_000,
  /** How long the old address looks for the visitor's own files before going on without saying so. */
  filesMs: 1_500,
  /** The most worlds one chain goes through. */
  chainWorlds: 16,
} as const;

/** What the old address keeps but doesn't carry: fetched again on their own, or kept for one person's copy from relays. */
export const CARRY_LEAVES = {
  keys: ["nswp:relays", "nswp:profiles", "nswp:owner-lists", "nswp:receipts:good", "nswp:carried", "nswp:carried-to"],
  prefixes: ["nswp:relays:", "nswp:follows:"],
  /** A bag as relays last gave it: one person's, asked for again. Never the bag not yet sent (`…:unsent`). */
  patterns: ["^nswp:bag:[0-9a-f]{64}$"],
} as const;

/** Saves, scores and achievements, and a bag not yet sent: what a visitor did, after their settings. */
export const CARRY_SAVES = "^nswp:(save|scores|achievements):|^nswp:bag:[0-9a-f]{64}:unsent$";

/** Where the new address keeps what happened: `{ from, at, left }`, `left` naming what stayed behind. */
export const CARRIED_KEY = "nswp:carried";
/** Where the old address marks itself handed over, with the new address. */
export const CARRIED_TO_KEY = "nswp:carried-to";
/** The tab's own storage, at the new address: the one-time key while the box is on its way. */
export const CARRY_KEY_KEY = "nswp:carry-key";

/** The carry page's rules: its own script only, reaching nothing, shown in no frame. */
export const CARRY_CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The carry page, whole: a blank page while the script goes on. Served as `/carry/index.html`. */
export const CARRY_HTML = `<!doctype html>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width">
<title>On the way</title>
<style>html,body{margin:0;background:#000;color-scheme:dark}</style>
<script src="/carry/carry.js"></script>
`;

/** What a world's own page puts first in its `<head>`, so that its old address hands over before the world loads. */
export const CARRY_TAG = `<script src="/carry/carry.js"></script>`;

/** A page with `CARRY_TAG` first in its head; the same page if it has it already or has no head. */
export function withCarryTag(html: string): string {
  if (html.includes(CARRY_TAG)) return html;
  return html.replace(/<head(\s[^>]*)?>/i, (head) => `${head}\n${CARRY_TAG}`);
}

const ORIGIN = /^https:\/\/[a-z0-9.-]+(:\d+)?$/;
const cleanOrigin = (x: unknown): string | null => {
  if (typeof x !== "string" || !ORIGIN.test(x)) return null;
  try {
    return new URL(x).origin === x ? x : null;
  } catch {
    return null;
  }
};

/** A move as a world's config gives it, or null: `to` one https origin, `from` one or more others. */
export function cleanMove(m: unknown): WorldMove | null {
  if (!m || typeof m !== "object") return null;
  const o = m as { to?: unknown; from?: unknown };
  const to = cleanOrigin(o.to);
  const from = (Array.isArray(o.from) ? o.from : [o.from]).map(cleanOrigin).filter((x): x is string => !!x && x !== to);
  return to && from.length ? { to, from: [...new Set(from)] } : null;
}

const NAME = /^[a-z0-9-]{1,40}$/;

/** The carry script for one world, with what it was built with: served as `/carry/carry.js`. Throws on a move that isn't one. */
export function carryScript(config: CarryConfig): string {
  const move = cleanMove(config);
  if (!move) throw new Error("carryScript: a move needs one https origin to go to and at least one to come from");
  const chain: Record<string, string> = {};
  for (const [name, at] of Object.entries(config.chain ?? {})) {
    const origin = cleanOrigin(at);
    if (NAME.test(name) && origin) chain[name] = origin;
  }
  const home = (config.home ?? []).map(cleanOrigin).filter((x): x is string => !!x);
  const c = { ...move, chain, home, limits: CARRY_LIMITS, leaves: CARRY_LEAVES, saves: CARRY_SAVES, carried: CARRIED_KEY, carriedTo: CARRIED_TO_KEY, keyKey: CARRY_KEY_KEY };
  return `${carryJs()}(window, ${JSON.stringify(c)});\n`;
}

/** Words for the visitor at the new address, once, about what stayed behind: null where nothing did. */
export function stayedWords(left: readonly string[]): string | null {
  const said: string[] = [];
  if (left.includes("files")) said.push("Your music and pictures from before aren't here yet: choose them again.");
  const rest = (["settings", "saves", "own"] as const).filter((x) => left.includes(x));
  if (rest.length) {
    const what = rest.map((x) => (x === "own" ? "things kept for this world" : x));
    said.push(`Some of your ${what.length > 1 ? `${what.slice(0, -1).join(", ")} and ${what[what.length - 1]}` : what[0]} from before didn't fit to come here.`);
  }
  return said.length ? said.join(" ") : null;
}

/**
 * The script itself. Plain JavaScript, for any browser that keeps storage at all; it takes the window and what it
 * was built with, so the same words run in a browser and in the kit's tests. In a function so that a bundle which
 * never builds a carry script (the engine script) leaves it out.
 */
function carryJs(): string {
  return String.raw`"use strict";
(function (w, C) {
  var loc = w.location;
  var here = loc.origin;
  var atTop;
  try { atTop = w.top === w.self; } catch (e) { atTop = false; }
  // In a frame the browser keeps another store than this address's own at the top: nothing here to carry, or to write.
  if (!atTop) return;
  var store = function (which) { try { return w[which] || null; } catch (e) { return null; } };
  var local = store("localStorage");
  var session = store("sessionStorage");
  var get = function (s, k) { try { return s ? s.getItem(k) : null; } catch (e) { return null; } };
  var set = function (s, k, v) { try { if (s) s.setItem(k, v); return true; } catch (e) { return false; } };
  var drop = function (s, k) { try { if (s) s.removeItem(k); } catch (e) {} };
  var fromOld = C.from.indexOf(here) >= 0;
  var atNew = here === C.to;
  if (!fromOld && !atNew) return;
  var onPage = loc.pathname === "/carry" || loc.pathname === "/carry/" || loc.pathname === "/carry/index.html";
  var leave = function (url) { loc.replace(url); };
  var replaceBar = function () { try { w.history.replaceState(null, "", loc.pathname); } catch (e) {} };
  // A path on an address, and only that address: "/" for anything else.
  var pathOn = function (origin, p) {
    if (typeof p !== "string" || p.charAt(0) !== "/") return "/";
    try { var u = new URL(p, origin + "/"); return u.origin === origin ? u.pathname + u.search + u.hash : "/"; } catch (e) { return "/"; }
  };
  var leaves = function (k) {
    if (C.leaves.keys.indexOf(k) >= 0) return true;
    for (var i = 0; i < C.leaves.prefixes.length; i++) if (k.indexOf(C.leaves.prefixes[i]) === 0) return true;
    for (var j = 0; j < C.leaves.patterns.length; j++) if (new RegExp(C.leaves.patterns[j]).test(k)) return true;
    return false;
  };
  var carryable = function () {
    var out = [];
    try {
      for (var i = 0; local && i < local.length; i++) {
        var k = local.key(i);
        if (typeof k === "string" && !leaves(k)) out.push([k, local.getItem(k)]);
      }
    } catch (e) {}
    return out.filter(function (x) { return typeof x[1] === "string"; });
  };
  var handedOver = function () { return get(local, C.carriedTo) === C.to; };
  var markHandedOver = function () { set(local, C.carriedTo, C.to); };
  var hash = function () { return new URLSearchParams(loc.hash.replace(/^#/, "")); };
  var params = function (o) {
    var p = new URLSearchParams();
    for (var k in o) if (o[k] !== undefined && o[k] !== null && o[k] !== "") p.set(k, String(o[k]));
    return p.toString();
  };

  // 1. The old address, a page of the world's: hand over once, then only send on.
  if (!onPage) {
    if (!fromOld) return;
    var where = loc.pathname + loc.search + loc.hash;
    if (handedOver() || !carryable().length) {
      markHandedOver();
      return leave(C.to + where);
    }
    return leave(C.to + "/carry/#" + params({ from: here, go: where }));
  }

  var p = hash();
  var go = pathOn(C.to, p.get("go") || "/");
  var now = Date.now();
  var t = Number(p.get("t"));
  if (!(t > now - 3600000 && t <= now)) t = now;
  var names = (p.get("then") || "").split(",").filter(function (n) { return Object.prototype.hasOwnProperty.call(C.chain, n); }).slice(0, C.limits.chainWorlds);
  var back = p.has("back") && C.home.length ? pathOn(C.home[0], p.get("back")) : null;
  var on = { go: p.get("go") ? go : null, then: names.join(","), back: back, t: names.length || back ? t : null };
  // Where a visitor goes once this world is done: the next world of a chain, the client a chain came from, or on here.
  var next = function () {
    if (names.length && now - t < C.limits.chainMs) {
      var name = names[0];
      return leave(C.chain[name] + "/carry/#" + params({ start: 1, then: names.slice(1).join(","), back: back, t: t }));
    }
    if (back !== null) return leave(C.home[0] + back);
    leave(C.to + go);
  };

  var subtle = w.crypto && w.crypto.subtle;
  var enc = new TextEncoder();
  var b64 = function (bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes.subarray(i, i + 8192)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  var unb64 = function (s) {
    var bin = atob(String(s).replace(/-/g, "+").replace(/_/g, "/"));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  var CURVE = { name: "ECDH", namedCurve: "P-256" };
  // The one key both ends reach: from one's secret half and the other's public one, for this move only.
  var sealKey = function (secret, pub, use) {
    return subtle.importKey("raw", pub, CURVE, false, [])
      .then(function (peer) { return subtle.deriveBits({ name: "ECDH", public: peer }, secret, 256); })
      .then(function (bits) { return subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]); })
      .then(function (base) { return subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("nswp-carry-v1"), info: enc.encode(C.to) }, base, { name: "AES-GCM", length: 256 }, false, [use]); });
  };
  var failed = function () { next(); };

  // 2. The new address, asked to start: a one-time key, and to the old address with its public half.
  if (atNew && !p.has("box")) {
    var from = p.has("start") ? C.from[0] : p.get("from");
    if (C.from.indexOf(from) < 0 || !subtle) return next();
    replaceBar();
    var pair;
    return subtle.generateKey(CURVE, true, ["deriveBits"])
      .then(function (kp) { pair = kp; return Promise.all([subtle.exportKey("jwk", kp.privateKey), subtle.exportKey("raw", kp.publicKey)]); })
      .then(function (both) {
        if (!set(session, C.keyKey, JSON.stringify({ jwk: both[0], from: from, at: now }))) return next();
        leave(from + "/carry/#" + params({ k: b64(new Uint8Array(both[1])), go: on.go, then: on.then, back: on.back, t: on.t }));
      }, failed);
  }

  // 3. The old address, given a key: what it keeps, sealed to it, and to the new address.
  if (fromOld) {
    var k = p.get("k");
    var ahead = { go: on.go, then: on.then, back: on.back, t: on.t };
    // Nothing asked, or nothing to hand over: straight on to wherever the new address would have sent the visitor.
    if (!k || !subtle) return next();
    var items = handedOver() ? [] : carryable();
    var lookFiles = function () {
      return new Promise(function (done) {
        var idb = w.indexedDB;
        var timer = setTimeout(function () { done(false); }, C.limits.filesMs);
        var answer = function (x) { clearTimeout(timer); done(x); };
        if (!idb || items.length === 0) return answer(false);
        var count = function () {
          try {
            var r = idb.open("nswp-panels");
            r.onupgradeneeded = function () { try { r.transaction.abort(); } catch (e) {} };
            r.onerror = function () { answer(false); };
            r.onsuccess = function () {
              var db = r.result;
              try {
                var c = db.transaction("files", "readonly").objectStore("files").count();
                c.onsuccess = function () { db.close(); answer(c.result > 0); };
                c.onerror = function () { db.close(); answer(false); };
              } catch (e) { db.close(); answer(false); }
            };
          } catch (e) { answer(false); }
        };
        if (typeof idb.databases === "function") {
          idb.databases().then(function (list) {
            if (list.some(function (d) { return d && d.name === "nswp-panels"; })) count();
            else answer(false);
          }, count);
        } else count();
      });
    };
    return lookFiles().then(function (files) {
      markHandedOver();
      if (!items.length && !files) return next();
      // Settings first, then saves, then the world's own keys; the smallest first in each; as many as fit.
      var saves = new RegExp(C.saves);
      var rank = function (x) { return x[0].indexOf("nswp:") !== 0 ? 2 : saves.test(x[0]) ? 1 : 0; };
      var size = function (x) { return enc.encode(JSON.stringify(x)).length + 1; };
      items.sort(function (a, b) { return rank(a) - rank(b) || size(a) - size(b); });
      var left = files ? ["files"] : [];
      var kept = [];
      var used = 256;
      items.forEach(function (x) {
        var n = size(x);
        if (used + n <= C.limits.bytes) { kept.push(x); used += n; }
        else { var g = ["settings", "saves", "own"][rank(x)]; if (left.indexOf(g) < 0) left.push(g); }
      });
      var body = enc.encode(JSON.stringify({ v: 1, from: here, items: kept, left: left }));
      var mine, iv = w.crypto.getRandomValues(new Uint8Array(12));
      return subtle.generateKey(CURVE, true, ["deriveBits"])
        .then(function (kp) { mine = kp; return sealKey(kp.privateKey, unb64(k), "encrypt"); })
        .then(function (key) { return Promise.all([subtle.exportKey("raw", mine.publicKey), subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: enc.encode(here + " " + C.to) }, key, body)]); })
        .then(function (both) {
          var pub = new Uint8Array(both[0]), sealed = new Uint8Array(both[1]);
          var box = new Uint8Array(pub.length + iv.length + sealed.length);
          box.set(pub, 0); box.set(iv, pub.length); box.set(sealed, pub.length + iv.length);
          leave(C.to + "/carry/#" + params(Object.assign({ box: b64(box) }, ahead)));
        });
    }).then(null, failed);
  }

  // 4. The new address, given a box: opened with the key it kept, written only where nothing is kept, and on.
  replaceBar();
  var kept = null;
  try { kept = JSON.parse(get(session, C.keyKey) || "null"); } catch (e) {}
  drop(session, C.keyKey);
  if (!kept || !kept.jwk || C.from.indexOf(kept.from) < 0 || !(now - kept.at < C.limits.keyMs) || !subtle) return next();
  var raw;
  try { raw = unb64(p.get("box")); } catch (e) { return next(); }
  if (raw.length < 65 + 12 + 16 || raw.length > C.limits.bytes * 2) return next();
  return subtle.importKey("jwk", kept.jwk, CURVE, false, ["deriveBits"])
    .then(function (secret) { return sealKey(secret, raw.subarray(0, 65), "decrypt"); })
    .then(function (key) { return subtle.decrypt({ name: "AES-GCM", iv: raw.subarray(65, 77), additionalData: enc.encode(kept.from + " " + C.to) }, key, raw.subarray(77)); })
    .then(function (plain) {
      var got = JSON.parse(new TextDecoder().decode(plain));
      if (!got || got.v !== 1 || got.from !== kept.from || !Array.isArray(got.items)) return next();
      got.items.forEach(function (x) {
        if (!Array.isArray(x) || typeof x[0] !== "string" || typeof x[1] !== "string" || leaves(x[0])) return;
        if (get(local, x[0]) === null) set(local, x[0], x[1]);
      });
      var left = (Array.isArray(got.left) ? got.left : []).filter(function (g) { return ["files", "settings", "saves", "own"].indexOf(g) >= 0; });
      set(local, C.carried, JSON.stringify({ from: kept.from, at: now, left: left }));
      next();
    })
    .then(null, failed);
})`;
}
