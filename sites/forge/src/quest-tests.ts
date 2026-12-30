import { testSettings, type TestSettings } from "./test-settings.js";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { arrive, carriedForMs, type Walk } from "./carried-test.js";
import { HeadsetLoad } from "./headset-load.js";
import { canSend, goesByItself, keep, ranAs, send, status, type Result } from "./outbox.js";
import { PictureWatch, type RunPicture } from "./run-picture.js";
import { besideTarn, brushes, crowd, SculptGuide, StrokeFigures, tarn, told as toldOf, type Group } from "./sculpt-guide.js";
import { crowdedReport, feels, sculptReport, type CrowdedReport, type Felt, type SculptReport } from "./sculpt-report.js";
import { costPages, costsBefore, goneS } from "./costs.js";
import { shadowPages, shadowsBefore } from "./shadow-test.js";
import { drawFull, partsBefore, sizes } from "./size-test.js";
import { asksNotToBeTracked, goesWhere, shareSwitch, sharing, told as shareTold } from "./share-tests.js";
import { sessionOf } from "./test-readout.js";
import { testMaps, type TestMap } from "./test-maps.js";

// What a press on a test (a door of the dev world, or `?tests=all`) leads to. The page of its map opens, and the test begins by
// itself once they are in VR and the map is still. Nothing hangs in the world: what there is to read stands in the menu.
/** The map each walk stands on. */
const on = { speed: "bellwater640", order: "bellwater640", size: "bellwater640", nature: "palmbay640-2", costs: "bellwater640", shadows: "bellwater640" } as const satisfies Record<Walk, TestMap>;
const names = { speed: "speed test", order: "drawing order test", size: "smaller-picture test", nature: "trees, land and sea test", costs: "test of what costs what", shadows: "sun shadows test" };
/** The menu's tab for the speed test's result (benchmark.ts), and the one for sculpting. */
export const result = "forge-compare", sculpt = "forge-sculpt-test";
/** To look ahead and put the hands down; how long a wait stays unsaid, and how often it is said again; and when it is given up. */
const breathMs = 3000, longBreathMs = 8000, quietMs = 5000, againMs = 15_000, patienceMs = 90_000;
/** How long a finished sculpting result waits for their answer. Then it goes without one. */
export const answerMs = 60_000;

export function questTests(kit: WorldKit, f: Forge, here?: TestMap, came = arrive()) {
  const c = kit.controls;
  let waiting: Walk | undefined, whole: number | undefined, over: number | undefined, since = 0, still = 0, held = 0, told = 0, last = 0, telling = false;
  let phase: "" | "opening" | "wait" | "fit" | "near" | "on" | "asked" | "done" = "", figures = new StrokeFigures(f.strokeClock), guide = new SculptGuide(figures, (text) => c.say(text)), answer: { felt: Felt | null } = { felt: null }, lines: string[] = [], menuLine = "", load: HeadsetLoad | undefined;
  /** Lantern Tarn, then the crowded map. `first`: what the small brush came to on Lantern Tarn. */
  let stage = tarn, placed = false, first: Group | undefined;
  /** This run's results, one for each part, and those still waiting for the one answer: BitPulse keeps the first copy it gets, so it has to be in it. */
  let finished: Result[] = [], unsaid: Result[] = [], timer: ReturnType<typeof setTimeout> | undefined;
  /** The tests' own settings, both parts long. Detail gives way by itself here, as it does for everybody who draws. */
  let settings: TestSettings | undefined;
  const setAll = () => { if (settings) return settings.again(); settings = testSettings(kit, f, { detail: false }); void settings.rate(); };
  const setBack = () => { void settings?.release(); settings = undefined; };
  let guideForm: Forge["form"];
  const raising = () => (f.mode ?? "add") === "add" && !f.blockout?.tool && !f.volume && f.form === guideForm;
  // Borrow only Raise. The editor's resize command can edit a selected effect.
  function brush(size: keyof typeof brushes) {
    if (!f.releaseSculptBrush) {
      const { radiusM, profile: { height } } = f;
      f.releaseSculptBrush = () => {
        f.releaseSculptBrush = undefined;
        f.sizeHeld = f.lightLines = false;
        f.clearSculptLight?.();
        f.radiusM = radiusM;
        f.profile.height = height;
        if (f.radii) f.radii.add = radiusM;
      };
      f.sizeHeld = f.lightLines = true;
    }
    const target = brushes[size];
    if (f.radiusM === target.radiusM && f.profile.height === target.heightM * 1000) return;
    f.radiusM = target.radiusM;
    f.profile.height = target.heightM * 1000;
    f.note?.();
  }
  function giveBack() {
    setBack();
    if (f.releaseSculptBrush) {
      f.releaseSculptBrush();
      f.note?.();
    }
  }
  /** A place's own view of the map. Without one, the whole map as it was fitted. */
  const show = ({ at }: (typeof stage.places)[number]) => { if (at) f.view.zoom(...at.point, at.scale, ...(at.over ? [at.over] as const : [])); };
  const settled = () => f.inXR && f.ready && !f.transitioning && !kit.crossingActive?.();

  // A stroke changes the root. Only a new visit to a map changes gameSession.
  let visitSession: number;
  function leaveGuide() {
    f.sculptVisit = undefined;
    phase = "";
    over = whole = undefined;
    void rest();
    giveBack();
    letGo();
  }
  async function sculpting() {
    if (f.sculptVisit || f.speedExtras?.() === false || f.sceneFrame || f.benchmarkFrame || f.frameProbe) return;
    letGo();
    const visit = f.sculptVisit = new AbortController();
    visit.signal.addEventListener("abort", () => {
      if (f.sculptVisit === visit) leaveGuide();
    }, { once: true });
    stage = tarn;
    phase = "opening";
    finished = [];
    lines = [];
    first = undefined;
    answer = { felt: null };
    c.add();
    c.say("Opening Lantern Tarn…");
    const open = await f.openLantern?.(visit.signal);
    if (f.sculptVisit !== visit) return;
    if (!open) return visit.abort();
    visitSession = f.gameSession;
    phase = "wait";
    c.add();
    if (!f.inXR) c.say("Press VR. The sculpting test starts when you're in.");
  }
  /** How this part's picture is drawn. */
  let picture: PictureWatch | undefined;
  /** BitBrowser goes on reading the headset until it is told to stop. */
  const rest = async () => { const was = load; load = undefined; return await was?.end() ?? null; };
  /** A part is over. Its result is written down at once, and goes with the one answer after both. */
  function done() {
    const session = sessionOf(true) as "xr" | "xr-emulated", when = new Date(), said = answer, hz = kit.editorXR?.()?.getSession()?.frameRate ?? null, set = settings?.word, seen = picture, reading = load;
    seen?.look();
    picture = undefined;
    let made: (load: Result["load"], picture?: RunPicture) => SculptReport | CrowdedReport | undefined;
    if (stage === tarn) {
      const small = first = figures.group(false), large = figures.group(true);
      lines = [toldOf("Close up", small), toldOf("Whole map", large)];
      made = (load, picture) => sculptReport({ ran: ranAs(session, when), load, session, hz, small, large, felt: said.felt, settings: set, picture });
    } else {
      const heapSmall = figures.group(false, "heapSmall"), heapLarge = figures.group(true, "heapLarge"), riverLarge = figures.group(true, "riverLarge");
      const beside = first && besideTarn(first, heapSmall);
      lines = [...lines, toldOf("Crowded, close up", heapSmall), toldOf("Wood with the river", riverLarge), toldOf("Crowded, further away", heapLarge), ...(beside ? [beside] : [])];
      made = (load, picture) => crowdedReport({ ran: ranAs(session, when), load, session, hz, heapSmall, heapLarge, riverLarge, felt: said.felt, settings: set, picture });
    }
    void rest().then((load) => {
      const body = made(load, seen?.shown(reading?.vr));
      // Begun again in the meantime: this one is over all the same, and goes.
      if (!body) return;
      const r: Result = { own: true, body, load, state: sharing.on ? "unconfirmed" : "off" }, mine = said === answer;
      if (mine) finished.push(r);
      keep(r);
      c.add();
      if (mine && phase !== "done" && phase !== "") { unsaid.push(r); if (phase === "asked") hurry(); }
      else if (r.state === "unconfirmed") void deliver([r]);
    });
    if (stage === tarn) void crowded();
    else question();
  }
  /** The second part, by itself. Where its map doesn't open, the first part is the whole test. */
  async function crowded() {
    const visit = f.sculptVisit;
    if (!visit) return;
    stage = crowd;
    phase = "opening";
    c.say("Good. Now a crowded map.");
    c.add();
    const open = await f.openCrowded?.(visit.signal);
    if (f.sculptVisit !== visit) return;
    if (open) { visitSession = f.gameSession; phase = "wait"; c.add(); }
    else question();
  }
  function question() {
    f.sculptVisit = undefined;
    phase = "asked";
    giveBack();
    c.add();
    hurry();
    c.say("All done. One question on your wrist: how did the ground follow your hand?");
    c.signal("show:" + sculpt);
  }
  /** Only a result that could go now is in a hurry: one that waits for a press waits for the answer too. */
  function hurry() {
    clearTimeout(timer);
    timer = unsaid.some((r) => r.state === "unconfirmed") ? setTimeout(letGo, answerMs) : undefined;
  }
  /** Their question is over, with an answer or without: the results go. */
  function letGo() {
    const all = unsaid;
    unsaid = [];
    clearTimeout(timer);
    timer = undefined;
    if (phase === "asked") phase = "done";
    for (const r of all) {
      r.body = { ...r.body as SculptReport | CrowdedReport, felt: answer.felt };
      if (r.state === "unconfirmed" && !sharing.on) r.state = "off";
      keep(r);
    }
    const now = all.filter((r) => r.state === "unconfirmed");
    if (now.length) void deliver(now);
    c.add();
  }
  /** The results could go this moment, and only wait for their answer. */
  const waitsForAnswer = () => unsaid.some((r) => r.state === "unconfirmed" && canSend(r));
  /** The one to read about: the first that hasn't arrived, or the last. */
  const newest = () => finished.find((r) => r.state !== "sent") ?? finished.at(-1);
  /** At once, since the page may be closing. Said only when one didn't go: that they went stands in the menu, and their question may still be open. */
  async function deliver(all: Result[]) {
    await Promise.all(all.map((r) => send(r, () => c.add())));
    const left = all.find((r) => r.state !== "sent");
    if (left && !asksNotToBeTracked()) c.say(status(left));
  }
  const ended = () => phase === "asked" || phase === "done";
  // A previous result can stay visible while automatic tests own the controls.
  const elsewhere = () => !f.sculptVisit && f.speedExtras?.() === false;
  const noRestart = () => elsewhere() || (phase !== "on" && phase !== "done");
  const noBack = () => elsewhere() || (phase !== "on" && !ended());
  const line = (id: string, label: () => string, hidden: () => boolean) => ({ id: "fg-sculpt-" + id, section: sculpt, kind: "line" as const, label, hidden, act() {} });

  if (here) {
    // A test map's page has no editor. The Forge's own tile opens the test and its result there.
    if (!c.worldTile) c.worldMenu({ name: "Forge", icon: "raise", deskArch: true, tabs: [result] });
  } else {
    f.sculptTest = () => void sculpting();
    c.addSection({ id: sculpt, label: "Sculpting test", icon: "raise" });
    c.add(
      line("step", () => guide.line, () => phase !== "on"),
      {
        id: "fg-sculpt-again", section: sculpt, label: () => (phase === "on" && stage === crowd ? "Start this map over" : "Start over"), hidden: noRestart,
        act() { if (noRestart()) return; kit.closeEditor?.(); if (phase === "done") return void sculpting(); void rest(); phase = "wait"; c.add(); },
      },
      // Nobody has to do the second part: what they drew so far counts.
      { id: "fg-sculpt-stop", section: sculpt, label: "Stop here", hidden: () => phase !== "on" || stage !== crowd || f.busyDrawing, act() { if (phase !== "on" || stage !== crowd || f.busyDrawing) return; kit.closeEditor?.(); done(); } },
      line("goes", () => goesWhere, () => phase !== "on"),
      shareSwitch(kit, "fg-sculpt-share", sculpt, () => phase !== "on"),
      line("asks", () => "How did the ground follow your hand?", () => phase !== "asked"),
      ...(Object.keys(feels) as Felt[]).map((felt) => ({
        id: "fg-sculpt-" + feels[felt].toLowerCase().replaceAll(" ", "-"), section: sculpt, label: feels[felt], hidden: () => phase !== "asked",
        act() { answer.felt = felt; letGo(); },
      })),
      line("felt", () => "Your answer: " + (answer.felt ? feels[answer.felt].toLowerCase() : "none") + ".", () => phase !== "done"),
      line("status", () => (waitsForAnswer() ? "The result goes to BitPulse with your answer, or without one after a minute." : newest() ? status(newest()!) : ""), () => !ended() || !newest()),
      {
        id: "fg-sculpt-send", section: sculpt, label: () => (newest()?.state !== "off" ? "Send again" : finished.length > 1 ? "Send these" : "Send this one"),
        hidden: () => !ended() || !finished.some(canSend) || waitsForAnswer(), act() { letGo(); void deliver(finished.filter(canSend)); },
      },
      ...[0, 1, 2, 3, 4, 5].map((i) => line("result-" + i, () => lines[i] ?? "", () => !ended() || !lines[i])),
      { id: "fg-sculpt-back", section: sculpt, label: "Back to your world", hidden: noBack, act() {
        if (noBack()) return;
        if (f.sculptVisit) f.sculptVisit.abort();
        else leaveGuide();
        if (!f.speedCommand?.("return")) f.leaveTest?.();
      } },
    );
    globalThis.addEventListener?.("pagehide", () => {
      f.sculptVisit?.abort();
      if (unsaid.length) letGo();
    });
  }

  const next = came?.test, before = partsBefore(came?.parts), costs = costsBefore(came?.parts), shadows = shadowsBefore(came?.parts),
    pages = next === "shadows" ? shadowPages.length : next === "costs" ? costPages.length : sizes.length, part = (next === "shadows" ? shadows : next === "costs" ? costs : before).length + 1;
  /** Several pages long: it says which this is, and gives more time to look ahead. */
  const long = (test?: Walk) => test === "size" || test === "costs" || test === "shadows";
  /** As it is said: the smaller-picture test is three pages long, and says which this is. */
  const called = (test: Walk) => names[test] + (long(test) && part > 1 ? ", part " + part + " of " + pages + "," : "");
  /** Agents can stay open, hidden, for up to half an hour after its menu closes, and a message arriving there could cost a frame. */
  const fresh = (test: Walk) => long(test) && part === 1 ? "If BitBrowser has been open for a while, close it completely and open it again first. " : "";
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
    if (!f.inXR) c.say(fresh(next) + f.testWaits);
  }
  /** What is still in the way of a test, in words, or nothing. */
  const inTheWay = () => !f.ready ? "the map to load" : f.transitioning || kit.crossingActive?.() ? "you to arrive" : "";
  const waits = (text: string) => { if (f.testWaits !== text) { f.testWaits = text; c.add(); } };
  function giveUp(why: string) {
    const size = long(waiting);
    waiting = f.testWaits = undefined;
    drawFull();
    c.add();
    c.say("The test didn't start: " + why + " " + (size ? "Start it again from My Worlds → Dev Worlds." : "In VR, open the Forge menu and press Run the speed test."));
  }
  /** Begins the test once all is still. Never a silent wait: it says what it waits for, and gives up in the end. */
  function begin(test: Walk, now: number) {
    // A headset taken off for a while is no wait.
    const passed = last ? Math.min(now - last, 1000) : 0;
    last = now;
    if (!f.inXR) return now - since > carriedForMs ? giveUp("nobody was in VR for three minutes.") : undefined;
    // Before the first one that begins by itself in this browser they see what is sent, with its switch. Closing that starts it.
    const tell = !shareTold.before && goesByItself() && !inTheWay();
    // One that already stands open on something else is theirs to close first.
    if (tell && !kit.editingBlocked?.()) { telling = true; c.signal("show:" + result); }
    if (tell && telling && kit.editingBlocked?.()) shareTold.now();
    // Their own menu is no fault of the map's: the test waits for it as long as they like, and the menu says so.
    if (kit.editingBlocked?.()) {
      still = 0;
      return waits("The " + called(test) + " starts three seconds after you close this menu.");
    }
    let what = inTheWay() || (tell ? "its menu to open" : "");
    if (!what) {
      if (!still) {
        still = now;
        waits("The " + called(test) + " starts now.");
        c.say(fresh(test) + ask(test) + "The " + called(test) + " starts now. Opening the menu stops it." + (goesByItself() ? " Its result goes to BitPulse." : ""));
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
    if (f.sculptVisit && phase !== "opening" && visitSession !== f.gameSession) return f.sculptVisit.abort();
    // Out of VR their own settings are theirs, also in the middle of the test. Back in it, the test's hold again.
    if (settings && !f.inXR) setBack();
    else if (!settings && f.inXR && (phase === "near" || phase === "on")) setAll();
    // The headset is off between the two parts: the first result goes after its minute, as it does without the second.
    if (unsaid.length && phase !== "asked") {
      if (!f.inXR && !timer) hurry();
      else if (f.inXR && timer) { clearTimeout(timer); timer = undefined; }
    }
    if (phase === "wait" && settled()) {
      phase = "fit";
      f.panel = "terrain";
      f.lowering = false;
      f.useShape();
      guideForm = f.form;
      // Fitting keeps the brush that is already chosen.
      f.toggleView(true);
      kit.closeEditor?.();
      c.add();
    } else if (phase === "fit" && settled() && f.view.active && raising()) {
      phase = "near";
      brush(stage.places[0]!.brush);
      // With the frame-rate board off, too: the test reads its own figures, and nothing hangs between them and the table.
      setAll();
      // A line must jump out, and show how far the ground trails behind the hand.
      f.lightLines = true;
      show(stage.places[0]!);
      since = now;
    } else if (phase === "near" && settled() && raising() && now - since > 1000) {
      phase = "on";
      whole = undefined;
      f.strokeClock.clear();
      figures = new StrokeFigures(f.strokeClock);
      guide = new SculptGuide(figures, (text) => c.say(text), stage);
      guide.begin(now);
      (load = new HeadsetLoad()).start();
      picture = new PictureWatch(kit.editorXR?.(), f.tileSmoothing);
      c.add();
    } else if (phase === "on" && f.inXR && !f.transitioning && !kit.crossingActive?.()) {
      picture?.frame(now);
      // Not `settled()`: the editor is not ready while a line is drawn, nor while its ground is finished.
      // An open menu stops the clock of the hints, not the test.
      if (kit.editingBlocked?.() || !raising()) return guide.rest(now);
      if (guide.update({ now, drawing: f.busyDrawing, radiusM: f.radiusM })) {
        // The last line can be seen before it is written down, and until then no other map opens.
        over ??= now;
        if (f.ready || now - over > 10000) return done();
        return;
      }
      over = undefined;
      if (guide.step === "between") {
        // First the finished ground of the last line, then the next view, and a second for it to stand still.
        if (whole === undefined) { if (f.ready && guide.landed(now)) { whole = now; placed = false; f.toggleView(true); } }
        else if (f.ready && !placed) { placed = true; if (guide.place.at) { show(guide.place); whole = now; } }
        else if (f.ready && now - whole > 1000) { brush(guide.place.brush); whole = undefined; guide.opened(now); }
      } else if (!f.busyDrawing) brush(guide.place.brush);
      if (menuLine !== guide.line) { menuLine = guide.line; c.add(); }
    }
  };
}
