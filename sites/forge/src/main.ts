// First, so that it hears each key before anything else does.
import "./library-keys.js";
import {installWorldPixels} from "./world-pixels.js";
import {configureEyes} from "./quest-budget.js";
import { precision } from "./ux-precision.js";
import {mirrorPage} from "./mirror-light.js";
import { touchpadRow } from "./touchpad.js";
import { desktop } from "./panel-layout.js";
import {buildEnabled,buildMode} from "./build-mode.js";
import {chrDoor} from "./character-door.js";
import { installRecoveryNotice, showStartupHelp, uxFixes } from "./ux-fixes.js";
import { markBeside } from "./press-beside.js";
import { speedAt } from "./speed-flag.js";
import { sceneBenchmark } from "./scene-benchmark.js";
import {gameInterface} from "./game.js";
import { waterHeight } from "./landscape.js";
/**
 * The Forge: a proof of concept of the owner's hash-to-world design (v0.2; docs/backlog/forge-hash-to-world.md). A
 * world kept as a recipe (a seed, rolling hills, then sculpt strokes in order), named by the SHA-256 of its canonical
 * form, its terrain made on this device from it. Sculpt with the mouse at a desk or the trigger in a headset; undo and
 * redo; reopen any state from its hash. Astra runs it from 2026-12-15 (live as "The Forge · Alpha"); NSWP's own build
 * of it is sites/forge/build.mjs, for its trial.
 *
 * My Worlds keeps named revisions and opt-in account saves. ?open= offers a verified import as a copy.
 *
 *   ?root=<hex>    reopen the state kept on this device under that hash (checked against it)
 *   ?recipe=<url>  open a recipe from a file (same site), checked and named by its hash
 *   ?seed=<n>      a new world from a seed
 *   ?example=highlands   explore the bundled 320 m landscape without opening a draft
 * Use ?resume=1 for the guest draft. Plain arrivals always open a flat, unsaved editor.
 */
import * as THREE from "three";
import { buildArrivalUrl } from "@nswp/core";
import { controlHeld } from "./control-held.js";
import { effectGraphics } from "./graphics-effects.js";
import { graphics, x10Tabs } from "./x10-menu.js";
import { x10Menu, x10Try, pageAddress, rifleToTry as toTry } from "./address.js";
import { freshAction, wasRefreshed, resumeFullscreen, runningBuild } from "nswp-sdk/three";
import { arrival, configure } from "nswp-sdk";
import type { UiAction } from "nswp-sdk/ui";
import { Coop } from "./coop.js";
import { forgeHands, handControls } from "./player-hands.js";
import { startWorld } from "../../shared/world.js";
import { deviceInputRows } from "./input-tools.js";
import { Forge, WELCOME_AT } from "./forge.js";
import { toolbar } from "./toolbar.js";
import { desktopWelcome, mobileWelcome } from "./welcome.js";
import { shutRows } from "./alone.js";
import { authoring } from "./tools.js";
import { myWorlds } from "./worlds.js";
import { sendKept } from "./outbox.js";
import { deskTravel, tourAt, travelRows } from "./quest-tour.js";
import { devWorld, doorRows } from "./dev-list.js";
import { testNotes } from "./share-tests.js";
import { goThrough, waysOut } from "./dev-menu.js";
import type { QuestScene } from "./quest-stops.js";
import { liveDevWorlds, openForgePage, opening } from "./opening.js";
import { leavingOnPurpose } from "nswp-sdk/keep-open";
import { keepWorlds } from "./keep-it.js";
import { mapLabel, ourMaps, startMap } from "./map-label.js";
import { short } from "./test-readout.js";

import { doorAt, readLevel, visit } from "./doors.js";
import { visitedCard } from "./comment-straight.js";
import { testMapAt, testMaps } from "./test-maps.js";
import { arrive } from "./carried-test.js";
import { roomLightRow } from "./room-light-row.js";
import { costPages, costsBefore } from "./costs.js";
import { drawSmall, partsBefore } from "./size-test.js";
import { entryPoint, defaultEntrance, entrance } from "./entities.js";
declare const __forgeErrorSharing: boolean;
import { countPublicVisit } from "./usage.js";
import { company } from "./company.js";

const level = x10Try ? undefined : doorAt(location.pathname);
/** The acting try alone, at the address it was built for (`--acting-try=<address>`): this one room, and the way back. Every other build has "". */
declare const __actingAt: string;
const alone = typeof __actingAt !== "undefined" && !!__actingAt && location.origin + location.pathname === __actingAt;
const page = alone ? { pathname: "/", search: "?tour=acting" } : pageAddress()!;
const route = tourAt(page);
const speedPage = speedAt(page);
const stop = typeof route === "object" ? route : undefined;
// Bundled, read-only rendering trial. Never take expanded bounds from guest data.
const testMap=testMapAt(page);
const stress640=testMap==="bellwater640", palmBay=testMap==="palmbay640-2";
const stress=stress640 || page.pathname==="/" && new URLSearchParams(page.search).get("example")==="stress";
const highlands = stress || palmBay || page.pathname==="/" && new URLSearchParams(page.search).get("example")==="highlands";
// The multiplayer fixture runs as play only. No arbitrary recipe or edit URL enables presence.
const pump = page.pathname === "/" && new URLSearchParams(page.search).get("example") === "pump-dusk";
declare const __forgeFar:boolean;
declare const __chrExample:boolean;
const chrVisit=typeof __chrExample!=="undefined" && __chrExample && page.pathname==="/" && new URLSearchParams(page.search).get("example")==="characters";
const visiting=!!level || highlands || pump || chrVisit || !!stop;
// The trial stand for reflections on water, only in a build that has them.
const mirrorDemo=!visiting&&!route&&(mirrorPage==="1"||mirrorPage==="today");
declare const __paintedModels: boolean;
// Only the opt-in trial can deep-link to the bundled example.
const tidekeeper = typeof __paintedModels !== "undefined" && __paintedModels &&
  location.pathname === "/" && location.search === "?studio=tidekeeper" && !location.hash;
// The native modal handles focus, Tab and Escape. Keep window-level shortcuts
// from switching modes or editing the world underneath it.
if (!visiting) addEventListener("keydown", e => {
  if (e.target instanceof Element && e.target.closest("#forge-welcome")) e.stopImmediatePropagation();
}, true);
resumeFullscreen(undefined, "manual");
const phoneNotice = visiting || route || speedPage || mirrorDemo ? undefined : mobileWelcome();
let firstVisit = phoneNotice;
let forge: Forge | null = null;
/** The test this page was opened for. Read once, so a page opened again starts nothing. */
const came = arrive();
// Keep the signer frame stable while editing, walking or in XR.
configure({ signerRetry: "in-place" });
// Nothing in a stop is the visitor's to lose. But crouched on Ctrl and walking with W, the browser closes the page: only then does it ask.
const slipping = stop ? controlHeld() : undefined;
const label = mapLabel(() => short(runningBuild()));
if (uxFixes.open && !window.WebGL2RenderingContext) showStartupHelp("WebGL 2 unavailable");
else void startWorld({
  playerHands: forgeHands,
  // Forge walls have no picture to spare for a light of the kit's: it makes this one itself (flashlight.ts).
  lampLight: false,
  lightsLamps: true,
  site: pump ? "forge-pump-dusk" : highlands ? "forge-highlands" : level ? "forge-" + level.slug : "forge",
  quiet: !level && !stop,
  roomPresence: !!level || pump,
  title: stop ? stop.name + " · Dev Worlds" : testMap ? testMaps[testMap].name+" · BitPulse" : pump ? "Pump House · Forge" : stress ? "Bellwater · BitPulse stress test" : highlands ? "Bellwater Pass · Forge" : level?.name ?? "The Forge · Alpha",
  // It lies on the guard quarters' desk to be taken. Until its item is out, the one that is only looked at stays there (guard-dressing.ts).
  ...(x10Try ? {} : toTry ? { itemNotes: [toTry], itemsOffered: [`${toTry.kind}:${toTry.pubkey}:rifle`] } :
    stop?.items === "allowed" ? { itemsOffered: ["37303:546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c:rifle"] } : {}),
  items: x10Try ? "none" : stop ? stop.items ?? "none" : level?.items ?? "allowed",
  // The editor has comments of its own (comment-send.ts). In a published world the kit's row stands under Travel.
  ...(stop ? { comments: false as const, leavingCosts: slipping } : visiting ? { comments: visitedCard() } : { comments: false as const, leavingCosts: () => forge?.leavingCosts?.() ?? false }),
  localImpact:(object,at)=>forge?.impact(object,at),
  itemsActive: () => !x10Try && !!forge?.playing && forge.blockout.state.visitors?.items !== "none",
  avatar: level?.skins ? { formats: ["vrm", "glb"] } : undefined,
  purpose: x10Try ? "Open Tests for the benchmark, Graphics to adjust the picture, or Travel to return to Forge." : alone ? "Hand something over or wave. Two characters do what you did." : stop ? stop.detail + ". Open Worlds for the next stop or to return to Forge." : typeof __chrExample!=="undefined" && __chrExample && chrVisit ? "Open Characters to choose who stays, walks around or follows you." : testMap ? "Press the Quest 3S test button at the entrance or open View in VR to run the speed test." : pump ? "Operate the gate and start the pump with a teammate." : stress ? "BitPulse · Walk to the falls, then east past the village fires. Open View in VR for local results or to share one run." : highlands ? "Bellwater Pass · Follow the lakeside path to the village. Look northwest for the ridge and southeast for the rock tunnel." :
    level?.summary ??
    "Choose Add ground, Dig or Erode. Hold the trigger or drag to sculpt. Undo with B, Y or Ctrl+Z. Open Forge → My Worlds for account saves. Use God’s eye to grab and scale the terrain.",
  palette: { ground: 0x222222, accent: 0xdadada, text: "#f5f5f5" },
  environment: { skyline: false, constellations: false, dust: false },
  entryPoints: {
    "main-entrance": entryPoint(testMap ? testMaps[testMap].entrance : stop?.spawn ?? level?.spawn ?? defaultEntrance),
  },
  // The workspace is a scale model. Keep the return trip in Travel, outside the editable scene.
  mainDoor: !!level,
  doors: [],
  middle: [0, 0],
  reach: 454, // Forge.canStand enforces the active recipe bounds after world switches.
  welcome: chrVisit ? [0, 3, 10] : [WELCOME_AT[0], 2.4, WELCOME_AT[1]],
  // Leave the visitor's mix alone. Only an explicit preview or authored cue starts the playlist.
  manualMusic: true,
  sounds: { music: ["/sounds/kit/music/default.ogg", "/sounds/kit/music/default-2.ogg"] },
  build(kit) {
    if (typeof __chrExample!=="undefined" && __chrExample && chrVisit) return import("./character-stage.js").then(m=>m.chrStage(kit));
    markBeside(kit.controls);
    // Reserve the kit's action before asynchronous landscape hydration. No
    // automatic reloads or unguarded fallback while opening a workspace.
    if (!visiting) kit.controls.add(freshAction(kit.controls, {
      busy: () => true,
      prepare: () => forge?.prepareRefresh?.() ?? Promise.resolve(false),
      safe: () => forge?.refreshSafe?.() ?? false,
    }));
    // A neutral surround for the stock gray grid. Preserve custom skies and
    // restore the actual sky on the ground without editing the recipe.
    const backdrop = new THREE.Color(0x505050);
    let originalSky: THREE.Color | undefined;
    // Register synchronously. An immediate headset arrival can connect both
    // controllers before the recipe loads or a window animation frame runs.
    const xr = kit.editorXR?.();
    if(xr)configureEyes(xr);
    installWorldPixels(kit);
    // Before VR begins: a running headset can't change its picture's size.
    if (xr && stress640 && (came?.test === "size" && partsBefore(came.parts).length === 1 || came?.test === "costs" && costPages[costsBefore(came.parts).length]?.size === .75)) drawSmall(xr);
    // Register travel before any scene code runs. A failed model or missing
    // chunk leaves both the wrist tile and the visitor’s Travel tab usable.
    if (stop && x10Try) {
      if(x10Menu)x10Tabs(kit.controls);
      kit.controls.add({ id: "back-to-forge", section: "travel", icon: "raise", label: "Back to Forge",
        hidden: () => !!forge?.standingTest, act: () => { if (!forge?.standingTest) openForgePage("/", !!xr?.isPresenting); } });
    } else if (stop && alone) {
      kit.controls.addSection({ id: "my-worlds", label: "Act", icon: "list", note: stop.detail });
      kit.controls.add({ id: "back-to-dev", section: "my-worlds", icon: "door", tone: "primary", label: "Back to Dev Worlds", act: () => openForgePage(liveDevWorlds, !!xr?.isPresenting) });
      kit.controls.worldMenu({ name: "Act", icon: "list", tabs: ["my-worlds"] });
    } else if (stop) {
      const canLeave = () => {
        if (!forge?.standingTest) return true;
        kit.controls.say("Stop the speed test in Travel first.");
        return false;
      };
      const go = (path: Parameters<typeof openForgePage>[0]) => { if (canLeave()) openForgePage(path, !!xr?.isPresenting); };
      kit.controls.addSection({ id: "my-worlds", label: "Worlds", icon: "list", note: stop.detail });
      const { halls, doors } = devWorld();
      kit.controls.add(...travelRows(stop, go, doorRows(halls, doors, door => { if (canLeave()) goThrough(kit, door, !!xr?.isPresenting); }, () => kit.controls.add(), { section: "my-worlds", here: stop.id, head: { tests: testNotes(kit, "my-worlds") } })), ...waysOut(go, () => "/?tour=return"));
      kit.controls.worldMenu({ name: "Worlds", icon: "list", tabs: ["my-worlds"] });
    } else if (highlands || pump) kit.controls.add(...waysOut((path) => openForgePage(path, !!xr?.isPresenting)));
    const hands: (XRInputSource | null)[] = [null, null];
    if (xr) for (const i of [0, 1]) {
      const ray = xr.getController(i);
      // A direct Airlock crossing may have had no click on this origin.
      // Resume the shared audio context inside a controller gesture.
      const activate = () => {
        forge?.blockout.wind.touch();
        const ctx = kit.audio.context;
        if (ctx instanceof AudioContext && ctx.state === "suspended") void ctx.resume().catch(() => {});
      };
      ray.addEventListener("selectstart", activate);
      if(buildEnabled)ray.addEventListener("selectstart",()=>{
        if(!forge?.inXR)return;
        const s=buildMode(forge);
        s.pressed=s.hot&&!s.menu&&!!kit.editorRayBlocked?.(i);
        if(s.pressed){s.menu=true;s.update();}
      });
      ray.addEventListener("select", activate);
      ray.addEventListener("connected", (e) => {
        hands[i] = (e as unknown as { data: XRInputSource }).data;
      });
      ray.addEventListener("disconnected", () => {
        hands[i] = null;
        if (!visiting) forge?.disconnectHand(i);
      });
    }
    let guests: ((dt: number) => void) | undefined;
    let updateHud: ((dt:number)=>void) | undefined;
    let tests: ((now:number)=>void) | undefined;
    let refreshTools: (() => void) | undefined;
    const environment = kit.scene.getObjectByName("environment");
    if (environment) environment.visible = false;
    for (const child of kit.scene.children) if (child instanceof THREE.HemisphereLight) child.visible = false;
    const rows = (f: Forge): UiAction[] => {
      const section = "forge";
      return [
        {
          id: "forge-add",
          section,
          hidden: () => f.panel !== "terrain",
          icon: "raise",
          label: () => (f.lowering ? "Lower ground" : "Add ground"),
          on: () => f.shapingGround,
          act: () => (f.shapingGround ? f.setMode("off") : f.useShape()),
        },
        {
          id: "forge-dig",
          section,
          hidden: () => f.panel !== "terrain",
          icon: "dig",
          label: "Dig",
          on: () => f.digging,
          act: () => (f.digging ? f.setMode("off") : f.useDig()),
        },
        { id: "forge-undo", section, icon: "rewind", label: () => f.historyHint(), act: () => void f.undo() },
        { id: "forge-redo", section, icon: "forward", label: () => f.historyHint(true), act: () => void f.redo() },
        {
          id: "forge-view",
          section,
          icon: "look",
          label: () => (f.view.active ? "Return to ground" : "God’s eye"),
          on: () => f.view.active,
          act: () => f.toggleView(),
        },
        {
          id: "forge-walk",
          section,
          icon: "step",
          label: "Walk here",
          hidden: () => !f.view.active,
          on: () => f.view.landing,
          act: () => f.walkHere(),
        },
        {
          id: "forge-reference",
          section,
          label: "Scale figure & XYZ",
          hidden: () => !f.view.active,
          on: () => f.showScale,
          act: () => f.toggleScale(),
        },
        {
          id: "forge-fit",
          section,
          icon: "full",
          label: () => f.canLookAtChosen ? "Fit what is chosen to view" : "Fit landscape to view",
          hidden: () => !f.view.active,
          act: () => { if (!f.lookAtChosen()) f.toggleView(true); },
        },
        {
          id: "forge-signs",
          section,
          hidden: () => f.panel !== "terrain",
          icon: "note",
          label: "Show hash and welcome signs",
          on: () => f.showSigns,
          act: () => {
            f.showSigns = !f.showSigns;
            f.updateSign();
          },
        },
      ];
    };
    // Its door picture waits for its ground (scripts/capture-previews.mjs): the terrain is made after the kit is ready.
    kit.note("picture-ready", false);
    // startWorld has already requested XR and read the arrival. Only an
    // existing reviewed slug can select a recipe. No arbitrary URL imports.
    const entry = arrival.read().context?.entry;
    const slug = entry?.startsWith("edit-") ? entry.slice(5) : new URLSearchParams(location.search).get("edit");
    const editing = !visiting && slug ? doorAt("/" + slug) : undefined;
    let pulse:import("./stress-pulse.js").StressPulse|undefined;
    let sharing:import("./stress-share.js").StressShare|undefined;
    let monitoring=false;
    // The URL may still name a seed or an old example. A one-use, tab-local
    // checkpoint lets a guest resume the exact verified edit instead. Account
    // worlds are only opened from My Worlds after sign-in.
    const resumeRoot = wasRefreshed() && !visiting ? history.state?.forgeGuestRefresh : null;
    if (resumeRoot) {
      const { forgeGuestRefresh, ...rest } = history.state;
      history.replaceState(rest, "");
    }
    const source = level ?? (resumeRoot ? undefined : editing);
    let scene: QuestScene | undefined;
    const load:Promise<import("./opening.js").Opening & {stream?:import("./blossom-tiles.js").BlossomTiles}> = stop
      ? Promise.resolve().then(() => stop.load()).then(result => {
        scene = result;
        return { recipe: result.recipe, stream: result.stream, from: "recipe" as const };
      })
      : highlands
      ? testMap ? import("./blossom-tiles.js").then(async({BlossomTiles})=>{
        const {recipe,stream}=await BlossomTiles.example(testMap);
        return {recipe,stream,from:"recipe" as const,refused:undefined};
      }) : stress ? import("./stress.js").then(m=>({recipe:m.stressWorld(),from:"recipe" as const,refused:undefined}))
      : import("./highlands.js").then(m=>({recipe:m.highlands(),from:"recipe" as const,refused:undefined}))
      : pump ? opening(new URL("/?recipe=/pump-dusk.json", location.origin)).then(o => {
        if(o.refused) throw Error(o.refused);
        return o;
      })
      : source
      ? readLevel(source,visiting).then(({ recipe,stream }) => ({ recipe,stream, from: "recipe" as const, refused: undefined }))
      : mirrorDemo ? import("./mirror-scene.js").then(m=>({recipe:m.mirrorScene(),from:"recipe" as const}))
      : opening(resumeRoot ? new URL("/?root=" + encodeURIComponent(resumeRoot), location.origin) : new URL(location.href));
    let loading = true;
    let tabletop = false;
    let failed = false;
    let offeredRetry = false;
    let openExample = tidekeeper, waitForStudio = false;
    let showDirectory = route === "worlds" || speedPage;
    let stage = "world data";
    let characters: ReturnType<typeof chrDoor> | undefined;
    // It loads at once, and goes on when the main door, the menu and the hands stand: a start behind the stars pauses.
    void load.finally(() => kit.stands)
      .then(async (o) => {
        stage = "scene";
        shutRows(kit.controls, () => !!forge?.away);
        forge = new Forge(kit, o.recipe, hands);
        const made=forge;
        characters=chrDoor(made,async()=>new (await import("./character-level.js")).ChrLevel(kit,made));
        await characters.ready();
        if (!visiting && new URLSearchParams(location.search).get("landforms") === "1") {
          const { Landforms } = await import("./voxel/mountain-tool.js");
          forge.landforms = new Landforms(forge,()=>kit.controls.add());
        }
        if(mirrorDemo){
          forge.prefix="forge:mirror:"+mirrorPage+":";
          (await import("./mirror-scene.js")).materialStand(forge.group,forge.fx.probe,forge.blockout.water.sky);
        }
        forge.published = visiting;
        // Switchyard is a measured test course, and says so. Its lines are part of how it looks.
        forge.blockout.measured = level?.slug === "switchyard";
        forge.stream=o.stream;
        if (stop) {
          forge.prefix = "forge:tour:" + stop.id + ":";
          await scene?.beforeBuild?.(kit, forge);
          await (await import("./place-open.js")).openPlace(stop.id, o.recipe, kit, forge);
        }
        forge.mapNamed=label?.open;
        kit.controls.add(...deviceInputRows(forge,visiting,()=>kit.controls.add()));
        const display=forge;
        if(typeof __forgeFar!=="undefined" && __forgeFar)kit.controls.add({
          id:"fg-access-far", section:visiting?"travel":"world-settings",
          label:"Distant models as pictures · This visit", on:()=>display.farPictures,
          act(){display.farPictures=!display.farPictures;},
        });
        const testing=x10Menu ? ()=>!!display.standingTest : undefined;
        const pictureTab=x10Menu?graphics:x10Try?"travel":"forge-graphics";
        if(!x10Try)kit.controls.addSection({id:pictureTab,label:"Graphics",icon:"look"});
        handControls(kit, pictureTab, testing);
        const trees = forge.blockout.planting;
        const preference = "forge.lowPolyTrees";
        try { trees.lowPoly = localStorage.getItem(preference) === "1"; } catch { /* session only */ }
        kit.controls.add({
          id: "fg-access-trees", section: pictureTab, hidden: testing,
          label: "Low-poly trees · This device", on: () => trees.lowPoly,
          act() {
            trees.lowPoly = !trees.lowPoly;
            try { localStorage.setItem(preference, trees.lowPoly ? "1" : "0"); } catch { /* session only */ }
          },
        });
        const middlePreference="forge.middlePlants";
        try{trees.middleLOD=localStorage.getItem(middlePreference)!=="0";}catch{ /* session only */ }
        kit.controls.add({
          id:"fg-access-middle-plants",section:pictureTab,
          label:"Mid-range plant detail · This device",on:()=>trees.middleLOD,
          hidden:()=>!!testing?.() || trees.lowPoly || !trees.generated.active,
          act(){
            trees.middleLOD=!trees.middleLOD;
            try{localStorage.setItem(middlePreference,trees.middleLOD?"1":"0");}catch{ /* session only */ }
          },
        });
        kit.controls.add({ ...forge.handButtons.row(), section: visiting ? "travel" : "world-settings" });
        if (!visiting) kit.controls.add(touchpadRow("world-settings", () => !!forge?.inXR || !matchMedia(desktop).matches));
        const air = forge.blockout.atmosphere, shade = "forge.sunShadows";
        try { const kept = localStorage.getItem(shade); if (kept !== null) air.shadowsHere = kept === "1"; } catch { /* session only */ }
        kit.controls.add({
          id: "fg-access-sun-shadows", section: pictureTab, hidden: testing,
          label: "Sun shadows · This device", on: () => air.shadowsShown(),
          act() {
            air.shadowsHere = !air.shadowsShown();
            try { localStorage.setItem(shade, air.shadowsHere ? "1" : "0"); } catch { /* session only */ }
          },
        });
        // Light that comes back from walls and lamps. On everywhere, and whoever has a slow phone can leave it out.
        const { probes } = forge.blockout.coatings.shade, back = "forge.bouncedLight";
        try { if (localStorage.getItem(back) === "0") probes.here = false; } catch { /* session only */ }
        kit.controls.add({
          id: "fg-access-bounced-light", section: pictureTab, hidden: testing,
          label: "Bounced light · This device", on: () => probes.asked,
          act() {
            probes.here = !probes.asked;
            try { localStorage.setItem(back, probes.here ? "1" : "0"); } catch { /* session only */ }
          },
        });
        if (forge.reflections) {
          const row=forge.reflections.row();
          kit.controls.add({ ...row, section: pictureTab, hidden:testing });
        }
        kit.controls.add(roomLightRow(forge.blockout, pictureTab));
        if(!x10Try)kit.controls.add(...effectGraphics(display,pictureTab,()=>!!display.standingTest).rows);
        tabletop = !visiting && (o.from === "new" || !!editing);
        forge.watch(tabletop);
        if (!visiting) {
          forge.listenDesk();
        } else {
          // Visitors never register sculpting, undo, F2 or grip handlers.
          // Keep procedural sound unlocked by the same user gestures.
          addEventListener("pointerdown", () => forge?.blockout.wind.touch(), { passive: true });
        }

        kit.note("forge-open", { from: o.from, refused: o.refused });
        stage = "terrain";
        if (!(await forge.build(!mirrorDemo && !stop && !source && o.from !== "recovery" && o.from !== "new",highlands,() => scene?.dress?.(kit, forge!)))) {
          if (forge.terrainUnavailable) stage = "terrain worker";
          throw Error("Initial terrain unavailable");
        }
        if(!stop && (source || visiting) && !o.refused && o.from==="recipe") forge.openSample(source?.slug ?? (testMap??(stress?"bellwater":pump?"pump-dusk":"highlands")));
        const example=testMap?testMap:stress?"bellwater":pump?"pump-dusk":highlands?"highlands":new URLSearchParams(location.search).get("example")??"";
        if(!o.refused)forge.mapNamed?.(stop?.name ?? source?.name ?? (o.from==="new"?startMap:o.from==="recipe" && Object.hasOwn(ourMaps,example)?ourMaps[example]:undefined));
        stage = visiting ? "world controls" : "editor tools";
        if (stop) {
          await scene?.enter?.(kit, forge);
          const spawn = entrance(o.recipe.studio?.entities), start = stop.spawn ?? defaultEntrance;
          forge.arrivePublished(spawn.x === start.x && spawn.z === start.z && spawn.yaw === start.yaw);
          kit.controls.setPlaying(true);
          if (x10Try) kit.controls.say("Open Tests to benchmark X10.");
          else if (!alone) kit.controls.say(stop.name + " · Open Worlds to travel or return to Forge.");
          kit.note("forge-tour", stop.id);
          if (!x10Try && !alone) refreshTools = deskTravel(kit, stop);
        } else if (highlands || pump) {
          if(stress || palmBay){
            if(stress)guests=company(kit,forge,{npc:true,companion:false,slug:"bellwater",name:"Bellwater",
              root:forge.root!,summary:"West to the cascades. Follow the lanterns east to the village and the trail southeast to the cave."});
            const monitor=kit.monitor;
            if(monitor){
              pulse=new (await import("./stress-pulse.js")).StressPulse(performance.now(),testMap?640:320);
            }
          }else if (highlands) forge.populateGroves((await import("./highlands.js")).highlandGroves());
          if (palmBay) forge.arrivePublished(true);
          kit.controls.setPlaying(true);
        } else if (level) {
          if (level.spawn) forge.arrivePublished(true);
          // The kit places this gate before the asynchronous recipe is ready.
          // Parent it exactly once so its visuals and crossing target share the
          // terrain transform, even when descending into the spring.
          const gate = kit.scene.getObjectByName("nswp-main-door");
          if (gate) {
            const { x, z } = gate.position;
            const r = forge.recipe();
            const y = forge.groundBelow(r, x, z, forge.groundOffset + 1.6)
              ?? forge.groundBelow(r, x, z, r.boundsMm[4] / 1000);
            gate.position.y = Math.max(y ?? forge.groundOffset,
              waterHeight(forge.blockout.plan, x * 1000, z * 1000) / 1000);
            forge.group.add(gate);
          }
          guests = company(kit, forge, level);
          kit.controls.add({
            id: "open-in-forge", section: "travel", icon: "raise", label: "Open in the Forge",
            act: () => visit(kit, level, true),
          });
        } else {
          forge.inspectEntrance();
          authoring(kit, forge, rows(forge));
          forge.team = new Coop(kit, forge);
          const linkedWorld = myWorlds(kit, forge, source, o.from === "new" && route !== "worlds" && !speedPage);
          if (o.from==="recovery" && o.refused) installRecoveryNotice(forge,o.refused);
          if (typeof __forgeErrorSharing !== "undefined" && __forgeErrorSharing) {
            try {
              const { installErrorSharing } = await import("./issue-controls.js");
              installErrorSharing(kit, forge);
            } catch { /* A missing optional reporter must never block the editor. */ }
          }
          kit.controls.setPlaying(true);
          refreshTools = toolbar(kit, forge, firstVisit);
          if (linkedWorld) await linkedWorld;
          if(typeof __chrExample!=="undefined" && __chrExample) forge.chrUpdate=(await import("./character-open.js")).chrOpen(kit,forge);
          // A runner can take its owner straight to the trust prompt on desktop.
          // This never starts a login, sends feedback, or grants trust from a URL.
          const proposal = new URLSearchParams(location.hash.slice(1));
          if (proposal.has("forge-invite") && !forge.inXR) {
            kit.controls.run("fg-tab-team");
            forge.openInspector?.();
          } else if (proposal.has("forge-account") && proposal.has("forge-inbox") && !forge.inXR) {
            kit.controls.run("fg-tab-comments");
            kit.controls.run("fg-comment-reviews");
            forge.openInspector?.();
          }
        }
        if (o.refused) forge.refuse(o.refused);
        // The kit's welcome sign (drawn at `welcome`), held above the ground like the hash's: nothing sculpted buries it.
        const welcome = kit.scene.children.find(
          (o) =>
            o instanceof THREE.Sprite &&
            Math.abs(o.position.x - WELCOME_AT[0]) < 1e-6 &&
            Math.abs(o.position.z - WELCOME_AT[1]) < 1e-6,
        );
        if (welcome) forge.holdSign(welcome, WELCOME_AT[0], WELCOME_AT[1]);
        if(!stop && kit.monitor){
          const {installSharing}=await import("./stress-controls.js");
          sharing=installSharing(kit,kit.monitor,pulse,()=>forge!.adaptiveReading(),forge);
        }
        const sceneRows=stop ? undefined : sceneBenchmark(kit,forge,visiting);
        if (speedPage && sceneRows) {
          const current=forge;
          sceneRows("forge-speed","fg-speed-here",()=>!current.speedExtras?.());
        }
        if (sceneRows && !testMap && (!speedPage || visiting)) {
          const current = forge;
          // Use the normal My Worlds path for editable scenes. It preserves
          // drafts and verifies streaming overlays before leaving the map.
          let offered = false;
          const section = "forge-comparison-trip";
          kit.controls.addSection({id:section,label:"Quest test",icon:"vr"});
          sceneRows(section,"fg-test-here",()=>!offered);
          current.displays.comparison=()=>{
            offered=true;
            kit.controls.add();
            kit.controls.signal("show:"+section);
          };
          kit.controls.add({
            id:"fg-open-comparison",section,hidden:()=>!offered,
            label:"Leave for Bellwater 640 m · Test in VR",
            act(){
              if(!offered)return;
              offered=false;
              if(visiting) openForgePage("/?example=stress640",current.inXR);
              else if(current.speedTest) current.speedTest();
              else kit.controls.say("Open the Bellwater speed test from My Worlds → Dev Worlds.");
              kit.controls.add();
            }
          },{id:"fg-stay",section,hidden:()=>!offered,label:"Stay here",act(){
            offered=false;kit.controls.add();kit.closeEditor?.();
          }});
        }
        if (!visiting || testMap) {
          try {
            const {questTests}=await import("./quest-tests.js");
            const each=questTests(kit,forge,testMap,came);
            const house=testMap?undefined:(await import("./watch-house.js")).houseTest(kit,forge);
            tests=now=>{each(now);house?.(now);};
          } catch { /* The tests are extra. The map and its tools work without them. */ }
        }
        updateHud = gameInterface(kit, forge, level, !!stop);
        kit.note("forge-ready", true);
        kit.note("picture-ready", true);
        // Results of earlier tests that couldn't go then.
        void sendKept(() => kit.controls.add());
        if (level || stress) countPublicVisit(kit, level?.slug, stress);
      })
      .catch((err) => {
        if(highlands) console.error(err);
        tabletop = false;
        failed = true;
        kit.note("forge-error", true);
        kit.note("forge-failure-stage", stage);
        // The kit has already made a room and a welcome sign. Leave a usable
        // way out even when the editor never got as far as mounting its UI.
        const message = "Forge couldn't load the " + stage + ". Open Travel and choose Retry Forge.";
        kit.sign("Forge couldn't start", message, [0, 1.55, -2], 2.2);
        kit.controls.say(message);
        kit.controls.add({
          id: "forge-retry", section: "travel", icon: "repeat", label: "Retry Forge",
          act() {
            // Reload the same page, even when only the immersive fragment changes.
            if (xr?.isPresenting) history.replaceState(history.state, "", buildArrivalUrl(location.href, { immersive: true }));
            leavingOnPurpose();
            location.reload();
          },
        });
      })
      .finally(() => { loading = false; });
    // A trial's: the terrain's digest, and where a point of the terrain (the recipe's frame, m) is on the screen.
    Object.assign(window, {
      __forge: {
        effects:()=> forge?{suggestedGoals:forge.mechanics.objectives?.suggestedGoals,roomState:forge.displays.signals.rules?.roomState,studioTimes:forge.fx.models?.tracks.map(m=>m?.time),vrPrompt:forge.displays.controllerPrompt,voices:forge.fx.sound.voices,stains:forge.stickers.stains,trace:forge.displays.signals.trace,travel:Object.fromEntries(forge.fx.travel),selected:forge.fx.selected,firelight:forge.fx.lightSource,heatRate:forge.fx.heatRate,shared:forge.mechanics.status,lifts:[...forge.fx.fixtures.entries()].filter(([id])=>forge!.fx.list[id].kind==='Lift').map(([,m])=>m.position.y),physics:forge.mechanics.running,boards:forge.mechanics.boardCount,held:forge.mechanics.held,burning:[...forge.fx.fixtures.values()].filter(m=>m.userData.burning).length,boxes:[...forge.fx.fixtures.entries()].filter(([id])=>forge!.fx.list[id].kind==="Crate").map(([,m])=>m.visible?m.position.toArray():null),quenched:forge.fx.extinguished,faces:forge.fx.probe.faces,bakes:forge.fx.probe.completed,status:forge.fx.probe.status,particles:forge.fx.batch.count,shadow:forge.blockout.atmosphere.localShadow,sites:forge.fx.list.length}:null,
        wind: () => forge ? { ...forge.blockout.wind.target, force:forge.blockout.wind.sample(0,0),
          visual:forge.blockout.wind.vector.value.z, clock:forge.blockout.wind.clock.value } : null,
        visibility: () => forge?.visibility.stats,
        stress:()=>pulse?{...pulse.report(),pages:forge?.blockout.plan?.pages,rooms:forge?.blockout.distantRooms}:null,
        adaptive: () => forge?.adaptiveReading(),
        strokes: (clear?: boolean) => { if (clear) forge?.strokeClock.clear(); return forge ? structuredClone({ batches: forge.strokeClock.batches, ends: forge.strokeClock.ends }) : null; },
        // Only the simulated headset installs this marker before boot.
        ...("__xr" in window ? {freezeBudget:(on:boolean)=>forge?.frameBudget.freeze(on)} : {}),
        sky: () => forge?.blockout.atmosphere.reading(),
        performance: () => {
          const sample = kit.monitor?.reading;
          return sample ? { ...sample, ...sample.detail } : null;
        },
        terrainDetail: () => forge ? { ...forge.terrainStats } : null,
        terrainDigest: () => forge?.terrainDigest() ?? null,
        districtEdge:()=>forge?.districtExit,
        recipe: () => (forge ? structuredClone(forge.recipe()) : null),
        offset: () => forge?.groundOffset ?? null,
        groundHere: () => forge?.groundHere() ?? null,
        arrival: () => forge?.checkEntrance(),
        eyeClear: () => forge?.eyeClearNow() ?? null,
        canStand: (x: number, z: number) => forge?.canStand(x, z) ?? false,
        signs: () => forge?.signTops() ?? null,
        // A made-up builder beside the visitor, for a trial on this page. Nothing outside the page can reach it.
        builder: async (name: string) => forge ? new (await import("./builder.js")).Builder(forge, kit, name) : null,
      },
    });
    return {
      prepareArrival: visiting ? undefined : (frame, xr) => {
        if (loading) return false;
        if (!tabletop || !forge) return true;
        // Wait for a rendered frame in the correct mode, including a deferred VR grant.
        if (!forge.tableReady(xr)) return false;
        if (xr) forge.view.atDoor(frame.origin, frame.forward, kit.head.y);
        return true;
      },
      doorPanels: () => forge?.volumes.panels(),
      jumpEnabled: () => !!forge && !forge.standingTest && (forge.playing || !!kit.briskBody?.()) && !forge.usingPrimary && !forge.customMotion,
      // On foot at a desk, playing or building: the kit's livelier way of moving, over this landscape's own ground.
      feel: () => forge?.brisk ? "brisk" : undefined,
      swims: () => !!forge?.swimsNow,
      get ground() { return forge?.ground; },
      shortcuts: () => !forge?.playing,
      leftFree: () => !forge?.pressMeant,
      standingTest: () => !!forge?.standingTest,
      stickBusy: () => !!forge?.standingTest || !!forge?.turnsModel,
      xrNumber: precision.enabled ? (id,slot)=>forge?.beginNumber(id,slot) : undefined,
      xrEditor: () => stop?.id==="landforms" ? "tool" : visiting || !forge || forge.playing ? undefined :
        forge.view.active ? "overview" : forge.editing ? "tool" : "idle",
      editingCanvas:()=>stop?.id==="landforms"||(!visiting&&!!forge?.hasView),
      holdsStep:()=>!!forge?.standingTest || !!forge?.holdsStep,
      freeCursor: stop?.id==="landforms" ? () => true : visiting ? undefined : () => forge?.cursorFree ?? true,
      get hideFromPreview() {
        return forge?.previewExclusions() ?? [];
      },
      update(_t, dt) {
        if (failed) {
          if (!offeredRetry && !kit.crossingActive?.() && !kit.editingBlocked?.()) {
            offeredRetry = true;
            kit.controls.signal("show:travel");
          }
          return;
        }
        if (!forge) return;
        if (showDirectory && !loading && !kit.crossingActive?.() && !kit.editingBlocked?.(true)) {
          showDirectory = false;
          if (speedPage) forge.speedCommand?.("open");
          else if (forge.inXR) kit.controls.signal("show:my-worlds");
          else forge.openWorlds?.();
        }
        if(sharing?.busy){
          if(sharing.state==="recording" && !kit.monitor?.active)sharing.cancel();
          else sharing.check();
        }
        // The performance tests time every frame, and the page's work in it, from the frame's own start: the kit's hands,
        // panels, doors and people come before this line, and take longer in some frames than in others.
        forge.testClock.frameStart(kit.frameAt || performance.now());
        if(forge.frameProbe)forge.frameProbe.update(performance.now());
        if(pulse && forge.inXR!==monitoring){
          monitoring=forge.inXR;
          if(monitoring){pulse.reset();if(!kit.monitor?.active)kit.monitor?.toggle();}
        }
        if (forge.pen.enabled) forge.pen.update();
        // Studio actions need the terrain and turntable ready, after arrival.
        if (openExample && forge.openInspector && forge.ready && forge.view.active && !kit.crossingActive?.() && !kit.editingBlocked?.()) {
          openExample = false;
          if (!forge.inXR) {
            kit.controls.run("fg-tab-studio");
            waitForStudio = true;
          }
        }
        forge.bench?.frame();
        if (waitForStudio && forge.bench) {
          waitForStudio = false;
          if (forge.bench.active) {
            forge.openInspector?.();
            kit.controls.run("fg-studio-example-tidekeeper");
          }
        }
        if(typeof __chrExample!=="undefined" && __chrExample) forge.chrUpdate?.(dt);
        refreshTools?.();
        forge.skybox.show(forge.view.active,forge.far?.moving);
        if (!visiting && !forge.standingTest) forge.headsetFrame(dt);
        forge.buttonNames(dt);
        forge.follow(kit.head, dt);
        characters?.update(dt);
        forge.updateDetail(kit.head,dt);
        forge.updateEffects(dt);
        forge.blockout.water.update(kit,dt,forge.groundOffset,forge.view.active,forge.blockout.state.sky,forge.busyDrawing);
        const b=forge.blockout;
        if (!level && forge.view.active && !b.skyState.atmosphere && b.state.surface === "gray" && b.state.sky === 0x637184) {
          const sky = kit.scene.background;
          if (sky instanceof THREE.Color && sky !== backdrop) {
            originalSky = sky;
            kit.scene.background = backdrop;
          }
        } else if (originalSky) {
          if (kit.scene.background === backdrop) kit.scene.background = originalSky;
          originalSky = undefined;
        }
        const climate=b.state.climate;
        const active=climate&&(!climate.channel||forge.displays.signals.active(climate.channel));
        const storm=b.atmosphere.skyPreview?.step(kit,b,dt,forge.busyDrawing,forge.view.active);
        b.wind.update(kit,dt,b.planting,forge.view.active,b.water.submerged,b.state.sounds);
        b.weather.update(kit,dt,storm??(active?climate:undefined),b,forge.view.active||b.water.submerged,forge.groundOffset,storm?b.atmosphere.skyPreview?.streaks:undefined,forge.busyDrawing);
        b.atmosphere.update(dt,kit.controls.theme.motion,forge.view.active,b.water.submerged,
          b.weather.fog,b.weather.tint,!!active,b.wind.vector.value);
        b.water.bedLight?.frame(b,forge.localEye);
        b.water.lamps.frame(b,forge.localEye,dt);
        // The room can be ready while the arrival doors still cover the view.
        // Start the expedition, its wrist HUD and Mira together once inside.
        tests?.(performance.now());
        if (!forge.standingTest && (!level || !kit.crossingActive?.())) updateHud?.(dt);
        if (!loading) scene?.frame?.(dt);
        guests?.(dt);
      },
      canStand: (x, z) => forge?.canStand(x, z) ?? !visiting,
    };
  },
}).catch(showStartupHelp);

// startWorld has now configured the trusted signer. Start the account check
// while the terrain loads, before the first toolbar frame.
if (!visiting) keepWorlds(() => !!forge?.keptHere, () => !!forge?.inXR);
if (!visiting && !mirrorDemo && !route && !speedPage && !tidekeeper && !phoneNotice && new URLSearchParams(location.search).get("xr") !== "emulate") firstVisit = desktopWelcome(() => forge ? forge.worked || forge.hasWorlds?.() : undefined);
