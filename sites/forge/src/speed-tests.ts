import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { worldsSheet } from "./worlds-sheet.js";
import { singleTests } from "./speed-drivers.js";
import { inBitBrowser } from "./ran.js";
import { goesWhere, sharing, shareSwitch } from "./share-tests.js";
import { heldBack, kept, outboxRows } from "./outbox.js";
import { exclusive, parts, plan, readJournal, SpeedRun, timeLeft, type Journal, type Mode } from "./speed-run.js";
import type { Trip } from "./speed-measure.js";

/** Keep links to exhibits and the error for a failed opening. */
export const oldSpeedRow = (id:string) => id === "fg-tests" ||
  id.startsWith("fg-test-") && !/^fg-test-(rooms|stress|lantern|why)$/.test(id);
const device = {
  getItem: (key:string) => localStorage.getItem(key),
  setItem: (key:string,value:string) => localStorage.setItem(key,value),
};
function latest() {
  try { return readJournal(device); } catch { return; }
}
const mode = (f: Forge): Mode => !f.inXR ? "desk" : inBitBrowser() ? "bitbrowser" : "headset";
const number = (j: Journal) => j.attempts.length + 1;
function progress(j: Journal, walls: boolean) {
  const total = j.attempts.length + j.queue.length;
  return "Part " + number(j) + " of " + total + " · " + parts[j.queue[0]][0] + " · " + timeLeft(j.queue,j.mode,walls) + " left";
}
function report(j: Journal, index: number) {
  const key = plan(j.mode)[index], label = parts[key][0];
  const list = j.attempts.filter(a => a.key === key), last = list.at(-1);
  if (!last) return label + (j.finished === "stopped" && j.queue[0] === key ? " · Stopped" : " · Not reached");
  const stopped = list.length === 2 ? "Stopped here · " : "";
  const note = last.outcome === "skipped" ? "Skipped · " + last.note :
    last.outcome === "interrupted" && list.length === 2 ? "Stopped again · Left out" : last.note;
  const memory = last.before && last.after ? " · " + (["geometries","textures","programs"] as const)
    .map(k => last.before![k] + "→" + last.after![k]).join(" / ") : "";
  return label + " · " + stopped + note + memory;
}
// Remember only the tool state, never the test world's selection or its object references.
export function rememberSpeedTool(f: Forge) {
  const { mode, panel, form, lowering, volume, radiusM, lastBrush, lastCoating } = f;
  const { tool, landRadius, plantRadius } = f.blockout;
  const comments = f.pen?.enabled, radii = { ...f.radii }, profile = { ...f.profile };
  return () => {
    if (!mode) return;
    Object.assign(f, { panel, form, lowering, volume });
    f.setMode(mode, tool, comments);
    for (const key of Object.keys(f.radii) as (keyof typeof radii)[]) delete f.radii[key];
    Object.assign(f.radii, radii);
    Object.assign(f.profile, profile);
    Object.assign(f.blockout, { landRadius, plantRadius });
    Object.assign(f, { radiusM, lastBrush, lastCoating });
    f.note?.();
  };
}

export function speedScreen(kit: WorldKit, f: Forge, available: () => boolean, trip: Trip) {
  const c = kit.controls, section = "forge-speed", walls = !!f.blockout.coatings.fine;
  let journal = latest(), opened = false, preparing = false, error = "";
  c.addSection({id:section, label:"Speed tests", icon:"play",
    workspace:() => f.inXR ? worldsSheet(section) : undefined});
  const show = () => {
    opened = true;
    c.add();
    c.signal("show:" + section);
  };
  const single = () => singleTests.get(f)?.();
  // A cached page may return with its old JS state. Release the manual clock before it freezes.
  window.addEventListener?.("pagehide", () => single()?.());
  let stopping = false;
  const stop = () => {
    if (f.sculptVisit) {
      f.sculptVisit.abort();
      // Leave any edits a person made in front of them, with Return still available.
      if (f.temporarySpeedScene && available() && trip.canReturn()) restore();
      c.say("Sculpting test stopped.");
      return;
    }
    const cancel = single();
    if (cancel) { cancel(); c.add(); return; }
    if (stopping) return;
    stopping = true;
    run.stop();
    c.add();
    c.say("Stopping speed tests…");
  };
  const run = new SpeedRun(device,exclusive,{
    counts: () => f.speedCounts(),
    update(j) {
      journal = j;
      if (!j.started) return;
      const text = progress(j,walls);
      c.add();
      c.say(text + " · Stop in Speed tests");
    },
    async measure(key,signal) {
      const {measure} = await import("./speed-measure.js");
      if (f.unseen || f.inXR !== (journal!.mode !== "desk")) run.suspend();
      if (signal.aborted) return { outcome:"interrupted", note:"Stopped" };
      return measure(kit,f,trip,key,signal,journal!);
    },
  });
  const busy = () => preparing || run.busy || !!single();
  const pending = () => !!journal && !journal.finished && !busy();
  const summary = () => !!journal?.finished && !busy();
  const hide = () => !opened;
  const home = () => hide() || busy();
  const manualHidden = () => home() || pending() || !!f.sculptVisit;
  f.speedExtras = () => !manualHidden();
  function freeToLeave() {
    if (available()) return true;
    error = "Finish the current task in My Worlds first.";
    c.say(error);
    c.add();
    return false;
  }
  const extra = (test:"size"|"costs", label:string): UiAction => ({
    id:"fg-speed-"+test, section, label, icon:"play",
    hidden:()=>manualHidden() || !trip.manual || !!f.sceneFrame,
    act:()=>{ if (!manualHidden() && freeToLeave() && !f.sceneFrame) trip.manual?.(test); }
  });
  const suspend=()=>run.suspend();
  const hidden = () => { if (f.unseen || f.headset?.visibilityState === "visible-blurred") suspend(); };
  const start = async (again = false, abandon = false) => {
    if (busy() || f.sculptVisit || again !== pending()) return;
    if (!available()) { error = "Finish the current task in My Worlds first."; c.add(); return; }
    stopping = abandon;
    preparing = true;
    error = "";
    const session = kit.editorXR?.()?.getSession();
    c.add();
    try {
      session?.addEventListener("end",suspend);
      session?.addEventListener("visibilitychange",hidden);
      document.addEventListener("visibilitychange",hidden);
      window.addEventListener("pagehide",suspend);
      await run.begin(mode(f),again ? journal : undefined,abandon,async () => {
        if (f.frameProbe || f.sceneFrame || f.benchmarkFrame) throw Error("Finish the other test first.");
        await trip.prepare(again);
        f.closeWorlds?.();
        kit.closeEditor?.();
      });
    } catch (e) {
      error = e instanceof Error ? e.message.replaceAll("the tour","Speed tests") : "Couldn't start. Try again.";
      journal = latest();
    } finally {
      session?.removeEventListener("end",suspend);
      session?.removeEventListener("visibilitychange",hidden);
      document.removeEventListener("visibilitychange",hidden);
      window.removeEventListener("pagehide",suspend);
      // Loading a world and retiring its test driver must finish before the drawing reopens.
      if (stopping && trip.canReturn()) {
        try { await trip.restore(); }
        catch { error = "Couldn’t reopen your drawing. Try Return to my drawing."; }
      }
      stopping = false;
      preparing = false;
      show();
    }
  };
  const open = () => { if (!busy()) { journal = latest(); error = ""; } show(); };
  const back = (library = true) => {
    if (busy()) return;
    // Close the panel but keep its tab reachable after a drawing is chosen.
    kit.closeEditor?.();
    c.add();
    if (!library) return;
    if (f.inXR) c.signal("show:my-worlds");
    else f.openWorlds?.();
  };
  const restore = () => {
    if (busy() || pending() || !freeToLeave() || !trip.canReturn()) return;
    f.sculptVisit?.abort();
    back(false);
    void trip.restore();
  };
  f.speedCommand = action => {
    // A status label is not an acknowledgement of an unavailable command.
    if (f.sculptVisit && (action === "start" || action === "resume")) return;
    if (action === "resume" && !pending() || action === "start" && (busy() || pending()) ||
        action === "stop" && !busy() && !pending() && !f.sculptVisit || action === "back" && busy() ||
        action === "return" && (busy() || pending() || !trip.canReturn() || !available())) return;
    if ((action === "start" || action === "resume" || action === "stop" && pending()) && !available()) return;
    if (action === "open") open();
    if (action === "start" || action === "resume") {
      if (!opened) open();
      void start(action === "resume");
    }
    if (action === "stop") { if (f.sculptVisit || busy()) stop(); else if (pending()) void start(true,true); }
    if (action === "back") back();
    if (action === "return") restore();
    if (f.sculptVisit) return "Sculpting test in progress.";
    if (error) return error;
    if (single()) return "Timing this view.";
    if (busy()) return journal?.started ? progress(journal,walls) : "Preparing";
    if (pending()) return "Stopped at part " + number(journal!) + ". Go on?";
    if (summary()) return plan(journal!.mode).map((_,i) => report(journal!,i)).join("\n");
    return "Speed tests";
  };
  const line = (id:string,label:() => string, hidden = home): UiAction =>
    ({id:"fg-speed-"+id, section, kind:"line", label, hidden, act() {}});
  c.add(
    line("problem",() => error,() => home() || !error),
    line("progress",() => single() ? "Timing this view…" : stopping ? "Stopping and returning to your drawing…" : journal?.started ? progress(journal,walls) : "Getting ready…",() => hide() || !busy()),
    {id:"fg-speed-stop",section,icon:"close",tone:"primary",label:"Stop",hidden:() => hide() || stopping || (!run.busy && !f.sculptVisit && !single()),act:stop},
    line("guiding",() => f.inXR ? "Sculpting is running. Follow the guide on your wrist." : "Enter VR to start sculpting, or press Stop.",() => hide() || !f.sculptVisit),
    line("resume",() => (journal!.started ? "The speed test stopped at part " + number(journal!) + "." : "The speed test paused between parts.") + " Go on?",() => home() || !pending()),
    line("notice",() => !f.inXR ? "Desktop results stay on this device." : !sharing.on ?
      "Sharing is off. Results stay on this device." : heldBack() || "Eligible results go to BitPulse while the tests run."),
    {id:"fg-speed-start",section,icon:"play",tone:"primary",label:() => pending() ? "Go on" : summary() ? "Start anew" : "Start",
      hidden:() => home() || !!f.sculptVisit,act:() => void start(pending())},
    line("estimate",() => (pending() ? timeLeft(journal!.queue,journal!.mode,walls) : timeLeft(plan(mode(f)),mode(f),walls)) + " plus loading. You can stop any time.",() => home() || !!f.sculptVisit),
    {id:"fg-speed-abandon",section,icon:"close",label:"End this run",hidden:() => home() || !pending(), act:() => void start(true,true)},
    {id:"fg-speed-return",section,icon:"previous",label:"Return to my drawing",hidden:() => home() || pending() || !trip.canReturn(),act:restore},
    {id:"fg-speed-back",section,icon:"previous",label:"Back to My Worlds",hidden:home,act:() => back()},
    line("result",() => {
      const j = journal!, done = j.attempts.filter(a => a.outcome === "done").length;
      const sent = j.attempts.filter(a => a.sent === true || (a.sent === undefined && a.outcome === "done" && /^Sent( ·|$)/.test(a.note))).length;
      return (j.finished === "done" ? "Finished" : "Stopped") + " · " + done + (done === 1 ? " part ran · " : " parts ran · ") + sent + " sent during this run · " + kept().length + " in the outbox";
    },() => home() || !summary()),
    line("counts",() => "Before → after each part on this device · geometries / textures / programs",() => home() || !summary()),
    ...plan("bitbrowser").map((_,i) => line("part-"+i,() => report(journal!,i),() => home() || !summary() || i >= plan(journal!.mode).length)),
    line("what",() => "Start runs the tour automatically. Stand still for the guard room, Fern Falls, Bellwater, Palm Bay and a house build. Stop returns to your drawing.",() => home() || summary() || !!f.sculptVisit),
    line("device",() => (summary() ? journal!.mode : mode(f)) === "desk" ?
      "At a desk, measurements stay on this device. Enter VR for the full routes." :
      "Keep your headset on. Open Speed tests on your wrist for progress or Stop."),
    line("switches",() => (summary() ? journal!.mode : mode(f)) !== "bitbrowser" ?
      "Drawing order, sun shadows and graphics costs need BitBrowser in VR." : "Full-size cost switches stay here. BitPulse requires both sizes."),
    line("limits",() => "Optional tests · Sculpting needs your hands. The smaller picture and full cost comparison open separate BitBrowser sessions.",manualHidden),
    {id:"fg-speed-sculpt",section,icon:"raise",label:"Sculpting · Lantern Tarn and a crowded map",
      hidden:()=>manualHidden() || !f.sculptTest || !!f.sceneFrame,
      act:()=>{ if (!manualHidden() && freeToLeave() && !f.sceneFrame) f.sculptTest?.(); }},
    line("restart",() => "For the next two tests, restart BitBrowser first and leave Agents closed.",manualHidden),
    extra("size","Smaller picture · BitBrowser"),
    extra("costs","What costs what · Both sizes · BitBrowser"),
    shareSwitch(kit,"fg-speed-share",section,home),
    line("privacy",() => "Shared results include speed figures, browser, headset, picture size and day. " + goesWhere.slice(goesWhere.indexOf("No name"))),
    ...outboxRows(kit,"fg-speed-out",section,home)
  );
}
