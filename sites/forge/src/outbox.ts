import type { EffectReport } from "./effect-report.js";
import { x10Try } from "./address.js";
import { speedTests } from "./speed-flag.js";
import type { UiAction } from "nswp-sdk/ui";
import { arrivesUnseen } from "nswp-sdk/menu";
import type { WorldKit } from "../../shared/world.js";
import type { Load } from "./headset-load.js";
import { assumed, inBitBrowser, namedQuest, quests, whatRan, type Quest } from "./ran.js";
import { asksNotToBeTracked, sharing } from "./share-tests.js";
import type { HouseReport } from "./house-report.js";
import { softerMap, type SofterReport } from "./softer-edges-body.js";
import { tellsTour, type RoomCostsReport } from "./room-costs-body.js";
import type { RoomReport } from "./room-timings.js";
import type { CrowdedReport, SculptReport } from "./sculpt-report.js";
import type { CostReport, OrderReport, ShadowReport, SizeReport, SpeedReport, StepsReport } from "./speed-report.js";
import { post, speedMaps } from "./stress-share.js";

// The results of finished speed tests, from the end of a test until BitPulse has said it has them. Each is written down
// in this browser before it goes, so one that wasn't taken, or whose page closed, can be sent again: the same report,
// byte for byte, with the build it was run on in it.
/** `asks`: an older Forge held it back until somebody said which Quest it ran on, whether sharing was on or not. None is made any more. */
export type State = "asks" | "off" | "sending" | "sent" | "unconfirmed" | "limit" | "closed" | "refused";
export type Result = {
  /** The added-load test's (v 5) is never kept here. */
  body: SpeedReport | StepsReport | SculptReport | CrowdedReport | OrderReport | SizeReport | CostReport | HouseReport | ShadowReport | RoomReport | RoomCostsReport | SofterReport | EffectReport;
  /** It goes to the address for the tests' own results. Missing on one that an older Forge kept: that may have reached the other address already. */
  own?: true;
  /** How hard the headset worked, kept beside the body by an older Forge that waited for the headset's name. */
  load: Load | null;
  /**
   * Whether it may go by itself later: written down once, when it is first kept. Not from a visit that isn't counted, nor from a browser that
   * asked not to be tracked. Missing on one that an older Forge kept, which didn't say. Those go by a press only.
   */
  goes?: boolean;
  /** It has been on its way at least once. */
  tried?: true;
  /** It has had its one try by itself on a later arrival. */
  again?: true;
  state: State;
};
const why: Record<State, string> = {
  asks: "", off: "", sending: "", sent: "",
  unconfirmed: "Couldn't reach BitPulse.",
  limit: "BitPulse is full right now. Try again in a few minutes or tomorrow.",
  closed: "BitPulse can't take it right now. Try again later.",
  refused: "BitPulse doesn't take this result yet.",
};
/** What BitPulse answers. A page can't read its other refusals: those count as not reached. */
const answers: Record<number, State> = { 204: "sent", 400: "refused", 413: "refused", 415: "refused", 429: "limit", 503: "closed", 507: "closed" };
const KEPT = "forge:unsent-tests", QUEST = "forge:speed-quest", SENT = "forge:speed-sent", most = speedTests ? 16 : 5, largest = 4096;
/** "What this room costs" goes in up to ten pieces. They have room of their own: neither they nor the others push each other out. */
const isTour = (r: Result) => r.body.v === 16 && typeof r.body.map === "string" && r.body.map.startsWith("x10-");
const pieces = 10, isPiece = (r: Result) => r.body.v === 16;
const newest = (all: Result[]) => { let piece = 0, other = 0; return all.filter((r) => (isPiece(r) ? ++piece <= pieces : ++other <= most)); };

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };

/** On its way at this moment, from this page, and those that arrived from it: a result may be shown in one place and sent from another. */
const going = new Set<string>(), arrived = new Set<string>();
let raw: string | null = null, list: Result[] = [];
const fits = (r: Result) => {
  const b = r?.body;
  return (b?.v === 4 && Object.hasOwn(speedMaps, b.map) && b.keep === false || b?.v === 7 && r.own === true && !!b.small && !!b.large ||
    b?.v === 8 && r.own === true && Object.hasOwn(speedMaps, b.map) && Array.isArray(b.drawOrders) ||
    b?.v === 9 && r.own === true && Object.hasOwn(speedMaps, b.map) && Array.isArray(b.sizeSteps) ||
    b?.v === 10 && r.own === true && Object.hasOwn(speedMaps, b.map) && Array.isArray(b.costSteps) ||
    b?.v === 11 && r.own === true && !!b.without && !!b.with && Array.isArray(b.pieces) ||
    b?.v === 12 && r.own === true && Array.isArray(b.shadowPages) && Array.isArray(b.shadowSteps) ||
    b?.v === 13 && r.own === true && !!b.heapSmall && !!b.heapLarge && !!b.riverLarge ||
    b?.v === 19 && r.own === true && b.test === "metrics" && Array.isArray(b.rows) && Array.isArray(b.columns) ||
    b?.v === 17 && r.own === true && b.test === "softer-edges" && softerMap(b.map) && Array.isArray(b.steps) ||
    (b?.v === 15 || b?.v === 16) && r.own === true && Array.isArray(b.turns)) &&
    b.project === "forge" && /^[0-9a-f]{32}$/.test(b.nonce) && /^[0-9a-f]{32}$/.test(b.build) && !!b.ran && Object.hasOwn(why, r.state) && JSON.stringify(b).length <= largest;
};
// With unattended tests, limit the visible rows only. Older receipts stay
// available for retry even if the whole next route is recorded offline.
// A rollback still shows five rows. Never truncate an existing larger queue.
const retained = (results: Result[], prior: Result[]) =>
  speedTests || results.some(isTour) || prior.filter(r => !isPiece(r)).length > most ? results : newest(results);
/** What this browser keeps, the newest first. */
export function kept() {
  const now = read(KEPT);
  if (now === raw) return list;
  raw = now;
  try {
    const all: unknown = JSON.parse(now ?? "[]");
    list = Array.isArray(all) ? (all as Result[]).filter(fits) : [];
  } catch {
    list = [];
  }
  return list;
}
/** False where the browser keeps nothing: then the result is on this page only. */
export function keep(r: Result) {
  r.goes ??= !asksNotToBeTracked() && !unseen();
  const prior=kept();
  return fits(r) && write(KEPT, JSON.stringify(retained([r, ...prior.filter((o) => o.body.nonce !== r.body.nonce)], prior)));
}
const isKept = (r: Result) => kept().some((o) => o.body.nonce === r.body.nonce);
export const forget = (gone: (r: Result) => boolean) => void write(KEPT, JSON.stringify(kept().filter((r) => !gone(r))));
/** In place, so the list keeps its order. */
function note(r: Result) {
  if (isKept(r)) write(KEPT, JSON.stringify(kept().map((o) => (o.body.nonce === r.body.nonce ? r : o))));
}

/** The answer on this page, for a browser that keeps nothing. */
let said: Quest | null = null;
/** Which Quest the person says this is, where the browser doesn't name it or may be a step behind. */
export function personsQuest(): Quest | null {
  const quest = read(QUEST);
  return quest && Object.hasOwn(quests, quest) ? (quest as Quest) : said;
}
const setQuest = (quest: Quest) => { said = write(QUEST, quest) ? null : quest; };
/** BitBrowser doesn't name the Quest yet, so it is assumed, and a person may correct it. */
const unnamed = () => !("__xr" in globalThis) && inBitBrowser() && !namedQuest();

/** What a person says counts in a real headset whose browser names no Quest, or only "Quest 3", which a 3S may be called too. */
export const asksQuest = (session?: string) =>
  session === "xr" && [null, "quest_3"].includes(namedQuest()) && whatRan({ emulated: false, person: null }).device !== "desktop";
/** The next one in the list, for the tests to come. */
export function nextQuest(now: Quest) {
  const all = Object.keys(quests) as Quest[];
  setQuest(all[(all.indexOf(now) + 1) % all.length]);
}
/** What a test ran in, as it would be sent. */
export const ranAs = (session?: string, now?: Date) =>
  whatRan({ emulated: session === "xr-emulated", person: asksQuest(session) ? personsQuest() : null, headset: session === "xr", now });
/** BitPulse has taken a speed test from this browser before. Kept on this device alone: only that it happened, not when or what. */
export const sentBefore = () => read(SENT) === "1";
export function unseen() {
  return read("nswp:unseen") === "1" || arrivesUnseen();
}
const PORTAL = "https://bitportal.network";
/** This page by itself, or right inside our own BitPortal and nothing around that. A browser that doesn't say who is above says no. */
export function atHome() {
  if (window.top === window) return true;
  const above = (location as Location & { ancestorOrigins?: ArrayLike<string> }).ancestorOrigins;
  return above?.length === 1 && above[0] === PORTAL;
}
/** Why nothing goes from this page, whatever the switch says: "" where it may. The collector itself takes a report whatever the browser asks, so this page decides, for a press as well. */
export function heldBack() {
  if (x10Try && !sharing.on) return "Sharing test results is off.";
  if (asksNotToBeTracked()) return "Your browser asks not to be tracked, so nothing is sent.";
  if (unseen()) return "This visit isn't counted, so nothing is sent from it.";
  if (!atHome()) return "Nothing is sent from inside another site. Open the Forge by itself or through BitPortal.";
  if (location.origin !== "https://forge.bitblocks.network") return "Results are sent only from forge.bitblocks.network.";
  return "";
}
const mayPost = () => !heldBack();

/** One that an older Forge held back, with what it lacked: the headset, as a test would name it now, and how hard that worked. */
function whole(r: Result) {
  if (r.state !== "asks") return;
  const { device, deviceFrom } = ranAs("xr");
  // BitPulse takes the headset's load only where it knows which Quest that was.
  if (r.body.session === "xr" && device in quests) r.body = { ...r.body, ran: { ...r.body.ran, device, deviceFrom }, load: r.load } as typeof r.body;
  r.state = "unconfirmed";
}
/** One try: by the test's end, by itself on a later arrival (sendKept), or by a press. */
export async function send(r: Result, changed: () => void) {
  if (!tellsTour && isTour(r)) return r.state;
  const { nonce } = r.body;
  if (arrived.has(nonce)) r.state = "sent";
  if (going.has(nonce) || r.state === "sent" || !mayPost()) return r.state;
  whole(r);
  going.add(nonce);
  r.state = "sending";
  r.tried = true;
  note(r);
  changed();
  let state: State = "unconfirmed";
  try {
    state = answers[await post(r.body, new AbortController().signal, r.own)] ?? "unconfirmed";
  } catch {
    /* No answer: it may or may not have arrived. Sent again, it is still one result there. */
  }
  going.delete(nonce);
  r.state = state;
  if (state === "sent") {
    arrived.add(nonce);
    if (r.body.v === 4) write(SENT, "1");
    forget((o) => o.body.nonce === nonce);
  } else note(r);
  changed();
  return state;
}
/** Whether BitPulse has said that it has it. */
export const has = (r: Result) => r.state === "sent" || arrived.has(r.body.nonce);
/** Whether a result of this page would go by itself. */
export const goesByItself = () => sharing.on && !heldBack();
/** What came of a result, as the person reads it. */
export function status(r: Result) {
  if (has(r)) return "Done and sent. BitPulse has it · " + r.body.nonce.slice(0, 10);
  if (going.has(r.body.nonce)) return "Done. Sending the result to BitPulse…";
  const held = heldBack();
  if (asksNotToBeTracked()) return held;
  const here = isKept(r) ? "Kept here." : "It is on this page only, so save it as a file.";
  if (held) return "Done. Not sent. " + here + " " + held;
  if (r.state === "off") return "Done. Sharing test results " + (sharing.on ? "was" : "is") + " off, so nothing was sent. " + here;
  return "Done. Not sent yet. " + here + " " + (wasTried(r) ? why[r.state] || why.unconfirmed : r.goes ? "You can send it now." : "It goes only if you press Send.");
}
/** Whether it has been on its way before, so that a press sends it again. */
export const wasTried = (r: Result) => !!r.tried || !!r.again || !["asks", "off", "unconfirmed"].includes(r.state);
export const canSend = (r: Result) => (tellsTour || !isTour(r)) && !has(r) && !going.has(r.body.nonce) && mayPost();
/**
 * One after another, the oldest first, and no further when BitPulse isn't answering. Each is looked up again when its turn comes: one that was
 * removed or that mustn't go any more is left out. The last one tried.
 */
async function sendAll(results: Result[], changed: () => void, may: (r: Result) => boolean, trying?: (r: Result) => void, unstored: readonly Result[] = []) {
  let last: Result | undefined;
  for (const { body: { nonce } } of [...results].reverse()) {
    const r = [...kept(), ...unstored].find((o) => o.body.nonce === nonce);
    if (!r || !may(r)) continue;
    last = r;
    trying?.(r);
    if (["limit", "closed", "unconfirmed"].includes(await send(r, changed))) break;
  }
  return last;
}
/** Whether it may go without a press, now. One that somebody kept with sharing off waits for theirs, and one BitPulse refused isn't sent again. */
const goesAlone = (r: Result) => sharing.on && !!r.goes && !r.again && ["unconfirmed", "sending"].includes(r.state) && canSend(r);
/** One more try, without a press, for those of these, the newest first, that may still go by themselves. `unstored`: this browser couldn't keep them, so they aren't looked up there. */
export const sendAlone = async (results: Result[], changed: () => void, unstored: readonly Result[]) => void (await sendAll(results.filter(goesAlone), changed, goesAlone, undefined, unstored));
/**
 * On arriving at the Forge: what couldn't go from the page it was measured on goes by itself, once.
 * One not reached because BitPulse didn't answer has its try the next time.
 */
export const sendKept = async (changed: () => void) => void (await sendAll(kept().filter(goesAlone), changed, goesAlone, (r) => { r.again = true; }));

/** Beside the tests: the headset their results name, to correct it, and what this browser still keeps. */
export function outboxRows(kit: WorldKit, id: string, section: string, hidden: () => boolean): UiAction[] {
  const c = kit.controls, changed = () => c.add();
  const none = () => hidden() || !kept().length;
  const sendable = () => kept().filter(canSend);
  const line = (n: string, label: () => string, off: () => boolean): UiAction =>
    ({ id: id + n, section, kind: "line", label, hidden: () => hidden() || off(), act() {} });
  return [
    { id: id + "-headset", section, label: () => "Headset · " + quests[personsQuest() ?? assumed], hidden: () => hidden() || !unnamed(), act() { nextQuest(personsQuest() ?? assumed); changed(); } },
    ...Array.from({ length: most + pieces }, (_, i) => line("-kept-" + i, () => {
      const r = kept()[i];
      return (r.body.v === 7 ? "Sculpting" : r.body.v === 8 ? "Drawing order" : r.body.v === 9 ? "Smaller picture" : r.body.v === 10 ? "What costs what" : r.body.v === 11 ? "A house going up" : r.body.v === 12 ? "Sun shadows" : r.body.v === 13 ? "Sculpting, crowded map" : r.body.v === 15 ? (r.body.test === "room-parts" ? "Guard room, each part" : "Guard room, each effect") : r.body.v === 19 ? "Bunker effects" : r.body.v === 17 ? "Compare softer edges" : r.body.v === 16 ? "What this room costs, from turn " + (r.body.first + 1) : speedMaps[r.body.map]) + " · " + r.body.ran.day + " · build " + r.body.build.slice(0, 8) + ". " + status(r).replace(/^Done\. /, "");
    }, () => !kept()[i])),
    {
      id: id + "-send", section, tone: "primary", hidden: () => none() || !sendable().length,
      label: () => (sendable().some(wasTried) ? "Send again" : "Send") + (sendable().length > 1 ? " · " + sendable().length + " results" : ""),
      act: () => void sendAll(sendable(), changed, canSend).then((last) => { if (last) c.say(status(last)); }),
    },
    { id: id + "-forget", section, label: "Remove unsent results from this browser", hidden: none, act() { forget(() => true); changed(); } },
  ];
}
