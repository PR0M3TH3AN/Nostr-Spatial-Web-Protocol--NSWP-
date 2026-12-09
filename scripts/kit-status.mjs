// Which kit is every site on? Asks each one what it was built with and sets it beside the kit in this repo.
//
//   npm run kits            the public sites
//   npm run kits -- --local the copies on the development server (scripts/serve-local.mjs; --at=https://host:port names it)
//
// A world says its kit in its manifest (/.well-known/nswp.json, "kit"). BitPortal says the kit and the BitLogin it
// carries in /version.json. Exits 1 if any site is on another kit than this repo's, or didn't answer: so it can
// stand in front of a deploy, and after one. A world deployed from another repo (the Agent Playground, from
// nswp-agents) is listed with its deploy, and fails this only where it is behind: a release here doesn't deploy it,
// and it sat at 0.130.0 for ten releases with nothing saying so (2026-12-09).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const local = process.argv.includes("--local");
const kit = /KIT_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "packages", "core", "src", "constants.ts"), "utf8"))?.[1];
const projects = JSON.parse(readFileSync(join(root, "sites", "vercel-projects.json"), "utf8"));
const PORTAL = "https://portal.bitblocks.network/";
/** Worlds deployed from another repo: where from, and the command that deploys them there. */
const ELSEWHERE = [{ name: "playground", url: "https://playground.bitblocks.network/", from: "nswp-agents", deploy: "npm run world:deploy -- --go" }];
/** Whether kit `a` is older than kit `b`, by their numbers (a missing or unreadable one is not older). */
const older = (a, b) => {
  const n = (v) => String(v).split(".").map(Number);
  if (typeof a !== "string" || !/^\d+\.\d+\.\d+$/.test(a) || typeof b !== "string") return false;
  const [x, y] = [n(a), n(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};

// A development server's certificate is its own: only its copies are asked without checking it.
if (local) process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const ask = async (url) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
};
/** On a development server, the address a real site is served at there: it says so itself (docs/local-server.md). */
const LOCAL = process.argv.find((a) => a.startsWith("--at="))?.slice(5) ?? "https://192.168.68.84:4300";
const said = local ? await ask(`${LOCAL}/.well-known/nswp-local.json`) : null;
const map = said?.sites ?? said ?? {};
const there = (url) => {
  if (!local) return url;
  const to = map[new URL(url).origin];
  return typeof to === "string" ? `${to.replace(/\/$/, "")}/` : null;
};

const sites = [
  ...Object.entries(projects.sites)
    .filter(([name]) => name !== "airlock")
    .map(([name, s]) => ({ name, url: s.url, world: true })),
  { name: "starter", url: projects.templateDemo.url, world: true },
  // The Godot example, served as a world of its own.
  ...(projects.godotDemo ? [{ name: "foundry", url: projects.godotDemo.url, world: true }] : []),
  { name: "portal", url: PORTAL, world: false },
  ...ELSEWHERE.map((e) => ({ ...e, world: true })),
];
let behind = 0;
const lagging = [];
console.log(`This repo's kit is ${kit}.${local ? " Asking the development server's copies." : ""}\n`);
for (const site of sites) {
  const at = there(site.url);
  if (!at) {
    console.log(`  ?  ${site.name.padEnd(12)} not served on this development server`);
    continue;
  }
  const told = site.world ? await ask(`${at}.well-known/nswp.json`) : await ask(`${at}version.json`);
  const has = told?.kit ?? null;
  const same = has === kit;
  // Deployed from another repo: a failure only where it is behind; otherwise said, with where it is deployed from.
  const late = site.from ? older(has, kit) : !same;
  if (late) behind++;
  if (late && site.from) lagging.push(site);
  const more = !site.world && told?.bitlogin ? `, BitLogin ${String(told.bitlogin).slice(0, 7)}` : "";
  const deploy = site.from ? `   deployed from ${site.from}: ${site.deploy}` : "";
  const mark = same ? "✔" : late ? "✘" : "?";
  console.log(`  ${mark}  ${site.name.padEnd(12)} ${has ? `kit ${has}` : told ? "doesn't say (built before sites said)" : "didn't answer"}${more}   ${new URL(at).host}${deploy}`);
}
const away = lagging.map((s) => ` ${s.name} is behind: deploy it from ${s.from} (${s.deploy}).`).join("");
console.log(behind ? `\n${behind} of ${sites.length} ${behind === 1 ? "is" : "are"} not on this kit. Worlds: npm run build && npm run deploy:sites. The portal and the Starter Home are deployed from their own repos.${away}` : "\nEvery site is on this kit, or (those deployed from another repo) not behind it.");
process.exit(behind ? 1 : 0);
