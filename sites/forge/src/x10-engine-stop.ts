// This module is reachable only from the isolated /x10/ build.
import {x10Menu,x10Try} from "./address.js";
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { goesByItself, ranAs } from "./outbox.js";
import { freshHex, knownBuild } from "./room-costs-body.js";
import { costPage, guardCosts as ordinaryCosts } from "./room-costs-stop.js";
import { guardOpening } from "./room-opening.js";
import { GuardCosts } from "./room-costs-switches.js";
import { HeadsetClock, type CostPage } from "./room-costs.js";
import { told } from "./share-tests.js";
import { rateBefore } from "./speed-report.js";
import { post } from "./stress-share.js";
import { sessionOf } from "./test-readout.js";
import { choices, enginePiece, levels, type Blur, type Focus, type EngineHead, type EnginePath, type EnginePiece, type EngineStep } from "./x10-engine-body.js";
import { browser, capable, engineEntry, measureEngine, focusOrder, focusSummary, names, summary, probeEngine, watchSides } from "./x10-engine.js";
import { x10 } from "./x10-spots.js";
import { visit } from "./x10-visit.js";

declare const __engineSent: boolean;
const sends = typeof __engineSent !== "undefined" && __engineSent;
const spot = x10.find(s=>s.id==="control")!;
const title = "Test the new engine · about 5 minutes";
const vulkan = "Menu → Developer Options → Vulkan for worlds. Restart for one launch and press the same test again.";

// This is the X10 substitute for quest-stops' room-costs entry point.
// Borrow the same live scene with an independent set of reversible switches.
export function guardCosts(...args:Parameters<typeof ordinaryCosts>) {
  const costs=ordinaryCosts(...args);
  const [kit,forge,mood,close]=args;
  // Asking a browser for its new readings takes its one timer for three seconds, and a test that begins right then would lose
  // its first reading. So only the builds made for this test are asked, and they answer for themselves.
  const entry=x10Try && !x10Menu && typeof location!=="undefined" && engineEntry(location,ranAs("xr"));
  if (entry && (entry==="local" || capable(browser()))) {
    const room=new GuardCosts(forge,kit.scene,mood,close,guardOpening(kit,forge,()=>mood,()=>close));
    attachEngine(kit,forge,costPage(kit,forge),room,()=>mood.timing||close.timing||costs.running||
      !!costs.tour?.running||!!forge.group.userData.softer?.running||!!forge.group.userData.x10Bench?.running,entry==="local");
  }
  return costs;
}

function attachEngine(kit:WorldKit, forge:Forge, page:CostPage, room:GuardCosts, another:()=>boolean, local:boolean) {
  const api=browser(), xr=kit.editorXR?.(), c=kit.controls;
  if(!capable(api) || !xr || location.pathname!=="/x10/"){
    if(local)c.add({id:"fg-engine-unavailable",section:"travel",kind:"line",label:"This browser does not offer both XR graphics tests here.",act(){}});
    return;
  }
  const section="travel", records:EnginePiece[]=[], rows:EngineStep[]=[];
  let path:EnginePath|undefined, head:EngineHead|undefined, question=false, sharing=false;
  let line="", results:string[]=[], active=false, stop:(()=>void)|undefined;
  let focus:Focus|undefined;
  const blurPrompt=()=>focus ? "Did "+names[focus]+" look blurrier than Strongest?" : "Did the edges look blurry?";
  let requests=0, delivered=0, visitId=0;
  const busy=()=>another() || !forge.ready || forge.transitioning || !forge.group.visible ||
    !!forge.sceneFrame || !!forge.benchmarkFrame || !!forge.standingTest || !!kit.crossingActive?.() || !kit.drawnWith?.camera.parent;
  // A method name cannot identify the new engine. Only offer the row after a live XR answer.
  let probe=0, checked=false;
  const detect=()=>{
    const id=++probe;
    if(active)return;
    path=undefined;checked=false;
    let tries=0;
    const check=async()=>{
      if(id!==probe || active || !xr.getSession())return;
      if(page.inXR() && page.seen() && !busy()){
        const found=await probeEngine(api);
        if(id!==probe || active || !xr.getSession())return;
        if(found){path=found;c.add();return;}
        if(++tries>=3){checked=true;c.add();return;}
      }
      setTimeout(()=>void check(),1500);
    };
    setTimeout(()=>void check(),500);
  };
  xr.addEventListener("sessionstart",detect);
  xr.addEventListener("sessionend",()=>{++probe;path=undefined;checked=false;stop?.();});
  if(xr.getSession())detect();

  const save=(first:number, blur:Blur|null=null)=>{
    if(!head)return;
    const piece=enginePiece(head,first,rows.slice(first,first+(first===13?0:first===9?4:3)),blur);
    if(!piece)return;
    records.push(piece);
    if(!sharing || !goesByItself())return;
    const id=visitId;
    requests++;
    void post(piece,new AbortController().signal,true).then(status=>{
      if(id!==visitId)return;
      if(status===204)delivered++;
      c.add();
    }).catch(()=>{});
  };
  const reply=(answer:Blur)=>{
    if(!question || active)return;
    question=false;
    if(focus){
      results.push("Blur · "+choices[answer]);
      c.add();
      c.say(answer!=="none" ? "Stop here and keep the sharper view." : results[2] ?? results[0]!);
      return;
    }
    save(13,answer);
    c.add();
    c.say(vulkan);
  };
  async function begin(candidate?:Focus){
    if(!path || active || busy() || !page.inXR() || !page.seen())return;
    const backendPath=path, session=sessionOf(true), build=runningBuild();
    if(session!=="xr" && session!=="xr-emulated")return;
    // Check only on a deliberate press. Older speed builds stop at level 5.
    if(candidate){
      if(backendPath!=="angle-gles")return;
      let supported=false;
      try { supported=api!.testSofterEdges(candidate)===true; } catch { /* unsupported */ }
      finally { try { api!.testSofterEdges(null); } catch { supported=false; } }
      if(!supported){c.say("This test needs a BitBrowser build with "+names[candidate]+".");return;}
    }
    focus=candidate;
    active=true; ++visitId; question=false;
    rows.length=records.length=requests=delivered=0;
    results=[]; head=undefined;
    const clock=new HeadsetClock(page,away=>{
      if(away)c.say("Paused. Put the headset back on to continue.");
      c.add();
    });
    let trip:ReturnType<typeof visit>|undefined, run:ReturnType<typeof measureEngine>|undefined;
    let stopped=false, done=false, held=false, lent=false, timer:ReturnType<typeof setInterval>|undefined;
    const cancel=()=>{stopped=true;run?.stop();trip?.restore();trip=undefined;};
    stop=cancel;
    addEventListener("pagehide",cancel);
    try{
      trip=visit(kit,forge);
      page.hold(true); held=true; room.lend(true); lent=true; room.spot=spot; room.away("full");
      if(!candidate && knownBuild(build))head={run:freshHex(),build,backendPath,session,ran:ranAs(session),lamps:room.lamps(),...rateBefore(xr,session)};
      sharing=!local && !!head && sends && goesByItself();
      if(sharing)told.now();
      line="Stand still in the control room. "+(sharing?"Results go to BitPulse while the test runs.":"Results stay on this page.");
      c.say(line); c.add();
      await trip.move(spot,clock);
      if(stopped)return;
      let refused="";
      run=measureEngine(page,room,api!,backendPath,clock,i=>{
        line=candidate ? names[focusOrder(candidate)[i]!] + " · "+(i+1)+"/4. "+watchSides :
          (levels[i] ? watchSides : i<9?"Keep looking straight ahead.":"Testing the finished picture.")+
          (refused?" "+refused:"");
        c.add();
        c.say(line);
      },(i,s)=>{
        rows[i]=s;
        if(candidate)return;
        if(!s.accepted)refused=(i<9?names[s.level]:"Copy test")+" was not confirmed by the headset.";
        if(i===2 || i===5 || i===8 || i===12) {
          if(head)head.lamps=room.lamps();
          save(i===12?9:i-2);
        }
      },session==="xr-emulated" && "__xr" in globalThis,candidate);
      timer=setInterval(()=>run?.watch(),500);
      const end=await run.start();
      if(stopped)return;
      if(end.why){line=end.why;return;}
      await trip.move(undefined,clock);
      if(stopped)return;
      results=candidate ? focusSummary(rows,candidate) : summary(rows);
      question=backendPath==="angle-gles";
      done=true;
    }catch{line="The engine test could not finish. Try again in VR.";}
    finally{
      removeEventListener("pagehide",cancel);
      clearInterval(timer);
      if(run?.running)run.stop();
      trip?.restore();
      if(lent){room.away("full"); room.spot=undefined; room.lend(false);}
      if(held)page.hold(false);
      stop=undefined; active=false;
      c.add();
      c.say(stopped?"Engine test stopped.":done?(question?blurPrompt():results.join(" ")):line);
      if(done)c.signal("show:travel");
    }
  }

  const hidden=()=>!page.inXR() || !path || another();
  const actions:UiAction[]=[
    {id:"fg-engine-check",section,kind:"line",hidden:()=>!local || !!path || another(),
      label:()=>!page.inXR()?"Enter VR to check graphics diagnostics.":checked?"No compatible graphics reading from the headset.":"Checking the headset renderer…",act(){}},
    {id:"fg-engine-transport",section,kind:"line",hidden:()=>!local || hidden() || active,
      label:()=>path+" · Copy setting only. Direct delivery and eye order are unverified.",act(){}},
    {id:"fg-engine",section,hidden:()=>!active && (hidden() || question),
      label:()=>active ? "Stop · "+line : local ? (path==="angle-vulkan"?"Compare copy settings":"Compare edge detail and copy settings")+" · local" : title, act(){if(active)stop?.();else void begin();}},
    ...([6,7] as const).map(level=>({id:"fg-engine-focus-"+level,section,
      hidden:()=>active||question||hidden()||path!=="angle-gles",
      label:"Compare "+names[level]+" with Strongest · 90 seconds",act:()=>{void begin(level);}})),
    {id:"fg-engine-blur",section,kind:"line",hidden:()=>hidden() || !question,label:blurPrompt,act(){}},
    ...(Object.keys(choices) as Blur[]).map(answer=>({id:"fg-engine-"+answer,section,hidden:()=>hidden() || !question,
      label:choices[answer],act:()=>reply(answer)})),
    ...Array.from({length:4},(_,i)=>({id:"fg-engine-result-"+i,section,kind:"line" as const,
      label:()=>results[i]??"",hidden:()=>hidden()||!results[i],act(){}})),
    {id:"fg-engine-status",section,kind:"line",hidden:()=>hidden()||!results.length,
      label:()=>!requests?"Results stay on this page.":delivered===records.length?"BitPulse received the results.":"Some results are still on this page.",act(){}},
    {id:"fg-engine-vulkan",section,kind:"line",hidden:()=>hidden()||!!focus||!results.length||path!=="angle-gles",label:vulkan,act(){}},
  ];
  c.add(...actions);
  forge.group.userData.engineVisit={records,rows,get active(){return active;},get placed(){return !!room.spot;},get path(){return path;}};
}
