import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { arrive, carriedForMs, type Walk } from "./carried-test.js";
import { HeadsetLoad } from "./headset-load.js";
import { canSend, keep, named, questButtons, questUnknown, ranAs, send, status, type Result } from "./outbox.js";
import { brushes, SculptGuide, StrokeFigures, told as toldOf } from "./sculpt-guide.js";
import { feels, sculptReport, type Felt, type SculptReport } from "./sculpt-report.js";
import { costPages, costsBefore, goneS } from "./costs.js";
import { shadowPages, shadowsBefore } from "./shadow-test.js";
import { drawFull, partsBefore, sizes } from "./size-test.js";
import { asksNotToBeTracked, goesWhere, shareSwitch, sharing } from "./share-tests.js";
import { sessionOf } from "./test-readout.js";
import { testMaps, type TestMap } from "./test-maps.js";

// What a press on a test under My Worlds → Performance tests leads to. The page of its map opens, and the test begins by
// itself once they are in VR and the map is still. Nothing hangs in the world: what there is to read stands in the menu.
/** The map each walk stands on. */
const on = { speed: "bellwater640", order: "bellwater640", size: "bellwater640", nature: "palmbay640-2", costs: "bellwater640", shadows: "bellwater640" } as const satisfies Record<Walk, TestMap>;
const names = { speed: "speed test", order: "drawing order test", size: "smaller-picture test", nature: "trees, land and sea test", costs: "test of what costs what", shadows: "sun shadows test" };
/** The menu's tab for the speed test's result (benchmark.ts), and the one for sculpting. */
export const result = "forge-compare", sculpt = "forge-sculpt-test";
/** The open meadow south of the tarn: where the map is shown from close up. In metres. */
const meadow = [0, 8, 150] as const;
/** To look ahead and put the hands down; how long a wait stays unsaid, and how often it is said again; and when it is given up. */
const breathMs = 3000, longBreathMs = 8000, quietMs = 5000, againMs = 15_000, patienceMs = 90_000;
/** How long a finished sculpting result waits for their answer. Then it goes without one. */
export const answerMs = 60_000;

export function questTests(kit: WorldKit, f: Forge, here?: TestMap, came = arrive()) {
  const c = kit.controls;
  let waiting: Walk | undefined, whole: number | undefined, since = 0, still = 0, held = 0, told = 0, last = 0;
  let phase: "" | "opening" | "wait" | "fit" | "near" | "on" | "asked" | "done" = "", figures = new StrokeFigures(f.strokeClock), guide = new SculptGuide(figures, (text) => c.say(text)), answer: { felt: Felt | null } = { felt: null }, lines: string[] = [], menuLine = "", load: HeadsetLoad | undefined, finished: Result | undefined;
  /** The finished result while their question is open: BitPulse keeps the first copy it gets, so the answer has to be in it. */
  let unsaid: Result | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  /** Their own brush, and whether the frame-rate board was on: as it was, once the test is over. */
  let own: { radiusM: number; height: number; board: boolean } | undefined;
  const board = (on: boolean) => { if (kit.monitor && kit.monitor.active !== on) kit.monitor.toggle(); };
  /** The brush of this step. The test holds it there: everyone's figures are of the same two brushes. */
  function brush(size: keyof typeof brushes) {
    own ??= { radiusM: f.radiusM, height: f.profile.height, board: !!kit.monitor?.active };
    f.profile.height = brushes[size].heightM * 1000;
    if (f.radiusM !== brushes[size].radiusM) f.resize(brushes[size].radiusM - f.radiusM);
  }
  function giveBack() {
    if (!own) return;
    f.lightLines = false;
    f.profile.height = own.height;
    f.resize(own.radiusM - f.radiusM);
    board(own.board);
    own = undefined;
  }
  const settled = () => f.inXR && f.ready && !f.transitioning && !kit.crossingActive?.();

  async function sculpting() {
    if (phase === "opening") return;
    phase = "opening";
    c.say("Opening Lantern Tarn…");
    const open = await f.openLantern?.();
    phase = open ? "wait" : "";
    if (open && !f.inXR) c.say("Press VR. The sculpting test starts when you're in.");
  }
  /** BitBrowser goes on reading the headset until it is told to stop. */
  const rest = async () => { const was = load; load = undefined; return await was?.end() ?? null; };
  function done() {
    phase = "asked";
    giveBack();
    const small = figures.group(false), large = figures.group(true), session = sessionOf(true) as "xr" | "xr-emulated", when = new Date();
    const hz = kit.editorXR?.()?.getSession()?.frameRate ?? null, mine = figures, said = answer = { felt: null };
    lines = [toldOf("Close up", small), toldOf("Whole map", large)];
    c.add();
    void rest().then((load) => {
      const body = sculptReport({ ran: ranAs(session, when), load, session, hz, small, large, felt: said.felt });
      // Begun again in the meantime: this one is over all the same, and goes.
      if (!body) return;
      const r: Result = { own: true, body, load, state: questUnknown() ? "asks" : sharing.on ? "unconfirmed" : "off" };
      if (mine === figures) finished = r;
      keep(r);
      c.add();
      if (mine === figures && phase === "asked") { unsaid = r; hurry(); }
      else if (r.state === "unconfirmed") void deliver(r);
    });
    c.say("All done. One question on your wrist: how did the ground follow your hand?");
    c.signal("show:" + sculpt);
  }
  /** Only a result that could go now is in a hurry: one that waits for a press, or for which Quest this is, waits for the answer too. */
  function hurry() {
    clearTimeout(timer);
    if (unsaid?.state === "unconfirmed") timer = setTimeout(letGo, answerMs);
  }
  /** Their question is over, with an answer or without: the result goes. */
  function letGo() {
    const r = unsaid;
    unsaid = undefined;
    clearTimeout(timer);
    if (phase === "asked") phase = "done";
    if (r) {
      r.body = { ...r.body as SculptReport, felt: answer.felt };
      if (r.state === "unconfirmed" && !sharing.on) r.state = "off";
      keep(r);
      if (r.state === "unconfirmed") void deliver(r);
    }
    c.add();
  }
  /** The result could go this moment, and only waits for their answer. */
  const waitsForAnswer = () => !!unsaid && unsaid === finished && unsaid.state === "unconfirmed" && canSend(unsaid);
  /** Said only when it didn't go: that it went stands in the menu, and their question is still open. */
  async function deliver(r: Result) {
    if (await send(r, () => c.add()) !== "sent" && !asksNotToBeTracked()) c.say(status(r));
  }
  const ended = () => phase === "asked" || phase === "done";
  const line = (id: string, label: () => string, hidden: () => boolean) => ({ id: "fg-sculpt-" + id, section: sculpt, kind: "line" as const, label, hidden, act() {} });

  if (here) {
    // A test map's page has no editor. The Forge's own tile opens the test and its result there.
    if (!c.worldTile) c.worldMenu({ name: "Forge", icon: "raise", deskArch: true, tabs: [result] });
  } else {
    f.sculptTest = () => void sculpting();
    c.addSection({ id: sculpt, label: "Sculpting test", icon: "raise" });
    c.add(
      line("step", () => guide.line, () => phase !== "on"),
      { id: "fg-sculpt-again", section: sculpt, label: "Start over", hidden: () => phase !== "on" && phase !== "done", act() { void rest(); phase = "wait"; kit.closeEditor?.(); c.add(); } },
      line("goes", () => goesWhere, () => phase !== "on"),
      shareSwitch(kit, "fg-sculpt-share", sculpt, () => phase !== "on"),
      line("asks", () => "How did the ground follow your hand?", () => phase !== "asked"),
      ...(Object.keys(feels) as Felt[]).map((felt) => ({
        id: "fg-sculpt-" + feels[felt].toLowerCase().replaceAll(" ", "-"), section: sculpt, label: feels[felt], hidden: () => phase !== "asked",
        act() { answer.felt = felt; letGo(); },
      })),
      line("felt", () => "Your answer: " + (answer.felt ? feels[answer.felt].toLowerCase() : "none") + ".", () => phase !== "done"),
      line("status", () => (waitsForAnswer() ? "The result goes to BitPulse with your answer, or without one after a minute." : finished ? status(finished) : ""), () => !ended() || !finished),
      ...questButtons("fg-sculpt-quest", sculpt, () => !ended() || finished?.state !== "asks", (quest) => {
        named(finished!, quest);
        c.add();
        if (unsaid === finished) hurry();
        else if (sharing.on) void deliver(finished!);
      }),
      {
        id: "fg-sculpt-send", section: sculpt, label: () => (finished?.state === "off" ? "Send this one" : "Send again"),
        hidden: () => !ended() || !finished || !canSend(finished) || waitsForAnswer(), act() { letGo(); void deliver(finished!); },
      },
      ...[0, 1].map((i) => line("result-" + i, () => lines[i] ?? "", () => !ended() || !lines[i])),
      { id: "fg-sculpt-back", section: sculpt, label: "Back to your world", hidden: () => !["on", "asked", "done"].includes(phase), act() { letGo(); void rest(); giveBack(); phase = ""; c.add(); f.leaveTest?.(); } },
    );
    globalThis.addEventListener?.("pagehide", () => { if (unsaid) letGo(); });
  }

  const next = came?.test, before = partsBefore(came?.parts), costs = costsBefore(came?.parts), shadows = shadowsBefore(came?.parts),
    pages = next === "shadows" ? shadowPages.length : next === "costs" ? costPages.length : sizes.length, part = (next === "shadows" ? shadows : next === "costs" ? costs : before).length + 1;
  /** Several pages long: it says which this is, and gives more time to look ahead. */
  const long = (test?: Walk) => test === "size" || test === "costs" || test === "shadows";
  /** As it is said: the smaller-picture test is three pages long, and says which this is. */
  const called = (test: Walk) => names[test] + (long(test) && part > 1 ? ", part " + part + " of " + pages + "," : "");
  /** What to do, before it starts. */
  const ask = (test: Walk) => test === "shadows" ? (part === 1 ? "Two parts, about five minutes in all. The sun's shadows go on and off by themselves. Bellwater is overcast, so you hardly see them there; in the second part you will. The picture may stand still for a moment. Don't open Agents until both are done. Look straight ahead and hold your head still in each view. "
    : "Look straight ahead and hold your head still again. ") : test === "costs" ? (part === 1 ? "Four parts, about eight minutes in all. Parts of the picture go missing or look wrong on purpose. Don't open Agents until all are done. Look straight ahead and hold your head still in each view. "
    : "Look straight ahead and hold your head still again. " + (costPages[part - 1]!.size < 1 ? "This part looks blurrier on purpose. "
      : goneS(costPages[part - 1]!) ? "For about a minute the world goes away and you see only a plain color. That's part of the test. " : "The picture will look wrong at times, on purpose. ")) : test !== "size" ? "Look straight ahead and touch nothing. " :
    part === 1 ? "Three parts, about 40 seconds each. Don't open Agents until all three are done. The middle one looks blurrier on purpose. Look straight ahead and hold your head still in each view. "
      : "Look straight ahead and hold your head still again. " + (part === 2 ? "This part looks blurrier on purpose. " : "The picture is sharp again. ");
  if (next && next !== "sculpting" && here === (next === "shadows" ? shadowPages[part - 1]!.map : next === "costs" ? costPages[part - 1]!.map : on[next])) {
    waiting = next;
    since = performance.now();
    f.testWaits = "Press VR. The " + called(next) + " starts by itself when you're in.";
    if (!f.inXR) c.say(f.testWaits);
  }
  /** What is still in the way of a test, in words, or nothing. */
  const inTheWay = () => !f.ready ? "the map to load" : f.transitioning || kit.crossingActive?.() ? "you to arrive" : "";
  const waits = (text: string) => { if (f.testWaits !== text) { f.testWaits = text; c.add(); } };
  function giveUp(why: string) {
    const size = long(waiting);
    waiting = f.testWaits = undefined;
    drawFull();
    c.add();
    c.say("The test didn't start: " + why + " " + (size ? "Start it again under My Worlds." : "In VR, open the Forge menu and press Run the speed test."));
  }
  /** Begins the test once all is still. Never a silent wait: it says what it waits for, and gives up in the end. */
  function begin(test: Walk, now: number) {
    // A headset taken off for a while is no wait.
    const passed = last ? Math.min(now - last, 1000) : 0;
    last = now;
    if (!f.inXR) return now - since > carriedForMs ? giveUp("nobody was in VR for three minutes.") : undefined;
    // Their own menu is no fault of the map's: the test waits for it as long as they like, and the menu says so.
    if (kit.editingBlocked?.()) {
      still = 0;
      return waits("The " + called(test) + " starts three seconds after you close this menu.");
    }
    let what = inTheWay();
    if (!what) {
      if (!still) {
        still = now;
        waits("The " + called(test) + " starts now.");
        c.say(ask(test) + "The " + called(test) + " starts now. Opening the menu stops it.");
      }
      if (now - still < (long(test) ? longBreathMs : breathMs)) return;
      if (test === "shadows" ? f.startTest?.(false, undefined, undefined, shadows) : test === "costs" ? f.startTest?.(false, undefined, costs) : test === "size" ? f.startTest?.(false, before) : f.startTest?.(test === "order")) return void (waiting = f.testWaits = undefined);
      what = "the map to come to rest";
    } else still = 0;
    held += passed;
    if (held > patienceMs) return giveUp("it waited " + Math.round(patienceMs / 1000) + " seconds for " + what + ".");
    waits("The " + called(test) + " waits for " + what + ".");
    if (held >= quietMs && (!told || now - told >= againMs)) {
      told = now;
      c.say(f.testWaits!);
    }
  }

  /** Each frame. Everything waits for VR and a settled map, so a press is never lost to loading. */
  return function update(now: number) {
    // Begun by a press on the page itself in the meantime.
    if (waiting && !f.testWaits) waiting = undefined;
    if (waiting) return begin(waiting, now);
    if (phase === "wait" && settled()) {
      phase = "fit";
      f.panel = "terrain";
      f.lowering = false;
      f.useShape();
      // Fitting keeps the brush that is already chosen.
      f.toggleView(true);
      kit.closeEditor?.();
      c.add();
    } else if (phase === "fit" && settled() && f.view.active) {
      phase = "near";
      brush("near");
      // The test reads its own figures: nothing hangs between them and the table.
      board(false);
      // A line must jump out, and show how far the ground trails behind the hand.
      f.lightLines = true;
      f.view.zoom(...meadow, brushes.near.scale);
      since = now;
    } else if (phase === "near" && settled() && now - since > 1000) {
      phase = "on";
      whole = undefined;
      f.strokeClock.clear();
      figures = new StrokeFigures(f.strokeClock);
      guide = new SculptGuide(figures, (text) => c.say(text));
      guide.begin(now);
      finished = undefined;
      (load = new HeadsetLoad()).start();
      c.add();
    } else if (phase === "on" && f.inXR && !f.transitioning && !kit.crossingActive?.()) {
      // Not `settled()`: the editor is not ready while a line is drawn, nor while its ground is finished.
      // An open menu stops the clock of the hints, not the test.
      if (kit.editingBlocked?.()) return guide.rest(now);
      if (guide.update({ now, drawing: f.busyDrawing, radiusM: f.radiusM })) return done();
      if (guide.step === "between") {
        // First the finished ground of the last line, then the whole map, and a second for it to stand still.
        if (whole === undefined) { if (f.ready && guide.landed(now)) { whole = now; f.toggleView(true); } }
        else if (f.ready && now - whole > 1000) { brush("whole"); guide.opened(now); }
      } else if (!f.busyDrawing) brush(guide.step === "near" ? "near" : "whole");
      if (menuLine !== guide.line) { menuLine = guide.line; c.add(); }
    }
  };
}
