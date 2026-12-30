import { about, ROOM_IS, shareWords } from "./room.js";
import { takeBackLabel, takeBackWords, whose, type Back } from "./take-back.js";

/** One of two versions of the same world: "On screen now", and where and when it was saved. */
export interface Side { label: string; small: string; picture(): HTMLCanvasElement | null }
/** Whether what is on screen is kept, and where, in the same words for the bar, a phone and the wrist. */
export interface Standing {
  name: string;
  /** Signed in to an account that saves. */
  account: boolean;
  /** Paired with a key of this device's own, which can't. */
  ownKey?: boolean;
  /** Anything built yet. */
  built: boolean;
  /**
   * False once the last change couldn't be written to this device. Not while it is only being written: nothing may blink.
   * `keptAt`: when a change was last written, in ms; without it nothing of this world was ever kept.
   */
  kept: boolean;
  keptAt?: number;
  /** The last version the account is known to have: when it was saved, and whether it is all of what is on screen. */
  saved?: { at: number; all: boolean };
  /**
   * What this device remembers of `saved`, and the account itself doesn't bear out: its list doesn't name the version (`gone`), a
   * part of it is missing there (`torn`), or it hasn't answered on this visit (`silent`), which says nothing of what it has.
   */
  doubt?: "gone" | "torn" | "silent";
  /** A save is on its way to the account at this moment, and how far it is, from 0 to 1. */
  going?: boolean;
  part?: number;
  /** That save hasn't come any further for a while: BitLogin signs only so many pieces a minute. */
  slow?: boolean;
  /** The last try to save this world didn't get through and waits for somebody: why, in a sentence. */
  failed?: string;
  /** Another world of theirs that is being saved at this moment. */
  also?: Also;
  /** The account's last version was made on another device, and what is on screen doesn't come from it. */
  newer?: boolean;
  /** The world was changed on two devices, and both versions are kept. */
  two?: { now: Side; other: Side; looked: boolean };
  /** They have just chosen to go on with this one, and can still take that back: the words. */
  chosen?: string;
  /** What is on screen is an earlier version, as after Undo: when the one was saved that their other devices open. */
  later?: number;
  /** What BitRelay lacks of `saved`, though the other relays have it, and the words where it is full. */
  bitrelay?: { full?: string };
  /**
   * Their room for worlds at BitRelay. `share`: it is so many percent full, and older versions could make room, which is asked now.
   * `full`: it is, and `go`: older versions can make room, or `stuck`: none can. `waits`: the last save of this world for that reason.
   */
  room?: { share: number } | { full: "go" | "stuck"; waits: boolean };
  /** Since when (ms) parts of `saved` are in one place only, as far as this device knows. */
  thin?: number;
  /**
   * It saves itself. `waits`: something newer is on this device alone, and follows. `at`: when the account last got something,
   * where that wasn't a version. `stop`: it can't go on just now. `keep`: a version can be given a name by a press.
   */
  self?: { waits: boolean; at?: number; stop?: Stop; keep?: boolean };
  /** It could save by itself, once they say so. `phone`: nothing in this headset can show BitLogin's question. `later`: not now, or a no. */
  ask?: "now" | "phone" | "later";
  /** What another device built was just put together with what was built here, and that can be taken back. */
  joined?: boolean;
  /** What somebody else did here on this visit: `is` whether it can still go by itself. `new`: it has only just come in. */
  came?: Back & { new?: boolean };
  /** Another device's newest is here, and waits for a press: nobody in a headset has their world opened anew under them. Pressed: it opens, or will once they no longer walk. */
  arrived?: "waits" | "opens" | "walking";
  /** What waits near their feet in a headset, and whose it is: it comes once they stand elsewhere, or at their press. */
  ground?: string;
  /** Somebody else's world, as they made it. */
  maker?: string;
  /** In a headset nothing can be downloaded. */
  inXR?: boolean;
}
/** Why a world that saves itself can't go on: no connection, no answer, their signature, no room, or not before `at`. */
export type Stop = { is: "offline" | "silent" | "sign-in" | "full" } | { is: "later" | "today"; at: number };
/** Behind "Kept on this device." */
export function stopWords(stop: Stop, inXR = false, now = Date.now(), locale?: string): string {
  switch (stop.is) {
    case "offline": return "Keep building, it saves when you're back online.";
    case "silent": return "Your account can't be reached just now. Keep building, it saves by itself.";
    case "sign-in": return "Sign in to go on saving.";
    case "full": return "Your storage is full, so other devices don't have the newest." + (inXR ? " Make room in BitLogin's Files, on your phone or outside VR." : "");
    case "today": return "Today's automatic saves are used up. They go on at " + clock(stop.at, now, locale) + ". Save still works.";
    case "later": return "Keep building. Saving goes on at " + clock(stop.at, now, locale) + ", or when you next open the Forge.";
  }
}
export interface Also { name: string; part: number }
/** Where the whole of it is: only on this device, only its newest changes there, on its way to the account, or in it. `look`: something to look at. */
export type Where = "here" | "changed" | "going" | "there" | "look";
export const ONLY_THIS_DEVICE = "Only on this device", CHANGES_HERE = "New changes only on this device", SAVING = "Saving to your account", IN_ACCOUNT = "In your account";
/** It saves itself, and can't just now. Never "safe": a browser may clear what it keeps, signed in or not. */
export const KEPT_HERE = "Kept on this device", OFFLINE_HERE = "Offline. Kept on this device";
/** It saves itself, and nothing waits; or something does. In a headset without the time: the line is short there. */
export const ALL_SAVED = "All saved", STROKES_FOLLOW = "Newest strokes follow";
/** The ground at their feet is another one, and isn't on screen there yet. */
export const GROUND_HERE = " changed the ground here", SOMETHING_HERE = " built something here";
export const NEWER_HERE = "Newer strokes from your other device are here", NEWER_OPENS = "Opening the newer strokes", JOINED = "Put together from both devices";
/** The words of a press, as they are now. */
export const pressWords = (p: Press, s?: Said) => s?.called?.[p] ?? PRESSES[p];
/** A save that waits for its turn. A bar that stands still looks broken. */
export const STILL_SAVING = "Still saving. You can go on building.";
export const NOT_FOUND = "Not found in your account", NOT_COMPLETE = "Not complete in your account", NOT_HERE = "No longer on this device";
/** Above the list while the account doesn't answer. */
export const ACCOUNT_SILENT = "Your account can't be reached. This is what this device remembers.";
export const OPEN_NOW = "On screen now";
const LOOK = [NOT_FOUND, NOT_COMPLETE, NOT_HERE, "Your account can't be reached", "Changed on two devices", "Newer on another device", "An older version is open", NEWER_HERE, NEWER_OPENS, JOINED, "Going on with this one", "Couldn't save to your account"] as const;
/** The place a line speaks of, for its sign in a list. */
export const whereOf = (line: string): Where | undefined => line === ONLY_THIS_DEVICE ? "here" : line === CHANGES_HERE || line === KEPT_HERE || line === OFFLINE_HERE ? "changed" : line === SAVING || line === STILL_SAVING ? "going" : line.startsWith(IN_ACCOUNT) || line.startsWith(ALL_SAVED) || line.startsWith("Saved to ") || line === STROKES_FOLLOW ? "there" : line.startsWith("Not kept") || (LOOK as readonly string[]).includes(line) ? "look" : undefined;
/** The same bar where there are only words: ten dots. */
export const dots = (part: number) => { const n = Math.max(0, Math.min(10, Math.round(part * 10))); return Array.from({ length: 10 }, (_, i) => (i < n ? "●" : "○")).join(" "); };
/** How far a save is, for its bar: the list and the look whether it all arrived take their share, so it is never full before it is done. */
export const along = (done: number, of: number) => (of > 0 ? .06 + .84 * Math.min(1, Math.max(0, done / of)) : .06);
export type Press = "sign-in" | "save" | "download" | "open-newer" | "keep-own" | "see-other" | "go-on-this" | "keep-both" | "undo-choice" | "full-copy" | "files" | "ask-again" | "save-again" | "keep-this" | "make-room" | "let-go" | "room-later" | "delete-world" | "more-room" | "by-itself" | "not-now" | "go-on" | "show-newer" | "later" | "undo-joined" | "show-ground" | "take-back" | "older";
export const PRESSES: Record<Press, string> = {
  "sign-in": "Make this your account", save: "Save to account", download: "Download a copy", "open-newer": "Open the newer one", "keep-own": "Keep this as a world of its own",
  "see-other": "See the other one", "go-on-this": "Go on with the one on screen", "keep-both": "Keep both as two worlds", "undo-choice": "Undo",
  "full-copy": "Save a full copy", files: "Save to Files", "ask-again": "Try again", "save-again": "Try again", "keep-this": "Name this version", "make-room": "Make room in Files", "let-go": "Make room…", "room-later": "Not now", "delete-world": "Delete a world…", "more-room": "Get more room",
  "by-itself": "Save by itself", "not-now": "Not now", "go-on": "Sign in", "show-newer": "Show them now", later: "Later", "undo-joined": "Undo", "show-ground": "Show it", "take-back": "Take it back", older: "Earlier versions",
};
/** The first press again, right beside the name, where there is little room. */
const QUICK: Partial<Record<Press, string>> = { "show-ground": "Show it", "sign-in": "Sign in to save", save: "Save", download: "Download", "open-newer": "Open the newer one", "see-other": "See the other one", "undo-choice": "Undo", "ask-again": "Try again", "save-again": "Try again", "make-room": "Make room", "let-go": "Make room", "delete-world": "Delete a world…", "by-itself": "Save by itself", "go-on": "Sign in", "show-newer": "Show them now", "undo-joined": "Undo" };
export const quick = (s?: Said) => (s && s.where !== "going" && s.where !== "there" && s.presses[0] ? QUICK[s.presses[0]] : undefined);
export interface Said {
  name: string;
  /** Beside the name, always in sight. Empty: there is nothing to say yet. */
  line: string;
  /** Under it, small: when the version was saved that the account has, while there is something newer here. */
  since?: string;
  /** After a press on it. */
  more: string;
  presses: Press[];
  /** What a press is called just now, where that depends on somebody. */
  called?: Partial<Record<Press, string>>;
  /** Something has to be done, or work is lost. */
  warn: boolean;
  /** For its sign; and how far a save is. */
  where?: Where;
  part?: number;
  also?: Also;
  /** Both versions of a world that was changed on two devices, the one on screen first. */
  two?: [Side, Side];
}

/** "21:04", and with its day once that isn't today: "21:04 on 24 December". */
export function clock(at: number, now = Date.now(), locale?: string): string {
  const time = new Date(at).toLocaleTimeString(locale ? [locale] : [], { hour: "numeric", minute: "2-digit" });
  return new Date(at).toDateString() === new Date(now).toDateString() ? time : time + " on " + new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

/** The moment a change couldn't be written. What to do then stands beside the world's name. */
export const NOT_WRITTEN = "This device couldn't keep your last changes.";
/** Somebody else's world, open in pieces, with the tools out. */
export const ON_SHARED = "You're building on a shared world. Some tools need a copy of your own.";
/** Told by itself: nothing stands above it that says where the world is. */
export const MAKE_YOURS = "Make this your account to keep it.";
export const onlyHere = (name: string) => name + " is only in this browser, which may forget it. " + MAKE_YOURS;
/** In a headset whose browser can't show BitLogin's question. */
export const ON_PHONE = "Say yes once on your phone or computer, and your worlds save by themselves here too.";
/** Paired with a key that is this device's alone: it may sign no save and can't have the folder, so it is told and never asked. */
export const OWN_KEY = "This device is signed in with a key of its own, and that can't save to your account. Sign in here with your account, and your worlds save.";
export const NAMED_STAY = "Named versions stay until you delete them.";

export function standing(s: Standing, now = Date.now(), locale?: string): Said {
  const said = words(s, now, locale);
  said.where ??= whereOf(said.line);
  if (s.also) said.also = s.also;
  if (s.room) aboutRoom(said, s.room, s);
  // Beside whatever else there is to say, but never where work may be lost or a choice waits.
  if (s.came && !said.warn && !said.two && !s.arrived && !s.ground) {
    const press: Press = s.came.is === "goes" ? "take-back" : "older";
    if (s.came.new) said.since ??= "New from " + whose(s.came.who);
    said.more = (said.more ? said.more + " " : "") + takeBackWords(s.came);
    said.presses = [...said.presses, press];
    if (press === "take-back") said.called = { [press]: takeBackLabel(s.came.who) };
  }
  return said;
}
export const NONE_CAN_GO = "No older versions can go. Delete a world you don't need, or get more room.";
/** In a headset no other page can be opened. */
export const ROOM_LATER = "Outside VR, My Worlds has the page for more room.";
/** Never over work that may be lost, a choice between two versions, or another question. */
function aboutRoom(said: Said, room: NonNullable<Standing["room"]>, s: Standing) {
  if (said.warn || said.two) return;
  if ("share" in room) {
    if (said.where !== "there") return;
    said.since ??= said.line;
    Object.assign(said, { where: "look", line: "Room for worlds about " + about(room.share) + " % full", more: shareWords(room.share) + " Older versions can make room for new ones.", presses: ["let-go", "room-later", ...said.presses] });
    return;
  }
  const only = room.waits && (said.line === ONLY_THIS_DEVICE || said.line === CHANGES_HERE || said.line === KEPT_HERE);
  if (!only && !(said.line === IN_ACCOUNT && s.bitrelay?.full)) return;
  if (only) said.more = s.name + " is kept on this device. " + ROOM_IS + "full, so your other devices don't have this save yet.";
  if (room.full === "stuck") said.more += " " + NONE_CAN_GO + (s.inXR ? " " + ROOM_LATER : "");
  said.where = "look";
  said.presses = [...(room.full === "go" ? ["let-go" as const] : s.inXR ? ["delete-world" as const] : ["delete-world" as const, "more-room" as const]), ...said.presses];
}
function words(s: Standing, now: number, locale?: string): Said {
  const say = (line: string, more = "", presses: Press[] = [], warn = false): Said => ({ name: s.name, line, more, presses, warn });
  const is = (where: Where, said: Said): Said => ({ ...said, where });
  const at = (ms: number) => clock(ms, now, locale), into: Press = s.account ? "save" : "sign-in";
  // Lost work comes before everything else.
  if (s.built && !s.kept) {
    const line = s.keptAt ? "Not kept since " + at(s.keptAt) + ". What you built before is safe." : "Not kept.";
    // One press makes it safe everywhere. Without an account a file is the quickest way, but not in a headset.
    const now = s.account ? " and save it to your account." : s.inXR ? "." : ", and download a copy to be safe.";
    return say(line, NOT_WRITTEN + " Leave this page open" + now, s.inXR ? [into] : s.account ? ["save", "download"] : ["download", into], true);
  }
  if (s.maker) return say("Made by " + s.maker, "Yours once you change it.");
  if (!s.built) return { ...say(""), name: "New world" };
  if (!s.account && s.ownKey) return is("here", say(ONLY_THIS_DEVICE, OWN_KEY));
  if (!s.account) return is("here", say(ONLY_THIS_DEVICE, "This browser may forget it. Make this your account to keep it.", ["sign-in"]));
  if (s.two) return { ...say("Changed on two devices", s.name + " was changed on two devices. Both are kept.", s.two.looked ? ["go-on-this", "see-other", "keep-both"] : ["see-other", "go-on-this", "keep-both"]), two: [s.two.now, s.two.other] };
  if (s.ground) return is("look", say(s.ground, "It shows by itself once you stand somewhere else.", ["show-ground"]));
  if (s.arrived === "opens") return say(NEWER_OPENS, "What you built stays, and theirs goes with it.");
  if (s.arrived === "walking") return say(NEWER_HERE, "They open when you are back in the editor.");
  if (s.arrived) return say(NEWER_HERE, "What you built stays, and theirs goes with it.", ["show-newer", "later"]);
  if (s.joined) return say(JOINED, "What you built here and what came from your other device are in one world now.", ["undo-joined"]);
  if (s.chosen) return say("Going on with this one", s.chosen, ["undo-choice"]);
  if (s.newer) return say("Newer on another device", "What you see here stays on this device, whichever you choose.", ["open-newer", "keep-own"]);
  if (s.going) return { ...is("going", say(SAVING, "It's kept on this device meanwhile.")), part: s.part ?? along(0, 0), ...(s.slow ? { line: STILL_SAVING } : {}) };
  if (s.failed && !s.saved?.all) return { ...say("Couldn't save to your account", s.failed, ["save-again"]), ...(s.saved ? { since: IN_ACCOUNT + ": " + at(s.saved.at) } : {}) };
  if (s.self && !s.doubt) {
    const last = Math.max(s.self.at ?? 0, s.saved?.at ?? 0), since = last ? { since: IN_ACCOUNT + ": " + at(last) } : {}, keep: Press[] = s.self.keep ? ["keep-this"] : [], { stop } = s.self;
    const named = keep.length ? " " + NAMED_STAY : "";
    if (stop && (s.self.waits || !last)) return { ...is("changed", say(stop.is === "offline" ? OFFLINE_HERE : KEPT_HERE, stopWords(stop, s.inXR, now, locale), stop.is === "sign-in" ? ["go-on"] : stop.is === "full" && !s.inXR ? ["make-room", "save"] : ["save"])), ...since };
    if (!last) return is("here", say(ONLY_THIS_DEVICE, "It goes to your account by itself in a few minutes.", ["save"]));
    if (s.self.waits) return is("there", say(s.inXR ? STROKES_FOLLOW : "Saved to " + at(last) + " · newest strokes follow", "Your other devices have it as it was at " + at(last) + "." + named, keep.length ? keep : ["save"]));
    if (s.self.at || s.saved?.all) return is("there", say(s.inXR ? ALL_SAVED : ALL_SAVED + " · " + at(last), "Your other devices can open it." + named, keep));
  }
  if (s.ask && !s.doubt && !s.saved?.all) {
    const name = s.name, line = s.saved ? CHANGES_HERE : ONLY_THIS_DEVICE, where = s.saved ? "changed" : "here", since = s.saved ? { since: IN_ACCOUNT + ": " + at(s.saved.at) } : {}, only = (s.saved ? "The newest strokes of " + name + " are" : name + " is") + " only on this device.";
    if (s.ask === "now") return { ...is(where, say(line, only + " Let it save by itself?", ["by-itself", "not-now"])), ...since };
    if (s.ask === "phone") return { ...is(where, say(line, ON_PHONE, ["save"])), ...since };
    return { ...is(where, say(line, s.saved ? "Your other devices open it as it was at " + at(s.saved.at) + "." : "Your other devices can't open it yet.", ["save", "by-itself"])), ...since };
  }
  if (!s.saved) return is("here", say(ONLY_THIS_DEVICE, "Your other devices can't open it yet.", ["save"]));
  if (s.doubt === "silent") return say("Your account can't be reached", (s.saved.all ? "This version was" : "This world was") + " saved there at " + at(s.saved.at) + ". Whether it's still there can't be told now. What you see is kept on this device.", s.saved.all ? ["ask-again"] : ["ask-again", "save"]);
  if (s.doubt === "gone") return say(NOT_FOUND, "It was saved there at " + at(s.saved.at) + ", but your account doesn't show it now. It's kept on this device: save it again for your other devices.", ["save"]);
  if (s.doubt === "torn") return say(NOT_COMPLETE, "A part of this version is missing there, so your other devices can't open it. It's kept on this device: save it again.", ["save"]);
  if (!s.saved.all) return { ...is("changed", say(CHANGES_HERE, "Your other devices open it as it was at " + at(s.saved.at) + ".", ["save"])), since: IN_ACCOUNT + ": " + at(s.saved.at) };
  if (s.later !== undefined) return say("An older version is open", "Your other devices open the one from " + at(s.later) + ". Save this one, and they open it too.", ["save"]);
  if (s.thin !== undefined && now - s.thin > 86_400_000) return is("there", say("In your account, one copy only", "Only one relay has this version. Save to Files keeps a second copy.", ["files"]));
  if (s.thin !== undefined) return is("there", say("In your account, second copy on its way", "One relay has this version so far. The Forge keeps sending it, also at your next visit."));
  if (s.bitrelay) return is("there", say(IN_ACCOUNT, s.bitrelay.full ?? "Your other devices can open this version. BitRelay doesn't have it yet."));
  return is("there", say(IN_ACCOUNT, "Saved at " + at(s.saved.at) + ". Your other devices can open it."));
}
