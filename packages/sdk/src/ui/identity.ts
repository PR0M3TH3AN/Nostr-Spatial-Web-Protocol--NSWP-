/**
 * Who the visitor is here, and the way to change it: sign in, switch to
 * another profile, or go on as a guest.
 *
 * A world never shows a sign-in and never holds a key
 * (protocol/09-what-a-world-owes.md). So this control does one thing: it
 * leaves for the visitor's own client, which asks them in its own way and
 * brings them back through its Airlock, with a pass if they chose to come by
 * name (protocol/10-identity.md, "Signing in from inside a world"). What it
 * says is what the world was told on arrival, and nothing else.
 *
 * It is there only for a visitor who came through a client: with no Airlock
 * to go back to, there is nobody to ask.
 */
import { encodeNpub, getPublicKey, shortNpub, signerAt, verifyRoomPass, type MenuState, type NostrEvent, type SignerMore } from "@nswp/core";
import { askClientForSignIn, onClientScreen, onClientSignIn } from "../client-frame.js";
import { arrival, namedHere, portal, signerRetry, type GoOptions, type StayedWhy } from "../index.js";
import { createPaidGate, type PaidGate, type PaidGateOptions } from "../front-room.js";
import { createPeople, type People } from "../people.js";
import { leavingOnPurpose } from "../leaving.js";
import { publishWithRoom } from "../relay-room.js";
import { createSaves, OTHER_SAVES, type Saves } from "../saves.js";
import { createWorldSigner, type WorldSigner } from "../signer.js";
import { markComingBack, stayedAfterAll } from "../stay.js";
import type { SellingWho } from "../selling.js";
import type { Controls, UiAction, UiCard, UiSection } from "./model.js";
import { sayOfWindow } from "./row-here.js";
import { askAnswerFirst } from "./row-now.js";
import { carryOutWish, forgetWish, forgetWishSoon, justCarriedOut, offerSignIn } from "./sign-in-here.js";
import { outOfVr, whenScreenGone, windowsShownInVr } from "./vr-aside.js";

/**
 * Whether signing in here means unlocking a signer: the visitor's client named one
 * (protocol/10-identity.md, "One sign-in"). Then there is one sign-in in this world and it is that one. A
 * client's own pages are not a world it sent someone to: there they are signed in already, its own way.
 */
export function signerNamed(): boolean {
  if (!signerAt(arrival.signer())) return false;
  try {
    const airlock = portal.airlockFor();
    if (airlock && new URL(airlock).origin === location.origin) return false;
  } catch {
    /* no Airlock to compare with */
  }
  return true;
}

/**
 * Who the visitor is here, now: the one gate for who they are, in the menu, the room, an engine's arrival and an
 * item's credit. Their pass counts only while a signer this page has (named, or handed over with `useWorldSigner`) is
 * unlocked for this world and holds the pass's own key. With no signer, no pass: they are a guest. So nothing here
 * says "you are here as" someone who isn't signed in, and the room never joins with a key that isn't theirs
 * (protocol/10-identity.md, "A pass from the signer").
 */
export function hereAs(): ReturnType<typeof arrival.identity> {
  const who = arrival.identity();
  if (!who) return undefined;
  const handed = signerNow !== null && !signerMadeHere;
  if (!signerNamed() && !handed) return undefined;
  const signer = worldSigner();
  return signer.state === "unlocked" && signer.pubkey === who.pubkey ? who : undefined;
}

/**
 * What a page says of signing in to the menu above it (core `MenuState`): whether something signs for the visitor here,
 * whether that is a guest account, and where signing in stands. The client words its own rows from it.
 */
export function signInFacts(): Pick<MenuState, "named" | "guest" | "signIn"> {
  if (!signerNamed()) return { named: false, guest: false, signIn: "none" };
  const signer = worldSigner();
  const named = signer.state === "unlocked";
  return { named, guest: named && signer.guest === true, signIn: signer.asking ? "asking" : signer.unanswered ? "unanswered" : signer.state === "none" ? "none" : "ready" };
}

const hereWatchers = new Set<() => void>();
/** Be told when who the visitor is here may have changed: a pass arrived from their signer. Returns how to stop. */
export function onHereAs(fn: () => void): () => void {
  hereWatchers.add(fn);
  return () => void hereWatchers.delete(fn);
}

let seeking: Promise<void> | null = null;
/**
 * When a pass may next be asked for. A signer that gave none (it makes none, or it said no) isn't asked again
 * until the visitor signs in afresh or the page is loaded again: each asking counts against what the signer
 * lets this world have signed.
 */
let seekAfter = 0;
/**
 * The waits, in minutes, after a pass refused only because this site asked for much in a short while (`passSlow`), or
 * asked of a signer that isn't answering (`passSilent`).
 * The first is a minute, never less; together they outlast an hour, the longest a signer counts over
 * (protocol/10-identity.md, "Limits"). After the last, a no is a no.
 */
export const PASS_WAITS_MIN = [1, 2, 5, 15, 40] as const;
let slowSoFar = 0;
let seekAgain: ReturnType<typeof setTimeout> | undefined;
const noMoreWaiting = () => {
  slowSoFar = 0;
  clearTimeout(seekAgain);
  waitingPass = null;
};

/** Why somebody signed in has no pass just now, though one may come; `over` once it has been asked for the last time. */
export interface PassWait {
  why: "slow" | "silent";
  over: boolean;
}
let waitingPass: (PassWait & { key: string }) | null = null;
const waitWatchers = new Set<(began: boolean) => void>();
/**
 * What is waited for, for the visitor who is signed in here now, or null: nothing for a guest account, which has no name to
 * lose, nor for somebody the room already knows.
 */
export function passWait(): PassWait | null {
  if (!waitingPass || !signerNamed() || hereAs()) return null;
  const signer = worldSigner();
  return signer.state === "unlocked" && signer.guest !== true && signer.pubkey === waitingPass.key ? waitingPass : null;
}
/** Told as such a wait begins (true), once for each, and when what is said of it changes. */
function onPassWait(fn: (began: boolean) => void): () => void {
  waitWatchers.add(fn);
  return () => void waitWatchers.delete(fn);
}
/** What a world says of it, in one line and in You: the words BitPortal's own room has. */
export function passWaitWords(wait: PassWait, host: string): string {
  const why = wait.why === "slow" ? `${host} is busy` : `${host} isn't answering`;
  return wait.over ? `The room sees you as a guest. ${why}. Load this page again later to be named.` : `The room sees you as a guest for a moment. ${why}, trying again.`;
}
const waitWordsNow = (): string => {
  const wait = passWait();
  return wait ? passWaitWords(wait, worldSigner().host ?? "Your sign-in address") : "";
};
/**
 * A pass from the signer (protocol/10-identity.md, "A pass from the signer"). Signed in here with no pass for
 * that key (their client sent none, or one for someone else, or it ran out), the signer is asked for one: for a
 * session key made here, for this site. What comes back is checked and kept as an arrival's pass is. A signer
 * that makes none never answers, and the visitor stays a guest. One that said "not so fast", or isn't answering at
 * all, is asked again by itself, a few times and ever more slowly (`PASS_WAITS_MIN`); the visitor is told once that the
 * room sees a guest meanwhile, and why (`passWait`). Once it comes, they are known here, and whoever listens to
 * `onHereAs` hears it.
 */
export function seekPass(): Promise<void> {
  if (seeking) return seeking;
  if (!signerNamed()) return Promise.resolve();
  const signer = worldSigner();
  const key = signer.state === "unlocked" ? signer.pubkey : null;
  if (!key || arrival.identity()?.pubkey === key || Date.now() < seekAfter) return Promise.resolve();
  seekAfter = Date.now() + 60_000;
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const sessionKey = [...secret].map((b) => b.toString(16).padStart(2, "0")).join("");
  seeking = signer
    .passWithGrant(getPublicKey(secret))
    .then((got) => {
      // Signed out, or in as someone else, while it was on its way: it is nobody's now. A headset's pass comes with its grant.
      if (got && signer.state === "unlocked" && signer.pubkey === key && arrival.keepIdentity(got.pass, sessionKey, got.device)) {
        noMoreWaiting();
        for (const fn of [...hereWatchers]) fn();
      } else if (!got) {
        const why = signer.passSlow === true ? "slow" : signer.passSilent === true ? "silent" : null;
        const minutes = why ? PASS_WAITS_MIN[slowSoFar] : undefined;
        seekAfter = minutes === undefined ? Infinity : Date.now() + minutes * 60_000;
        clearTimeout(seekAgain);
        const began = !!why && waitingPass?.key !== key;
        waitingPass = why ? { why, over: minutes === undefined, key } : null;
        for (const fn of [...waitWatchers]) fn(began);
        if (minutes === undefined) return;
        slowSoFar++;
        // It opens its own gate: a timer runs on another clock than `Date.now()`, which may be set back meanwhile, and
        // an asking skipped here would be the last.
        seekAgain = setTimeout(() => {
          seekAfter = 0;
          void seekPass();
        }, minutes * 60_000);
      }
    })
    .catch(() => {})
    .finally(() => {
      seeking = null;
    });
  return seeking;
}

const soon = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * The same question for a room about to be joined, with a moment's wait for a signer that hasn't spoken yet:
 * one that remembers this world says so just after the page loads, and a room joined before that would be
 * joined as a guest. Signed in with no pass for that key, the signer is asked for one, and waited on briefly.
 */
export async function byName(identity: Identity | undefined): Promise<Identity | undefined> {
  if (!signerNamed()) return identity;
  const signer = worldSigner();
  await signer.whenAnswered(2500);
  if (signer.state !== "unlocked" || !signer.pubkey) return undefined;
  // Whose a pass is: the identity behind a headset's own key, where its grant holds.
  if (identity && signer.pubkey === identityKey(identity)) return identity;
  await Promise.race([seekPass(), soon(3000)]);
  const who = arrival.identity();
  return who && who.pubkey === signer.pubkey ? { pass: who.pass, sessionKey: who.sessionKey, ...(who.device ? { device: who.device } : {}) } : undefined;
}

type Identity = { pass: NostrEvent; sessionKey: string; device?: NostrEvent };

/**
 * Whose a pass handed to a room is: the key that signed it, or, where a headset's own key made it and the grant
 * behind it holds for this site, the identity that signed the grant (protocol/10-identity.md, "A device's own key").
 */
export function identityKey(identity: Identity): string {
  if (!identity.device) return identity.pass.pubkey;
  const checked = verifyRoomPass(identity.pass, { origin: location.origin, device: identity.device });
  return checked.ok ? checked.value.pubkey : identity.pass.pubkey;
}

/** The words for who a visitor is here, for a world that draws this itself. */
export function identityWords(): { signedIn: boolean; name: string; label: string; short: string } {
  const who = hereAs();
  const name = who ? who.name || shortNpub(who.pubkey) : "";
  return who
    ? { signedIn: true, name, label: `Here as ${name}. Switch profile, or go as a guest`, short: "You" }
    : { signedIn: false, name: "", label: "You are a guest here. Sign in", short: "Sign in" };
}

/**
 * Who they are, as the card at the head of You (docs/backlog/you-menu-overhaul.md): their picture, their name and
 * their key; or "Guest", with what that means; or that they aren't signed in. Null where no signer was named and
 * nobody vouched for them.
 */
export function youCard(): UiCard | null {
  const who = hereAs();
  const signer = signerNamed() ? worldSigner() : null;
  // A guest account (protocol/10-identity.md, "A guest"): what it means, in one short line.
  if (signer?.state === "unlocked" && signer.guest === true && signer.pubkey) {
    return { title: "Guest", tag: "Guest", proven: false, sub: "Saved on this device only", copy: encodeNpub(signer.pubkey), text: "", picture: "", color: "", now: [], ...lookInCard() };
  }
  if (who) {
    const npub = encodeNpub(who.pubkey);
    return { title: who.name || shortNpub(who.pubkey), tag: "Signed in", proven: true, sub: shortNpub(who.pubkey), copy: npub, text: who.about ?? "", picture: who.picture ?? "", color: "", now: [], ...lookInCard() };
  }
  // Unlocked, with no pass for that key (a signer that makes none): they can post as it, and the room has nobody's
  // word for a name. What their sign-in address says of them is shown to them alone.
  if (signer?.state === "unlocked" && signer.pubkey) {
    return { title: signer.name ?? shortNpub(signer.pubkey), tag: "Signed in", proven: false, sub: shortNpub(signer.pubkey), copy: encodeNpub(signer.pubkey), text: signer.about ?? "", picture: signer.picture ?? "", color: "", now: [], ...lookInCard() };
  }
  // Signed out where a signer was named: said, so the tab never starts with a list of buttons and no "you".
  if (signer && signer.state !== "unlocked") {
    return { title: "Not signed in", tag: "", proven: false, sub: "Everyone here sees a guest", copy: "", text: "", picture: "", color: "", now: [] };
  }
  return null;
}

/**
 * "Change how you look" inside You's card, beside who they are, where it is offered (`figureAction`): so the tab
 * fits without scrolling at a desk (docs/backlog/you-menu-overhaul.md). A headset's sheet lists it as a row.
 */
const lookInCard = (): { acts?: string[] } => (identityHost() ? { acts: ["figure"] } : {});

/**
 * Where who they are and how they look are kept: the host of the visitor's own client. Null when they came through
 * none, or through one on a site this page doesn't name (`namedHere`): then neither is offered here.
 */
export function identityHost(): string | null {
  const airlock = portal.airlockFor();
  try {
    return airlock && namedHere(airlock) ? new URL(airlock).host : null;
  } catch {
    return null;
  }
}

/** What the section says: where they will be taken, and that the world never sees it. */
export const identitySection = (): UiSection => ({
  id: "you",
  label: "You",
  icon: "you",
  card: youCard,
  // One short line: who keeps their things, said once (not in every row), and where changing their look takes them.
  note: () => {
    const host = identityHost();
    if (!signerNamed()) return host ? `Who you are and how you look are kept by ${host}, the same in every world. Changing either takes you there and back.` : "";
    // Signed in, and the room sees a guest for now: why, and that it is being seen to.
    const waits = waitWordsNow();
    if (waits) return waits;
    const at = worldSigner().host ?? "your sign-in address";
    // For this visit only: said, so that being asked again next time is no surprise.
    const visit = worldSigner().state === "unlocked" && worldSigner().remembered === false ? ` For this visit: next time, ${at} asks again.` : "";
    if (worldSigner().state !== "unlocked") return `Signing in is done by ${at}, which asks you itself. This world never sees a password.`;
    return `Your things are kept by ${at}, and open here. This world never sees a password.${visit}`;
  },
});

/** The visitor's state as they go, so they come back as they left. A world may bring its crossing's room up first. */
export type Leaving = (to: { title: string; address: string }) => GoOptions | Promise<GoOptions>;

let going = false;
const leave = async (controls: Controls, what: "identity" | "look", leaving: Leaving): Promise<void> => {
  if (going) return;
  going = true;
  const host = identityHost() ?? "your own client";
  controls.say(what === "look" ? `Taking you to ${host} to change how you look.` : `Taking you to ${host} to say who you are.`);
  // Still here after all: the row works again, and the world lets them go on (its own `stayed`).
  let to: GoOptions = {};
  const stayed = (why: StayedWhy) => {
    going = false;
    stayedAfterAll(why);
    to.stayed?.(why);
  };
  try {
    to = await leaving({ title: what === "look" ? "Your look" : "Who you are", address: host });
    // "There and back": they come back where they stood (stay.ts), as from their agents.
    markComingBack();
    if (await portal.ask(what, { ...to, stayed })) return;
  } catch {
    /* they stay */
  }
  stayed("failed");
};

/**
 * The control. `leaving` is the visitor's state as they go (in a room, with a
 * microphone on, moving the intense way, in a headset session), so they come
 * back as they left.
 */
export function identityAction(controls: Controls, leaving: Leaving = () => ({})): UiAction {
  return {
    id: "identity",
    section: "you",
    icon: "you",
    label: () => identityWords().label,
    short: () => identityWords().short,
    // Where a signer was named there is one sign-in, and it is that one (signerAction): this row would be a second.
    // And only towards an Airlock on a site this page names (`namedHere`): it says "Sign in", and a page offers a
    // sign-in only where it names it (protocol/03-arrival.md, "What a page believes of an arrival").
    hidden: () => portal.airlockFor() === null || !namedHere(portal.airlockFor()) || signerNamed(),
    act: () => leave(controls, "identity", leaving),
  };
}

/** What to say when a signer that was named didn't answer: what happened, and the one thing likely to help. */
export function unansweredWords(signer: WorldSigner): string {
  const host = signer.host ?? "your signer";
  const copy = signer.copy
    ? ` On this development server its copy is at ${signer.copy}: open that address once in a tab, so your browser accepts its certificate, then reload this page.`
    : " Press this again to ask once more, or reload the page.";
  return `This world asked ${host} for your sign-in and got no answer. It may be unreachable from here, or your browser may have kept it out.${copy} Nothing is wrong with your sign-in.`;
}

/** The signer this page uses now: its own client's, or one a place handed over (`useWorldSigner`). */
let signerNow: WorldSigner | null = null;
/** Whether the kit made `signerNow` itself, and may dispose of it when another is handed over. */
let signerMadeHere = false;
const signerChangeFns = new Set<() => void>();
const signerWordFns = new Set<(words: string) => void>();
let signerUnhook: (() => void) | null = null;
/** Listen to the signer in use, for everyone who listens through `worldSigner()`; and once, ask for a pass. */
const attachSigner = (signer: WorldSigner): void => {
  signerUnhook?.();
  const offChange = signer.onChange(() => {
    // Signed in with no pass for that key: one is asked for. A refusal is not asked about again (seekPass).
    if (signer.state !== "unlocked") {
      seekAfter = 0;
      noMoreWaiting();
    }
    void seekPass();
    for (const fn of [...signerChangeFns]) fn();
  });
  // A signer of an older shape, handed over, may have no words to pass on.
  const offWords =
    typeof signer.onRefusedWords === "function"
      ? signer.onRefusedWords((words) => {
          for (const fn of [...signerWordFns]) fn(words);
        })
      : () => {};
  signerUnhook = () => {
    offChange();
    offWords();
  };
};
/**
 * Where this page's signer is to be found: where the visitor's own client said, or the one this world offers someone
 * no client brought (`arrival.signer()`); else beside the Airlock of the client that brought them. Never beside the
 * world's own default Airlock: for someone who opened this address themselves, a world that offers no signer
 * (`configure({ defaultSigner: null })`, the template's `"signer": ""`) has none, and no frame is opened. It used to
 * fall back to the default Airlock's `/signer/` (BitPortal's answers 404 and refuses to be framed), so every such page
 * framed it: the stranger's walk (2026-12-04, stop 12) saw it on a clean template under `npm run dev`.
 */
export function signerPlace(): { under: string | undefined; airlock: string | null } {
  // The Airlock that brought them, only where it is on a site this page names: a link may say which Airlock brought
  // someone, and Home still leads there, but no sign-in is framed or opened from a site the page doesn't name.
  const back = arrival.returnAirlock();
  return { under: arrival.signer(), airlock: back && namedHere(back) ? back : null };
}

/** Whose key is unlocked here now, or null. Asked of the signer there is: unlike `worldSigner()`, it makes none. */
export const signerKeyNow = (): string | null => (signerNow?.state === "unlocked" ? signerNow.pubkey : null);
/** Told as `worldSigner().onChange` tells, now or once there is a signer. It makes none either. */
export const onSignerKey = (fn: () => void): (() => void) => (signerChangeFns.add(fn), () => void signerChangeFns.delete(fn));

const signerInUse = (): WorldSigner => {
  if (signerNow) return signerNow;
  // Where their own client said it is, or the one this world offers; or beside the Airlock of the client that brought them.
  signerNow = createWorldSigner({ ...signerPlace(), retry: signerRetry });
  signerMadeHere = true;
  attachSigner(signerNow);
  // And once more when a pass that was held has run out, which the minute's look notices.
  if (typeof document !== "undefined" && signerNamed()) setInterval(() => void seekPass(), 60_000);
  return signerNow;
};
/**
 * The one face every part of the kit holds: it is always the signer in use, so a signer handed over after some part
 * already holds this (`useWorldSigner`) is the one that part uses from then on, and its listeners go with it.
 */
const signerFace = new Proxy({} as WorldSigner, {
  get(_, key) {
    if (key === "onChange") return (fn: () => void) => (signerChangeFns.add(fn), () => void signerChangeFns.delete(fn));
    if (key === "onRefusedWords") return (fn: (words: string) => void) => (signerWordFns.add(fn), () => void signerWordFns.delete(fn));
    const signer = signerInUse();
    const value = (signer as unknown as Record<PropertyKey, unknown>)[key];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(signer) : value;
  },
});

/** This page's one signer, from the visitor's own client (signer.ts), or the one a place handed over. "none" when there is neither. */
export function worldSigner(): WorldSigner {
  // Made at the first asking, as it always was: its frame starts loading then.
  signerInUse();
  return signerFace;
}

/**
 * Whether the visitor's sign-in address has said who is there: for `createSelling`'s `who`, so that a silent one is asked
 * again by itself, and nobody is told to sign in because of it. Never loaded again under somebody who is signing in.
 */
export const signerWho: SellingWho = {
  heard: () => !signerNamed() || worldSigner().state !== "none",
  ask: () => {
    const signer = worldSigner();
    if (signerNamed() && signer.unanswered && !signer.asking && !signer.signingIn) signer.retry();
  },
  onChange: (fn) => (signerNamed() ? worldSigner().onChange(fn) : () => {}),
};

/**
 * Hand the kit's menu this page's signer outright: for a place that is no world a client sent someone to, and so has
 * no signer named in an arrival or beside an Airlock (BitPortal's own room), which made one itself with
 * `createWorldSigner({ at })`. Everything that asks `worldSigner()` then uses it: the VR way's screens
 * (`addVrWayControls`), saves, people and the rest. It doesn't make a signer "named" (`signerNamed`): the place's
 * own sign-in stays its own.
 *
 * Call it before the controls are made. Called after, it is still safe: every part already made holds the kit's one
 * signerFace of the signer, which is this one from then on, with its listeners moved across and told of the change. A
 * signer the kit had made for itself is disposed; one handed over before is left to whoever made it.
 */
export function useWorldSigner(signer: WorldSigner): void {
  if (signer === signerNow) return;
  const before = signerNow;
  const wasMadeHere = signerMadeHere;
  signerNow = signer;
  signerMadeHere = false;
  attachSigner(signer);
  if (before && wasMadeHere) before.dispose();
  if (before) for (const fn of [...signerChangeFns]) fn();
}

let kept: Saves | null = null;
/**
 * This world's saves (saves.ts, protocol/12-saves.md): on this device for anyone, and with their account for a
 * visitor who is signed in here. One for the page, using the page's one signer.
 */
export function worldSaves(): Saves {
  return (kept ??= createSaves({ signer: () => (signerNamed() ? worldSigner() : null), onNews: (words) => (savesSay ? savesSay(words) : void savesNews.push(words)) }));
}
/**
 * The `publish` for what this page sends for its visitor (a score, an achievement, their bag), with the room their
 * account has on BitRelay (relay-room.ts): `createScores({ …, publish: worldPublish() })`. Saves have it by themselves.
 */
export function worldPublish(): ReturnType<typeof publishWithRoom> {
  return (sends ??= publishWithRoom(() => (signerNamed() ? worldSigner() : null)));
}
let sends: ReturnType<typeof publishWithRoom> | null = null;
/** What the visitor should hear about their saves, until the menu is there to say it. */
const savesNews: string[] = [];
let savesSay: ((words: string) => void) | null = null;

/** How long a press on "Use your other save" waits for the second. */
const USE_OTHER_MS = 20_000;
/**
 * The way back to a save that was set aside (saves.ts, `others`), under You, and the words said when one is: a row for
 * each, there only while there is one. Two presses, as the world opens again with it. `addViewControls` adds these.
 */
export function addSavesControls(controls: Controls, opts: { presenting?: () => boolean; saves?: () => Saves; reload?: () => void } = {}): void {
  const saves = opts.saves ?? worldSaves;
  let sure: { slot: string; at: number; until: number } | null = null;
  let busy = false;
  const one = (i: number) => saves().others()[i];
  const isSure = (o: { slot: string; at: number } | undefined) => !!o && !!sure && sure.slot === o.slot && sure.at === o.at && Date.now() < sure.until;
  const when = (at: number) => new Date(at * 1000).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const reload =
    opts.reload ??
    (() => {
      leavingOnPurpose();
      location.reload();
    });
  controls.add(
    ...Array.from({ length: OTHER_SAVES.most }, (_, i) => ({
      id: `other-save-${i}`,
      section: "you",
      icon: "turn" as const,
      label: () => {
        const o = one(i);
        return !o ? "" : isSure(o) ? "Yes, use that save" : `Use your other save, ${when(o.at)}`;
      },
      hidden: () => !one(i),
      act: () => {
        const o = one(i);
        if (!o || busy) return;
        if (!isSure(o)) {
          sure = { slot: o.slot, at: o.at, until: Date.now() + USE_OTHER_MS };
          controls.say(`Use the save from ${when(o.at)}?`, `Press again to use it. The world opens again with it${opts.presenting?.() ? ", which leaves VR" : ""}. The save you have now is kept, so you can come back to it.`);
          controls.add();
          return;
        }
        busy = true;
        void saves()
          .useOther(o.slot, o.at)
          .catch(() => null)
          .then((r) => {
            busy = false;
            sure = null;
            if (r && r.kept !== "nowhere") return reload();
            controls.say(r?.said ?? "That save couldn't be used just now.");
            controls.add();
          });
      },
    })),
  );
  saves().onOthers(() => controls.add());
  if (!opts.saves) {
    savesSay = (words) => controls.say(words);
    for (const words of savesNews.splice(0)) controls.say(words);
  }
}

/**
 * A gate for a paid world (front-room.ts; protocol/10-identity.md, "The front room"), using the page's one signer
 * and the world's own manifest. A world puts it where it likes and reads `open`.
 */
export function worldGate(opts: Omit<PaidGateOptions, "signer"> = {}): PaidGate {
  const gate = createPaidGate({ ...opts, signer: () => (signerNamed() ? worldSigner() : null) });
  // The page's first gate is the one its rooms take the world's rules from (`pageRules`).
  if (!pageGate) {
    pageGate = gate;
    gate.onChange(() => {
      for (const fn of [...rulesWatchers]) fn();
    });
    for (const fn of [...rulesWatchers]) fn();
  }
  return gate;
}

let pageGate: PaidGate | null = null;
const rulesWatchers = new Set<() => void>();
/**
 * The world's own rules for its rooms, as this page's gate last read them from the world's own manifest and its
 * owner's lists (protocol/10-identity.md, "A world's own lists"): who the owner keeps out, whether only named
 * people are shown, and, where the world is by invitation, who may be in them. Nothing, false and null where the
 * page has no gate. A room joined here takes them (presence.ts).
 */
export function pageRules(): { blocked: readonly string[]; namedOnly: boolean; invited: readonly string[] | null; takesGuests: boolean; guestItems: boolean } {
  return pageGate ? { blocked: pageGate.ownerBlocked, namedOnly: pageGate.namedOnly, invited: pageGate.invited, takesGuests: pageGate.takesGuests, guestItems: pageGate.guestItems } : { blocked: [], namedOnly: false, invited: null, takesGuests: true, guestItems: true };
}
/** Be told when those rules may have changed. Returns how to stop. */
export function onPageRules(fn: () => void): () => void {
  rulesWatchers.add(fn);
  return () => void rulesWatchers.delete(fn);
}

let followed: People | null = null;
/**
 * Who this world's visitor follows, and following for them (people.ts, protocol/14-people-and-messages.md): for a
 * visitor who is signed in here and has let this world do so. One for the page, using the page's one signer.
 * Nothing is asked of a relay about them until this is used.
 */
export function worldPeople(): People {
  const signer = () => (signerNamed() ? worldSigner() : null);
  return (followed ??= createPeople({
    hand: {
      pubkey: () => (signer()?.state === "unlocked" ? signer()!.pubkey : null),
      ready: () => !!signer()?.more.includes("follows"),
      change: (list, change) => signer()?.follow(list, change) ?? Promise.resolve(null),
    },
  }));
}

/**
 * Whether a payment is open, so that a press that would open another of the sign-in address's pages does nothing: the
 * payment comes to the front, and the kit says to finish it first (`WorldSigner.paymentFirst`). The same for any other
 * question of theirs that another row opened (`askAnswerFirst`). False for a signer of an older shape, handed over.
 */
export const paymentIsOpen = (signer: WorldSigner): boolean => signer.paymentFirst?.() === true || askAnswerFirst();

/**
 * Whether a "Sign in" press is wanted where a tab says to sign in (signInHere): a sign-in address was named and the
 * visitor isn't signed in with it. Decided here and nowhere else, so that a guest's account can change it (one is
 * being designed: a guest's row would become "Secure your account", or go where a guest can use the tab).
 */
function signInWanted(signer: WorldSigner): boolean {
  // A guest account is signed in, and is offered "Secure this account" where a tab needs more than a guest may do.
  if (signer.state === "unlocked") return signer.guest === true;
  return !(signer.state === "none" && !signer.unanswered && !signer.asking);
}

/**
 * The control that unlocks the visitor's signer for this world, and locks it
 * again (protocol/10-identity.md, "Signing from a world"). Unlocking opens a
 * window of their own client, where they say yes. Nothing is typed here.
 */
export function signerAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  let was = signer.state;
  let wasAsking = false;
  let wasSigningIn = signer.signingIn;
  const short = () => shortNpub(signer.pubkey ?? "");
  signer.onChange(() => {
    // What they pressed before they were signed in is done now, and what came of it is said in place of the line below.
    const wished = carryOutWish(controls);
    // Their sign-in is over with no yes in it (its window closed, its time out): what they pressed goes with it. Looked at
    // a moment later, since a second press ends the first sign-in and begins its own at once.
    if (wasSigningIn && !signer.signingIn) void Promise.resolve().then(() => !signer.signingIn && forgetWish(controls));
    wasSigningIn = signer.signingIn;
    if (signer.state === "unlocked" && was !== "unlocked") {
      // A pass may be on its way from the signer: what is said waits a moment for it.
      let asked = true;
      const pass = seekPass().then(() => void (asked = false));
      const guestStill = () => ` In a room you are still a guest: ${signer.host ?? "your sign-in address"} gave no pass with your name on it.`;
      void Promise.race([pass, soon(4000)]).then(async () => {
        if (wished && (await wished)) return;
        // One that only has to wait: said already, as the wait began.
        if (signer.state !== "unlocked" || passWait()) return;
        const who = hereAs();
        // A guest account (protocol/10-identity.md, "A guest"), said plainly: the same guest everywhere, kept here only.
        if (signer.guest === true) return controls.say(GUEST_WORDS);
        controls.say(
          who
            ? `You are signed in here as ${who.name || short()}${signer.remembered === false ? ", for this visit" : ""}. People in a room see your name and picture, and you can send out posts. Signing out is under You.`
            : `You are signed in here as ${signer.name ?? short()}, and can send out posts.${asked ? "" : guestStill()}`,
        );
        // Still being asked: whether it gave none is known only when that ends.
        if (!who && asked) void pass.then(() => signer.state === "unlocked" && !hereAs() && !passWait() && controls.say(guestStill().trim()));
      });
    }
    if (signer.state === "locked" && was === "unlocked") controls.say("You are signed out here. Everyone sees a guest, and nothing more can be signed as you.");
    // Asked again at their press, and silent again: said, with what is left to try.
    if (wasAsking && !signer.asking && signer.unanswered) controls.say(unansweredWords(signer));
    if (wasAsking && !signer.asking && signer.state === "locked") controls.say(`${signer.host ?? "Your sign-in address"} answered. You can sign in now.`);
    wasAsking = signer.asking;
    was = signer.state;
    controls.signal("signer");
  });
  // The panel their client draws says itself when it goes, and whether they said yes in it.
  onClientSignIn((open, _failed, allowed) => void (!open && !allowed && forgetWishSoon(controls)));
  onHereAs(() => controls.signal("signer"));
  onPassWait((began) => {
    const words = began ? waitWordsNow() : "";
    if (words) controls.say(words);
    controls.signal("signer");
  });
  /** What it says signed out: whose window will open, or that it is being asked again, or didn't answer. */
  const signedOut = () =>
    // In a headset, signing in is from their phone (the owner's words for the press), or, where the browser shows
    // windows in VR (BitBrowser), in BitLogin's own window, as at a desk.
    opts.presenting?.() && !signer.asking && !signer.unanswered
      ? headsetSignInLabel()
      : signer.asking ? `Asking ${signer.host ?? "your signer"} again…` : signer.unanswered ? `${signer.host ?? "Your signer"} didn't answer. Press to ask again` : `Sign in${signer.host ? `, at ${signer.host}` : ""}`;
  /**
   * What a press needs their say for besides, named before the page opens: it stands on the sign-in's own card then
   * (protocol/10-identity.md, "Asking for more"), and there is no second question after it. It approves nothing.
   */
  const alsoAsk = (more?: SignerMore): boolean => !!more && signer.want([...new Set([...signer.more, more])]);
  /** Signing in, from signed out: this row's press, and the "Sign in" row of any tab that says to (signInHere). */
  const signIn = () => {
    const host = signer.host ?? "your own client";
    if (signer.asking) return;
    if (signer.unanswered) {
      // Asked again, there and then: a frame that failed to load once often loads the second time.
      if (signer.retry()) return controls.say(`Asking ${host} again. It has ten seconds to answer.`);
      return controls.say(unansweredWords(signer));
    }
    if (paymentIsOpen(signer)) return;
    // In a headset: their phone (BitLogin's "Way 1"), its page outside VR for a moment, and back in one press. Where
    // the browser shows windows in VR (BitBrowser), BitLogin's own sign-in window instead, as a desk gets it (passkey
    // or password, or making an account), over the world with VR going on; it closes itself once they are signed in
    // (ui/vr-aside.ts; docs/backlog/bitlogin-window-in-vr-where-windows-work.md).
    if (opts.presenting?.() && windowsShownInVr()) {
      outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(signer.panel) }), "sign-in");
      return;
    }
    if (opts.presenting?.()) {
      outOfVr(
        controls,
        () => {
          const phone = signer.signInFromPhone();
          return { shown: phone.opened, gone: phone.done.then(() => undefined) };
        },
        "phone",
      );
      return;
    }
    // Shown inside a client that draws the sign-in address's panel over the world: no window, and the screen stays as it is.
    const here = signer.panel;
    if (signer.unlock()) sayOfWindow(controls, here ? `${host} is asking, here. Say yes there, and you are signed in.` : `A window from ${host} has opened. Say yes there, and you are signed in here.`);
    else sayOfWindow(controls, `Your browser held the window of ${host} back. Allow windows for this site. Nothing is typed in this world: ${host} asks.`);
  };
  /** "Secure this account": the sign-in address's own page, in the panel the visitor's client draws, else its window, as You's own row has it (`keepGuestAction`). */
  const secure = () => {
    if (paymentIsOpen(signer)) return;
    if (opts.presenting?.()) {
      outOfVr(controls, () => (askClientForSignIn("secure") ? { shown: true, gone: whenScreenGone(true) } : { shown: signer.secureInWindow(), gone: whenScreenGone(false) }), "secure");
      return;
    }
    if (askClientForSignIn("secure")) return controls.say(`${signer.host ?? "Your sign-in address"} is open on "Secure this account", here.`);
    if (signer.secureInWindow()) return sayOfWindow(controls, `A window from ${signer.host ?? "your sign-in address"} has opened, to secure this account.`);
    // Only its page inside BitPortal can see this browser's guest: a window of its own is a page apart from it.
    sayOfWindow(controls, `Secure this account from BitPortal's menu: only ${signer.host ?? "your sign-in address"}'s page there can see this guest.`);
  };
  const isGuest = () => signer.state === "unlocked" && signer.guest === true;
  offerSignIn(controls, {
    wanted: () => signInWanted(signer),
    label: signedOut,
    press: (more) => {
      if (signer.state === "unlocked") return false;
      const asked = alsoAsk(more);
      signIn();
      return asked;
    },
    guest: isGuest,
    secure,
    who: () => (signer.state === "unlocked" ? signer.pubkey : null),
  });
  /** Signed in as an account, not a guest. */
  const isAccount = () => signer.state === "unlocked" && signer.guest !== true;
  /** Asking again, or not answered: said on the main row, which then asks again (`signIn`). */
  const stuck = () => signer.state !== "unlocked" && (signer.asking || signer.unanswered);
  // The You tab's one clear next step (docs/backlog/you-menu-overhaul.md): for a guest, or someone signed out,
  // "Sign in with your phone", drawn as the main button; signed in, "Sign out".
  return {
    id: "signer",
    section: "you",
    icon: () => (isAccount() ? "leave" : stuck() ? "key" : "phone"),
    label: () => (isAccount() ? "Sign out" : stuck() ? signedOutStuck(signer) : "Sign in with your phone"),
    detail: () => (isAccount() ? "Here only: you become a guest in this world" : stuck() ? "" : "Scan a code with your phone, where you're signed in"),
    short: () => (isAccount() ? "Sign out" : "Sign in"),
    tone: () => (isAccount() || stuck() ? "normal" : "primary"),
    // Nothing to offer where no signer was named. One that was named and doesn't answer is said so, not hidden:
    // a row that isn't there can't be asked about.
    hidden: () => signer.state === "none" && !signer.unanswered && !signer.asking,
    act: () => {
      forgetWish(controls);
      return isAccount() ? signer.lock() : stuck() ? signIn() : signInByPhone(controls, signer, opts);
    },
  };
}

/** The main row's words while the signer is asked again, or didn't answer. */
function signedOutStuck(signer: WorldSigner): string {
  return signer.asking ? `Asking ${signer.host ?? "your signer"} again…` : `${signer.host ?? "Your signer"} didn't answer. Press to ask again`;
}

/**
 * Signing in from their phone, from anywhere (BitLogin's "Way 1", `signer.signInFromPhone`): its page, with the code
 * the phone scans. In a headset, out of VR for a moment and back in one press.
 */
function signInByPhone(controls: Controls, signer: WorldSigner, opts: { presenting?: () => boolean }): void {
  if (paymentIsOpen(signer)) return;
  outOfVr(
    controls,
    () => {
      const phone = signer.signInFromPhone();
      void phone.done.then((signedIn) => signedIn && !justCarriedOut(controls) && controls.say(`You are signed in as ${signer.name ?? "your account"}.`));
      if (!phone.opened && !opts.presenting?.()) sayOfWindow(controls, `Your browser held ${signer.host ?? "your sign-in address"}'s page back. Allow windows for this site.`);
      return { shown: phone.opened, gone: phone.done.then(() => undefined) };
    },
    "phone",
  );
}

/**
 * The other ways to sign in, under the main button: the sign-in address's own page (a passkey, a password, or a new
 * account), in the panel the visitor's client draws where there is one, else its window. In a headset, its window
 * over the world where the browser shows windows in VR (BitBrowser), else out of VR for a moment.
 */
export function otherSignInAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  return {
    id: "sign-in-other",
    section: "you",
    icon: "key",
    label: "Other ways to sign in",
    detail: "A passkey, a password, or a new account",
    short: "Sign in",
    hidden: () => signer.state === "none" || (signer.state === "unlocked" && signer.guest !== true) || signer.asking || signer.unanswered,
    act: () => {
      if (paymentIsOpen(signer)) return;
      forgetWish(controls);
      const host = signer.host ?? "your own client";
      if (opts.presenting?.()) {
        outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(signer.panel) }), "sign-in");
        return;
      }
      const here = signer.panel;
      if (signer.unlock()) sayOfWindow(controls, here ? `${host} is asking, here. Say yes there, and you are signed in.` : `A window from ${host} has opened. Say yes there, and you are signed in here.`);
      else sayOfWindow(controls, `Your browser held the window of ${host} back. Allow windows for this site. Nothing is typed in this world: ${host} asks.`);
    },
  };
}

/**
 * "Keep this guest as your account" (BitLogin's "Secure this account"): the guest becomes an account with the same
 * key and everything it has. At a desk, the sign-in address's page in the client's panel; in a headset, its window
 * over the world where the browser shows windows in VR (BitBrowser), else from their phone.
 */
export function keepGuestAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  return {
    id: "keep-guest",
    section: "you",
    icon: "keep",
    label: "Keep this guest as your account",
    detail: "It becomes a real account, with everything it has",
    short: "Keep",
    hidden: () => !(signer.state === "unlocked" && signer.guest === true),
    act: () => {
      if (paymentIsOpen(signer)) return;
      forgetWish(controls);
      const host = signer.host ?? "Your sign-in address";
      if (opts.presenting?.()) {
        if (windowsShownInVr()) {
          outOfVr(controls, () => ({ shown: signer.secureInWindow(), gone: whenScreenGone(signer.panel) }), "secure");
          return;
        }
        outOfVr(
          controls,
          () => {
            const phone = signer.createFromPhone();
            void phone.done.then((made) => made && !justCarriedOut(controls) && controls.say("Your account is made, with everything this guest had. You are signed in as it."));
            return { shown: phone.opened, gone: phone.done.then(() => undefined) };
          },
          "phone",
        );
        return;
      }
      if (askClientForSignIn("secure")) return controls.say(`${host} is open on keeping this guest as your account, here.`);
      // Only its page inside the client can see this browser's guest: a window of its own is a page apart from it.
      if (signer.secureInWindow()) return sayOfWindow(controls, `A window from ${host} has opened, to keep this guest as your account.`);
      controls.say(`Keep this guest from BitPortal's menu: only ${host}'s page there can see this guest.`);
    },
  };
}

/** Another of their accounts: the sign-in address's own page for it, in the client's panel where there is one. */
export function switchAccountAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  return {
    id: "switch-account",
    section: "you",
    icon: "switch",
    label: "Switch account",
    detail: "Use another of your accounts here",
    short: "Switch",
    hidden: () => !(signer.state === "unlocked" && signer.guest !== true),
    act: () => {
      if (paymentIsOpen(signer)) return;
      forgetWish(controls);
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("switch") || signer.unlock(), gone: whenScreenGone(signer.panel) }), "sign-in").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * What signing in reads in a headset: "Sign In", BitLogin's own window over the world, where the browser shows windows
 * in VR (BitBrowser, `windowsShownInVr`); "Sign In using Phone" where it doesn't (the Quest's own browser).
 */
function headsetSignInLabel(): string {
  return windowsShownInVr() ? "Sign In" : "Sign In using Phone";
}

/** What a guest account is told as it is signed in (BitLogin's docs/guest-accounts.md, G8). */
export const GUEST_WORDS = "You're a guest, the same in every world, saved on this device only. To keep it, make it your account under You.";

/**
 * The visitor's own pages at their sign-in address, each by the end of its address, and what is said as one opens over
 * the world. `in=menu` asks for the page without its site's head (BitLogin and BitBrowser, 2026-12-23): it carries no
 * right, and a page that doesn't know it yet shows as it always did.
 */
export const OWN_PAGE_WINDOWS = {
  account: { at: "", says: "Your account is opening over this world." },
  files: { at: "?in=menu#files", says: "Your files are opening over this world." },
  library: { at: "#purchases", says: "Your purchases are opening over this world." },
  wallet: { at: "?in=menu#wallet", says: "Your wallet is opening over this world." },
} as const;
type OwnPage = keyof typeof OWN_PAGE_WINDOWS;

/**
 * The address to open one of their own pages at in the browser's own window over the world, or null where it isn't the
 * way: only in a headset, in a browser that shows a page's window there (`windowsShownInVr`, BitBrowser). It is always
 * their sign-in address's, as the signer has it, never one a world gives. Not for a guest: a window of its own can't
 * see this world's guest.
 */
const ownPageWindow = (signer: WorldSigner, which: OwnPage, presenting?: () => boolean): string | null =>
  signer.page && signer.guest !== true && presenting?.() && windowsShownInVr() ? signer.page + OWN_PAGE_WINDOWS[which].at : null;

/** Open one of their own pages so, from the press itself: true where it was the way. */
function openOwnPage(controls: Controls, signer: WorldSigner, which: OwnPage, presenting?: () => boolean): boolean {
  const page = ownPageWindow(signer, which, presenting);
  if (!page) return false;
  // `noopener`: this world gets no handle on their page, and their page knows it wasn't opened to sign in here. Null
  // comes back whether it opened or not, so nothing is read of it.
  window.open(page, "_blank", "noopener");
  controls.say(OWN_PAGE_WINDOWS[which].says);
  return true;
}

/**
 * Their account at the sign-in address, without leaving the world: its own pages (other accounts, the lock, the
 * password, recovery, what it keeps), in the panel the visitor's client draws over the world (client-frame.ts),
 * or in a headset the browser's own window (`ownPageWindow`). Only where there is one, for this world's own signer's
 * address: a world never shows any of it itself.
 */
export function accountAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  // Whether there is a panel is said by the client a moment after the world loads.
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "account",
    section: "you",
    icon: "account",
    // The host is said once, in the tab's note, not in every row (docs/backlog/you-menu-overhaul.md).
    label: "Account",
    short: "Account",
    // Their things are a signed-in visitor's or a guest's: signed out, "Other ways to sign in" is the way there.
    hidden: () => signer.state !== "unlocked" || (!signer.panel && !ownPageWindow(signer, "account", opts.presenting)),
    act: () => {
      if (paymentIsOpen(signer)) return;
      if (openOwnPage(controls, signer, "account", opts.presenting)) return;
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("account"), gone: whenScreenGone(true) }), "wallet").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * Their own files, without leaving the world: the file browser of their sign-in address (folders, public and
 * private files, the servers they keep them on), in the panel their client draws over the world. The world sees
 * none of it: it is the sign-in address's page, and a world is handed a file only when the visitor picks one for
 * it (`signer.pickFile`). In a headset whose browser shows a page's window there (BitBrowser), that window instead,
 * over the world. Only where there is one of these, or their tab here (ui/vr-wallet.ts).
 */
export function filesAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "files",
    section: "you",
    icon: "folder",
    label: "Files",
    short: "Files",
    // Where they chose BitLogin inside VR for files, their files are a tab here (ui/vr-wallet.ts), panel or not.
    hidden: () => signer.state !== "unlocked" || (!signer.panel && !signer.vr.includes("files") && !ownPageWindow(signer, "files", opts.presenting)),
    act: () => {
      // The browser's own window over the world comes first, where there is one: it has everything their page has.
      const overWorld = ownPageWindow(signer, "files", opts.presenting);
      if (!overWorld && signer.vr.includes("files")) return controls.signal("show:bl-files");
      if (paymentIsOpen(signer)) return;
      if (openOwnPage(controls, signer, "files", opts.presenting)) return;
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("files"), gone: whenScreenGone(true) }), "files").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * What they have bought, without leaving the world: the receipts their sign-in address keeps for them, in the
 * panel their client draws over the world. The world sees none of it: a world is told only of its own things
 * (`signer.have`). Only where there is such a panel, or a browser that shows its window over the world in a headset.
 */
export function libraryAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "library",
    section: "you",
    icon: "receipt",
    label: "Purchases",
    short: "Purchases",
    hidden: () => signer.state !== "unlocked" || (!signer.panel && !ownPageWindow(signer, "library", opts.presenting)),
    act: () => {
      if (paymentIsOpen(signer)) return;
      if (openOwnPage(controls, signer, "library", opts.presenting)) return;
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("library"), gone: whenScreenGone(true) }), "wallet").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * Their wallet, without leaving the world: the sign-in address's own wallet page, in the panel their client draws
 * over the world. In a headset whose browser shows a page's window there (BitBrowser), that window. Elsewhere, where they
 * chose BitLogin inside VR for it, its tab here (ui/vr-wallet.ts). Only where there is one of these.
 */
export function walletAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "wallet",
    section: "you",
    icon: "coin",
    label: "Wallet",
    short: "Wallet",
    hidden: () => signer.state !== "unlocked" || (!signer.panel && !signer.vr.includes("wallet") && !ownPageWindow(signer, "wallet", opts.presenting)),
    act: () => {
      // The browser's own window over the world comes first, where there is one: it has everything their page has.
      const overWorld = ownPageWindow(signer, "wallet", opts.presenting);
      if (!overWorld && signer.vr.includes("wallet")) return controls.signal("show:bl-wallet");
      if (paymentIsOpen(signer)) return;
      if (openOwnPage(controls, signer, "wallet", opts.presenting)) return;
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("wallet"), gone: whenScreenGone(true) }), "wallet").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * The way to change how they look. Their look is kept by their own client and
 * is the same in every world, so it is changed there: this leaves for it and
 * comes back, as signing in does.
 */
export function figureAction(controls: Controls, leaving: Leaving = () => ({})): UiAction {
  return {
    id: "figure",
    section: "you",
    icon: "look",
    label: "Change how you look",
    // Where it takes them, before they press: it leaves this world for a moment.
    detail: () => (identityHost() ? `At ${identityHost()}, and back here` : ""),
    short: "Look",
    // Only towards a client on a site this page names (`identityHost`).
    hidden: () => identityHost() === null,
    act: () => leave(controls, "look", leaving),
  };
}
