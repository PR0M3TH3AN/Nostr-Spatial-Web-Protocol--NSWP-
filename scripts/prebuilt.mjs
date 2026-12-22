// Vercel is sent only what we built (the owner, 2026-12-15: "lets make that a blanket rule. We should always build
// the sites ourselves. And send vercel only the publish version."). Every deploy here is prebuilt: the site's own
// built folder is laid out as Vercel's Build Output (`vercel build`, run on this machine, offline), and that output is
// uploaded (`vercel deploy --prebuilt`), so Vercel runs no build and bills no build minutes. Before this, each
// `vercel deploy <dist>` started a build on Vercel that only copied the folder: about 416 build minutes a cycle for
// each world, and $33.98 of the $40.04 that stopped every project on 2026-12-15.
//
// The content rules are the build's own, as before: `vercel build` turns the folder's vercel.json into the output's
// routes exactly as Vercel's own static build does (the same builder, @vercel/static), and `headersKept` checks that
// every header and redirect the folder's vercel.json names is in those routes before anything is uploaded, and
// `filesKept` that every file of the folder is in the output.
//
//   const stage = prebuild(dist, { orgId, projectId });     // a folder of its own, with .vercel/output in it
//   const url = deployPrebuilt(stage, { prod: true });       // the deployment's address
//
// Never run to look at it: deploying is the owner's word, each time (docs/release.md).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

/**
 * The project's settings for a folder that is already the site: nothing to install, nothing to build, served from its
 * root. Written into the stage's .vercel/project.json, so `vercel build` asks Vercel for nothing.
 */
export const STATIC_SETTINGS = Object.freeze({ framework: null, buildCommand: null, installCommand: null, outputDirectory: null, devCommand: null, rootDirectory: null, commandForIgnoringBuildStep: null });

const sameHeaders = (a, b) => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/**
 * What of a site's vercel.json the Build Output's routes would lose: each `headers` entry's headers, as one route's
 * headers, and each redirect's destination, as a route's Location. Empty when nothing is lost.
 */
export function headersKept(vercelJson, outputConfig) {
  const lost = [];
  const routes = Array.isArray(outputConfig?.routes) ? outputConfig.routes : [];
  for (const h of vercelJson?.headers ?? []) {
    const want = Object.fromEntries((h.headers ?? []).map(({ key, value }) => [key, value]));
    if (!routes.some((r) => r.headers && !r.status && sameHeaders(r.headers, want))) lost.push(`headers for ${h.source}`);
  }
  for (const r of vercelJson?.redirects ?? []) {
    const status = r.statusCode ?? (r.permanent === false ? 307 : r.permanent ? 308 : 307);
    if (!routes.some((x) => x.status === status && typeof x.headers?.Location === "string" && x.headers.Location.startsWith(r.destination.replace(/\$\d.*$/, "")))) lost.push(`redirect from ${r.source}`);
  }
  // Routing the output keeps by Vercel's own rules (BitPortal's clean addresses, its trailing slash, a rewrite): known.
  const keys = Object.keys(vercelJson ?? {}).filter((k) => !["headers", "redirects", "rewrites", "cleanUrls", "trailingSlash", "$schema"].includes(k));
  for (const k of keys) lost.push(`"${k}" in vercel.json, which this check doesn't know: look at the output's routes before deploying`);
  return lost;
}

/** Every file under `dir`, by its path from `dir`, leaving out a .vercel folder. */
const filesUnder = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === ".vercel" ? [] : e.isDirectory() ? filesUnder(join(dir, e.name), base) : [relative(base, join(dir, e.name))]));

/**
 * The files of a site's folder that its Build Output doesn't carry: each one would be missing once deployed. Its
 * vercel.json is no file of the site's (it becomes the routes, which `headersKept` checks). Empty when all are there.
 * (BitPortal's lines, tried against its build, 2026-12-15.)
 */
export function filesKept(dist, outputStatic) {
  const sent = new Set(existsSync(outputStatic) ? filesUnder(outputStatic) : []);
  return filesUnder(dist).filter((f) => f !== "vercel.json" && !sent.has(f));
}

/** `limit` ms, if given: past it the command is stopped outright, and the error's `code` is ETIMEDOUT. */
const run = (cmd, args, cwd, env, limit) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env }, ...(limit ? { timeout: limit, killSignal: "SIGKILL" } : {}) });

/**
 * A built site laid out as Vercel's Build Output, in a folder of its own (the site's folder is left as it is). `prod`
 * is the target it is for: a production deploy needs output built for production, a preview one for preview.
 * Throws where the output would lose any of the folder's content rules.
 */
export function prebuild(dist, { orgId, projectId, prod = true, into } = {}) {
  if (!existsSync(join(dist, "index.html"))) throw new Error(`${dist} has no index.html: build it first`);
  if (!orgId || !projectId) throw new Error("prebuild: which Vercel team and project it is for (orgId, projectId)");
  const stage = into ?? mkdtempSync(join(tmpdir(), "nswp-prebuilt-"));
  cpSync(dist, stage, { recursive: true, filter: (from) => !/[\\/]\.vercel([\\/]|$)/.test(from.slice(dist.length)) });
  mkdirSync(join(stage, ".vercel"), { recursive: true });
  writeFileSync(join(stage, ".vercel", "project.json"), JSON.stringify({ orgId, projectId, settings: STATIC_SETTINGS }));
  const env = { VERCEL_ORG_ID: orgId, VERCEL_PROJECT_ID: projectId };
  run("vercel", ["build", ...(prod ? ["--prod"] : []), "--yes"], stage, env);
  const config = JSON.parse(readFileSync(join(stage, ".vercel", "output", "config.json"), "utf8"));
  const rules = existsSync(join(dist, "vercel.json")) ? JSON.parse(readFileSync(join(dist, "vercel.json"), "utf8")) : {};
  const lost = headersKept(rules, config);
  if (lost.length) throw new Error(`The Build Output for ${dist} would lose some of its content rules, and is not to be deployed:\n  ${lost.join("\n  ")}`);
  const missing = filesKept(dist, join(stage, ".vercel", "output", "static"));
  if (missing.length) throw new Error(`The Build Output for ${dist} is missing ${missing.length} of its files, and is not to be deployed:\n  ${missing.slice(0, 10).join("\n  ")}${missing.length > 10 ? `\n  and ${missing.length - 10} more` : ""}`);
  return stage;
}

/**
 * How long `vercel deploy --prebuilt` is waited for, and how Vercel is asked after it (ms; `asks` is a count). The command
 * sometimes never comes back although its deployment is live: on 2026-12-22 it hung for four minutes after Arcade's
 * was READY, and a release of eleven sites stood still behind it.
 */
export const DEPLOY_WAITS = Object.freeze({ command: 100_000, asks: 6, ask: 20_000, between: 5_000 });

/** The name each deployment carries its own mark under (`--meta`), so that ours is never taken for another. */
const MARK = "nswpDeploy";

/**
 * What Vercel's list says of the deployment marked `mark`: `{ url }` once it is live, else `{ why }`, and `over` where
 * asking again won't change it. Live is the project's newest deployment, READY and, in production, PROMOTED too.
 */
export function deployedAs(list, mark, { prod = true } = {}) {
  const newest = Array.isArray(list?.deployments) ? list.deployments[0] : undefined;
  if (newest?.meta?.[MARK] !== mark) return { why: "the project's newest deployment on Vercel isn't this one" };
  const state = newest.readyState ?? newest.state;
  if (state === "ERROR" || state === "CANCELED") return { why: `Vercel says it is ${state}`, over: true };
  if (state !== "READY") return { why: `Vercel says it is still ${state}` };
  if (prod && newest.readySubstate !== "PROMOTED") return { why: `Vercel says it is READY but ${newest.readySubstate ?? "not PROMOTED"}` };
  return newest.url ? { url: `https://${newest.url}` } : { why: "Vercel gave no address for it" };
}

/**
 * Upload a stage made by `prebuild`: Vercel builds nothing. Returns the deployment's address. Where the command hasn't
 * come back in time, Vercel itself is asked, and only this very deployment, live, is taken for an answer.
 */
export function deployPrebuilt(stage, { prod = true, waits = DEPLOY_WAITS } = {}) {
  const project = JSON.parse(readFileSync(join(stage, ".vercel", "project.json"), "utf8"));
  const env = { VERCEL_ORG_ID: project.orgId, VERCEL_PROJECT_ID: project.projectId };
  const mark = randomUUID();
  let hung;
  try {
    const out = run("vercel", ["deploy", "--prebuilt", ...(prod ? ["--prod"] : []), "--yes", "--meta", `${MARK}=${mark}`], stage, env, waits.command);
    // Plain words from a person's shell, JSON when the CLI sees an agent: either way, the last https address in it.
    return out.match(/https:\/\/[^\s"',]+/g)?.pop() ?? out.trim();
  } catch (err) {
    if (err.code !== "ETIMEDOUT") throw err;
    hung = err;
  }
  const late = `\`vercel deploy --prebuilt\` hadn't come back after ${Math.round(waits.command / 1000)} s`;
  let found = { why: "Vercel wasn't asked" };
  for (let ask = 0; ask < waits.asks && !found.url && !found.over; ask++) {
    if (ask) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waits.between);
    try {
      found = deployedAs(JSON.parse(run("vercel", ["api", `/v6/deployments?projectId=${project.projectId}&teamId=${project.orgId}${prod ? "&target=production" : ""}&limit=1`], stage, env, waits.ask)), mark, { prod });
    } catch (err) {
      found = { why: `Vercel couldn't be asked (${String(err.message).split("\n")[0].slice(0, 120)})` };
    }
  }
  if (!found.url) throw new Error(`${late}, and it isn't live: ${found.why}.${hung.stderr ? `\n${String(hung.stderr).trim().slice(-1000)}` : ""}`, { cause: hung });
  console.warn(`  (${late}, but Vercel says this deployment is live: going on)`);
  return found.url;
}
