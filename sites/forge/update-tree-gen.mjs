// node sites/forge/update-tree-gen.mjs /path/to/ProcThreeTree [reviewed commit]
// Read the pinned git objects, never a checkout's editor, dependencies or build scripts.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), dir = join(here,"vendor/tree-gen");
const pin = join(dir,"revision.txt"), catalog = join(here,"src/tree-library.json");
const [repo, commit = readFileSync(pin,"utf8").trim()] = process.argv.slice(2);
if (!repo || !/^[a-f0-9]{40}$/.test(commit)) throw Error("Give a source checkout and a full commit hash.");
const files = new Set();
function copy(name) {
  if(files.has(name)) return;
  if(!/^(src\/[\w/-]+\.js|docs\/phenology\/michigan-phenology\.json|editor\/tree-prompt\/(?:encoder\.js|design\.js|settings\.js|recipe\.js|english\.bin|NOTICE\.md|LICENSE-2\.0\.txt)|LICENSE)$/.test(name)) throw Error(name);
  files.add(name);
  const data = execFileSync("git", ["-C",repo,"show",commit+":"+name], {encoding:name.endsWith(".bin")?null:"utf8",maxBuffer:4000000});
  const path = join(dir,name);
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,data);
  if(name.endsWith(".js")) for(const [,dep] of data.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g))
    copy(relative(dir,resolve(dirname(path),dep)));
}
for(const name of ["grow","lod","leaf-wind","rules","maps","catalog"]) copy("src/"+name+".js");
copy("LICENSE");
for(const file of ["encoder.js","recipe.js","english.bin","NOTICE.md","LICENSE-2.0.txt"])copy("editor/tree-prompt/"+file);
const {phenologyId}=await import(pathToFileURL(join(dir,"src/phenology.js")));
const {speciesCatalog} = await import(pathToFileURL(join(dir,"src/catalog.js")));
const old = existsSync(catalog) ? JSON.parse(readFileSync(catalog,"utf8")) : {rows:[],variants:[]};
const variants = old.variants;
const names = [...new Set([...old.rows.map(r=>r[0]), ...speciesCatalog.map(s=>s.name)])];
const rows = names.map((name,i)=>{
  const s=speciesCatalog.find(s=>s.name===name);
  if(!s) throw Error("Preserve saved species "+name);
  let v=variants.findIndex(set=>set.join()===s.variants.join());
  if(v<0) v=variants.push(s.variants)-1;
  const row=[name,s.kind,Math.round(s.height*100),v];
  if(old.rows[i] && JSON.stringify(old.rows[i])!==JSON.stringify(row)) throw Error("Review changed recipe "+name);
  return row;
});
writeFileSync(join(here,"src/tree-seasons.json"),JSON.stringify(rows.flatMap(([name],i)=>phenologyId(name)?[i]:[]))+"\n");
const manifest=join(dir,"files.txt");
if(existsSync(manifest)) for(const name of readFileSync(manifest,"utf8").trim().split("\n"))
  if(!files.has(name) && /^src\/[\w/-]+\.js$/.test(name)) unlinkSync(join(dir,name));
writeFileSync(manifest,[...files].sort().join("\n")+"\n");
writeFileSync(pin,commit+"\n");
// Append-only model ids and stage counts are part of the saved format.
const index=rows.map(([,kind,,v])=>{
  if(variants[v].length>15)throw Error("New growth stages need a newer reader.");
  return (kind==="tree"?16:0)+variants[v].length;
});
writeFileSync(join(here,"src/tree-index.json"),JSON.stringify(index)+"\n");
writeFileSync(catalog,'{"variants":'+JSON.stringify(variants)+',"rows":[\n'+rows.map(r=>JSON.stringify(r)).join(",\n")+"\n]}\n");
console.log(commit,files.size,rows.length);
