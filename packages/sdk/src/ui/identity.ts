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
import { encodeNpub, getPublicKey, MENU_LIMITS, MENU_VOUCH_WAIT_MS, shortNpub, signerAt, verifyRoomPass, type NostrEvent } from "@nswp/core";
import { askClientForSignIn, onClientScreen } from "../client-frame.js";
import { arrival, namedHere, portal, type GoOptions } from "../index.js";
import { createPaidGate, type PaidGate, type PaidGateOptions } from "../front-room.js";
import { createPeople, type People } from "../people.js";
import { createSaves, type Saves } from "../saves.js";
import { createWorldSigner, type WorldSigner } from "../signer.js";
import type { Controls, UiAction, UiCard, UiSection } from "./model.js";
import { offerSignIn } from "./sign-in-here.js";
import { outOfVr, whenScreenGone } from "./vr-aside.js";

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
  // A pass the client above vouched for, this page load, by a site this page names (`vouchAnswer`): believed at once.
  if (vouchedYes !== null && who.pass.id === vouchedYes) return who;
  const handed = signerNow !== null && !signerMadeHere;
  if (!signerNamed() && !handed) return undefined;
  const signer = worldSigner();
  return signer.state === "unlocked" && signer.pubkey === who.pubkey ? who : undefined;
}

// ---- A pass the client above vouches for (protocol/02-doors.md, "A pass the client vouches for"). Held in memory
// only, for this page load: a world that holds a checked pass, under a client that has the menu, asks it (`vouch`,
// the pass event only), and believes the pass while the client's answer is yes, from a site this page names, for that
// very pass. The client vouches only for a pass it would itself hand this world now.
/** The pass ids asked about this page load: one asking each, and `MENU_LIMITS.vouches` at most. */
const vouchesAsked = new Set<string>();
/** The pass id the client vouched for, or null. */
let vouchedYes: string | null = null;
/** The pass id asked about and not yet answered, or null. */
let vouchPending: string | null = null;
const vouchSettledFns = new Set<() => void>();
const vouchSettle = () => {
  vouchPending = null;
  for (const fn of [...vouchSettledFns]) fn();
  vouchSettledFns.clear();
};
/**
 * Ask the client above to vouch for the pass this page holds, once a client has said it has the menu: `say` sends the
 * word up. Nothing where the page holds no checked pass, where that pass was asked about already, or past the limit.
 */
export function askVouch(say: (word: Record<string, unknown>) => void): void {
  const who = arrival.identity();
  if (!who) return;
  const id = who.pass.id;
  if (vouchesAsked.has(id) || vouchesAsked.size >= MENU_LIMITS.vouches) return;
  vouchesAsked.add(id);
  vouchPending = id;
  say({ vouch: { pass: who.pass } });
  // Not waited on for ever: past the limit the room joins as a guest, and joins again as them if a yes comes later.
  if (typeof setTimeout === "function") setTimeout(() => (vouchPending === id ? vouchSettle() : undefined), MENU_VOUCH_WAIT_MS);
}
/**
 * The client's answer (`vouched`), and the origin of the message it came in. Taken only from a site this page names
 * (`namedHere`), and only for a pass this page asked about: anything else is ignored.
 */
export function vouchAnswer(origin: string, id: string, yes: boolean): void {
  if (!namedHere(origin) || !vouchesAsked.has(id)) return;
  const before = vouchedYes;
  if (yes) vouchedYes = id;
  else if (vouchedYes === id) vouchedYes = null;
  if (vouchPending === id) vouchSettle();
  if (before !== vouchedYes) for (const fn of [...hereWatchers]) fn();
}
/** The client's menu went away: what it vouched for goes with it. */
export function vouchGone(): void {
  const before = vouchedYes;
  vouchedYes = null;
  if (vouchPending) vouchSettle();
  if (before !== null) for (const fn of [...hereWatchers]) fn();
}
/**
 * Resolved once who the visitor is here is settled for a room to join with: at once, unless a pass is being asked
 * about; then when the client answers, or after `MENU_VOUCH_WAIT_MS`. So someone their client knows isn't a guest first.
 */
export function whoSettled(): Promise<void> {
  if (vouchPending === null) return Promise.resolve();
  return new Promise((done) => void vouchSettledFns.add(done));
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
 * A pass from the signer (protocol/10-identity.md, "A pass from the signer"). Signed in here with no pass for
 * that key (their client sent none, or one for someone else, or it ran out), the signer is asked for one: for a
 * session key made here, for this site. What comes back is checked and kept as an arrival's pass is. A signer
 * that makes none never answers, and the visitor stays a guest.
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
        for (const fn of [...hereWatchers]) fn();
      } else if (!got) seekAfter = Infinity;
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

/** Who they are signed in as, as a card at the head of You: their picture, their name, their key. Null for a guest. */
export function youCard(): UiCard | null {
  const who = hereAs();
  const signer = signerNamed() ? worldSigner() : null;
  if (who) {
    const npub = encodeNpub(who.pubkey);
    return { title: who.name || shortNpub(who.pubkey), tag: "Signed in", proven: true, sub: shortNpub(who.pubkey), copy: npub, text: who.about ?? "", picture: who.picture ?? "", color: "", now: [] };
  }
  // Unlocked, with no pass for that key (a signer that makes none): they can post as it, and the room has nobody's
  // word for a name. What their sign-in address says of them is shown to them alone.
  if (signer?.state === "unlocked" && signer.pubkey) {
    return { title: signer.name ?? shortNpub(signer.pubkey), tag: "Signed in to post", proven: false, sub: shortNpub(signer.pubkey), copy: encodeNpub(signer.pubkey), text: signer.about ?? "", picture: signer.picture ?? "", color: "", now: [] };
  }
  return null;
}

/** Where signing in happens: the host of the visitor's own client. Null when they came through none. */
export function identityHost(): string | null {
  const airlock = portal.airlockFor();
  try {
    return airlock ? new URL(airlock).host : null;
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
  note: () => {
    const host = identityHost();
    if (!host) return "";
    if (!signerNamed()) return `Who you are and how you look are kept by ${host}, the place you set out from, and are the same in every world. Changing either takes you there and brings you back here.`;
    const at = worldSigner().host ?? "your sign-in address";
    const look = `How you look is kept by ${host}, the place you set out from: changing it takes you there and brings you back.`;
    // For this visit only: said, so that being asked again next time is no surprise, and where that is chosen.
    const visit = worldSigner().remembered === false ? ` It lasts for this visit: next time, ${at} asks again. Whether it remembers this world is yours to choose when it asks.` : "";
    if (worldSigner().state === "unlocked") return `You are signed in here by ${at}.${visit} Signing out here makes you a guest in this world, and nowhere else. ${look}`;
    return `Signing in is done by ${at}, which asks you itself: this world never sees a password. Until you sign in here, everyone sees a guest. ${look}`;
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
  try {
    if (await portal.ask(what, await leaving({ title: what === "look" ? "Your look" : "Who you are", address: host }))) return;
  } catch {
    /* they stay */
  }
  going = false;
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
    if (signer.state !== "unlocked") seekAfter = 0;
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

const signerInUse = (): WorldSigner => {
  if (signerNow) return signerNow;
  // Where their own client said it is, or the one this world offers; or beside the Airlock of the client that brought them.
  signerNow = createWorldSigner(signerPlace());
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
  return (kept ??= createSaves({ signer: () => (signerNamed() ? worldSigner() : null) }));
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
  const short = () => shortNpub(signer.pubkey ?? "");
  signer.onChange(() => {
    if (signer.state === "unlocked" && was !== "unlocked") {
      // A pass may be on its way from the signer: what is said waits a moment for it.
      void Promise.race([seekPass(), soon(4000)]).then(() => {
        if (signer.state !== "unlocked") return;
        const who = hereAs();
        // A guest account (protocol/10-identity.md, "A guest"), said plainly: the same guest everywhere, kept here only.
        if (signer.guest === true) return controls.say(GUEST_WORDS);
        controls.say(
          who
            ? `You are signed in here as ${who.name || short()}${signer.remembered === false ? ", for this visit" : ""}. People in a room see your name and picture, and you can send out posts. Signing out is under You.`
            : `You are signed in here as ${signer.name ?? short()}, and can send out posts. In a room you are still a guest: ${signer.host ?? "your sign-in address"} gave no pass with your name on it.`,
        );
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
  onHereAs(() => controls.signal("signer"));
  /** What it says signed out: whose window will open, or that it is being asked again, or didn't answer. */
  const signedOut = () =>
    // In a headset, signing in is from their phone: the owner's words for the press.
    opts.presenting?.() && !signer.asking && !signer.unanswered
      ? "Sign In using Phone"
      : signer.asking ? `Asking ${signer.host ?? "your signer"} again…` : signer.unanswered ? `${signer.host ?? "Your signer"} didn't answer. Press to ask again` : `Sign in${signer.host ? `, at ${signer.host}` : ""}`;
  /** Signing in, from signed out: this row's press, and the "Sign in" row of any tab that says to (signInHere). */
  const signIn = () => {
    const host = signer.host ?? "your own client";
    if (signer.asking) return;
    if (signer.unanswered) {
      // Asked again, there and then: a frame that failed to load once often loads the second time.
      if (signer.retry()) return controls.say(`Asking ${host} again. It has ten seconds to answer.`);
      return controls.say(unansweredWords(signer));
    }
    // A headset draws nothing but the world, so no window or panel of the client's can be seen in one.
    // In a headset: their phone (BitLogin's "Way 1"), its page outside VR for a moment, and back in one press.
    if (opts.presenting?.()) {
      outOfVr(
        controls,
        () => {
          const phone = signer.signInFromPhone();
          return { shown: phone.opened, gone: phone.done.then(() => undefined) };
        },
        "sign-in",
      );
      return;
    }
    // Shown inside a client that draws the sign-in address's panel over the world: no window, and the screen stays as it is.
    const here = signer.panel;
    if (signer.unlock()) controls.say(here ? `${host} is asking, here. Say yes there, and you are signed in.` : `A window from ${host} has opened. Say yes there, and you are signed in here.`);
    else controls.say(`Your browser didn't let a window open. Allow pop-ups for this site and press this again. Nothing is typed in this world: ${host} asks.`);
  };
  /** "Secure this account": the sign-in address's own page, in the panel the visitor's client draws, where there is one. */
  const secure = () => {
    if (opts.presenting?.()) {
      outOfVr(controls, () => ({ shown: askClientForSignIn("secure"), gone: whenScreenGone(true) }), "secure");
      return;
    }
    if (askClientForSignIn("secure")) return controls.say(`${signer.host ?? "Your sign-in address"} is open on "Secure this account", here.`);
    // Only its page inside BitPortal can see this browser's guest: a window of its own is a page apart from it.
    controls.say(`Secure this account from BitPortal's menu: only ${signer.host ?? "your sign-in address"}'s page there can see this guest.`);
  };
  const isGuest = () => signer.state === "unlocked" && signer.guest === true;
  offerSignIn(controls, {
    wanted: () => signInWanted(signer),
    label: signedOut,
    press: () => {
      if (signer.state !== "unlocked") signIn();
    },
    guest: isGuest,
    secure,
  });
  return {
    id: "signer",
    section: "you",
    icon: "key",
    // Signed out, it says whose window will open, before anything is pressed: an address to recognise.
    // A guest account is offered one thing here: to secure it, which keeps the same key and everything it has.
    label: () => (isGuest() ? `You're a guest on this device. Secure this account` : signer.state === "unlocked" ? `Signed in as ${hereAs()?.name || signer.name || short()}. Sign out here` : signedOut()),
    short: () => (isGuest() ? "Secure" : signer.state === "unlocked" ? "Sign out" : "Sign in"),
    on: () => signer.state === "unlocked",
    // Nothing to offer where no signer was named. One that was named and doesn't answer is said so, not hidden:
    // a row that isn't there can't be asked about.
    hidden: () => signer.state === "none" && !signer.unanswered && !signer.asking,
    act: () => (isGuest() ? secure() : signer.state === "unlocked" ? signer.lock() : signIn()),
  };
}

/** What a guest account is told as it is signed in (BitLogin's docs/guest-accounts.md, G8). */
export const GUEST_WORDS = "You're a guest. Every world in BitPortal knows it's the same guest. This account lives in this browser only: secure it, under You, to keep it.";

/**
 * Their account at the sign-in address, without leaving the world: its own pages (other accounts, the lock, the
 * password, recovery, what it keeps), in the panel the visitor's client draws over the world (client-frame.ts).
 * Only where there is such a panel, for this world's own signer's address: a world never shows any of it itself.
 */
export function accountAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  // Whether there is a panel is said by the client a moment after the world loads.
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "account",
    section: "you",
    icon: "key",
    label: () => `Your account, at ${signer.host ?? "your sign-in address"}`,
    short: "Account",
    hidden: () => !signer.panel,
    act: () => {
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
 * it (`signer.pickFile`). Only where there is such a panel.
 */
export function filesAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "files",
    section: "you",
    icon: "list",
    label: () => `Your files, at ${signer.host ?? "your sign-in address"}`,
    short: "Files",
    // Where they chose BitLogin inside VR for files, their files are a tab here (ui/vr-wallet.ts), panel or not.
    hidden: () => !signer.panel && !signer.vr.includes("files"),
    act: () => {
      if (signer.vr.includes("files")) return controls.signal("show:bl-files");
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("files"), gone: whenScreenGone(true) }), "files").shown;
      if (!shown && !opts.presenting?.()) controls.say(`${host} couldn't be shown here just now.`);
    },
  };
}

/**
 * What they have bought, without leaving the world: the receipts their sign-in address keeps for them, in the
 * panel their client draws over the world. The world sees none of it: a world is told only of its own things
 * (`signer.have`). Only where there is such a panel.
 */
export function libraryAction(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction {
  const signer = worldSigner();
  onClientScreen(() => controls.signal("signer"));
  return {
    id: "library",
    section: "you",
    icon: "save",
    label: () => `Your purchases, at ${signer.host ?? "your sign-in address"}`,
    short: "Purchases",
    hidden: () => !signer.panel,
    act: () => {
      const host = signer.host ?? "your sign-in address";
      const shown = outOfVr(controls, () => ({ shown: askClientForSignIn("library"), gone: whenScreenGone(true) }), "wallet").shown;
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
    short: "Look",
    hidden: () => portal.airlockFor() === null,
    act: () => leave(controls, "look", leaving),
  };
}
