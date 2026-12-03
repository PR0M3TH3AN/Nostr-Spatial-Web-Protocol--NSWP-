// The kit's plugin as the one file a Tessera release carries (docs/plans/kit-plugin-cut.md, PR 2): a `tar.gz` of
// plugins/bitportal-kit/ with its `plugin.json` at the root (Tessera's spec, §3), written so that the same files always
// make the same bytes, and so the same sha256 (a release's `x`). Anyone can build it again and compare.
//
//   npm run plugin:pack      release/plugin/bitportal-kit-<version>.tar.gz, and beside it its .sha256
//
// In it: `plugin.json`, `README.md` and every skill's files, each in sorted order, with its folders. Not the check's
// own `names-not-kit.json`: that is for this repository's gate, not for an agent.
//
// The same bytes every time: no times (all 0), no owners (0, and no names), modes 0644 for a file and 0755 for a
// folder, plain ustar headers, padded to tar's usual 10240-byte record, and gzip with no file name, no time and no
// system named.
// Nothing is signed, uploaded or published: releasing it to Tessera is the owner's word, after the sites are live on
// that kit, and never in a script.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = join(ROOT, "plugins", "bitportal-kit");
/** What stays in this repository: the gate's own record, not an agent's to read. */
const LEFT_OUT = new Set(["names-not-kit.json"]);

/** The plugin's files to carry, as paths from its folder (with `/`), sorted, and the folders they are in. */
export function pluginEntries(dir = PLUGIN) {
  const files = [];
  const walk = (at) => {
    for (const name of readdirSync(at)) {
      const p = join(at, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const rel = relative(dir, p).split("\\").join("/");
        if (!LEFT_OUT.has(rel) && !name.startsWith(".")) files.push(rel);
      }
    }
  };
  walk(dir);
  files.sort();
  if (!files.includes("plugin.json")) throw new Error(`${dir} has no plugin.json: it isn't a plugin.`);
  const folders = [...new Set(files.flatMap((f) => f.split("/").slice(0, -1).map((_, i, parts) => `${parts.slice(0, i + 1).join("/")}/`)))].sort();
  // Folders before the files in them, then everything in sorted order: the same order on every machine.
  return [...folders.map((path) => ({ path, folder: true })), ...files.map((path) => ({ path, folder: false }))].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** One ustar header for an entry: no time, no owner, a fixed mode. */
function header(path, size, folder) {
  const h = Buffer.alloc(512, 0);
  const name = Buffer.from(path, "utf8");
  let prefix = Buffer.alloc(0);
  let short = name;
  if (name.length > 100) {
    // A long path is split at a slash: up to 155 bytes before it in `prefix`, up to 100 after it in `name`.
    let at = -1;
    for (let i = path.length - 1; i > 0 && at < 0; i--) if (path[i] === "/" && Buffer.byteLength(path.slice(i + 1)) <= 100 && Buffer.byteLength(path.slice(0, i)) <= 155) at = i;
    if (at <= 0) throw new Error(`${path}: too long a path for a plugin's archive.`);
    prefix = Buffer.from(path.slice(0, at), "utf8");
    short = Buffer.from(path.slice(at + 1), "utf8");
  }
  short.copy(h, 0);
  const octal = (n, width) => `${n.toString(8).padStart(width - 1, "0")}\0`;
  h.write(octal(folder ? 0o755 : 0o644, 8), 100, "ascii");
  h.write(octal(0, 8), 108, "ascii"); // owner
  h.write(octal(0, 8), 116, "ascii"); // group
  h.write(octal(size, 12), 124, "ascii");
  h.write(octal(0, 12), 136, "ascii"); // time
  h.write("        ", 148, "ascii"); // the sum's own place, as spaces while it is summed
  h.write(folder ? "5" : "0", 156, "ascii");
  h.write("ustar\0", 257, "ascii");
  h.write("00", 263, "ascii");
  h.write(octal(0, 8), 329, "ascii"); // device, major
  h.write(octal(0, 8), 337, "ascii"); // device, minor
  prefix.copy(h, 345);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return h;
}

/** A tar of entries (`path`, `folder`, and a file's `bytes`), padded to tar's usual record. */
export function tarOf(entries) {
  const parts = [];
  for (const e of entries) {
    const bytes = e.folder ? Buffer.alloc(0) : Buffer.from(e.bytes);
    parts.push(header(e.path, bytes.length, e.folder), bytes);
    if (bytes.length % 512) parts.push(Buffer.alloc(512 - (bytes.length % 512), 0));
  }
  parts.push(Buffer.alloc(1024, 0));
  const tar = Buffer.concat(parts);
  const record = 10240;
  return tar.length % record ? Buffer.concat([tar, Buffer.alloc(record - (tar.length % record), 0)]) : tar;
}

/** The plugin's archive: its bytes, its version and its sha256. The same files always make the same bytes. */
export function packPlugin(dir = PLUGIN) {
  const listed = pluginEntries(dir);
  const version = JSON.parse(readFileSync(join(dir, "plugin.json"), "utf8")).version;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${join(dir, "plugin.json")}: its "version" must be a number like 0.116.0.`);
  const entries = listed.map((e) => (e.folder ? e : { ...e, bytes: readFileSync(join(dir, e.path)) }));
  // gzip writes no file name, and a time of 0 (Node leaves both out); its header's maker byte (the 10th) says which
  // system made it, which would differ between machines, so it says "unknown" (255) on every one. Only the bytes in
  // it decide the bytes out.
  const bytes = gzipSync(tarOf(entries), { level: 9 });
  bytes[9] = 255;
  return { bytes, version, sha256: createHash("sha256").update(bytes).digest("hex"), files: entries.filter((e) => !e.folder).map((e) => e.path) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(ROOT, "release", "plugin");
  const packed = packPlugin();
  mkdirSync(out, { recursive: true });
  const file = join(out, `bitportal-kit-${packed.version}.tar.gz`);
  if (existsSync(file) && !readFileSync(file).equals(packed.bytes)) console.log(`! ${relative(ROOT, file)} was there with other bytes: written again. A version's bytes can't change once it is published on Tessera.`);
  writeFileSync(file, packed.bytes);
  writeFileSync(`${file}.sha256`, `${packed.sha256}  ${relative(out, file)}\n`);
  console.log(`✔ plugin:pack: ${relative(ROOT, file)}, ${packed.bytes.length} bytes, ${packed.files.length} files, sha256 ${packed.sha256}. Nothing is published: releasing it is the owner's word.`);
}
