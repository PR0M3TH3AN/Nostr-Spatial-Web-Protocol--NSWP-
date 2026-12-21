// Only reviewed projects are contacted. A listing never confers deployment
// authority or chooses an address for the release machine to fetch.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const WORLDS = ["gallery", "grove", "tour", "arcade", "observatory", "workshop", "library", "cathedral"];
const manifest = (url) => new URL("/.well-known/nswp.json", url).href;
export function releaseSites(projects) {
  return [
    ...WORLDS.map((name) => [name, manifest(projects.sites[name].url)]),
    ["starter", manifest(projects.templateDemo.url)],
    ["foundry", manifest(projects.godotDemo.url)],
    ["portal", "https://portal.bitblocks.network/version.json"],
  ];
}

// Separate builds with their own checks and release commands. Keep these
// here even if a world temporarily disappears from the public starter set.
export const separate = [
  ["forge", manifest("https://forge.bitblocks.network")],
  ["playground", manifest("https://playground.bitblocks.network")],
];

export function classify(sites, catalog) {
  const managed = new Set(sites.map(([, url]) => new URL(url).origin));
  const missing = new Set(), independent = new Set();
  for (const address of catalog) {
    const url = new URL(address);
    if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid catalog origin");
    if (managed.has(url.origin)) continue;
    const ours = /(^|\.)(bitblocks|bitportal)\.network$/.test(url.hostname);
    (ours ? missing : independent).add(url.origin);
  }
  return { missing: [...missing].sort(), independent: [...independent].sort() };
}

export function inventory(root, portal, sites) {
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const list = read(join(root, "sites/sites.json"));
  const starter = read(join(portal, "src/starter/starter-set.json"));
  if (!Array.isArray(starter.worlds) || !starter.worlds.length) throw Error("Empty starter catalog");
  const urls = [...Object.values(list.worlds), ...Object.values(list.elsewhere)].map((w) => w.url);
  for (const world of starter.worlds) {
    const addresses = world.tags.filter(([key]) => key === "r").map(([, url]) => url);
    if (!addresses.length) throw Error("Missing starter world address");
    urls.push(...addresses);
  }
  return classify([...sites, ...separate], urls);
}

export async function liveKit(url) {
  try {
    const res = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const version = (await res.json()).kit;
    return typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version) ? version : null;
  } catch {
    return null;
  }
}

export async function verify(sites, kit, read = liveKit) {
  const stale = [];
  for (const [name, url] of sites) {
    const has = await read(url);
    console.log(`  ${has === kit ? "✔" : "✘"}  ${name.padEnd(12)} ${has ? "kit " + has : "version unavailable"}`);
    if (!has || has !== kit) stale.push(name);
  }
  return stale;
}

const here = fileURLToPath(import.meta.url);
if (process.argv[1] === here) {
  const root = join(dirname(here), "..");
  const sites = releaseSites(JSON.parse(readFileSync(join(root, "sites/vercel-projects.json"), "utf8")));
  const kit = /KIT_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "packages/core/src/constants.ts"), "utf8"))?.[1];
  const { missing, independent } = inventory(root, join(root, "../bitportal"), sites);
  console.log("Independently hosted, managed by their publishers:", independent.join(", "));
  if (missing.length) console.error("Assign a release path before rollout:", missing.join(", "));
  const stale = await verify([...sites, ...separate], kit);
  if (stale.length) console.error(`Still to verify on kit ${kit}:`, stale.join(", "));
  if (missing.length || stale.length) process.exitCode = 1;
}
