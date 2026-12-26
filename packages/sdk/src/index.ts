/**
 * nswp-sdk — the world-side library (spec §6.6).
 *
 *   import { arrival, portal } from "nswp-sdk";
 *   const ctx = arrival.read();          // reads, validates and scrubs #nswp=
 *   portal.go({ naddr, url, entryPoint }); // sends the user through an Airlock
 *
 * Which Airlock (spec §6.3): the return address from the arrival context,
 * else the world's configured default, else a built-in confirmation screen.
 */
import {
  arrivalParam,
  buildAirlockUrl,
  buildArrivalUrl,
  buildWayUrl,
  checkDestination,
  signerAt,
  readMainPlace,
  decodeArrival,
  doorFor,
  fromLocal,
  KIT_VERSION,
  localMap,
  parseManifest,
  stripArrivalParam,
  toLocal,
  verifyRoomPass,
  WELL_KNOWN_PATH,
  type Arrival,
  type MainPlace,
  type Issue,
  type NostrEvent,
  type AirlockUrlOptions,
  type PortalDestination,
} from "@nswp/core";

import { arriveAs, currentForm, type Form } from "./form.js";
import { arriveWith, currentSettings } from "./settings.js";
import { resumeFullscreen } from "./ui/fullscreen.js";
import { devicesOut } from "./devices-out.js";
import { leavingOnPurpose, sendLastWords } from "./leaving.js";
import { noteWorld } from "./noted.js";
import { CLIENT_WORD_MS, framed, onClientHas, sayLeaving } from "./client-frame.js";
import { signerForPage } from "./signer-site.js";
import type { DoorCard } from "./door-card.js";
import { whyStayed, type StayedWhy } from "./why-stayed.js";

export { arrivedSettings, arriveWith, currentSettings, reportSettings, type TravelSettings } from "./settings.js";
export { mayFetchUnasked } from "./unasked.js";
export { stayedLine, whyStayed, type StayedWhy } from "./why-stayed.js";
export { BITLOGIN, BITLOGIN_ON_BITPORTAL, signerForPage, underBitPortal } from "./signer-site.js";
export { addressesFor, fetchByHash, fetchByHashSaying, fileFaultLine, fileHosts, filesAnywhere, forgetFileHosts, hintAsked, keptElsewhere, learnFileHosts, onFileHostsChange, ownHostsOnly, setFilesAnywhere, setOwnHostsOnly, type FetchByHashOptions, type Fetched, type FileCause, type FileFault, type FileHostsOptions } from "./file-hosts.js";

export type { Arrival, PortalDestination } from "@nswp/core";
export { currentForm, startingForm, type Form } from "./form.js";
export { room, RoomSession, type JoinOptions, type Member, type RoomStatus } from "./room.js";
export { createDevicesOut, devicesOut, DEVICES_OUT_EVERY_MS, type DevicesOut, type DevicesOutOptions } from "./devices-out.js";
export type { Pose, Transform } from "@nswp/core";
// What a guest is called where nothing else names them: "Guest" and four digits of their key, the same in every world
// (protocol/10-identity.md, "A guest"). For a page that names people itself, as the kit does.
export { guestName } from "@nswp/core";
export { dropBrought, somethingBrought, takeBrought, watchBrought, type Brought } from "./bring.js";
export { createLeadHand, LEAD_HAND, type HandPose, type LeadHand } from "./lead-hand.js";
export { doorCard, DOOR_CARD, type CardPicture, type DoorCard } from "./door-card.js";

const RETURN_KEY = "nswp:return-airlock";
/** Where the visitor's client said their signer is, kept for the tab like the way back. */
const SIGNER_KEY = "nswp:signer";
/** The client's main place, as the arrival said it (`main`), kept for this tab. */
const MAIN_KEY = "nswp:main-place";
const LOOK_KEY = "nswp:look";
const AVATAR_KEY = "nswp:avatar";

/** Those told when how the visitor is seen changes (`arrival.onLook`). */
const lookWatchers = new Set<() => void>();
/**
 * How to be seen on this visit, kept for the tab (protocol/05-looks.md, "Your look goes with you"): a look and its
 * note, or plain (null). Whoever draws the visitor or tells a room is told when it changes.
 */
function seenAs(look: string | null | undefined, avatar: string | null | undefined): void {
  let was: string | null = null;
  let wasAvatar: string | null = null;
  try {
    was = session()?.getItem(LOOK_KEY) ?? null;
    wasAvatar = session()?.getItem(AVATAR_KEY) ?? null;
    if (look) session()?.setItem(LOOK_KEY, look);
    else session()?.removeItem(LOOK_KEY);
    // Their look note goes with the look: going plain sends none, and so leaves any model behind.
    if (look && avatar) session()?.setItem(AVATAR_KEY, avatar);
    else session()?.removeItem(AVATAR_KEY);
  } catch {
    /* storage may be unavailable */
  }
  if (was === (look || null) && wasAvatar === (look && avatar ? avatar : null)) return;
  for (const fn of [...lookWatchers]) {
    try {
      fn();
    } catch (err) {
      console.error("nswp-sdk look watcher failed", err);
    }
  }
}

/**
 * Under a client (this page in a frame), the look waits for the client's first word, which says it on every load: up
 * to `CLIENT_WORD_MS`, while the world draws and the visitor moves. A word from a client believed here, with a
 * look or plain, rules; a fragment's look never overrides it. Without that word in time, the Airlock arrival's look
 * (`held`) is taken; a word that comes later still wins.
 */
function waitForClientLook(held: { look?: string | undefined; avatar?: string | undefined } | null): void {
  let decided = false;
  const late = held ? setTimeout(() => {
    if (decided) return;
    decided = true;
    seenAs(held.look, held.avatar);
  }, CLIENT_WORD_MS) : undefined;
  onClientHas((word, origin) => {
    if (word.said && clientBelieved(origin)) {
      decided = true;
      clearTimeout(late);
      return seenAs(word.look, word.avatar);
    }
    // Said nothing of it, or isn't a client believed here: the Airlock arrival's word, at once.
    if (!decided && held) {
      decided = true;
      clearTimeout(late);
      seenAs(held.look, held.avatar);
    }
  });
}
const PASS_KEY = "nswp:pass";
const HOME_KEY = "nswp:at-home";

let defaultAirlock: string | undefined;
/** The signer this world offers a visitor no client brought (protocol/10-identity.md, "One sign-in"). */
let defaultSigner: string | undefined;
/** The main place this world offers a visitor no client brought: its home client's (protocol/03-arrival.md, "The main place"). */
let defaultMain: MainPlace | undefined;
/** The sites of clients this page names itself, beyond its own signer's and its default Airlock's (`configure({ trustedClients })`). */
let trustedClients: string[] = [];
let cached: { context: Arrival | null; warnings: Issue[] } | undefined;

/** Retry policy for the kit's signer, read when the world first asks for it. */
export let signerRetry: "reload" | "in-place" = "reload";

export function configure(opts: {
  /** In a real-time scene, re-ask for state without navigating the frame. A press still retries the full load. */
  signerRetry?: "reload" | "in-place";
  defaultAirlock?: string;
  /**
   * Where the signer is that this world offers someone who opened its address themselves, with no client to
   * say where theirs is: an https address with `signer/` and `connect/` under it. Null or "" for none. A
   * visitor a client brought is never given this one: their client's word stands, whatever it was. BitLogin's own
   * address (bitlogin.network) is taken as login.bitportal.network on a page under bitportal.network
   * (`signerForPage`).
   */
  defaultSigner?: string | null;
  /**
   * The main place of this world's home client, for someone who opened its address themselves: the first row of the
   * Travel tab ("Go to Cyberspace"), as a client's arrival says it for the visitors it brings. A title and an https
   * address on the site of `defaultAirlock`. Null for none.
   */
  defaultMain?: { title: string; url: string } | null;
  /**
   * The sites of clients this page names, whose word in an arrival it believes for a sign-in address and a main place's
   * name, beside its own signer's site and its default Airlock's (protocol/03-arrival.md, "What a page believes of an
   * arrival"). https addresses; each is taken as its site. Empty unless a page sets it: a trial's stand-in, or a
   * client's second address (a beta), named by the page and never by an arrival. Null for none.
   */
  trustedClients?: readonly string[] | null;
}): void {
  if (opts.signerRetry !== undefined) signerRetry = opts.signerRetry;
  if (opts.defaultAirlock !== undefined) {
    const chk = checkDestination(opts.defaultAirlock);
    if (!chk.ok) throw new Error(`nswp-sdk: defaultAirlock must be an https URL (${chk.error.code})`);
    defaultAirlock = chk.value.url;
  }
  if (opts.defaultMain !== undefined) {
    if (!opts.defaultMain) defaultMain = undefined;
    else {
      const main = readMainPlace(opts.defaultMain, defaultAirlock);
      if (!main) throw new Error("nswp-sdk: defaultMain must be a plain title and an https address on defaultAirlock's site");
      defaultMain = main;
    }
  }
  if (opts.defaultSigner !== undefined) {
    if (!opts.defaultSigner) defaultSigner = undefined;
    else {
      if (!signerAt(opts.defaultSigner)) throw new Error("nswp-sdk: defaultSigner must be an https address");
      // BitLogin under bitportal.network is at its second address, on the page's own site (signer-site.ts).
      defaultSigner = signerForPage(opts.defaultSigner);
    }
  }
  if (opts.trustedClients !== undefined) {
    const sites = (opts.trustedClients ?? []).map((a) => {
      const chk = checkDestination(a);
      if (!chk.ok) throw new Error(`nswp-sdk: trustedClients must be https addresses (${chk.error.code})`);
      return new URL(chk.value.url).origin;
    });
    trustedClients = [...new Set(sites)];
  }
}

/**
 * Whether this page names the site of `address` itself: its own signer's, its default Airlock's, or a client's in
 * `trustedClients`. An arrival is written by a link, and anyone can write a link: what it says of where to sign in, or
 * of a main place's name, is believed only from a site the page names (protocol/03-arrival.md, "What a page believes
 * of an arrival").
 */
export function namedHere(address: string | null | undefined): boolean {
  if (!address) return false;
  let site: string;
  try {
    site = new URL(address).origin;
  } catch {
    return false;
  }
  const own = [defaultSigner, defaultAirlock].flatMap((a) => {
    try {
      return a ? [new URL(a).origin] : [];
    } catch {
      return [];
    }
  });
  return [...own, ...trustedClients].includes(site);
}

/**
 * Whether the page above this one is believed, by its origin as the browser gave it with a message: a client this page
 * names (`namedHere`), or a page on this page's own site, as BitPortal's shell is above BitPortal's own room, which
 * names nobody. A page of the same site above can reach into this one anyway, so believing it gives nothing away.
 *
 * Only a web address is a site. A sandboxed page's origin is the text "null", and so is every other sandboxed page's;
 * a file's or a data page's may be too: those are never each other's own. Never for an address an arrival gives, which
 * a link writes: that is `namedHere`.
 */
export function clientBelieved(origin: string | null | undefined): boolean {
  if (!origin) return false;
  return namedHere(origin) || (/^https?:\/\//.test(origin) && typeof location !== "undefined" && origin === location.origin);
}

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export const arrival = {
  /**
   * Read the arrival context once, then remove it from the URL so it doesn't
   * linger in history or reach third-party scripts. Call this before loading
   * any third-party code. Later calls return the same result.
   */
  read(): { context: Arrival | null; warnings: Issue[] } {
    if (cached) return cached;
    // Which kit is running, said on the page: a probe that visits a world can see how old its controls are.
    try {
      document.documentElement.dataset.nswpKit = KIT_VERSION;
    } catch {
      /* no document to say it on */
    }
    // On a development server, find out now where the local copies are, so a door needn't wait (core, local.ts).
    void localMap();
    const raw = arrivalParam(location.hash);
    if (!raw) {
      cached = { context: null, warnings: [] };
      arriveAs(undefined);
      // A reload, or a link inside the world: the look the tab has is kept, and under a client its first word rules.
      if (framed()) waitForClientLook(null);
      return cached;
    }
    history.replaceState(history.state, "", `${location.pathname}${location.search}${stripArrivalParam(location.hash)}`);
    const r = decodeArrival(raw);
    cached = r.ok ? { context: r.value, warnings: r.warnings } : { context: null, warnings: [...r.errors, ...r.warnings] };
    // The form they were in where they came from: this place starts them the same way, where the device can.
    arriveAs(cached.context?.form);
    // And the settings they had there: each part of the kit begins from them (settings.ts).
    arriveWith(cached.context?.settings);
    // A screen that was filled is filled again at their first press: looked for now, before anything is built.
    resumeFullscreen();
    // Arriving any way but home ends being at home, for this tab.
    try {
      if (cached.context?.home) session()?.setItem(HOME_KEY, "1");
      else if (cached.context) session()?.removeItem(HOME_KEY);
    } catch {
      /* storage may be unavailable */
    }
    if (cached.context?.airlock) {
      try {
        session()?.setItem(RETURN_KEY, cached.context.airlock);
      } catch {
        /* storage may be unavailable */
      }
    }
    // Where their signer is goes with the client that said so: a new arrival that names none forgets the last one's.
    // And the client's main place, the same way.
    if (cached.context) {
      try {
        if (cached.context.main) session()?.setItem(MAIN_KEY, JSON.stringify(cached.context.main));
        else session()?.removeItem(MAIN_KEY);
        if (cached.context.signer) session()?.setItem(SIGNER_KEY, cached.context.signer);
        else session()?.removeItem(SIGNER_KEY);
      } catch {
        /* storage may be unavailable */
      }
    }
    // Arriving through an Airlock says how to be seen on this visit: with a look, or plain. Only an Airlock's arrival
    // (`airlock` said) sets or clears it: any other fragment leaves it as it is, and a reload keeps it. Under a client
    // the client's own first word rules, and the Airlock's waits for it (`waitForClientLook`).
    const viaAirlock = cached.context?.airlock ? { look: cached.context.look, avatar: cached.context.avatar } : null;
    if (framed()) waitForClientLook(viaAirlock);
    else if (viaAirlock) seenAs(viaAirlock.look, viaAirlock.avatar);
    if (cached.context) {
      try {
        // And whether by name. A pass made for another site, or one that has run out, is not kept. One made by a
        // headset's own key is kept with the grant behind it, and is the identity's only while that holds.
        const { pass, sessionKey, device } = cached.context;
        if (pass && sessionKey && verifyRoomPass(pass, { origin: location.origin, ...(device ? { device } : {}) }).ok) session()?.setItem(PASS_KEY, JSON.stringify({ pass, sessionKey, ...(device ? { device } : {}) }));
        else session()?.removeItem(PASS_KEY);
      } catch {
        /* storage may be unavailable */
      }
    }
    return cached;
  },

  /**
   * The look this visitor arrived wearing, in its inline form (spec §4.2), or
   * undefined if they came plain. Hand it to a room so others see them as
   * they chose to be seen. Kept for this tab's session only.
   */
  look(): string | undefined {
    try {
      return session()?.getItem(LOOK_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  },

  /**
   * Be told when how this visitor is seen changes after the page came up (`look`, `avatar`): their client's first word,
   * under a client, said after the page had begun (protocol/05-looks.md, "Your look goes with you"). Returns how to
   * stop. Whoever draws them, or told a room how they look, says it again.
   */
  onLook(fn: () => void): () => void {
    lookWatchers.add(fn);
    return () => void lookWatchers.delete(fn);
  },

  /**
   * Their look note (kind 37301), as the arrival named it (an `naddr`), where they came as themselves with one: it
   * may name a model of their own (protocol/05-looks.md). Undefined if they came plain or have none. Kept for this
   * tab's session only. It counts only if its author is the key their pass names: `ownLookNote` checks that.
   */
  avatar(): string | undefined {
    try {
      return session()?.getItem(AVATAR_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  },

  /**
   * Who this visitor chose to be here, if they came by name
   * (protocol/10-identity.md): their public key, the name on their pass, and
   * the pass and session key to hand to a room. Checked against this site and
   * the clock each time; undefined for a guest, and once the pass has run out.
   * The world never sees their own key, only this throwaway one. Where a headset's own key made the pass,
   * `device` is the grant behind it (protocol/10-identity.md, "A device's own key"), to hand to a room with it,
   * and `pubkey` is still the identity's.
   */
  identity(): { pubkey: string; name: string; picture?: string; about?: string; pass: NostrEvent; sessionKey: string; device?: NostrEvent } | undefined {
    try {
      const kept = JSON.parse(session()?.getItem(PASS_KEY) ?? "null") as { pass?: NostrEvent; sessionKey?: string; device?: NostrEvent } | null;
      if (!kept?.pass || typeof kept.sessionKey !== "string") return undefined;
      // A headset's pass is checked, too, against what is known of the devices its identity signed out.
      const out = kept.device ? devicesOut().known(kept.device.pubkey) : undefined;
      const checked = verifyRoomPass(kept.pass, { origin: location.origin, ...(kept.device ? { device: kept.device } : {}), ...(out ? { devicesOut: out } : {}) });
      if (!checked.ok) {
        session()?.removeItem(PASS_KEY);
        return undefined;
      }
      const { pubkey, name, picture, about } = checked.value;
      return { pubkey, name, ...(picture ? { picture } : {}), ...(about ? { about } : {}), pass: kept.pass, sessionKey: kept.sessionKey, ...(kept.device && checked.value.device ? { device: kept.device } : {}) };
    } catch {
      return undefined;
    }
  },

  /**
   * Keep a pass made for this site after arriving: the one the visitor's signer made when they signed in here
   * (protocol/10-identity.md, "A pass from the signer"), with the grant behind it where a headset's own key made it.
   * It is checked as an arrival's is, and kept the same way, for this tab. False if it doesn't check out.
   */
  keepIdentity(pass: NostrEvent, sessionKey: string, device?: NostrEvent): boolean {
    try {
      if (!/^[0-9a-f]{64}$/.test(sessionKey) || !verifyRoomPass(pass, { origin: location.origin, ...(device ? { device } : {}) }).ok) return false;
      session()?.setItem(PASS_KEY, JSON.stringify({ pass, sessionKey, ...(device ? { device } : {}) }));
      return true;
    } catch {
      return false;
    }
  },

  /** The Airlock this visitor came from, for this tab's session only. */
  /**
   * Whether this world is where the visitor starts: their own client brought
   * them home (NSWP-07). Remembered for the tab, so a refresh at home is
   * still at home. From here the way home leads nowhere new.
   */
  atHome(): boolean {
    try {
      return session()?.getItem(HOME_KEY) === "1";
    } catch {
      return false;
    }
  },

  /**
   * Where the visitor's signer is. Their client's word first. A client that
   * brought them and named none keeps its own beside its Airlock
   * (protocol/10-identity.md, "Signing from a world"): undefined. And for
   * someone no client brought, who opened this world's address themselves,
   * the one this world offers (`configure({ defaultSigner })`), so that
   * signing in is the same however they came ("One sign-in").
   */
  signer(): string | undefined {
    try {
      // Each by itself, and only from a site this page names (`namedHere`): any other address an arrival gives for
      // signing in is dropped, and the page goes on with its own.
      const named = session()?.getItem(SIGNER_KEY);
      if (named && namedHere(named)) return named;
      const back = session()?.getItem(RETURN_KEY);
      if (!named && back && namedHere(back)) return undefined;
    } catch {
      /* storage may be unavailable: then nobody brought them, as far as can be told */
    }
    return defaultSigner;
  },

  /**
   * The visitor's client's main place, the first row of the Travel tab: as their client's arrival said it, kept for
   * this tab. A client that brought them and named none has none here. Someone no client brought is offered this
   * world's home client's (`configure({ defaultMain })`).
   */
  mainPlace(): MainPlace | undefined {
    try {
      const kept = session()?.getItem(MAIN_KEY);
      const back = session()?.getItem(RETURN_KEY) ?? undefined;
      // Believed only from an Airlock on a site this page names (`namedHere`): from any other, no main place is offered.
      if (kept && back && namedHere(back)) {
        const main = readMainPlace(JSON.parse(kept) as unknown, back);
        if (main) return main;
      }
      if (back) return undefined;
    } catch {
      /* storage may be unavailable: then nobody brought them, as far as can be told */
    }
    return defaultMain;
  },

  returnAirlock(): string | undefined {
    try {
      return session()?.getItem(RETURN_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  },
};

export interface GoOptions {
  /** End this immersive session before leaving (recommended in XR). */
  xrSession?: XRSession | null;
  /**
   * The door didn't open and the visitor is still here: they pressed Stay here on the fallback, or a browser taking the door
   * answered no, failed, or gave no answer and the page has been in front of them `GO_UNANSWERED_S` seconds since; or, in
   * any browser, the page this one was sent to was stopped, or hasn't come in as long. Let them go on: the door should
   * work again. A page still on its way is never called off by it, and may come yet. `why` says what to tell them (`stayedLine(why)`: nothing where the browser
   * has dealt with it). Never called once the page has gone.
   */
  stayed?: (why: StayedWhy) => void;
  /** A legacy browser returned no answer at all. It may still refuse by timeout. Never evidence of departure. */
  unanswered?: () => void;
  /** Override the Airlock choice (tests, dedicated browsers). */
  airlock?: string;
  /**
   * Someone other than the visitor chose this door: a link written in a room's chat. Their Airlock shows the whole
   * card whatever "Ask at each door" says (`ask=1`; protocol/02-doors.md, "Doors straight through"), and a browser
   * that takes doors itself is handed `ask: true` to do the same.
   */
  ask?: boolean;
  /**
   * The visitor is in a headset session as they leave. Their Airlock passes
   * it on, so the next place can offer the way back in at once. Left out, it
   * is taken from whether `xrSession` was given.
   */
  immersive?: boolean;
  /**
   * The visitor is in this world's open room as they leave (`addRoomControls(...).travelling()`). Their Airlock
   * may pass it on, so they stay among people where they arrive (protocol/02-doors.md, "Staying joined").
   */
  joined?: boolean;
  /** Their microphone is on. Passed only with `joined`, and only kept by a client they have told it may be. */
  mic?: boolean;
  /**
   * Named people the visitor blocked here during this visit, by identity key (`travelling().blocked`). Their own
   * client asks whether to block them everywhere (protocol/02-doors.md, "Blocks that travel").
   */
  blocked?: string[];
  /**
   * What the visitor is using a flat screen with: their fingers or a mouse and keys. Left out, it is what they
   * last used here, which is nearly always right. It goes with them through a door, never on the way home.
   */
  form?: Form;
  /** The visitor is moving the intense way here (`fps.enabled` at a desk, `input.intense` in a headset), and would go on doing so where they arrive. */
  moving?: "intense" | "casual";
  /**
   * What the door shows of where it leads (`doorCard(…)`), for a browser that takes doors itself to show on its
   * Airlock's page, as this page's description: its third argument to `navigate`. An Airlock page isn't given it.
   */
  card?: DoorCard | null;
}

/** What a visitor's state adds to the link that takes them on. */
const carried = (opts: GoOptions, immersive: boolean) => ({
  ...(opts.ask ? { ask: true as const } : {}),
  immersive,
  ...(opts.joined ? { joined: true, ...(opts.mic ? { mic: true } : {}) } : {}),
  ...(opts.blocked?.length ? { blocked: opts.blocked } : {}),
  ...(opts.moving === "intense" ? { moving: "intense" as const } : {}),
  form: opts.form ?? currentForm(),
  // Their settings as they are now, so the next place needn't be set up again.
  settings: currentSettings(),
});

/**
 * Seconds a page waits on a browser that takes doors itself but gives no answer (its `navigate` returns no Promise)
 * before it lets the visitor go on, counted only while the page and its headset session are "visible". A browser that
 * draws its own panels over a page marks the session "visible-blurred" meanwhile (browser/spec.md section 4; BitBrowser
 * since its door-answer build), so time spent reading them isn't counted (docs/backlog/door-didnt-open.md).
 */
export const GO_UNANSWERED_S = 10;

/** A door taken, for the debug log (noted.ts): what came of it and how long it took, once. */
const noteDoor = (how?: "main" | "home" | "link") => {
  const began = performance.now();
  let told = false;
  return (result: "went" | StayedWhy) => {
    if (told) return;
    told = true;
    const word = result === "dealt" ? "stayed" : result === "refused" ? "failed" : result;
    noteWorld("door", { ...(how ? { how } : {}), result: word, ms: performance.now() - began });
  };
};

/** Hear whether the door opened: the browser's own no, or, where it gives no answer, the page still here in view. */
const listenForStaying = (answer: unknown, stayed: (why: StayedWhy) => void, session: XRSession | null, saysWhy: boolean, went: () => void) => {
  let over = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    over = true;
    if (timer !== undefined) clearInterval(timer);
    removeEventListener("pagehide", gone);
  };
  const no: StayedWhy = saysWhy ? "dealt" : "refused";
  const once = (why: StayedWhy) => {
    if (over) return;
    stop();
    stayed(why);
  };
  const gone = () => {
    if (!over) went();
    stop();
  };
  addEventListener("pagehide", gone);
  // A plain no is heard at once.
  if (answer === false) {
    once(no);
    return;
  }
  if (answer && typeof (answer as PromiseLike<unknown>).then === "function") {
    // Its word is the answer: false is no, a failure is its own (why-stayed.ts), and it never settles if they are going.
    (answer as PromiseLike<unknown>).then(
      (opened) => opened === false && once(no),
      (error) => once(whyStayed(error)),
    );
    return;
  }
  let inSession = session;
  inSession?.addEventListener("end", () => (inSession = null), { once: true });
  let seen = 0;
  const STEP = 250;
  timer = setInterval(() => {
    if (document.visibilityState === "visible" && (!inSession || inSession.visibilityState === "visible")) seen += STEP;
    if (seen >= GO_UNANSWERED_S * 1000) once("unanswered");
  }, STEP);
};

/** Stops the watch on the way out taken last: another taken since is the one that counts. */
let lastWayOut: (() => void) | null = null;

/**
 * Leave for `to`, by one of the kit's own ways out, and hear if the visitor is still here after all: they pressed Stop
 * (heard at once where the browser says so, the Navigation API's `navigate` event and its signal), or the page hasn't
 * come and this one has been in front of them `GO_UNANSWERED_S` seconds (an empty answer, or none). Said as
 * "unanswered", and nothing is called off: a slow page that comes late still comes. `docs/backlog/stopped-on-the-way-out.md`.
 */
const leaveFor = (to: string, stayed: (why: StayedWhy) => void, went: () => void = () => {}): void => {
  lastWayOut?.();
  // Nothing to watch by: a page with no events of its own (a test's) is only sent on.
  if (typeof addEventListener !== "function" || typeof document === "undefined") return leavingOnPurpose(), location.assign(to);
  let over = false;
  let seen = 0;
  const STEP = 250;
  const navigation = (globalThis as { navigation?: EventTarget }).navigation;
  const stop = () => {
    over = true;
    if (lastWayOut === stop) lastWayOut = null;
    clearInterval(timer);
    removeEventListener("pagehide", gone);
    navigation?.removeEventListener?.("navigate", hear);
  };
  const still = () => {
    if (over) return;
    stop();
    sayLeaving(false);
    stayed("unanswered");
  };
  const gone = () => {
    if (over) return;
    stop();
    went();
  };
  const hear = (e: Event) => {
    const { destination, signal } = e as Event & { destination?: { url?: string }; signal?: AbortSignal };
    if (destination?.url !== new URL(to, location.href).href) return;
    navigation?.removeEventListener("navigate", hear);
    // A moment later, so that a page being left says so first (`pagehide`), and another way out taken instead counts.
    signal?.addEventListener("abort", () => setTimeout(still, STEP), { once: true });
  };
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") seen += STEP;
    if (seen >= GO_UNANSWERED_S * 1000) still();
  }, STEP);
  lastWayOut = stop;
  addEventListener("pagehide", gone);
  navigation?.addEventListener?.("navigate", hear);
  leavingOnPurpose();
  sayLeaving(true);
  location.assign(to);
};

/** Leave by a row of the menu that is noted in the debug log, as a door is. */
const leaveNoted = (how: "home" | "main", way: string, opts: GoOptions) => {
  const note = noteDoor(how);
  leaveFor(way, (why) => (note(why), opts.stayed?.(why)), () => note("went"));
};

export const portal = {
  /** Which Airlock `go()` would use right now, or null for the built-in screen. */
  airlockFor(opts: GoOptions = {}): string | null {
    return opts.airlock ?? arrival.returnAirlock() ?? defaultAirlock ?? null;
  },

  async go(dest: PortalDestination, opts: GoOptions = {}): Promise<void> {
    if (!dest.naddr && !dest.url) throw new Error("nswp-sdk: portal destination needs an naddr or a url");
    if (dest.url) {
      const chk = checkDestination(dest.url);
      if (!chk.ok) throw new Error(`nswp-sdk: refusing portal destination (${chk.error.code})`);
    }
    const immersive = opts.immersive ?? !!opts.xrSession;
    // What is still to be sent (a save) goes as the way is taken. A browser that keeps the screen isn't held up for it.
    const lastWords = sendLastWords();
    // A browser made for this takes the door itself, and is asked first: with the headset session still running,
    // since how and when that ends is then the browser's to manage (it may want the last frame, or to put its own
    // room up before the page's goes). Ending it here first took that from it.
    // It is handed what the visitor carries besides (that they are in a headset, in a room, how they move, their
    // settings): what an Airlock's address would have said, for the browser to put in the arrival it makes for the
    // place they approve, and nowhere else.
    // It is asked just after this frame, never inside it: whatever it does then can't hold up a frame in a headset
    // (a held frame is the Quest's loading ring).
    const browser = window.nswp;
    const note = noteDoor(opts.ask ? "link" : undefined);
    const stay = (why: StayedWhy) => {
      note(why);
      opts.stayed?.(why);
    };
    if (typeof browser?.navigate === "function") {
      const handed = carried(opts, immersive);
      await new Promise<void>((done) => setTimeout(done, 0));
      let answer: unknown;
      try {
        answer = opts.card ? browser.navigate(dest, handed, opts.card) : browser.navigate(dest, handed);
      } catch (error) {
        // One that throws as it is asked has failed, as one that rejects.
        answer = Promise.reject(error);
        (answer as Promise<never>).catch(() => {});
      }
      let saysWhy = false;
      try {
        saysWhy = browser.can?.("navigateReason") === true;
      } catch {
        /* one that can't say, doesn't */
      }
      listenForStaying(answer, stay, opts.xrSession ?? null, saysWhy, () => note("went"));
      if (answer === undefined) opts.unanswered?.();
      return;
    }
    if (opts.xrSession) {
      try {
        await opts.xrSession.end();
      } catch {
        /* already ended */
      }
    }
    const airlock = portal.airlockFor(opts);
    if (airlock) {
      // The Airlock's own address is followed to its local copy on a development server, and nowhere else.
      const to = await toLocal(buildAirlockUrl(airlock, dest, carried(opts, immersive)));
      if (lastWords) await lastWords;
      leaveFor(to, stay, () => note("went"));
      return;
    }
    showFallback(dest, stay);
  },

  /**
   * Take the visitor back to their own client's start place (spec §6.3): the
   * Airlock they came through, opened with no destination. Returns false, and
   * does nothing, when there is no Airlock to go back to.
   */
  async home(opts: GoOptions = {}): Promise<boolean> {
    const airlock = portal.airlockFor(opts);
    if (!airlock) return false;
    const immersive = opts.immersive ?? !!opts.xrSession;
    if (opts.xrSession) {
      try {
        await opts.xrSession.end();
      } catch {
        /* already ended */
      }
    }
    // An Airlock opened with no destination is the way home. Saying "from a headset" doesn't make it a destination.
    const way = await toLocal(buildWayUrl(airlock, carried(opts, immersive)));
    await sendLastWords();
    leaveNoted("home", way, opts);
    return true;
  },

  /**
   * To the visitor's client's main place (`arrival.mainPlace()`), the same way as `home`: a headset session ended
   * first, and what they carry (their settings, that they were in a headset) said to it. False where there is none.
   */
  async main(opts: GoOptions = {}): Promise<boolean> {
    const main = arrival.mainPlace();
    if (!main) return false;
    const immersive = opts.immersive ?? !!opts.xrSession;
    if (opts.xrSession) {
      try {
        await opts.xrSession.end();
      } catch {
        /* already ended */
      }
    }
    const way = await toLocal(buildWayUrl(main.url, carried(opts, immersive)));
    await sendLastWords();
    leaveNoted("main", way, opts);
    return true;
  },

  /**
   * This world's own door: the announcement its manifest lists for this page,
   * and its address. It is what sends a visitor back here through their own
   * client, which checks it like any other door. With no manifest, or none
   * that names this page, the door is the address alone.
   */
  async here(): Promise<PortalDestination> {
    // On a development server this page is a local copy: the door is the real place's.
    const url = await fromLocal(new URL(location.pathname, location.origin).href);
    try {
      const res = await fetch(WELL_KNOWN_PATH, { signal: AbortSignal.timeout(2500), credentials: "omit" });
      const parsed = res.ok ? parseManifest(await res.json()) : null;
      if (parsed?.ok) return doorFor(parsed.value, url);
    } catch {
      /* the address alone will do */
    }
    return { url };
  },

  /**
   * The visitor asked to say who they are: to sign in, switch to another
   * profile, or go on as a guest. A world never asks that itself
   * (protocol/09-what-a-world-owes.md), so this leaves for their own client
   * with a door back here and the request (`who=1`). Their client asks them
   * in its own way and brings them back, by name if they chose that
   * (protocol/10-identity.md, "Signing in from inside a world"). Returns
   * false, and does nothing, when they came through no client.
   */
  async signIn(opts: GoOptions = {}): Promise<boolean> {
    return portal.ask("identity", opts);
  },

  /**
   * The visitor asked to change how they look. A look is theirs, kept by
   * their own client, and a world never edits one or sends one back: a look
   * a world could write would be a mark it could follow them by
   * (protocol/05-looks.md). So, like signing in, this leaves for their own
   * client with a door back here (`who=look`). Returns false, and does
   * nothing, when they came through no client.
   */
  async changeLook(opts: GoOptions = {}): Promise<boolean> {
    return portal.ask("look", opts);
  },

  /**
   * To the visitor's own client for something that is theirs, and back here: only a client on a site this page names
   * (`namedHere`), since who they are and how they look are offered only where the page names it
   * (protocol/03-arrival.md, "What a page believes of an arrival"). False, and nothing done, for any other. Any Airlock
   * may still be their way home.
   */
  async ask(what: "identity" | "look" | "agents", opts: GoOptions = {}): Promise<boolean> {
    const airlock = portal.airlockFor(opts);
    if (!airlock || (!opts.airlock && !namedHere(airlock))) return false;
    const immersive = opts.immersive ?? !!opts.xrSession;
    // The item they followed a link to see is still in reach when they come back (protocol/02-doors.md, "A door to one thing").
    const item = cached?.context?.item;
    const here = { ...(await portal.here()), ...(item ? { item } : {}) };
    if (opts.xrSession) {
      try {
        await opts.xrSession.end();
      } catch {
        /* already ended */
      }
    }
    const to = await toLocal(buildAirlockUrl(airlock, here, { ...carried(opts, immersive), who: what === "identity" ? true : what }));
    await sendLastWords();
    leaveFor(to, (why) => opts.stayed?.(why));
    return true;
  },

  /**
   * Take the visitor to their doors: their client's own place for them. For
   * most visitors that is where home is too. It is a different place for one
   * whose home is a world of their own, and a world that can be a home
   * offers this wherever it offers the way home (protocol/07-homes.md).
   */
  async doors(opts: GoOptions = {}): Promise<boolean> {
    const airlock = portal.airlockFor(opts);
    if (!airlock) return false;
    const immersive = opts.immersive ?? !!opts.xrSession;
    if (opts.xrSession) {
      try {
        await opts.xrSession.end();
      } catch {
        /* already ended */
      }
    }
    const doors = await toLocal(buildWayUrl(airlock, { ...carried(opts, immersive), doors: true }));
    await sendLastWords();
    leaveFor(doors, (why) => opts.stayed?.(why));
    return true;
  },
};

declare global {
  interface Window {
    /**
     * A browser made for this may take a door itself (browser/spec.md, section 4). It is found by asking, never
     * by which browser it is. `navigate` is handed the destination and what the visitor carries, and may answer with
     * a Promise that settles false when the visitor stays and it has dealt with it, rejects when the door failed and
     * it showed nothing (`can("navigateReason")` says it does both), and never settles if they go; `can` says whether
     * it offers something by name. There is no identity on it, and nothing that pays: a browser holds no key
     * (browser/spec.md, section 2a).
     */
    nswp?: { navigate?: (dest: PortalDestination, carried?: AirlockUrlOptions, card?: DoorCard) => void | Promise<boolean>; can?: (name: string) => boolean };
  }
}

/**
 * The built-in fallback (spec §6.3 step 3): destination origin and a confirm
 * button, nothing else. Never asks for credentials or identity.
 */
function showFallback(dest: PortalDestination, stayed?: GoOptions["stayed"]): void {
  const chk = dest.url ? checkDestination(dest.url) : null;
  const host = document.createElement("div");
  host.setAttribute("role", "dialog");
  host.setAttribute("aria-modal", "true");
  host.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:rgba(0,0,0,.72);font:16px/1.4 system-ui,sans-serif;color:#fff";
  const card = document.createElement("div");
  card.style.cssText = "background:#16181d;border:1px solid #333;border-radius:12px;padding:24px;max-width:min(92vw,480px)";
  const h = document.createElement("p");
  h.textContent = "This portal leads to:";
  h.style.margin = "0 0 8px";
  const where = document.createElement("p");
  where.style.cssText = "margin:0 0 16px;font-size:1.6em;word-break:break-all";
  if (chk?.ok) {
    const pre = document.createElement("span");
    pre.textContent = chk.value.hostPrefix;
    pre.style.opacity = "0.6";
    const dom = document.createElement("strong");
    dom.textContent = chk.value.registrableDomain ?? chk.value.hostname;
    where.append(pre, dom);
  } else where.textContent = "A world this page can't look up without an Airlock.";
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:12px;justify-content:flex-end";
  const cancel = document.createElement("button");
  cancel.textContent = "Stay here";
  const go = document.createElement("button");
  go.textContent = "Continue";
  for (const b of [cancel, go]) b.style.cssText = "font:inherit;padding:10px 18px;border-radius:8px;border:1px solid #555;background:#23262d;color:#fff;cursor:pointer";
  go.style.background = "#2f6df6";
  go.disabled = !chk?.ok;
  let cancelled = false;
  cancel.onclick = () => {
    cancelled = true;
    cancel.onclick = null;
    host.remove();
    // Their own press: there is nothing to tell them.
    stayed?.("dealt");
  };
  go.onclick = () => {
    if (!chk?.ok || go.disabled || cancelled) return;
    go.disabled = true;
    void toLocal(buildArrivalUrl(chk.value.url, { ...(dest.entryPoint ? { entry: dest.entryPoint } : {}), ...(dest.item ? { item: dest.item } : {}) })).then((to) => {
      if (cancelled) return;
      // Still here: this card is too, with both its buttons.
      leaveFor(to, () => (go.disabled = false));
    }).catch(() => { go.disabled = false; });
  };
  row.append(cancel, go);
  card.append(h, where, row);
  host.append(card);
  document.body.append(host);
  go.focus();
}
