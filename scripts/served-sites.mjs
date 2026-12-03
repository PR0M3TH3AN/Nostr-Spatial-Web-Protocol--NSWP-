// Which sites `serve-local.mjs` serves (docs/backlog/serve-your-own-world-locally.md): our own (BitPortal, the seven
// worlds, the template, the Foundry, two demos), and with `--site <folder>` a builder's own built worlds instead, so
// they can be tried on their own phone and headset before they are online.
//
// A builder's world is a built folder (`dist/`) with its `world.json` beside it, as the world template lays one out.
// It is served under the content rules its own build wrote there (`vercel.json`; fleet rule 17), and never under looser
// ones: a folder without them is refused, as is one with no page.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** A world's settings file, read, or null. */
function settings(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * A world's real address, from its settings: the template's `{ "world": { "url" } }` or a site's own top-level `url`.
 * "" where it has none worth following (not https, or an example address).
 */
export function realOrigin(file) {
  const s = settings(file);
  try {
    const u = new URL(s?.world?.url ?? s?.url);
    return u.protocol === "https:" && !/(^|\.)example(\.|$)/.test(u.hostname) ? u.origin : "";
  } catch {
    return "";
  }
}

/** What a world is called, from its settings (either shape), or its folder's name. */
export function worldTitle(file, otherwise) {
  const s = settings(file);
  const title = s?.world?.title ?? s?.title;
  return typeof title === "string" && title.trim() ? title.trim() : otherwise;
}

/**
 * The sites to serve, each `[name, dist, note, real, headers?]`, and what was refused and why. `argv` as given to the
 * script: each `--site <folder>` is a builder's world, resolved from `cwd`. With any, only those are served, unless
 * `--all` says ours too.
 */
export function servedSites(argv, root, cwd = process.cwd()) {
  const ours = [
    ["BitPortal", join(root, "..", "bitportal", "dist"), "/walk/ is the room, / the list", "https://portal.bitblocks.network"],
    ...["gallery", "grove", "tour", "arcade", "observatory", "workshop", "library"].map((name) => [`The ${name[0].toUpperCase()}${name.slice(1)}`, join(root, "sites", name, "dist"), "", realOrigin(join(root, "sites", name, "world.json"))]),
    ["The world template", join(root, "..", "nswp-world-template", "dist"), "", realOrigin(join(root, "..", "nswp-world-template", "world.json"))],
    ["The Foundry (made in Godot)", join(root, "engines", "godot", "dist"), "about 40 MB to load", "https://foundry.bitblocks.network"],
    // Not a world: a plain website that signs in by the window, to try what that is like (docs/plans/signin-demo).
    ["Notebook, a flat demo of signing in", join(root, "docs", "plans", "signin-demo", "dist"), "needs https; build it with node docs/plans/signin-demo/build.mjs", ""],
    // BitLogin's own site: the sign-in address Notebook asks. Its headers are written beside its packages, not in its build.
    ["BitLogin's own site", join(root, "..", "bitlogin", "packages", "demo", "dist"), "the sign-in address; build it with npm run build:demo in bitlogin", "https://bitlogin.network", join(root, "..", "bitlogin", "vercel.json")],
  ];
  const given = argv.flatMap((a, i) => (a === "--site" ? [argv[i + 1]] : a.startsWith("--site=") ? [a.slice("--site=".length)] : []));
  const refused = [];
  const theirs = [];
  for (const raw of given) {
    if (!raw || raw.startsWith("--")) {
      refused.push("--site needs a folder after it: a world's built dist/, with its world.json beside it.");
      continue;
    }
    const dist = resolve(cwd, raw);
    if (!existsSync(dist) || !statSync(dist).isDirectory()) refused.push(`${raw}: no such folder.`);
    else if (!existsSync(join(dist, "index.html"))) refused.push(`${raw}: no index.html in it. Give the world's built folder (dist/), after npm run build.`);
    else if (!existsSync(join(dist, "vercel.json"))) refused.push(`${raw}: no vercel.json in it, so no content rules of its own to serve it under. Build it again (npm run build): the template's build writes them, and a world is never served under looser rules than its own.`);
    else {
      const file = join(dirname(dist), "world.json");
      theirs.push([worldTitle(file, raw), dist, "yours", realOrigin(file)]);
    }
  }
  return { sites: theirs.length && !argv.includes("--all") ? theirs : [...theirs, ...ours], refused };
}
