#!/usr/bin/env node
// Run from the release checkout. No fetch, index refresh, checkout or execution of another tree's code.
import { parseSync } from "rolldown/utils";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const paths = ["sites/forge/src", ":(glob)packages/*/src/**"];
const short = name => createHash("sha256").update(name).digest("hex").slice(0,12);
const run = promisify(execFile);
async function git(cwd, ...args) {
  return (await run("git",args,{cwd,encoding:"utf8",maxBuffer:128<<20,
    env:{...process.env,GIT_OPTIONAL_LOCKS:"0",GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0"}})).stdout;
}
const files = async (cwd,...args) => (await git(cwd,"ls-files","-z",...args,"--",...paths)).split("\0").filter(Boolean);
function source(cwd,file) {
  const path = join(cwd,file);
  if(!lstatSync(path,{throwIfNoEntry:false})?.isFile()) return "";
  const data = readFileSync(path,"utf8");
  return data.includes("\0") ? "" : data;
}
const lineKey = s => s.trim();
export function missingLines(diff, release) {
  const missing = new Map();
  let file;
  for (const line of diff.split("\n")) {
    if(line.startsWith("diff --git ")) file = undefined;
    if(!file && line.startsWith("+++ ")) {
      file = line.slice(4).trimEnd().replace(/^b\//,"");
      continue;
    }
    if(!file || line[0]!=="+") continue;
    const key = lineKey(line.slice(1));
    if(!key || release.has(key)) continue;
    if(!missing.has(file)) missing.set(file,new Set());
    missing.get(file).add(key);
  }
  return missing;
}
export async function branches() {
  const release = new Set((await git(root,"grep","--threads=1","-h","-I","-e",".","HEAD","--",...paths)).split("\n").map(lineKey));
  const tips = new Map(), result = [];
  for(const row of (await git(root,"for-each-ref","--no-merged=HEAD","--format=%(objectname) %(refname)","refs/heads","refs/remotes/origin")).trim().split("\n")) {
    if(!row) continue;
    const [tip, ref] = row.split(" ");
    if(!tips.has(tip)) tips.set(tip,[]);
    tips.get(tip).push(ref.replace(/^refs\/(heads|remotes)\//,""));
  }
  const diff = (cwd,rev) => git(cwd,"diff","--src-prefix=a/","--dst-prefix=b/","--no-ext-diff","--no-textconv","--no-renames","--no-color","-U0",rev,"--",...paths);
  function note(names, changes) {
    if(!changes.size) return;
    const lines = [...changes.values()].flatMap(set=>[...set]).sort();
    result.push({id:names[0].startsWith("pending/") ? short(names[0]) : short(JSON.stringify(lines)),names,files:[...changes.keys()],count:lines.length});
  }
  for(const [tip,names] of tips) {
    const patch = await diff(root,"HEAD..."+tip).catch(error=>{
      if(!error.stderr?.includes("no merge base")) throw error;
      return diff(root,"4b825dc642cb6eb9a060e54bf8d69288fbee4904.."+tip);
    });
    note(names,missingLines(patch,release));
  }
  for(const entry of (await git(root,"worktree","list","--porcelain","-z")).split("\0\0")) {
    if(!entry) continue;
    const [where,...fields] = entry.split("\0");
    const cwd = where.slice(9);
    if(fields.includes("bare")) continue;
    const name = fields.find(f=>f.startsWith("branch "))?.slice("branch refs/heads/".length) ?? fields[0];
    const changes = missingLines(await diff(cwd,"HEAD"),release);
    for(const file of await files(cwd,"--others","--exclude-standard")) {
      const lines = source(cwd,file).split("\n").map(lineKey).filter(k=>k&&!release.has(k));
      if(lines.length) changes.set(file,new Set(lines));
    }
    note(["pending/"+name],changes);
  }
  return result;
}

const forge = join(root,"sites/forge");
const read = path => readFileSync(join(forge,path),"utf8");
function parse(file,text) {
  const {program,errors} = parseSync(file,text);
  if(errors.length) throw Error("Cannot read "+file+" "+errors[0].message);
  return program;
}
const matches = (text,pattern) => [...text.matchAll(pattern)].map(m=>m[1]);
const quoted = s => matches(s,/["']([^"'\n]+)["']/g);
function walk(node,visit,parent) {
  visit(node,parent);
  for(const value of Object.values(node)) {
    if(Array.isArray(value)) {
      for(const child of value) if(child?.type) walk(child,visit,node);
    } else if(value?.type) walk(value,visit,node);
  }
}

// Inspect the build, never import it (importing it would erase dist). Negative
// options leave their features on unless the release explicitly turns them off.
export function switches(build, args) {
  const flags = new Map();
  walk(parse("build.mjs",build), (node,parent)=>{
    if(node.type!=="CallExpression" || build.slice(node.callee.start,node.callee.end)!=="process.argv.includes") return;
    const [arg] = node.arguments;
    if(typeof arg?.value!=="string") throw Error("Unrecognized build option");
    if(!flags.has(arg.value)) flags.set(arg.value,parent.type==="UnaryExpression" && parent.operator==="!");
  });
  if(!flags.size) throw Error("No build switches found");
  const on = new Set(args);
  for(const arg of on) if(!flags.has(arg)) throw Error("Unknown release option "+arg);
  if(on.has("--preview")) on.delete("--studio-select");
  if(!on.has("--library")) {
    on.delete("--library-furniture");
    on.delete("--library-destination");
  }
  if(!on.has("--preview") && !on.has("--fittings")) {
    on.delete("--store");
    on.delete("--studio-repeat");
  }
  for(const key of matches(build,/process\.env\.(\w+)/g)) {
    if(key==="NSWP_MINIFY" ? process.env[key]==="0" : process.env[key]!=="1") flags.set(key,false);
  }
  return [...flags].filter(([flag,negative])=>on.has(flag)===negative).map(([flag])=>flag);
}

// Only read declarations. No edits, builds, asset loading or browser globals.
function definitions(text) {
  const declarations = new Map();
  for(const item of parse("src.ts",text).body) {
    const s = item.type==="ExportNamedDeclaration" ? item.declaration : item;
    if(s?.type==="VariableDeclaration")
      for(const d of s.declarations) if(d.init) declarations.set(d.id.name,{node:d.init,text:text.slice(d.init.start,d.init.end)});
  }
  return declarations;
}
function keys(defs,name) {
  let node = defs.get(name)?.node;
  if(!node) throw Error("Missing registry "+name);
  while(["TSSatisfiesExpression","TSAsExpression","ParenthesizedExpression"].includes(node.type)) node=node.expression;
  if(node.type!=="ObjectExpression") throw Error("Check registry "+name);
  return node.properties.flatMap(p=>p.type==="SpreadElement" ? keys(defs,p.argument.name) : [p.key.name??p.key.value]);
}
function registry(defs,name) {
  const text = defs.get(name)?.text;
  if(!text) throw Error("Missing registry "+name);
  return text;
}

export function models(src, args) {
  const all = new Map(), cards = new Set(), furniture = new Map();
  for(const [file,text] of src) {
    if(file.startsWith("furniture-")) for(const [k,v] of definitions(text)) furniture.set(k,v);
    if(/const model:\s*Model\s*=/.test(text) && /putModel\(undefined,\s*model,/.test(text))
      all.set(file+":model","model");
    // Stand-alone ready models, including ones used only by a sample world.
    for(const id of matches(text,/^export\s+(?:const|function)\s+(\w+)\s*(?:\(\s*\)\s*:\s*Model\s*\{|:\s*Model\s*=|=\s*(?:joinery\(|\(\s*\)\s*:\s*Model\s*=>))/gm)) {
      if(id!=="blank" && id!=="vanStandIn") all.set(file+":"+id,id);
    }
  }
  const library = src.get("library-models.ts"), list = src.get("library-list.ts");
  const small = registry(definitions(library),"small");
  const words = new Set(keys(definitions(src.get("store-shelf.ts")),"words"));
  const visible = args.has("--library") && /for\s*\(const piece of pieces\(\)\)\s*add\("Models"/.test(list);
  const full = visible && args.has("--library-furniture") && /(?:shelf|libraryStock)\(\)\.map/.test(read("store-pictures.mjs")) &&
    /onShelf\.map/.test(library) && /\bshelved\(\)/.test(library);
  for(const id of keys(furniture,"furnitureModels")) {
    all.set("furniture:"+id,id);
    if(full && words.has(id)) cards.add("furniture:"+id);
  }
  if(visible && (!full || !/:\s*small\b/.test(library)) && /\bsmall\b/.test(registry(definitions(library),"pieces"))) {
    for(const id of matches(small,/load:\s*(?:\(\)\s*=>\s*)?(\w+)/g))
      for(const [key,name] of all) if(!key.startsWith("furniture:") && id===name) cards.add(key);
  }
  all.set("vehicle:van","van");
  if(visible && args.has("--survey-van") && /\bvehicles\(\)/.test(library) && /id:\s*"van"/.test(library)) cards.add("vehicle:van");
  const characters = definitions(src.get("character-level-data.ts"));
  const limit = registry(characters,"chrLevelCards").match(/chrPeople\.slice\(0,.*?\?(\d+):(\d+)\)/);
  const count = limit ? Math.max(Number(limit[1]),Number(limit[2])) : 0;
  const people = quoted(registry(characters,"chrPeople"));
  const figures = keys(definitions(src.get("figure-index.ts")),"bindings");
  [...new Set([...people,...figures])].forEach((id,i)=>{
    const key="character:"+short(id);
    all.set(key,id);
    if(visible && args.has("--cast") && i<count && /for \(const who of chrPeople\)/.test(list) && list.includes('add("Characters"')) cards.add(key);
  });
  return [...all.keys()].filter(key=>!cards.has(key));
}

// Check registration, not whether a gesture feels right. The same native
// buttons serve mouse and touch. The wrist filters and dispatches separately.
export function tools(src,args) {
  const gaps = new Map();
  function check(id, mouse, touch, headset, agent) {
    const missing = Object.entries({mouse,touch,headset,agent}).filter(([,v])=>!v).map(([k])=>k);
    if(missing.length) gaps.set(id,missing);
  }
  const bar = src.get("toolbar.ts"), wrist = src.get("wrist.ts"), workshop = src.get("workshop.ts");
  const workspace = definitions(src.get("workspace.ts"));
  const rail = registry(workspace,"railGroups");
  const names = new Set(quoted(rail.replace(/\[\s*"[^"]+"\s*,\s*\[/g,"[")));
  const buttons = new Set(matches(bar,/\bbutton\(\s*"([^"]+)"/g));
  for(const group of matches(bar,/for\s*\(const name of (\[[^\]]+\]) as const\)\s*\{\s*button\(name,/g))
    for(const name of quoted(group)) buttons.add(name);
  const icons = new Set(keys(definitions(src.get("tool-icons.ts")),"toolPaths"));
  const excluded = quoted(wrist.match(/keys\.filter\(\w+\s*=>\s*!(\[[^\]]+\])/ )?.[1]??"");
  const actions = new Set(matches(wrist,/name\s*===\s*"([^"]+)"/g));
  const buildTools = new Set(matches(src.get("tools.ts"),/\btool\("([^"]+)"/g));
  const kinds = quoted(registry(definitions(workshop),"kinds"));
  const commands = new Set(matches(workshop,/\bname:\s*"([^"]+)"/g));
  if(workshop.includes("particleEditor.open ? effectCommands") && !args.has("--no-particles") && /name:\s*"effect"/.test(src.get("effect-list.ts"))) commands.add("effect");
  if(workshop.includes("...chrLevelCommands") && args.has("--cast") && /name:\s*"cast"/.test(src.get("character-level-edit.ts"))) commands.add("cast");
  const types = (file,type) => quoted(src.get(file).match(new RegExp("type "+type+"\\s*=([^;]+)"))?.[1]??"");
  const aliases = {zone:"Volumes",effect:"Particles",decal:"Decal",sign:"Signs",spawn:"Entities",land:"Raise"};
  for(const id of [...types("voxel/studio.ts","Brush"),...types("blockout.ts","Tool"),...buildTools])
    names.add(aliases[id]??id[0].toUpperCase()+id.slice(1));
  const via = {Characters:"cast",Particles:"effect",Signs:"sign",Select:"look",Clear:"none"};
  for(const name of names) {
    const k = name.toLowerCase(), command = via[name]??k;
    const entry = name==="Decal" ? "Entities" : name;
    const registered = quoted(rail).includes(entry) && icons.has(entry) &&
      (name!=="Decal" || src.get("tools.ts").includes('id:"fg-decal"'));
    const flat = registered && buttons.has(entry) && bar.includes("el.onclick") && bar.includes("toolRail(");
    const arm = registered && wrist.includes("...railGroups") && !excluded.includes(name) &&
      (actions.has(entry) || (k!=="light" && buildTools.has(k) && wrist.includes('"fg-build-" + name.toLowerCase()')));
    const agent = commands.has(command) || (commands.has("build") && kinds.includes(command));
    check("world:"+name,flat,flat,arm,agent);
  }

  const handles = src.get("transform-handles.ts"), transform = src.get("transform-toolbar.ts");
  for(const id of types("transform-handles.ts","TransformTool")) {
    const live = quoted(registry(definitions(handles),"transformTools")).includes(id);
    const flat = live && transform.includes("transformTools.map");
    const field = {move:"x",rotate:"turn",scale:"size"}[id];
    check("transform:"+id,flat,flat,live && wrist.includes('id.startsWith("fg-grip-")') && src.get("tools.ts").includes('"fg-grip-"+tool'),
      !!field && commands.has("build") && workshop.includes(field+": { on:"));
  }
  const cast = src.get("character-level.ts");
  for(const id of types("character-level.ts","ChrTool")) {
    const flat = buttons.has("Characters") && cast.includes('id:"fg-cast-open"') && cast.slice(cast.indexOf("class ")).includes('"'+id+'"');
    const arm = actions.has("Characters") && cast.includes('"'+id+'"');
    check("cast:"+id,flat,flat,arm,commands.has("cast") && ["choose","place","move","ring"].includes(id));
  }
  const studio = definitions(src.get("studio-layout.ts")), bench = src.get("studio-bench.ts");
  const shell = src.get("studio-shell.ts").includes("run(t.id)");
  const meshPage = wrist.includes("^fg-studio-mesh-");
  const edits = args.has("--studio-select") && workshop.includes("...studioCommands")
    ? quoted(registry(definitions(src.get("studio-select-commands.ts")),"actions")) : [];
  const plans = new Set();
  for(const group of ["shapes","objects","combine","mesh"])
    for(const id of matches(registry(studio,group),/\[\s*"([^"]+)"\s*,/g)) plans.add(id);
  const ids = new Set(plans);
  for(const form of quoted(registry(definitions(src.get("studio-model.ts")),"forms"))) ids.add("new-"+form);
  for(const id of ids) {
    const flat = shell && plans.has(id);
    const arm = id.startsWith("new-") ? bench.includes("fg-studio-shape-") :
      id.startsWith("mesh-") ? meshPage :
      id.startsWith("solid-") ? wrist.includes("^fg-studio-solid-") :
      id.startsWith("group-") ? wrist.includes("^fg-studio-group-") && !bench.split('button("'+id+'"')[1]?.split("\n")[0].includes("wrist()") :
      bench.includes('"'+id+'"');
    check("studio:"+id,flat,flat,arm,id.startsWith("mesh-") && edits.includes(id.slice(5).toLowerCase()));
  }
  const words = keys(definitions(src.get("mesh-panel.ts")),"words");
  for(const id of new Set([...words,...types("mesh-hands.ts","Tool")])) {
    const flat = words.includes(id) && src.get("mesh-bench.ts").includes("pointerId");
    check("clay:"+id,flat,flat,words.includes(id) && meshPage,commands.has("clay_"+id));
  }
  return gaps;
}

export async function inventory(options) {
  const args = new Set(options);
  const findings = new Map();
  const flags = switches(read("build.mjs"),args);
  for(const flag of flags) findings.set("switch:"+flag,"closed");
  for(const flag of ["--library-furniture","--studio-select"]) if(flags.includes(flag)) args.delete(flag);
  const src = new Map();
  const paths = (await git(root,"ls-files","--cached","--others","--exclude-standard","-z","--","sites/forge")).split("\0");
  for(const file of paths) {
    if(file.startsWith("sites/forge/src/") && file.endsWith(".ts")) src.set(file.slice(16),source(root,file));
    if(/\.(?:forge-model\.json|glb|gltf|obj|fbx)$/i.test(file) && !file.includes("/test/"))
      findings.set("model:file:"+short(file),"no card");
  }
  for(const model of models(src,args)) findings.set("model:"+model,"no card");
  for(const [tool,missing] of tools(src,args)) findings.set("tool:"+tool,missing.join(", "));
  return findings;
}

// A source may exist on several branches. The same missing text has one
// fingerprint even after a cherry-pick. Pending edits follow the worktree's
// branch until committed. No machine paths or private refs go in the ledger.
const external = key => /^(branch|work):/.test(key);
export function review(rows, found, update, fast=false) {
  const errors = [], seen = new Set();
  if(!Number.isSafeInteger(update) || update<1) throw Error("Expected a release number");
  for(const p of rows) {
    if(!["name","gives","missing","who"].every(k=>typeof p[k]==="string" && p[k].trim()) ||
       !Number.isSafeInteger(p.due) || !Array.isArray(p.where) || !p.where.length)
      throw Error("Incomplete row "+p.name);
    if(p.due<update) errors.push(p.name+" was due in "+p.due);
    if(/\breplaced\b/i.test(p.missing) && !p.replacedBy?.trim()) errors.push(p.name+" needs a replacement named");
    for(const key of p.where) {
      if(seen.has(key)) errors.push("Listed twice "+key);
      seen.add(key);
      if(fast && external(key)) continue;
      if(!found.has(key)) errors.push("No longer found "+key+" ("+p.name+")");
      else if(key.startsWith("tool:") && p.missing!==found.get(key)) errors.push("Ways changed for "+key+" ("+found.get(key)+")");
    }
  }
  for(const [key,detail] of found) if(!seen.has(key)) errors.push("Unlisted "+key+" ("+detail+")");
  return errors;
}

function page(rows,update,fast) {
  console.log("Forge "+update+" · What still needs joining"+(fast?" · branch list unchecked":""));
  console.log("A question mark means the Orchestrator still needs to check the owner and timing.");
  for(const due of [...new Set(rows.map(p=>p.due))].sort((a,b)=>a-b)) {
    console.log("\nBy update "+due);
    for(const row of rows.filter(p=>p.due===due)) {
      const who = row.who==="to be checked by the Orchestrator" ? "?" : row.who;
      const missing = row.where[0].startsWith("tool:") ? "Needs "+row.missing.replace("agent","an agent command") : row.missing;
      console.log("• "+row.name+" · "+row.gives+" · "+(row.replacedBy?"Replaced by "+row.replacedBy:missing)+" · "+who);
    }
  }
}
async function main(argv) {
  const config = JSON.parse(read("pieces.json"));
  const split = argv.indexOf("--");
  const opts = split<0 ? argv : argv.slice(0,split);
  const fast = opts.includes("--fast");
  const args = split<0 ? config.options : argv.slice(split+1);
  for(const arg of opts) if(!/^(--page|--fast|--locate|--update=\d+)$/.test(arg)) throw Error("Pass build options after --");
  const branch = (await git(root,"branch","--show-current")).trim();
  const update = Number(opts.find(x=>x.startsWith("--update="))?.slice(9) ?? branch.match(/(?:^|\/)r(\d+)(?:-|$)/)?.[1] ?? config.update);
  const found = await inventory(args);
  if(!fast) for(const change of await branches()) {
    const id = (change.names[0].startsWith("pending/")?"work:":"branch:")+change.id;
    found.set(id,change.count+" added lines");
    if(opts.includes("--locate")) console.log(id,change.names.join(", "),change.files.join(", "));
  }
  const issues = review(config.pieces,found,update,fast);
  if(opts.includes("--page")) page(config.pieces,update,fast);
  for(const issue of issues) console.error(issue);
  console.error("Forge "+update+" · "+found.size+" findings · "+issues.length+" issues"+(fast?" · branches and worktrees skipped":""));
  if(issues.length) process.exitCode=1;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch(e=>{ console.error("Forge check stopped",e.message.slice(0,300)); process.exitCode=1; });
