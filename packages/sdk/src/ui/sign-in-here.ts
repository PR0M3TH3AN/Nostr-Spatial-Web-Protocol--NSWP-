import type { SignerMore } from "@nswp/core";
import { controlsOf, type Controls, type UiAction } from "./model.js";

/**
 * A "Sign in" press wherever a tab says to sign in (the owner, 2026-11-25: "can we have a "sign in" button anywhere
 * in the menus that we say something like "sign into bitlogin to use this feature""). It does what You's sign-in row
 * does, in one press: the client's sign-in under a client that has one, the visitor's own sign-in window otherwise.
 * It isn't there once they are signed in, or where nobody can be (no sign-in address was named).
 *
 * You's row (`signerAction`, ui/identity.ts) says how to sign in for the controls it is added to; this asks it.
 * So this module holds nothing of the signer's, and the controls kit can carry it without the rest.
 */
export interface SignInOffer {
  /** Whether a "Sign in" press is wanted just now. The one place this is decided. */
  wanted(): boolean;
  /** What it says: "Sign in", or that the sign-in address is being asked again, or didn't answer. */
  label(): string;
  /**
   * Start signing in, exactly as You's row does. `more`: what the press needs their say for besides, so that it stands
   * on the sign-in's own page and isn't a second question after it. True where it was named to it.
   */
  press(more?: SignerMore): boolean;
  /**
   * Signed in as a guest account (protocol/10-identity.md, "A guest"): signed in, but what a guest may not do (follow,
   * write, show, post, buy) asks them to secure it first. The same place decides as `wanted`.
   */
  guest(): boolean;
  /** Open their sign-in address's page on "Secure this account". */
  secure(): void;
  /** Whose account is signed in here now, a guest's too, by its key. Null for nobody. */
  who(): string | null;
}

const offers = new WeakMap<Controls, SignInOffer>();

/** Said by You's sign-in row as it is made: how these controls sign in. */
export function offerSignIn(controls: Controls, offer: SignInOffer): void {
  offers.set(controlsOf(controls), offer);
}

/**
 * The "Sign in" row for the tab `section`, with the id `sign-in-<section>`. A world's own tab that says to sign in
 * adds it too: `controls.add(signInHere(controls, "my-tab"))`, before the tab's other rows, so it is at the top.
 */
export function signInHere(controls: Controls, section: string): UiAction {
  const offer = () => offers.get(controlsOf(controls));
  return {
    id: `sign-in-${section}`,
    section,
    icon: "key",
    tone: "primary",
    label: () => (offer()?.guest() ? "Secure this account" : (offer()?.label() ?? "Sign in")),
    short: () => (offer()?.guest() ? "Secure" : "Sign in"),
    hidden: () => !offer()?.wanted(),
    act: () => {
      forgetWish(controls);
      if (offer()?.guest()) offer()?.secure();
      else offer()?.press();
    },
  };
}

/** What somebody pressed for, to be done once they are signed in (`signInFirst`). */
export interface SignInWish {
  /** What it needs their sign-in address's say for besides signing in, asked on the same page. */
  more?: SignerMore;
  /**
   * Do it. The words it returns are said after "Signed in." ("Signed in. You follow Ada."); with none, what it opened
   * speaks for itself. Only what the row named exactly ("Follow Ada", "Post my best: 42 s"): what they would still write
   * or could still change, open ready. Never a payment or a deletion.
   * `asked`: whether `more` stood on the page they signed in on. Not allowed then, they said no to it: don't ask again.
   */
  then(asked: boolean): unknown;
}

/** A press is carried out only this soon after it, in milliseconds: later, they may have forgotten what they pressed. */
export const SIGN_IN_WISH_MS = 300_000;

interface WishKept extends SignInWish {
  at: number;
  /** The guest account they had as they pressed, by its key: kept as their own, it is the same person's. */
  guest: string | null;
  visit: number;
  asked: boolean;
}
/** The last press waiting for a sign-in, for each controls. One at a time: the newest is what they want. */
const wishes = new WeakMap<Controls, WishKept>();
/** When a press was last carried out, for each controls (`justCarriedOut`). */
const carriedOutAt = new WeakMap<Controls, number>();
/** Goes up as the page is left, so that a page the browser brings back later carries nothing out. */
let pageVisit = 0;
let leavingHeard = false;

/** Keep what they pressed until they are signed in here. The kit's own, for a press that starts signing in some way of its own. */
export function wishOnceSignedIn(controls: Controls, wish: SignInWish): void {
  if (!leavingHeard && typeof addEventListener === "function") {
    leavingHeard = true;
    addEventListener("pagehide", () => void pageVisit++);
  }
  const offer = offers.get(controlsOf(controls));
  wishes.set(controlsOf(controls), { ...wish, at: Date.now(), guest: offer?.guest() ? offer.who() : null, visit: pageVisit, asked: false });
}

/** Whether somebody signed out can start signing in from here: a press that needs it is worth showing them then. */
export function signInStarts(controls: Controls): boolean {
  return !!offers.get(controlsOf(controls))?.wanted();
}

/**
 * What they pressed is let go: they pressed a plain "Sign in" since, for a reason of its own, or closed the sign-in
 * without a yes. Signing in later, for something else, must not do it.
 */
export function forgetWish(controls: Controls): void {
  wishes.delete(controlsOf(controls));
}

/** How long after a client's panel went, in milliseconds, a yes said in it may still be on its way. As for a window (signer.ts). */
const PANEL_WISH_MS = 3000;

/** The client's panel went without a yes: what they pressed goes with it a moment later, unless they press again. */
export function forgetWishSoon(controls: Controls): void {
  const c = controlsOf(controls);
  const wish = wishes.get(c);
  if (wish) setTimeout(() => wishes.get(c) === wish && wishes.delete(c), PANEL_WISH_MS);
}

/**
 * Told by You's sign-in row whenever who is signed in may have changed: carries out what was pressed before, where
 * that is an account now and not a guest. Null where there is nothing to do; else whether words about it were said.
 */
export function carryOutWish(controls: Controls): Promise<boolean> | null {
  const c = controlsOf(controls);
  const offer = offers.get(c);
  const wish = wishes.get(c);
  const me = offer?.who() ?? null;
  if (!wish || !offer || !me || offer.guest()) return null;
  wishes.delete(c);
  if (wish.visit !== pageVisit || Date.now() - wish.at >= SIGN_IN_WISH_MS) return null;
  carriedOutAt.set(c, Date.now());
  const done = wish.guest === me ? "This is your own account now." : "Signed in.";
  controls.say(done);
  // After everyone else has heard who is signed in: a tab puts away what it had for the last visitor first.
  return new Promise<void>((ok) => setTimeout(ok, 0))
    .then(() => (offer.who() === me ? wish.then(wish.asked) : undefined))
    .then((said) => {
      if (typeof said !== "string" || !said || offer.who() !== me) return false;
      carriedOutAt.set(c, Date.now());
      controls.say(`${done} ${said}`);
      return true;
    })
    .catch(() => false);
}

/** Whether a press was carried out a moment ago: another line about having signed in would hide what came of it. */
export function justCarriedOut(controls: Controls): boolean {
  return Date.now() - (carriedOutAt.get(controlsOf(controls)) ?? -Infinity) < 10_000;
}

/**
 * A press that needs the visitor signed in, made while they aren't (Follow, Write, Show, Post): says why, and starts
 * signing in there and then, so no line sends them elsewhere to do it. With a `wish`, what they pressed for is done by
 * itself once they are signed in, within five minutes, on this page and once; a newer press takes its place, and closing
 * the sign-in without a yes ends it. A guest
 * account is asked to be kept as their own first, and then it is done as that same account. Where nobody can sign in
 * here, it only says why.
 */
export function signInFirst(controls: Controls, line: string, wish?: SignInWish): void {
  const offer = offers.get(controlsOf(controls));
  // A guest account is signed in already: what needs more asks them to secure it, in one press too.
  const guest = !!offer?.guest();
  controls.say(guest ? "Secure this account first." : line);
  if (!offer || (!guest && !offer.wanted())) return;
  if (wish) wishOnceSignedIn(controls, wish);
  if (guest) return offer.secure();
  const asked = offer.press(wish?.more);
  const kept = wishes.get(controlsOf(controls));
  if (kept && wish) kept.asked = asked;
}

/** Whether these controls are signed in as a guest account (`SignInOffer.guest`). The kit's own; not in any entry. */
export function guestHere(controls: Controls): boolean {
  return !!offers.get(controlsOf(controls))?.guest();
}
