// Standalone Forge alpha. This world has its own publisher and is released independently.
import { qualityRenderer } from "./quality-renderer.mjs";
import { x10Flag, banner, tourReaders } from "./x10-door.mjs";
import { prepareX10 } from "./x10-beside.mjs";
import { beside, folderAt } from "./beside.mjs";
import { pageRules } from "./page-rules.mjs";
import { devHeaders, devList, devPage, emptyRoom } from "./dev-page.mjs";
import { encodeNaddr, ITEM_BOX_HTML, itemBoxCsp, verifyEvent, getTagValue } from "@nswp/core";
import { ravine } from "./ravine.mjs";
import { splitFalls } from "./split-falls.mjs";
import { woodland } from "./woodland.mjs";
import { grove } from "./grove.mjs";
import { orchard } from "./orchard.mjs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { KIT_VERSION, parseManifest, parseWorldEvent, verifyOrigin, stampBuild, stampPage, buildWorldEvent } from "@nswp/core";
import { build } from "esbuild";
import { CHUNK, SHEETS, keepForGood, PREVIEW } from "./kept-for-good.mjs";
import { appendFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");
const config = JSON.parse(readFileSync(join(root, "sites/sites.json"), "utf8"));
const world = JSON.parse(readFileSync(join(dir, "door", "world.json"), "utf8"));
const publisher = "1ebcbe55ca4870feb5a864fa57d041b4e2980c927771c70d9e8cffbaa91f1396";
const read = (file) => JSON.parse(readFileSync(join(dir, "door", file), "utf8"));
const catalog = read("catalog.json");
// Ship coordinates only. The client resolves the current signed destination on use.
const announcements = join(dir, "../announcements");
const portalChoices = readdirSync(announcements).filter(name => name.endsWith(".event.json") && name !== "forge.event.json").sort().map(name => {
  const event = JSON.parse(readFileSync(join(announcements,name),"utf8"));
  if (!verifyEvent(event) || !parseWorldEvent(event).ok) throw Error("Invalid world announcement " + name);
  return { name:getTagValue(event,"title"), level:encodeNaddr({kind:event.kind,pubkey:event.pubkey,identifier:getTagValue(event,"d")}) };
});
const shooting = process.argv.includes("--before-pictures");
const framers = [new URL(config.airlock).origin, ...config.trustedClients.map((url) => new URL(url).origin)];
const preview = process.argv.includes("--preview");
const trialFittings = preview || process.argv.includes("--fittings");
const trialStore = trialFittings && process.argv.includes("--store");
const trialCuts = trialFittings || process.argv.includes("--face-cuts");
const paintedTrial = process.argv.includes("--painted-models");
const x10 = x10Flag(process.argv);
const surveyVan = process.argv.includes("--survey-van");
const { tour, readSurveyVan } = tourReaders({
  preview, runner: process.argv.includes("--with-runner"), quest: process.argv.includes("--quest-tour"),
  speed: process.argv.includes("--speed-tests"), van: surveyVan || process.argv.includes("--read-survey-van"),
});
// A build to try the rifle in before its item is signed for good: `--rifle-to-try=https://<a preview>/<folder>/`. It stands beside what that
// address has already, in a folder of its own (rifle-to-try.mjs). Never for the live Forge.
const rifleAt = process.argv.find((a) => a.startsWith("--rifle-to-try="))?.slice("--rifle-to-try=".length);
const rifleFolder = /^https:\/\/(?!forge\.bitblocks\.network\/)[a-z0-9.-]+\/([a-z0-9-]+)\/$/.exec(rifleAt ?? "")?.[1];
if (rifleAt !== undefined && (!tour || !rifleFolder)) throw Error("--rifle-to-try needs --quest-tour, and https://<a preview>/<folder>/");
// The acting try alone, to be put beside a preview in a folder of its own (beside.mjs): `--acting-try=https://<a preview>/<folder>/`.
const actingAt = process.argv.find((a) => a.startsWith("--acting-try="))?.slice("--acting-try=".length), actingFolder = folderAt(actingAt);
if (actingAt !== undefined && (!tour || !actingFolder)) throw Error("--acting-try needs --quest-tour, and https://<a preview>/<folder>/");
const paintedModels = paintedTrial || tour;
const out = x10 ? join(root, ".shots", "forge-x10-try", "x10") : paintedTrial ? join(root, ".shots", "forge-painted-models") : preview ? join(dir,"dist-preview") : trialCuts ? join(root, ".shots", "forge-cuts") : actingAt ? join(root, ".shots", "forge-acting-try", actingFolder) : rifleAt ? join(root, ".shots", "forge-rifle-to-try", rifleFolder) : join(dir, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
if (paintedModels) {
  const {execFileSync}=await import("node:child_process");
  execFileSync(process.execPath,[join(root,"docs/plans/forge-studio-study/tide.mjs"),"--model-only"],{cwd:out});
}
if (tour) {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath,["--import","tsx",join(dir,"quest-rooms.mjs"),out,...process.argv.filter(a=>a==="--speed-tests")],{cwd:root});
  cpSync(join(dir,"field-party-07"),join(out,"field-party-07"),{recursive:true});
  // The guard bunker's light, finished ahead of time (bake-place.ts).
  // One that is missing or was made for other walls would quietly fall back to the simpler light, so it stops the build.
  try { (await import("node:child_process")).execFileSync(process.execPath,["--import","tsx",join(dir,"bake-place.ts"),"--check"],{cwd:root,stdio:["ignore","pipe","inherit"],encoding:"utf8"}); }
  catch(e) { throw Error(e.stdout||e.message); }
  cpSync(join(dir,"places"),join(out,"places"),{recursive:true});
}
if (x10) {
  const folder=join(out,"gloves");
  mkdirSync(folder,{recursive:true});
  // Same authored prop, contacts and clips as the glove fitting trial. No
  // signed item, account, inventory or item script is loaded by this room.
  const model=readFileSync(join(root,"sites/items/models/c94fb049bf2d98b32bd497f7359dc45927a9ccf958847f2440a44f6c17c5629d.glb"));
  writeFileSync(join(folder,"practice.glb"),model);
}
const rifleToTry = rifleAt ? (await import("./rifle-to-try.mjs")).rifleToTry(root, out, rifleAt) : null;
const shelfIndex = trialFittings ? (await import("./store-pictures.mjs")).shelfPictures(out) : {};
// The Library's models: a picture of each. The furniture comes only once every Forge that is out reads format 35 (src/library-models.ts).
const libraryShelf = process.argv.includes("--library") ? (await import("./store-pictures.mjs")).libraryShelf(out, process.argv.includes("--library-furniture")) : [];
// Same-origin, content-addressed benchmark. Build once, load only on demand.
// Bundle the pure recipe path so the standard node build needs no TS loader.
const benchmark=await build({stdin:{resolveDir:dir,contents:
  'export {placeSource} from "./src/place-file.ts"; ' +
  'export {doorDetails} from "./src/door-details.ts"; export {stressWorld640} from "./src/stress640.ts"; export {palmBay} from "./src/palm-bay.ts"; export {crowded,crowdedMap} from "./src/crowded.ts"; export {testMaps} from "./src/test-maps.ts"; export {split,branches,TREE,LAYERED} from "./src/release-codec.ts"; export {thumbnail} from "./src/library.ts"; export {stateRoot} from "./src/voxel/recipe.ts";'},
  bundle:true,platform:"node",format:"esm",write:false,external:["@nswp/core"]});
const moduleFile=join(out,"benchmark.mjs");
writeFileSync(moduleFile,benchmark.outputFiles[0].text);
const {placeSource,doorDetails,stressWorld640,palmBay,crowded,crowdedMap,testMaps,split,branches,TREE,LAYERED,thumbnail,stateRoot}=await import(moduleFile);
rmSync(moduleFile);
// Keep the baseline out of app.js. A change here requires remeasuring both devices.
const tarn=JSON.parse(readFileSync(join(dir,"lantern-tarn.json"),"utf8"));
if(await stateRoot(tarn)!=="c3aa7dc67d1d4eba604d8463dab2162c1715d13cef5a8908d72e1fc5f36cf0bf")
  throw Error("Lantern Tarn changed. Verify the new benchmark baseline.");
writeFileSync(join(out,"lantern-tarn.json"),JSON.stringify(tarn));
// The sculpting test's second map (src/crowded.ts). test/crowded.test.ts holds it to one hash.
writeFileSync(join(out,crowdedMap+".json"),JSON.stringify(crowded()));
// The speed test's maps (src/test-maps.ts), as pieces a page loads on demand.
const finishedStreams={};
for(const [key,world,fixture] of [["bellwater640","6",stressWorld640()],["palmbay640-2","8",palmBay()]]){
  const info={world:world.repeat(24),name:testMaps[key].name.replace(/ m\b.*/,""),count:fixture.edits.length,seed:fixture.seed,
    parent:null,root:await stateRoot(fixture),date:0,thumb:thumbnail([],fixture)};
  // A streamed arrival has only a subset of the drawing and its lamps.
  if(tour && readdirSync(join(dir,"places")).includes(key+"-built.light"))finishedStreams[key]={root:info.root,from:placeSource(fixture.studio),lights:fixture.studio.lights};
  const folder=join(out,key);
  mkdirSync(folder);
  const storePart=({body,...p})=>{
    writeFileSync(join(folder,p.hash),body);
    return {...p,url:"https://forge.bitblocks.network/"+key+"/"+p.hash};
  };
  const leaves=(await split({info,recipe:fixture},true)).map(storePart);
  const indexes=(await branches(leaves)).map(storePart);
  if(key==="bellwater640"&&!indexes.length)throw Error("The Bellwater test must exercise regional indexes.");
  writeFileSync(join(folder,"index.json"),JSON.stringify({format:leaves[0].layered?LAYERED:TREE,info,parts:indexes.length?[...leaves.filter(p=>p.slot!=="tile"),...indexes]:leaves}));
}
const pumpModule=await build({entryPoints:[join(dir,"src/pump.ts")],bundle:true,platform:"node",format:"esm",write:false});
const {pumpHouse}=await import("data:text/javascript;base64,"+Buffer.from(pumpModule.outputFiles[0].text).toString("base64"));
writeFileSync(join(out,"pump-house.json"),JSON.stringify(pumpHouse()));
writeFileSync(join(out,"pump-dusk.json"),JSON.stringify(pumpHouse(true)));
writeFileSync(join(out,"oak-grove.json"),JSON.stringify(grove()));
writeFileSync(join(out,"split-falls.json"),JSON.stringify(splitFalls()));
writeFileSync(join(out,"woodland.json"),JSON.stringify(woodland()));
cpSync(join(dir,"examples"),join(out,"examples"),{recursive:true});
writeFileSync(join(out, "ravine.json"), JSON.stringify(ravine()));
writeFileSync(join(out, "orchard.json"), JSON.stringify(orchard()));
// Explicitly enabled only on the operator's machine. Standard builds and CI
// never read home-directory keys. The only output is a sealed invitation.
if (!preview && process.argv.includes("--with-runner")) {
  const { execFileSync } = await import("node:child_process");
  const sealed = execFileSync(process.execPath, ["--import", "tsx", join(dir, "review-inbox.mjs"), "--prepare-runner"],
    { cwd: root, maxBuffer: 16384 });
  writeFileSync(join(out, "forge-runner.json"), sealed);
} else writeFileSync(join(out, "forge-runner.json"), "null\n");
const layers = process.argv.includes("--layers");
if (readSurveyVan) cpSync(join(dir,"survey-van"),join(out,"survey-van"),{recursive:true});
if (surveyVan) (await import("./store-pictures.mjs")).vanPicture(out);
const common = {
  ...(x10 ? {banner:{js:banner}} : {}),
  // Reflections of trees and shore on water. --water-mirror=off builds without them, for a comparison. Those in
  // walls, glass, metal and puddles are only in a build with --thing-mirrors.
  // Ripples round whoever wades, and sunlight on the bed: --water-ripples=off and --bed-light=off build without them.
  define: { __questTour: JSON.stringify(tour), __x10Try: JSON.stringify(x10), __forgeFar: JSON.stringify(process.argv.includes("--far")), __farScenery: JSON.stringify(process.argv.includes("--far-scenery")), __forgeLayers: JSON.stringify(layers), __readSurveyVan: JSON.stringify(readSurveyVan), __surveyVan: JSON.stringify(surveyVan), __forgeCast: JSON.stringify(process.argv.includes("--cast")), __forgeStory: JSON.stringify(process.argv.includes("--story")), __actingTry: JSON.stringify(process.argv.includes("--acting") || !!actingAt), __actingAt: JSON.stringify(actingAt ?? ""),
    __myModels: JSON.stringify(process.argv.includes("--my-models")), __forgeLibrary: JSON.stringify(x10 || process.argv.includes("--library")), __shapes: JSON.stringify(process.argv.includes("--shapes")), __freeShapes: JSON.stringify(process.argv.includes("--free-shapes")), __libraryShelf: JSON.stringify(libraryShelf),
    __libraryDestination: JSON.stringify(process.argv.includes("--library-destination")),
    __waterMirror: JSON.stringify(!process.argv.includes("--water-mirror=off")), __anyHeight: JSON.stringify(process.argv.includes("--any-height")),
    __bedLight: JSON.stringify(!process.argv.includes("--bed-light=off")), __waterRipples: JSON.stringify(!process.argv.includes("--water-ripples=off")), __thingMirrors: JSON.stringify(process.argv.includes("--thing-mirrors")) },
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: process.env.NSWP_MINIFY !== "0",
  legalComments: "linked",
  logLevel: "warning",
};
// Isolate the inspection page completely. No import, chunk or changed HTML
// in builds that did not explicitly request the fittings trial.
if (tour) await build({...common,entryPoints:[join(dir,"src","layers-tour.ts")],
  define:{__forgeLayers:"true"},outfile:join(out,"tour-ground.js")});
const vehicle = !x10 && process.argv.includes("--fittings");
if (vehicle) {
  await build({...common, entryPoints:["vehicle-page","vehicle-worker"].map(name=>join(dir,"src",name+".ts")),
    define:{__forgePreview:"false",__roomFittings:"true"},outdir:out});
  writeFileSync(join(out,"vehicle-entry.js"),`const local = location.hostname === "127.0.0.1" && new URLSearchParams(location.search).get("vehicle")==="1";
import(local ? "./vehicle-page.js" : "./app.js");`);
}
// The mesher's worker, a file of its own beside the page.
await build({
  ...common,
  define: { ...common.define,__forgePreview:JSON.stringify(trialFittings)},
  entryPoints: { "place-worker":join(dir,"src","place-worker.ts"), "figure-worker":join(dir,"src","figure-worker.ts"), ...(layers ? {"layers-worker":join(dir,"src","layers-worker.ts")} : {}), "tree-worker":join(dir,"src","tree-worker.ts"), "light-worker": join(dir,"src","light-worker.ts"), "world-preview-worker": join(dir, "src", "world-preview-worker.ts"), "material-worker": join(dir, "src", "material-worker.ts"), "plant-card-worker": join(dir, "src", "plant-card-worker.ts"), "release-worker": join(dir, "src", "release-worker.ts"), "sky-worker": join(dir, "src", "sky-worker.ts"), "forge-worker": join(dir, "src", "voxel", "worker.ts") },
  outdir: out,
});
appendFileSync(join(out,"tree-worker.js.LEGAL.txt"),"\n"+readFileSync(join(dir,"vendor/tree-gen/LICENSE"),"utf8"));
let promptFile="";
if(process.argv.includes("--tree-gen")){
  const prompt=await build({...common,entryPoints:[join(dir,"src/tree-prompt.ts")],
    loader:{".bin":"binary"},write:false,outfile:"tree-prompt.js",legalComments:"inline"});
  const js=prompt.outputFiles[0].contents;
  promptFile="tree-prompt-"+createHash("sha256").update(js).digest("hex").slice(0,16)+".js";
  writeFileSync(join(out,promptFile),js);
  for(const file of ["NOTICE.md","LICENSE-2.0.txt"])
    cpSync(join(dir,"vendor/tree-gen/editor/tree-prompt",file),join(out,"tree-prompt-"+file));
}
const {tsImport}=await import("tsx/esm/api");
const {renderDefaults}=await tsImport("./src/render-defaults.ts",import.meta.url);
const pictures=await tsImport("./tree-start.mjs",import.meta.url);
const treeStart=pictures.starter(out), plantStart=pictures.stands(out);
const plantShelf=process.argv.includes("--tree-gen")?pictures.shelf(out):"";
// The pictures of the walls' close-up layer, made once, for the rooms of the tour. Where they aren't there, the page's device makes them (src/wall-sheets.ts).
let wallSheets="";
if(tour){
  const [{fineTiles},{allTiles}]=await Promise.all(["./src/surface-tiles.ts","./src/close-tiles.ts"].map(file=>tsImport(file,import.meta.url)));
  const packed=gzipSync(allTiles(fineTiles()),{level:9});
  mkdirSync(join(out,"walls"),{recursive:true});
  wallSheets="walls/sheets-"+createHash("sha256").update(packed).digest("hex").slice(0,16)+".bin";
  writeFileSync(join(out,wallSheets),packed);
}
const treeVersion = createHash("sha256").update(readFileSync(join(out,"tree-worker.js"))).digest("hex").slice(0,16);
const lightVersion = createHash("sha256").update(readFileSync(join(out, "light-worker.js"))).digest("hex").slice(0,16);
const placeVersion = createHash("sha256").update(readFileSync(join(out, "place-worker.js"))).digest("hex").slice(0,16);
const previewVersion = createHash("sha256").update(readFileSync(join(out,"world-preview-worker.js"))).digest("hex").slice(0,16);
// The dev world's doors, one list for its page (/dev/) and for the menu page in My Worlds. They lead to the tour's stops.
const doors = !x10 && tour && !shooting && !preview && !actingAt ? await devList({ dir, root, out, common, sites: config, world }) : null;
const terrainVersion = createHash("sha256").update(readFileSync(join(out, "forge-worker.js"))).digest("hex").slice(0, 16);
await build({
  ...common,
  entryPoints: { app: join(dir, "src", preview ? "preview-entry.ts" : "main.ts") },
  ...(preview ? {plugins:[{
    name:"standalone-preview",
    setup(b){
      b.onLoad({filter:/[/\\]sites[/\\]sites\.json$/},()=>({
        contents:JSON.stringify({worlds:{},elsewhere:{},trustedClients:[],relays:[],signer:""}),loader:"json"
      }));
    }
  }]} : {
  plugins: [
    ...(x10 || renderDefaults.quality.world || renderDefaults.quality.samples ? [qualityRenderer] : []),
    // Resolve the Travel entry only in the separate X10 bundle. Even a folded
    // branch in the shared module can change minified names in the normal app.
    ...(x10 ? [{name:"x10-engine", setup(b){
      b.onResolve({filter:/^\.\/room-costs-stop\.js$/}, ({importer}) =>
        importer === join(dir,"src","quest-stops.ts") ? {path:join(dir,"src","x10-engine-stop.ts")} : undefined);
    }}] : []),
    ...(process.argv.includes("--characters") && readdirSync(join(dir,"src")).includes("figure-index.ts")
    ? [{name:"chrFigures", setup(b){ b.onResolve({filter:/^\.\/character-source\.js$/},()=>({path:join(dir,"src","figure-index.ts")})); }}] : []),
  ],
  }),
  define: { ...common.define, ...(x10 ? { __engineSent: JSON.stringify(process.argv.includes("--engine-sent")) } : {}), __plantStart:JSON.stringify(plantStart), __rifleToTry: JSON.stringify(rifleToTry), __speedExhibit: JSON.stringify(tour && process.argv.includes("--speed-tests") ? createHash("sha256").update(readFileSync(join(out,"speed-guard.json"))).digest("hex") : ""),
    __openSkyTrial: JSON.stringify(process.argv.includes("--open-sky")),
    __speedTests: JSON.stringify(process.argv.includes("--speed-tests")),
    __finishedStreams: JSON.stringify(finishedStreams),
    __finishedPlaces: JSON.stringify(tour ? readdirSync(join(dir,"places")).flatMap(f => f.endsWith("-built.light") && !f.startsWith("guard-") ? [f.slice(0,-12)] : []) : []), __studioSelect: JSON.stringify(process.argv.includes("--studio-select") && !preview), __buildMode: JSON.stringify(process.argv.includes("--build-mode")), __softerSent: JSON.stringify(process.argv.includes("--softer-sent")), __x10SpeedTour: JSON.stringify(process.argv.includes("--x10-speed-tour")), __costChanges: JSON.stringify(process.argv.includes("--cost-changes")), __guardCull: JSON.stringify(tour && !process.argv.includes("--no-guard-cull")), __devWorld: JSON.stringify(doors), __wallSheets: JSON.stringify(wallSheets), __terrainMaterials: JSON.stringify(process.argv.includes("--terrain-materials")), __particles: JSON.stringify(!process.argv.includes("--no-particles")), __paintedModels: JSON.stringify(paintedModels), __chrExample: JSON.stringify(process.argv.includes("--characters")), __storeIndex:JSON.stringify(trialStore?shelfIndex:{}), __store:JSON.stringify(trialStore), __plantShelf:JSON.stringify(plantShelf), __studioRepeat:JSON.stringify(trialFittings && process.argv.includes("--studio-repeat")), __forgePreview:JSON.stringify(preview), __roomFittings:JSON.stringify(trialFittings), __treeStart:JSON.stringify(treeStart), __treePrompt:JSON.stringify(promptFile), __treeVersion:JSON.stringify(treeVersion), __treeGenWrite:JSON.stringify(process.argv.includes("--tree-gen")), __previewVersion:JSON.stringify(previewVersion), __placeVersion:JSON.stringify(placeVersion), __lightVersion:JSON.stringify(lightVersion), __portalChoices:JSON.stringify(preview?[]:portalChoices), __forgeErrorSharing: JSON.stringify(!preview && process.env.FORGE_EDITOR_ERRORS === "1"), __terrainVersion: JSON.stringify(terrainVersion), __forgeDates: JSON.stringify(Object.fromEntries(catalog.map(d=>[d.post,read("posts/"+d.post+".json").created_at]))) },
  splitting: true,
  outdir: out,
  chunkNames: "chunks/[name]-[hash]",
});
// What has to stand before any piece of app.js begins (src/saving-door.ts).
await build({ ...common, entryPoints: [join(dir, "src", "saving-door-page.ts")], outfile: join(out, "saving-door.js") });
// The native keyboard entry window needs no editor code or microphone access.
if (!x10) cpSync(join(dir, "src", "dictate.html"), join(out, "dictate.html"));
await build({ ...common, entryPoints: [join(dir, "src", "dictate.ts")], outfile: join(out, "dictate.js") });
// "Empty room", a Quest test: one cube with the Forge's three.js and settings, and none of the Forge (src/empty-room.ts).
if (!x10) await emptyRoom({ dir, out, common, list: doors });
// Only this opt-in build carries local character speech. These files are fetched on first use.
const speech = "chimera/60ae9f9";
const voiceDir = join(root,"packages/sdk/assets",speech);
const pins = JSON.parse(readFileSync(join(voiceDir,"provenance.json"),"utf8")).hashes;
mkdirSync(join(out,speech),{recursive:true});
for (const file of ["chimera.wasm","cmudict.txt.gz","CHIMERA-LICENSE.txt","CMUDICT-LICENSE.txt","types.ts","wire.ts"]) {
  const bytes=readFileSync(join(file.endsWith(".ts") ? join(root,"packages/sdk/src",speech) : voiceDir,file));
  if (createHash("sha256").update(bytes).digest("hex")!==pins[file]) throw Error("Unexpected Chimera asset: "+file);
  if (!file.endsWith(".ts")) writeFileSync(join(out,speech,file),bytes);
}
await build({...common,entryPoints:[join(root,"packages/sdk/src/chimera-worker.ts")],outfile:join(out,speech,"worker.js")});
cpSync(join(root,"node_modules/@dimforge/rapier3d-compat/LICENSE"),join(out,"RAPIER-LICENSE.txt"));
cpSync(join(dir,"MESHOPT-LICENSE.txt"),join(out,"MESHOPT-LICENSE.txt"));
writeFileSync(
  join(out, "index.html"),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>The Forge · ${preview?"Preview":"Alpha"}</title>
<link rel="icon" href="mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="mark-tile-180.png">
<meta name="description" content="${preview?"Preview · kept in this browser only":"Build rooms, sculpt terrain and save editable worlds with BitLogin."}">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #stage canvas { display: block; touch-action: none; }
</style>
</head>
<body>
<div id="stage"></div>
<script type="module" src="./saving-door.js?v=${createHash("sha256").update(readFileSync(join(out, "saving-door.js"))).digest("hex").slice(0, 16)}"></script>
<script type="module" src="./${vehicle?"vehicle-entry":"app"}.js?v=${createHash("sha256").update(readFileSync(join(out, "app.js"))).digest("hex").slice(0, 16)}"></script>
</body>
</html>
`,
);
// Live Studio and cast pictures, plus the standalone comparison.
if (!x10 && process.argv.includes("--far")) {
  await build({...common,entryPoints:["far-page","far-worker","far-live-worker"].map(name=>join(dir,"src",name+".ts")),outdir:out});
  cpSync(join(dir,"field-party-07"),join(out,"field-party-07"),{recursive:true,filter:path=>!path.includes("/near-")});
  const html=join(out,"index.html"),ordinary=vehicle?"vehicle-entry":"app";
  writeFileSync(join(out,"far-entry.js"),`import(location.pathname==="/" && location.search==="?far=1" ? "./far-page.js" : "./${ordinary}.js");`);
  writeFileSync(html,readFileSync(html,"utf8").replace(`src="./${ordinary}.js?`, 'src="./far-entry.js?'));
}
// The mark as the page's icon, in the Forge's own accent, as every world's (scripts/build-sites.mjs): the kit's
// `markSvg`, bundled from its source, and the kit's tile for a phone's home screen.
const markModule = await build({
  entryPoints: [join(root, "packages", "sdk", "src", "ui", "mark.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
});
const { markSvg } = await import(`data:text/javascript;base64,${Buffer.from(markModule.outputFiles[0].text).toString("base64")}`);
const accent = readFileSync(join(dir, "src", "main.ts"), "utf8")
  .match(/accent:\s*0x([0-9a-fA-F]{6})\b/)?.[1]
  ?.toLowerCase();
writeFileSync(join(out, "mark.svg"), `${markSvg({ accent: accent ? `#${accent}` : undefined, tile: false })}\n`);
cpSync(join(root, "packages", "sdk", "assets", "mark", "mark-tile-180.png"), join(out, "mark-tile-180.png"));
// The kit's own sounds, held hands and Docent, as every world serves them itself.
const sound = /\.(ogg|oga|opus|mp3|m4a|aac|wav|webm|flac|json)$/;
const copySounds = (from, to) => {
  for (const f of readdirSync(from, { withFileTypes: true })) {
    if (f.isDirectory()) copySounds(join(from, f.name), join(to, f.name));
    else if (sound.test(f.name)) {
      mkdirSync(to, { recursive: true });
      cpSync(join(from, f.name), join(to, f.name));
    }
  }
};
copySounds(join(root, "packages", "sdk", "sounds"), join(out, "sounds", "kit"));
cpSync(join(root, "packages", "sdk", "assets", "own-hands"), join(out, "gloves"), { recursive: true });
cpSync(join(root, "packages", "sdk", "assets", "hands"), join(out, "hands", "kit"), { recursive: true });
cpSync(join(root, "packages", "sdk", "assets", "docent"), join(out, "docent", "kit"), { recursive: true });
// Its rules, as a world's (scripts/build-sites.mjs), and its worker from itself: a trial serves these.
const rules = pageRules(framers);
const headers = [
  {
    source: "/((?!item-box\\.html$).*)",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Content-Security-Policy", value: rules.page },
      { key: "Permissions-Policy", value: "xr-spatial-tracking=(self), microphone=(self)" },
      { key: "Cache-Control", value: "no-cache" },
    ],
  },
  {
    source: "/previews/(.*)",
    headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
  },
  {
    source: "/.well-known/nswp.json",
    headers: [
      { key: "Access-Control-Allow-Origin", value: "*" },
      { key: "Content-Type", value: "application/json; charset=utf-8" },
    ],
  },
];
if (x10) {
  headers.splice(1);
  headers[0].source = "/(.*)";
  // The speed test's results go to BitPulse, and this page asks no other site for anything.
  const said = headers[0].headers.find((h) => h.key === "Content-Security-Policy"), reach = said.value.replace("connect-src ", "connect-src https://collect.relay.bitblocks.network ");
  if (reach === said.value) throw Error("The page's rule has no connect-src");
  said.value = reach;
  headers.push(...keepForGood(out,"chunks",CHUNK), ...keepForGood(out,"walls",SHEETS));
  const scoped = prepareX10(out,headers), html = join(out,"index.html");
  writeFileSync(html,stampPage(readFileSync(html,"utf8"),KIT_VERSION,scoped));
  stampBuild(readdirSync(out,{recursive:true}),n=>readFileSync(join(out,n)),(n,data)=>writeFileSync(join(out,n),data));
  console.log("X10 visit built into " + out);
} else if(preview){
  const {wayfarer}=await import("./wayfarer.mjs");
  const {recipeText}=await import("./src/voxel/recipe.ts");
  writeFileSync(join(out,"wayfarer.json"),recipeText(await wayfarer()));
  const {modelCards}=await import("./preview-cards.mjs");
  writeFileSync(join(out,"model-cards.png"),modelCards());
  // Keep the ordinary rules, then narrow the preview to its own static assets.
  const policy=rules.previewAssets;
  headers[0].source="/(.*)";
  headers[0].headers.find(h=>h.key==="Content-Security-Policy").value=rules.preview;
  headers[0].headers.find(h=>h.key==="Permissions-Policy").value="xr-spatial-tracking=(self), microphone=()";
  const html=join(out,"index.html");
  writeFileSync(html,readFileSync(html,"utf8").replace("<head>",'<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">'));
  // No sample links to the live origin, account configuration or signed doors.
  for(const name of ["bellwater640","palmbay640-2","examples","empty-room","forge-runner.json","dictate.html","dictate.js"])
    rmSync(join(out,name),{recursive:true,force:true});
  headers.splice(1);
  headers.push(...keepForGood(out,"chunks",CHUNK),...keepForGood(out,"walls",SHEETS));
  writeFileSync(join(out,"vercel.json"),JSON.stringify({headers,rewrites:[]},null,2)+"\n");
  writeFileSync(html,stampPage(readFileSync(html,"utf8"),KIT_VERSION,headers));
  stampBuild(readdirSync(out,{recursive:true}),n=>readFileSync(join(out,n)),(n,data)=>writeFileSync(join(out,n),data));
  console.log("The Forge preview: built into "+out);
}else{
const manifest = {
  schema: "nswp/manifest/0.3",
  kit: KIT_VERSION,
  listing: "allow",
  publishers: { [publisher]: { worlds: [world.d] } },
  worlds: {
    [world.d]: {
      entry: { url: world.url, modes: world.modes },
      entry_points: world.entryPoints,
      capabilities: world.capabilities,
      rooms: { transports: ["mesh"], max_mesh: 8 },
      airlock: config.airlock,
    },
  },
  relays: config.relays,
};
const rewrites = [];
const approved = [];
mkdirSync(join(out, "posts"));
const under = (value) => headers[0].headers.map((h) => (h.key === "Content-Security-Policy" ? { ...h, value } : h));
const carried = under(rules.carried);
// Mirror the standard world build. Item code belongs only in the isolated kit page.
writeFileSync(join(out,"item-box.html"), ITEM_BOX_HTML);
headers.push({source:"/item-box\\.html", headers:[
  {key:"Content-Security-Policy",value:itemBoxCsp(framers)},
  {key:"Cache-Control",value:"no-cache"},
  {key:"Referrer-Policy",value:"no-referrer"},
  {key:"X-Content-Type-Options",value:"nosniff"}
]});
headers.push({ source: "/empty-room/(.*)", headers: under(rules.emptyRoom) });
headers.push(devHeaders(headers[0]));
// Vercel rejects a noncapturing group at the start of a path segment.
if (world.items === "allowed") {
  headers.push({ source: "/", headers: carried }, { source: "/index\\.html", headers: carried });
}
for (const row of catalog) {
  const { slug, author, world: id, root: hash, post, name, items, skins, npc, companion } = row;
  const d = "forge-" + slug;
  if (
    !/^[a-z][a-z0-9-]{1,38}$/.test(slug) ||
    !/[a-f0-9]{64}/.test(post) ||
    post.length !== 64 ||
    manifest.worlds[d] ||
    !["none", "allowed"].includes(items) ||
    [skins, npc, companion].some((x) => typeof x !== "boolean")
  )
    throw Error("Invalid door configuration");
  const url = new URL("/" + slug, world.url).href;
  const event = read("posts/" + post + ".json");
  const policy = ["forge-door", items, skins ? "models" : "simple", npc ? "guide" : "none", companion ? "follow" : "none"];
  const match = (e) =>
    verifyEvent(e) &&
    e.tags.some((t) => t[0] === "t" && t[1] === "forge") &&
    getTagValue(e, "x") === hash &&
    e.tags.filter((t) => t[0] === "forge-door").length === 1 &&
    e.tags.some((t) => JSON.stringify(t) === JSON.stringify(policy));
  if (
    !match(event) ||
    event.kind !== 1 ||
    event.id !== post ||
    event.pubkey !== author ||
    getTagValue(event, "d") !== "forge-" + id ||
    getTagValue(event, "nswp:world") !== new URL(world.url).origin
  )
    throw Error("Bad post for " + slug);
  writeFileSync(join(out, "posts", post + ".json"), JSON.stringify(event));
  rewrites.push({ source: "/" + slug, destination: "/index.html" });
  if (items === "allowed" || skins) headers.push({ source: "/" + slug, headers: carried });
  if (shooting) continue;
  const announcement = read(slug + ".event.json");
  const parsedDoor = parseWorldEvent(announcement);
  if (
    !match(announcement) ||
    announcement.pubkey !== publisher ||
    !parsedDoor.ok ||
    getTagValue(announcement, "d") !== d ||
    getTagValue(announcement, "e") !== post ||
    getTagValue(announcement, "items") !== items ||
    getTagValue(announcement, "title") !== name ||
    getTagValue(announcement, "r") !== url ||
    !announcement.content.includes("#forge")
  )
    throw Error("Unverified door " + slug);
  const details = doorDetails(event);
  if (details && (details.summary !== getTagValue(announcement, "summary") ||
    announcement.content !== (details.description || details.summary)+"\n#forge" ||
    JSON.stringify(announcement.tags.filter(t=>["preview","media"].includes(t[0]))) !==
      JSON.stringify(event.tags.filter(t=>["preview","media"].includes(t[0])))))
    throw Error("Signed door media or description changed for " + slug);
  approved.push({door:parsedDoor.value, details});
  manifest.publishers[publisher].worlds.push(d);
  manifest.worlds[d] = {
    ...manifest.worlds[world.d],
    entry: { url, modes: world.modes },
    ...(skins ? { avatar: { formats: ["vrm", "glb"] } } : {}),
  };
}
const parsed = parseManifest(manifest);
if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
const announced = parseWorldEvent({ ...buildWorldEvent(world), pubkey: publisher });
if (!announced.ok || !verifyOrigin(announced.value, parsed.value, new URL("/.well-known/nswp.json", world.url).href).verified)
  throw Error("Invalid Forge door " + JSON.stringify(announced.errors));
if (!process.argv.includes("--before-pictures")) {
  mkdirSync(join(out, "previews"));
  // Retain immutable previews for earlier signed announcements and offline starter bundles.
  for (const hash of [
    "25c30bc92c0e2b435cf6890042dbefa1807fadc85fc8d9f820bf42ee80ed7cd2",
    "506013eeab854d7b15c2648eb2334e7dfae798984f42553d8e757cf47f152c75",
    "b7e2e68c152d8cd9a26be8166c597fc2983bc12aef1f51c1645591554ac0bf27",
    "817f848d5e8008ee96ed829c94222f48c31aed23c1410177f45fd7ef8140f8b1",
  ]) {
    const file = hash + ".webp";
    const bytes = readFileSync(join(dir, "door", "previews", file));
    if (createHash("sha256").update(bytes).digest("hex") !== hash) throw Error("Invalid starter preview");
    writeFileSync(join(out, "previews", file), bytes);
  }
  for (const type of ["pano", "pano-soft"]) {
    const image = world.previews.find((p) => p.type === type);
    const file = image.sha256 + ".webp";
    const bytes = readFileSync(join(dir, "door", "previews", file));
    if (image.url !== new URL("previews/" + file, world.url).href || createHash("sha256").update(bytes).digest("hex") !== image.sha256)
      throw Error("Preview mismatch for " + type);
    writeFileSync(join(out, "previews", file), bytes);
  }
  for (const {door,details} of approved) {
    if (!verifyOrigin(door, parsed.value, new URL("/.well-known/nswp.json", world.url).href).verified)
      throw Error("Wrong origin " + door.title);
    // Signed public Blossom previews are verified at staging and before publication.
    if (details) continue;
    for (const type of ["pano", "pano-soft"]) {
      const image = door.previews.find((p) => p.type === type);
      const file = image.sha256 + ".webp",
        bytes = readFileSync(join(dir, "door", "previews", file));
      if (
        createHash("sha256").update(bytes).digest("hex") !== image.sha256 ||
        new URL("previews/" + file, world.url).href !== image.url
      )
        throw Error("Preview mismatch");
      writeFileSync(join(out, "previews", file), bytes);
    }
  }
  writeFileSync(join(out,"forge-doors.json"),JSON.stringify(catalog.map(row=>({
    row:{...row,published:read("posts/"+row.post+".json").created_at},event:read(row.slug+".event.json")
  }))));
  mkdirSync(join(out, ".well-known"));
  writeFileSync(join(out, ".well-known/nswp.json"), JSON.stringify(manifest, null, 2) + "\n");
}
if (doors) await devPage({ dir, root, out, common, list: doors });
// Kept for good, by name: a missing file is under none of these (kept-for-good.mjs). After the rule for everything, which
// says to ask each time: the later one of two holds.
headers.push(...keepForGood(out, "previews", PREVIEW), ...keepForGood(out, "chunks", CHUNK), ...keepForGood(out, "walls", SHEETS), ...(doors ? keepForGood(out, "dev/chunks", CHUNK) : []));
writeFileSync(join(out, "vercel.json"), JSON.stringify({ headers, rewrites }, null, 2) + "\n");
const html = join(out, "index.html");
if (rifleAt) headers.splice(0, headers.length, ...(await import("./rifle-to-try.mjs")).beside(out, rifleFolder, headers));
if (actingAt) headers.splice(0, headers.length, ...beside(out, actingFolder, headers));
for (const page of doors ? [html, join(out, "dev/index.html")] : [html]) writeFileSync(page, stampPage(readFileSync(page, "utf8"), KIT_VERSION, headers));
stampBuild(readdirSync(out, { recursive: true }), n => readFileSync(join(out, n)), (n, data) => writeFileSync(join(out, n), data));
console.log(`The Forge: built into ${out}`);
}
