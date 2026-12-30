// A build that lives in a folder of its own beside a preview, which stays as it is.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** `https://<a preview>/<folder>/`, never on the live Forge: the folder's name. */
export const folderAt = (address) => /^https:\/\/(?!forge\.bitblocks\.network\/)[a-z0-9.-]+\/([a-z0-9-]+)\/$/.exec(address ?? "")?.[1];
/** What only other places need: the maps, their pictures and models. */
const others = ["field-party-07", "places", "bellwater640", "palmbay640-2", "examples", "previews", "posts", "empty-room", "docent", "forge-doors.json", ".well-known"];

/**
 * Most files are asked for beside the page already. The few that are asked for from the top of the site ("/figure-worker.js") are sent to the
 * folder by a first script, for names this build has. Gives the rules its files need, each under the folder: for that preview's
 * vercel.json, after its own. They are written beside the folder too. The page can ask no other site for anything, or tell it anything.
 */
export function beside(out, folder, headers) {
  for (const name of others) rmSync(join(out, name), { recursive: true, force: true });
  const own = [...readdirSync(out), "nswp-build.json"];
  writeFileSync(join(out, "beside.js"), `const own = new Set(${JSON.stringify(own)});
const here = (url) => { const u = new URL(url instanceof Request ? url.url : url, document.baseURI); return u.origin === location.origin && own.has(u.pathname.split("/")[1]) ? new URL("/${folder}" + u.pathname + u.search, u).href : null; };
const { fetch: ask, Worker: Work } = window;
window.fetch = (url, how) => { const at = here(url); return ask(at ? (url instanceof Request ? new Request(at, url) : at) : url, how); };
window.Worker = class extends Work { constructor(url, how) { super(here(url) ?? url, how); } };
`);
  const page = join(out, "index.html"), first = '<script type="module" src="./saving-door.js', html = readFileSync(page, "utf8");
  if (!html.includes(first)) throw Error("The page has no place for its first script.");
  writeFileSync(page, html.replace(first, '<script src="./beside.js"></script>\n' + first));
  // Who may frame it stays as it was: BitPortal does.
  const shut = ({ key, value }) => ({ key, value: key !== "Content-Security-Policy" ? value
    : value.split("; ").map((rule) => rule.startsWith("frame-ancestors") ? rule : rule.split(" ").filter((word) => !/^(https?|wss?):/.test(word)).join(" ")).join("; ") });
  const rules = headers.filter((rule) => !others.includes(rule.source.split("/")[1])).map((rule) => ({ ...rule, headers: rule.headers.map(shut), source: "/" + folder + rule.source }));
  rmSync(join(out, "vercel.json"));
  writeFileSync(join(out, "..", "vercel.json"), JSON.stringify({ headers: rules }, null, 2) + "\n");
  return rules;
}
