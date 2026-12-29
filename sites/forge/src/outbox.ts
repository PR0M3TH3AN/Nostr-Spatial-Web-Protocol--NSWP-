import type { UiAction } from "nswp-sdk/ui";
import { arrivesUnseen } from "nswp-sdk/menu";
import type { WorldKit } from "../../shared/world.js";
import type { Load } from "./headset-load.js";
import { inBitBrowser, namedQuest, quests, whatRan, type Quest } from "./ran.js";
import { asksNotToBeTracked, sharing } from "./share-tests.js";
import type { HouseReport } from "./house-report.js";
import type { RoomCostsReport } from "./room-costs-body.js";
import type { RoomReport } from "./room-timings.js";
import type { CrowdedReport, SculptReport } from "./sculpt-report.js";
import type { CostReport, OrderReport, ShadowReport, SizeReport, SpeedReport, StepsReport } from "./speed-report.js";
import { post, speedMaps } from "./stress-share.js";

// The results of finished speed tests, from the end of a test until BitPulse has said it has them. Each is written down
// in this browser before it goes, so one that wasn't taken, or whose page closed, can be sent again: the same report,
// byte for byte, with the build it was run on in it.
export type State = "asks" | "off" | "sending" | "sent" | "unconfirmed" | "limit" | "closed" | "refused";
export type Result = {
  /** The added-load test's (v 5) is never kept here. */
  body: SpeedReport | StepsReport | SculptReport | CrowdedReport | OrderReport | SizeReport | CostReport | HouseReport | ShadowReport | RoomReport | RoomCostsReport;
  /** It goes to the address for the tests' own results. Missing on one that an older Forge kept: that may have reached the other address already. */
  own?: true;
  /** How hard the headset worked: it belongs in the body only once it is known which Quest that was. */
  load: Load | null;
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
const KEPT = "forge:unsent-tests", QUEST = "forge:speed-quest", SENT = "forge:speed-sent", most = 5, largest = 3072;
/** "What this room costs" goes in up to ten pieces. They have room of their own: neither they nor the others push each other out. */
const pieces = 10, isPiece = (r: Result) => r.body.v === 16;
const newest = (all: Result[]) => { let piece = 0, other = 0; return all.filter((r) => (isPiece(r) ? ++piece <= pieces : ++other <= most)); };

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };

/** On its way at this moment, from this page. */
const going = new Set<string>();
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
    (b?.v === 15 || b?.v === 16) && r.own === true && Array.isArray(b.turns)) &&
    b.project === "forge" && /^[0-9a-f]{32}$/.test(b.nonce) && /^[0-9a-f]{32}$/.test(b.build) && !!b.ran && Object.hasOwn(why, r.state) && JSON.stringify(b).length <= largest;
};
/** What this browser keeps, the newest first. */
export function kept() {
  const now = read(KEPT);
  if (now === raw) return list;
  raw = now;
  try {
    const all: unknown = JSON.parse(now ?? "[]");
    list = Array.isArray(all) ? newest((all as Result[]).filter(fits)) : [];
  } catch {
    list = [];
  }
  return list;
}
/** False where the browser keeps nothing: then the result is on this page only. */
export function keep(r: Result) {
  return fits(r) && write(KEPT, JSON.stringify(newest([r, ...kept().filter((o) => o.body.nonce !== r.body.nonce)])));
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
export const setQuest = (quest: Quest) => { said = write(QUEST, quest) ? null : quest; };
/** BitBrowser never names the Quest, and its graphics figures mean nothing without it. */
export const questUnknown = () => !("__xr" in globalThis) && inBitBrowser() && !namedQuest() && !personsQuest();

/** Asked in a real headset whose browser names no Quest, or only "Quest 3", which a 3S may be called too. */
export const asksQuest = (session?: string) =>
  session === "xr" && [null, "quest_3"].includes(namedQuest()) && whatRan({ emulated: false, person: null }).device !== "desktop";
/** What a test ran in, as it would be sent. */
export const ranAs = (session?: string, now?: Date) =>
  whatRan({ emulated: session === "xr-emulated", person: asksQuest(session) ? personsQuest() : null, now });
/** BitPulse has taken a speed test from this browser before. Kept on this device alone: only that it happened, not when or what. */
export const sentBefore = () => read(SENT) === "1";
export function unseen() {
  return read("nswp:unseen") === "1" || arrivesUnseen();
}
/** The collector itself takes a report whatever the browser asks, so this page decides, for a press as well. */
const mayPost = () => !asksNotToBeTracked() && !unseen() && window.top === window && location.origin === "https://forge.bitblocks.network";

/** One try. The first is made by the test's end, any other by a press. */
export async function send(r: Result, changed: () => void) {
  const { nonce } = r.body;
  if (going.has(nonce) || r.state === "sent" || r.state === "asks" || !mayPost()) return r.state;
  going.add(nonce);
  r.state = "sending";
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
    if (r.body.v === 4) write(SENT, "1");
    forget((o) => o.body.nonce === nonce);
  } else note(r);
  changed();
  return state;
}
/** The Quest is known now, so a result that waited for it is whole. */
export function named(r: Result, quest: Quest) {
  if (r.state !== "asks") return;
  r.body = { ...r.body, ran: { ...r.body.ran, device: quest, deviceFrom: "person" }, load: r.load };
  r.state = sharing.on ? "unconfirmed" : "off";
  note(r);
}
/** What came of a result, as the person reads it. */
export function status(r: Result) {
  if (asksNotToBeTracked() && r.state !== "sent") return "Your browser asks not to be tracked, so nothing is sent.";
  if (r.state === "sent") return "Done and sent. BitPulse has it · " + r.body.nonce.slice(0, 10);
  if (going.has(r.body.nonce)) return "Done. Sending the result to BitPulse…";
  const here = isKept(r) ? "Kept here." : "It is on this page only, so save it as a file.";
  if (r.state === "asks") return "Done. Not sent yet. " + here + " Which Quest is this? Your browser doesn't say. " + (sharing.on ? "The result goes as soon as you choose." : "Then you can send it.");
  if (r.state === "off") return "Done. Sharing test results is off, so nothing was sent. " + here;
  return "Done. Not sent yet. " + here + " " + (why[r.state] || why.unconfirmed);
}
export const canSend = (r: Result) => r.state !== "sent" && r.state !== "asks" && !going.has(r.body.nonce) && mayPost();

/** One button for each Quest. */
export const questButtons = (id: string, section: string, hidden: () => boolean, chosen: (quest: Quest) => void): UiAction[] =>
  (Object.keys(quests) as Quest[]).map((quest) => ({
    id: id + "-is-" + quest, section, label: quests[quest], hidden,
    act() {
      setQuest(quest);
      chosen(quest);
    },
  }));

/** Beside the tests: the one question, before the first test, and what this browser still keeps. */
export function outboxRows(kit: WorldKit, id: string, section: string, hidden: () => boolean): UiAction[] {
  const c = kit.controls, changed = () => c.add();
  const asks = () => questUnknown() && !asksNotToBeTracked();
  const none = () => hidden() || !kept().length;
  const sendable = () => kept().filter(canSend);
  /** One after another, the oldest first, and no further when BitPulse isn't answering. */
  async function sendAll(results: Result[]) {
    let last: Result | undefined;
    for (const r of [...results].reverse()) {
      last = r;
      if (["limit", "closed", "unconfirmed"].includes(await send(r, changed))) break;
    }
    if (last) c.say(status(last));
  }
  const line = (n: string, label: () => string, off: () => boolean): UiAction =>
    ({ id: id + n, section, kind: "line", label, hidden: () => hidden() || off(), act() {} });
  return [
    line("-which", () => "Which Quest is this? BitBrowser doesn't say, and a result can't be sent without it. You are asked once.", () => !asks()),
    ...questButtons(id, section, () => hidden() || !asks(), (quest) => {
      const waited = kept().filter((r) => r.state === "asks");
      for (const r of waited) named(r, quest);
      changed();
      if (sharing.on) void sendAll(waited);
    }),
    ...Array.from({ length: most + pieces }, (_, i) => line("-kept-" + i, () => {
      const r = kept()[i];
      return (r.body.v === 7 ? "Sculpting" : r.body.v === 8 ? "Drawing order" : r.body.v === 9 ? "Smaller picture" : r.body.v === 10 ? "What costs what" : r.body.v === 11 ? "A house going up" : r.body.v === 12 ? "Sun shadows" : r.body.v === 13 ? "Sculpting, crowded map" : r.body.v === 15 ? (r.body.test === "room-parts" ? "Guard room, each part" : "Guard room, each effect") : r.body.v === 16 ? "What this room costs, from turn " + (r.body.first + 1) : speedMaps[r.body.map]) + " · " + r.body.ran.day + " · build " + r.body.build.slice(0, 8) + ". " + status(r).replace(/^Done\. /, "");
    }, () => !kept()[i])),
    {
      id: id + "-send", section, tone: "primary", hidden: () => none() || !sendable().length,
      label: () => (sendable().some((r) => r.state !== "off") ? "Send again" : "Send") + (sendable().length > 1 ? " · " + sendable().length + " results" : ""),
      act: () => void sendAll(sendable()),
    },
    { id: id + "-forget", section, label: "Remove unsent results from this browser", hidden: none, act() { forget(() => true); changed(); } },
  ];
}
