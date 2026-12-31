// Build support and local staging only. No publication.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { address, isolate, routeAssets } from "./x10-door.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
export function prepareX10(folder, headers) {
  const path = join(folder,"index.html"), html = readFileSync(path,"utf8");
  const scripts = /<script type="module" src="\.\/saving-door\.js\?v=[a-f0-9]+"><\/script>\s*<script type="module" src="(\.\/app\.js\?v=[a-f0-9]+)"><\/script>/;
  const entry = scripts.exec(html)?.[1];
  if (!entry || html.match(/<script/g)?.length !== 2) throw Error("Unexpected X10 entry point");
  const files = [...readdirSync(folder),"nswp-build.json"];
  writeFileSync(join(folder,"x10-door.js"), `if(location.origin+location.pathname!==${JSON.stringify(address)})throw Error("Open the X10 visit on the Forge.");
(${isolate})(globalThis);
(${routeAssets})(globalThis,${JSON.stringify(files)});
await import(${JSON.stringify(entry)});
`);
  writeFileSync(path,html.replace(scripts,'<script type="module" src="./x10-door.js"></script>'));
  const scoped = headers.map(rule => ({ ...rule, source:"/x10" + rule.source }));
  writeFileSync(join(folder,"..","vercel.json"),JSON.stringify({headers:scoped},null,2)+"\n");
  return scoped;
}

function files(root, prefix = "") {
  return readdirSync(join(root,prefix),{withFileTypes:true}).flatMap(entry => {
    const name = join(prefix,entry.name);
    if (entry.isDirectory()) return files(root,name);
    if (!entry.isFile()) throw Error("Refusing a link or special file at "+name);
    return [name];
  }).sort();
}
const below = (child,root) => child === root || child.startsWith(root+"/");
export function joinX10(liveStage, x10Folder, output) {
  const live = realpathSync(liveStage), x10 = realpathSync(x10Folder);
  const out = join(realpathSync(dirname(resolve(output))),resolve(output).split("/").at(-1));
  if (existsSync(out) || below(out,live) || below(out,x10) || below(live,x10) || below(x10,live)) throw Error("Use separate inputs and a new output folder.");
  if (existsSync(join(live,"x10"))) throw Error("Live already has x10");
  const previous = files(live), extra = files(x10);
  const config = join(live,"vercel.json"), rules = join(x10,"..","vercel.json");
  if (!lstatSync(rules).isFile()) throw Error("Expected X10 header file");
  const base = read(config), add = read(rules);
  assert.deepEqual(Object.keys(add),["headers"]);
  const scoped = source => source === "/x10/(.*)" || /^\/x10\/(chunks|walls)\/\([A-Za-z0-9_\\.|-]+\)$/.test(source);
  if (!Array.isArray(base.headers) || !Array.isArray(add.headers) || add.headers[0]?.source !== "/x10/(.*)" ||
      add.headers.some(r => !scoped(r.source) || r.source.includes("..") || !Array.isArray(r.headers)))
    throw Error("Expected only rules under /x10/");
  if (extra.some(n => /(^|\/)vercel\.json$|^items\/|\.html$/i.test(n) && n !== "index.html") ||
      !["index.html","x10-door.js","app.js","tour-guard.json","nswp-build.json"].every(n=>extra.includes(n)) ||
      !readFileSync(join(x10,"x10-door.js"),"utf8").includes(address) ||
      !readFileSync(join(x10,"index.html"),"utf8").includes('src="./x10-door.js"')) throw Error("Expected a dedicated X10 build");
  mkdirSync(out);
  function copy(source,target,names) {
    for (const file of names) {
      const to = join(target,file);
      mkdirSync(dirname(to), {recursive:true});
      copyFileSync(join(source,file),to);
    }
  }
  copy(live,out,previous);
  copy(x10,join(out,"x10"),extra);
  const merged = {...base, headers:[...base.headers,...add.headers]};
  writeFileSync(join(out,"vercel.json"),JSON.stringify(merged,null,2)+"\n");
  assert.deepEqual(files(out),[...previous,...extra.map(n=>"x10/"+n)].sort());
  for (const file of previous) {
    if (file === "vercel.json") continue;
    if (!readFileSync(join(live,file)).equals(readFileSync(join(out,file)))) throw Error("Changed live file "+file);
  }
  const after = read(join(out,"vercel.json"));
  assert.deepEqual(after,merged);
  assert.deepEqual({...after,headers:after.headers.slice(0,base.headers.length)},read(config));
  return { live:previous.length-1, x10:extra.length, addedHeaders:add.headers.length };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 5) throw Error("Expected <live stage> <x10 folder> <out>");
  console.log(joinX10(...process.argv.slice(2)));
}
