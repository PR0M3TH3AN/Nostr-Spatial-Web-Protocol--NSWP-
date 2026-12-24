/**
 * The kit's own menu and sounds, for an engine that isn't JavaScript's.
 *
 * A world made in another engine draws its own place. What a visitor uses to
 * get about in it should still be what they know from every other world: the
 * same menu in the same corner, the same sounds at the same volumes they set,
 * the same words on the same controls. None of that needs a renderer. The
 * menu is drawn by the page over the engine's canvas, and the sounds are made
 * by the page beside the engine's own.
 *
 * So this is the reference kit's menu (`ui/`) and its sounds (`sound.ts`)
 * themselves, not a copy of them, with a way for an engine to hear what the
 * visitor chose. As everywhere in the engine script, text goes in and text
 * comes out: the engine asks for what happened since it last asked.
 *
 *   NSWP.menu('{"title":"My world","kit":"sounds/kit/"}');
 *   // every frame:
 *   for (const e of JSON.parse(NSWP.events())) ...   // {"type":"moving","moving":"intense"}
 *   NSWP.moved(0.04);                                // they walked that far: steps are heard
 *   NSWP.play("cross");
 *
 * What the engine still does itself: move the visitor, draw the doors, and
 * start a headset session when asked to.
 */
import { VISITOR_DEFAULTS } from "@nswp/core";
import { checkDestination, ENTRY_CLEAR, ENTRY_PLACES_LEAST, ENTRY_PLACES_ROOMS, isLocalHost, ITEM_RULES, worldOffers, type ItemsRule } from "@nswp/core";
import { addGateControls, type PaidGate } from "./front-room.js";
import { ICONS } from "./ui/icons.js";
import { OFFER_ICONS } from "./offer-icons.js";
import { DESK_WORDS, hasMouse, keepIntense, LOOK_SPEED, PITCH_LIMIT, SPRINT, startsIntense } from "./fps.js";
import { DOOR_GLOW_FADE_S, DOOR_GLOW_STRENGTH, DOOR_REACH, DOOR_SPACING, MAIN_DOOR_HEIGHT, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_NEON, MAIN_DOOR_SIGN_HEIGHT, MAIN_DOOR_SPRING, PORTAL_HEIGHT, PORTAL_SIGN_HEIGHT, PORTAL_SPRING, PORTAL_WIDTH } from "./gate-size.js";
import { arrival, portal } from "./index.js";
import { addSoundControls, createSounds, CUES, type Cue, type Sounds, type SoundTheme } from "./sound.js";
import { JUMP_GRAVITY, JUMP_HEIGHT } from "./jump.js";
import { DOUBLE_TAP, DRAG_LOOK, FACE_RATE, LEVEL_RATE, PATH_MOST, TAP_REACH, TILT_LIMIT, TOP_SPEED, WALK_SPEED } from "./stroll.js";
import { clientPanelOpen, onClientSignIn } from "./client-frame.js";
import { clientFreesMouse, onClientFreesMouse } from "./mouse-free.js";
import { freshAction, sayInVr } from "./ui/fresh.js";
import { fullscreenAction } from "./ui/fullscreen.js";
import { offerHeadset, type HeadsetOffer } from "./ui/headset.js";
import { hostVrAside } from "./ui/vr-aside.js";
import { sayWhatStayed } from "./carried.js";
import { addDeskControls, lookScale, visitorFov } from "./desk.js";
import { BACK_STEP, FADE_S, STEP_REACH } from "./actions.js";
import { handsPresenting, meetHands } from "./engine-hands.js";
import { ARM_MENU, ARM_TILE } from "./arm-up.js";
import { reportSettings } from "./settings.js";
import { enginePresence } from "./engine-presence.js";
import { addVrWayControls } from "./ui/vr-way-controls.js";
import { agentsRowOf } from "./ui/agents-row.js";
import { addAgentsTab, addOwnAppTabs } from "./ui/app-tabs.js";
import { accountAction, addSavesControls, libraryAction, keepGuestAction, otherSignInAction, switchAccountAction, hereAs, identityHost, identitySection, identityWords, onHereAs, signerAction, signerNamed, signInFacts, worldGate, worldPeople, worldSaves, worldSigner } from "./ui/identity.js";
// Loaded with the script, so that the page's `here` says this world speaks the menu's words (menu-above.ts): where
// its client above has the menu, this script draws none, and describes what the engine added upward.
import { portAbove, type MenuAbove } from "./menu-above.js";
import { keepMenu, type KeptMenu } from "./menu-keeper.js";
import { mountMenu } from "./ui/hud.js";
import { portHere } from "./ui/port.js";
import { createControls, STANDARD_TABS, type Controls, type UiAction } from "./ui/model.js";

const read = (text: unknown): Record<string, unknown> => {
  try {
    const v: unknown = typeof text === "string" && text ? JSON.parse(text) : text;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const words = (v: unknown, most: number): string => (typeof v === "string" ? v.slice(0, most) : "");

/** What happened that the engine should know of, until it asks. Never more than a frame or two's worth. */
const queue: Record<string, unknown>[] = [];
const tell = (event: Record<string, unknown>): void => {
  if (queue.length < 64) queue.push(event);
};
/** For the rest of the engine's script to tell the engine something the same way. */
export const tellEngine = tell;
/** The menu and the sounds, once the world has asked for them: for the rest of the engine's script to add to. */
export const engineParts = (): { controls: Controls; sounds: Sounds; presenting: boolean } | null => (controls && sounds ? { controls, sounds, presenting: vr.presenting } : null);
/** Told once, when the world asks for its menu: its name and colour, and whether it will open the crossing's doors itself. */
/** Told when a headset session starts and ends (the console in a headset is put away as one ends). */
const sessionWatchers = new Set<(presenting: boolean) => void>();
export const onSession = (fn: (presenting: boolean) => void): void => void sessionWatchers.add(fn);
const menuWatchers = new Set<(look: { title: string; accent?: string; hold: boolean }) => void>();
export const onMenu = (fn: (look: { title: string; accent?: string; hold: boolean }) => void): void => void menuWatchers.add(fn);

let controls: Controls | null = null;
/** The menu, whoever draws it: this script's own, or the visitor's client's above this page (menu-keeper.ts). */
let hud: KeptMenu | null = null;
/** The page above, asked whether it has the menu. */
let above: MenuAbove | null = null;
/** What the world says of itself in Help, in its own words, or "": said upward where a client draws the menu. */
let helpSaid = "";
/** The menu's own sounds, which a client's page makes where it has the menu: not made here too. */
const MENU_CUES: readonly string[] = ["press", "menuOpen", "menuClose", "notice"];
/**
 * Ask the page above whether it has the menu, and keep to the answer: this script's own menu where nobody above has
 * it, none where the client has (but for the chat's pane), and whichever it is when the answer changes. The menu is
 * in this one file, so it is mounted as soon as it is known to be wanted.
 */
const meet = (c: Controls): KeptMenu => {
  above = portAbove(c, {
    // The visitor's own music, playing in the client's page above: the world's own steps back while it does. It
    // may be said before the sounds are made, so it is kept until they are.
    playing: (on) => {
      musicAbove = on;
      sounds?.stepBack(on);
    },
    // Who they are here only once the engine has asked for its menu: what signs for them is known from then on.
    state: () => ({ headset: { supported: vr.supported, presenting: vr.presenting }, hum: sounds?.hasHum === true, echo: !!sounds?.room?.reverb, ...(filled ? signInFacts() : {}) }),
    // The client's own "Sign out" was pressed: what signs for them here is locked, and they are a guest again.
    signOut: () => {
      if (signerNamed()) worldSigner().lock();
    },
    help: () => helpSaid,
    // The engine does the going: it may have a headset session to end first.
    home: () => tell({ type: arrival.atHome() ? "doors" : "home" }),
  });
  return keepMenu(c, above, (only) => mountMenu(portHere(c), only ? { only } : {}));
};
let sounds: Sounds | null = null;
let musicAbove = false;
let moving: "casual" | "intense" = "casual";
/**
 * How the engine is to move them now: what they chose, or casual while the client above has a window over the world and
 * asks for the mouse to be left free (mouse-free.ts). The engine is told this one; what they chose goes through a door.
 */
const movesNow = (): "casual" | "intense" => (clientFreesMouse() ? "casual" : moving);
const vr = { supported: false, presenting: false };
/** The world's name, for the offer below. */
let named = "";
/** The way back into a headset, while it is offered, and whether it has been: it is offered once. */
let headsetOffer: HeadsetOffer | null = null;
let headsetOffered = false;
const doors = new Map<string, string>();

/**
 * The numbers every world shares, and the two a visitor sets for themselves
 * (how fast the view turns, how wide they see), as JSON: how fast a visitor walks, how far
 * a tap takes them, how a drag and a mouse turn the view, and the size of the standard
 * doorway. An engine reads them here so that they are the kit's and not a
 * copy that drifts. Lengths are metres, angles radians, speeds per second.
 */
export function kit(): string {
  return JSON.stringify({
    walkSpeed: WALK_SPEED,
    // The fastest anyone goes on foot: a run. However an engine moves its visitor, never faster than this.
    topSpeed: TOP_SPEED,
    tapReach: TAP_REACH,
    sprint: SPRINT,
    // Both as the visitor has set them: the kit's own speed times theirs. Read again when a `changed` event comes.
    dragLook: DRAG_LOOK * lookScale(),
    lookSpeed: LOOK_SPEED * lookScale(),
    // How wide they asked to see at a desk, in degrees top to bottom, or 0 for the world's own.
    fov: visitorFov() ?? 0,
    pitchLimit: PITCH_LIMIT,
    // Moving the casual way: how far a drag up or down tilts the view, and how fast it comes back level as they walk.
    tiltLimit: TILT_LIMIT,
    levelRate: LEVEL_RATE,
    // Places to arrive (protocol/01-worlds.md): how many an entry point needs, and the least room between people.
    entryPlacesLeast: ENTRY_PLACES_LEAST,
    entryPlacesRooms: ENTRY_PLACES_ROOMS,
    entryClear: ENTRY_CLEAR,
    doubleTap: DOUBLE_TAP,
    pathMost: PATH_MOST,
    faceRate: FACE_RATE,
    // In a headset: how long the view takes to go dark for a jump the kit makes, and as long again to come back; how
    // far one step reaches; how far a step back goes. Whether this visitor fades at all is in what `hands()` answers.
    fadeSeconds: FADE_S,
    stepReach: STEP_REACH,
    backStep: BACK_STEP,
    // The arch and the world's tile on a forearm turned to the eyes (`hands()` says which, `arm`): each `armTile.width`
    // metres wide and `armTile.gap` apart; the menu opened there at `armMenu.scale` of its size, where `hands()` says
    // (`armPlace`, engine script 30). `armMenu.above` and `towardEyes` are for an add-on from before it.
    armTile: ARM_TILE,
    armMenu: ARM_MENU,
    jumpHeight: JUMP_HEIGHT,
    jumpGravity: JUMP_GRAVITY,
    gateWidth: PORTAL_WIDTH,
    gateHeight: PORTAL_HEIGHT,
    gateSpring: PORTAL_SPRING,
    gateSignHeight: PORTAL_SIGN_HEIGHT,
    // The door to the visitor's main place (`mainDoor(url)` says which): its height, where its head begins and its sign
    // hangs, and its colours, the warm neon of its edges and the blue of the hyperspace inside.
    mainDoor: { height: MAIN_DOOR_HEIGHT, spring: MAIN_DOOR_SPRING, signHeight: MAIN_DOOR_SIGN_HEIGHT, neon: MAIN_DOOR_NEON, hyperspace: MAIN_DOOR_HYPERSPACE },
    doorReach: DOOR_REACH,
    // The least distance between two doors' middles: lay doors out no nearer than this.
    doorSpacing: DOOR_SPACING,
    // A door's light (`doorGlow()`): how strong it is against the doorway's own, and how long it takes to come to its
    // picture's colour where the visitor's Motion is on.
    doorGlowStrength: DOOR_GLOW_STRENGTH,
    doorGlowFade: DOOR_GLOW_FADE_S,
    cues: CUES,
  });
}

/**
 * How a door's address should be read on its sign, as JSON: `domain` is the
 * part that says whose site it is, and `prefix` what comes before it. A sign
 * shows the domain, never a name alone. `ok` is false, with `code` saying
 * why, for an address a door can't lead to.
 */
export function check(url: string): string {
  const c = checkDestination(typeof url === "string" ? url : "");
  if (!c.ok) return JSON.stringify({ ok: false, code: c.error.code, domain: "", prefix: "", host: "" });
  return JSON.stringify({ ok: true, code: "", domain: c.value.registrableDomain ?? c.value.hostname, prefix: c.value.hostPrefix, host: c.value.hostname });
}

/**
 * What a world offers, for the tiles beside its door, as JSON: thirteen lines
 * in a set order, each with `id`, `on` (the world's announcement says it),
 * `name`, `words` (one sentence, for whichever case it is) and `onDoor`. The
 * eight a door shows also have `icon`: the kit's line drawing for it, as SVG
 * path data on a 24-unit square. Draw them lit where `on`, dark where not,
 * and say `words` when one is pointed at. `world` is JSON with what the
 * place's announcement says: `modes`, `capabilities`, and `items`, `access`
 * and `byInvitation` (true) where it says them. Anything else in it is not read, and a world
 * it can't read offers nothing.
 */
export function offers(world: string): string {
  let said: { modes?: unknown; capabilities?: unknown; items?: unknown; access?: unknown; byInvitation?: unknown } = {};
  try {
    const read: unknown = JSON.parse(typeof world === "string" ? world : "");
    if (read && typeof read === "object") said = read as typeof said;
  } catch {
    /* nothing said */
  }
  const words = (list: unknown) => (Array.isArray(list) ? list.filter((w): w is string => typeof w === "string") : []);
  const items = typeof said.items === "string" && (ITEM_RULES as readonly string[]).includes(said.items) ? (said.items as ItemsRule) : undefined;
  const lines = worldOffers({ modes: words(said.modes), capabilities: words(said.capabilities), ...(items ? { items } : {}), ...(said.access ? { access: said.access as never } : {}), ...(said.byInvitation === true ? { byInvitation: true as const } : {}) });
  return JSON.stringify(lines.map((o) => ({ ...o, ...(o.onDoor ? { icon: ICONS[OFFER_ICONS[o.id as keyof typeof OFFER_ICONS]] } : {}) })));
}

// ------------------------------------------------------------------ the console from the first moment
/**
 * The visitor's console, from the moment the page loads (NSWP-09: the way home is never more than one action away,
 * and a world still loading is a world they are in). The engine script mounts it beside the crossing's room, before
 * the engine has downloaded anything: Home, the address, and a line saying the world is loading. `menu()` fills the
 * same console in when the world asks for it; it never makes a second one. A world that opens its doors without
 * asking for the menu draws its own, so this one goes then (`roomChanged`).
 */
let early: { opts: { title: string; address: string }; line: boolean } | null = null;
/** The world asked for its menu: the console is the world's now, early or not. */
let filled = false;
const EARLY_LINE = { words: "This world is still loading" } as const;

/** Mount the console before the world has asked for it. `home` goes home (or to their doors) from here, the engine not yet listening. */
export function earlyMenu(o: { title: string; accent?: string; home: () => boolean; main?: () => boolean }): void {
  if (controls || typeof document === "undefined") return;
  // How they arrived, read now so the way home is known from the first moment. It is read once and kept: the engine's
  // own `arrival()` is given the same, later.
  arrival.read();
  // The controls read these on each view, so the world's own name replaces the page's when it asks for its menu.
  const opts: { title: string; address: string; theme?: { accent: string } } = { title: words(o.title, 80) || "A world", address: location.host };
  if (o.accent && /^#[0-9a-f]{6}$/i.test(o.accent)) opts.theme = { accent: o.accent };
  const c = (controls = createControls(opts));
  early = { opts, line: !loadingNow };
  c.setLoading(loadingNow ?? EARLY_LINE);
  hud = meet(c);
  const atHome = arrival.atHome();
  c.add({
    id: "home",
    section: "travel",
    icon: "home",
    hotbar: true,
    label: atHome ? "Your doors" : "Go home",
    short: atHome ? "Doors" : "Home",
    hidden: () => portal.airlockFor() === null,
    act: () => void o.home(),
  });
  mainRow(c, () => void o.main?.());
}

/**
 * The visitor's client's main place, first in the Travel tab and on the bar, ahead of Home ("Go to Cyberspace"), as in
 * a world drawn in Three.js. Where this page is that place already, the same first row as a plain line.
 */
function mainRow(c: Controls, go: () => void): void {
  const place = arrival.mainPlace();
  if (!place) return;
  let here = false;
  try {
    const u = new URL(place.url);
    here = u.origin === location.origin && u.pathname === location.pathname;
  } catch {
    here = false;
  }
  c.remove("main");
  c.add(here ? { id: "main", section: "travel", kind: "line", icon: "door", label: `You are in ${place.title}`, act: () => {} } : { id: "main", section: "travel", icon: "door", hotbar: true, label: `Go to ${place.title}`, short: place.title, act: go });
}

/**
 * The crossing's room changed. Out of "arriving", the line the early console put up goes (the world says its own, if
 * any); and a console the world never asked for goes too, once its doors have opened, or as the visitor leaves.
 */
export function roomChanged(state: string): void {
  if (!early || state === "arriving") return;
  if (early.line && controls) {
    early.line = false;
    controls.setLoading(loadingNow);
  }
  if (filled || state === "failed") return;
  hud?.remove();
  hud = null;
  above?.dispose();
  above = null;
  controls = null;
  early = null;
}

/**
 * Put the kit's menu over the engine's canvas, and start its sounds. Call it
 * once, after `start()`. `options` is JSON:
 *
 * - `title`: the world's name.
 * - `accent`: its colour, as `#rrggbb`. The visitor's own choice of look overrides it.
 * - `kit`: where the page serves the kit's sound files (a folder holding `sounds.json`), for example `"sounds/kit/"`.
 *   Left out, the sounds are the ones made in the browser.
 * - `sounds`: the world's own sounds, as in a world's settings (`docs/controls-kit.md`, "Sound"). Left out, the defaults.
 * - `help`: a few lines for the Help section.
 *
 * Returns JSON: `moving` is how the visitor starts out moving ("casual" or
 * "intense": as they arrived, or as they chose here before), and `mouse`
 * whether there is a mouse to move the intense way with.
 */
/**
 * An engine world's two rows for who the visitor is and how they look: only towards a client on a site this page names
 * (`identityHost`), and never as a second sign-in where a signer was named. Each tells the engine (`figure`,
 * `identity`). The page's own sign-in rows are offered whatever brought them.
 */
/**
 * The one button of the BitAgents tab (ui/agents-row.ts), the same as a page's own. Where the browser shows a window in the headset it opens
 * there and the engine hears nothing; else the engine is told, and leaves with `agents()` as it leaves with `sign_in()`.
 */
export const agentsRow = (controls: Controls, tell: () => void): UiAction => agentsRowOf(controls, tell);

export function whoRows(tell: (type: "figure" | "identity") => void): UiAction[] {
  return [
    { id: "figure", section: "you", icon: "look", label: "Change how you look", short: "Look", hidden: () => identityHost() === null, act: () => tell("figure") },
    // Where their client named a signer there is one sign-in, and it is that one: this row would be a second.
    { id: "identity", section: "you", icon: "you", label: () => identityWords().label, short: () => identityWords().short, hidden: () => identityHost() === null || signerNamed(), act: () => tell("identity") },
  ];
}

export function menu(options?: string): string {
  if (filled) return JSON.stringify({ moving: movesNow(), mouse: hasMouse(), handPointers: VISITOR_DEFAULTS.handPointers });
  filled = true;
  const o = read(options);
  const title = words(o.title, 80) || "A world";
  named = title;
  const accent = /^#[0-9a-f]{6}$/i.test(String(o.accent)) ? String(o.accent) : undefined;
  let c: Controls;
  let h: KeptMenu;
  // Only the world's own words about itself go upward in Help: how to move is the client's own to say there.
  helpSaid = words(o.help, 400);
  if (early && controls && hud) {
    // The console the visitor already has (earlyMenu): filled in, not made again. Its Home is the engine's from now on.
    c = controls;
    h = hud;
    early.opts.title = title;
    if (accent) c.setTheme({ accent });
    c.remove("home");
  } else {
    c = controls = createControls({ title, address: location.host, ...(accent ? { theme: { accent } } : {}) });
    if (loadingNow) c.setLoading(loadingNow);
    h = hud = meet(c);
  }
  for (const fn of menuWatchers) fn({ title, ...(accent ? { accent } : {}), hold: o.hold === true });
  const s = (sounds = createSounds({
    seed: title,
    ...(typeof o.kit === "string" && o.kit ? { kit: o.kit } : {}),
    ...(o.sounds && typeof o.sounds === "object" ? { theme: o.sounds as SoundTheme } : {}),
    // What the place sounds like as a room, as a world.json says it: its echo (core `cleanAcoustics`).
    ...(o.acoustics !== undefined ? { acoustics: o.acoustics } : {}),
  }));
  addSoundControls(c, s, { quiet: (cue) => above?.has === true && MENU_CUES.includes(cue) });
  s.stepBack(musicAbove);
  // The latest, always, as in a Three.js world (ui/fresh.ts).
  sayInVr(c, () => vr.presenting);
  c.add(freshAction(c, { busy: () => vr.presenting }));
  // A paid world's gate that was begun before its menu: its control joins the menu now, ahead of the world's doors.
  rowsForGate();

  // The way home, or to their doors from a world that is their home. The engine does the going: it may have a headset session to end first.
  const atHome = arrival.atHome();
  c.add({
    id: "home",
    section: "travel",
    icon: "home",
    hotbar: true,
    label: atHome ? "Your doors" : "Go home",
    short: atHome ? "Doors" : "Home",
    hidden: () => portal.airlockFor() === null,
    act: () => tell({ type: atHome ? "doors" : "home" }),
  });
  // The main place: the engine does the going, as for home (`{ type: "main" }`, `NSWP.run("main")`).
  mainRow(c, () => tell({ type: "main" }));

  // Who they are here, and the way to sign in. It is their own client's to ask, so the engine does the going, as
  // it does for home: the same control, in the same place, with the same words as in a Three.js world (ui/identity.ts).
  // Out of VR for a moment, for BitLogin's own screens, and back in one press (ui/vr-aside.ts). The engine runs its
  // session: it is told to end it, and the press on "Back into VR" reaches it as the menu's own Enter VR does.
  const backOffer = (o: { back?: boolean; open?: boolean; waiting?: Promise<void> }, press: () => void) => {
    headsetOffer?.remove();
    headsetOffer = offerHeadset(c.view().title || "this world", press, () => {
      headsetOffer?.remove();
      headsetOffer = null;
    }, o);
  };
  // A world that moved says once what stayed at its old address (carried.ts).
  sayWhatStayed(c);
  // A save set aside because another device had gone on too: the way back to it (saves.ts).
  addSavesControls(c, { presenting: () => vr.presenting });
  hostVrAside(c, {
    presenting: () => vr.presenting,
    end: () =>
      new Promise<void>((done) => {
        tell({ type: "vr", enter: false });
        const from = Date.now();
        const look = setInterval(() => {
          if (vr.presenting && Date.now() - from < 3000) return;
          clearInterval(look);
          done();
        }, 100);
      }),
    back: (waiting) => backOffer({ back: true, waiting }, () => tell({ type: "vr", enter: true })),
    openFromHere: (open) =>
      backOffer({ open: true }, () => {
        const opened = open();
        if (opened.shown) backOffer({ back: true, waiting: opened.gone }, () => tell({ type: "vr", enter: true }));
        else c.say("Your browser didn't let BitLogin open. Allow this site to open windows, and press again.");
      }),
  });
  if (portal.airlockFor() !== null) {
    c.addSection(identitySection());
    const xr = { presenting: () => vr.presenting };
    c.add(
      // The same sign-in as in a Three.js world, in the You tab's order (docs/backlog/you-menu-overhaul.md): the one
      // next step and the other ways under it, then their things. The card at the head of You, and the words at the
      // top of the view when they are signed in, come with it (ui/hud.ts).
      signerAction(c, xr),
      otherSignInAction(c, xr),
      keepGuestAction(c, xr),
      switchAccountAction(c, xr),
      accountAction(c, xr),
      libraryAction(c, xr),
      ...whoRows((type) => tell({ type })),
    );
    // BitLogin inside VR, where the visitor chose it (ui/vr-way.ts): its questions, drawn in the engine's menu too.
    addVrWayControls(c, xr);
    // Their money, their files and their agents, each a tab in every world (ui/app-tabs.ts). BitAgents opens over this
    // world where the browser can, else the engine leaves with `agents()`.
    addOwnAppTabs(c, xr);
    addAgentsTab(c, agentsRow(c, () => tell({ type: "agents" })), xr);
    // Who they are here has changed: the engine is told, so it can write a name over them or take it away.
    onHereAs(() => tell({ type: "who", ...whoNow() }));
  }

  // How they move at a desk. The same control, the same words and the same memory as in a Three.js world (fps.ts).
  const context = arrival.read().context;
  moving = startsIntense(context?.moving === "intense") ? "intense" : "casual";
  // What they prefer goes on with them through the next door. Where there is no mouse nothing is said about it.
  if (hasMouse())
    reportSettings(
      "moving",
      () => ({ intense: moving === "intense" }),
      // Their client's menu changed how they move at a desk (settings.ts, `changeSettings`).
      (now) => {
        if (typeof now.intense !== "boolean" || (now.intense ? "intense" : "casual") === moving) return;
        moving = now.intense ? "intense" : "casual";
        keepIntense(moving === "intense");
        tell({ type: "moving", moving: movesNow() });
      },
    );
  c.add({
    id: "fps",
    section: "moving",
    icon: "step",
    on: () => moving === "intense",
    hidden: () => !hasMouse() || vr.presenting,
    label: () => (moving === "intense" ? DESK_WORDS.intense : DESK_WORDS.casual),
    act: () => {
      moving = moving === "intense" ? "casual" : "intense";
      keepIntense(moving === "intense");
      tell({ type: "moving", moving: movesNow() });
      c.say(moving === "intense" ? DESK_WORDS.nowIntense : DESK_WORDS.nowCasual);
    },
  });

  // A jump. The engine does the jumping, and hears Space itself: this is the way to ask where there is no keyboard.
  c.add({
    id: "jump",
    section: "moving",
    icon: "step",
    label: "Jump",
    short: "Jump",
    hotbar: !hasMouse(),
    hidden: () => vr.presenting,
    act: () => tell({ type: "jump" }),
  });

  c.add(
    {
      id: "vr",
      section: "view",
      icon: "vr",
      tone: "primary",
      hotbar: true,
      hidden: () => !vr.supported,
      label: () => (vr.presenting ? "Leave VR" : "Enter VR"),
      short: "VR",
      // A browser starts a headset session only on a press. This is one, and the engine hears of it within a frame.
      act: () => tell({ type: "vr", enter: !vr.presenting }),
    },
    fullscreenAction(c, () => vr.presenting),
  );
  // How fast the view turns and how wide they see: the engine reads both from `kit()` when a `changed` event comes.
  addDeskControls(c, { presenting: () => vr.presenting });
  // How they move in a headset: the same rows in Moving as every world's, and the one question the first time. What
  // the hands then mean is asked each frame (`hands()`), so an engine decides nothing of it.
  meetHands(c, context?.moving === "intense" && !!context?.immersive);
  document.addEventListener("fullscreenchange", () => c.setTarget(""));
  c.addSection({
    id: "help",
    label: "Help",
    icon: "help",
    note:
      words(o.help, 600) ||
      "Drag to look around. Walk with W, A, S, D, or click the floor to step there: twice to run. Shift runs and Space jumps. The key left of 1 brings these controls up in any world, whatever is on screen; on a touch screen, hold two fingers still. Walk into a doorway to go through it: your own Airlock shows where it really leads, and asks, before you go. These controls are this world's own: your headset's or browser's own controls always get you out.",
  });

  // Something in the console changed (a volume, the words on a control): an engine drawing its own asks again.
  let told = 0;
  c.subscribe(() => {
    const now = performance.now();
    if (now - told < 120) return;
    told = now;
    tell({ type: "changed" });
  });
  // The menu opening and closing: the engine stops moving the visitor, and lets the pointer go.
  let closedAt = -1;
  //
  // And the same while the client above has a panel of the sign-in address's up over this world: it is the
  // visitor's to press, and the engine must hold neither the pointer nor the keys under it. The menu steps aside as
  // that panel comes up, which used to tell the engine the menu had closed, and the engine took the pointer back
  // under the panel. So the engine is told "open" while either is up, and "closed" only once neither is.
  let toldOpen = false;
  const tellMenu = () => {
    const up = h.open || clientPanelOpen();
    if (up === toldOpen) return;
    toldOpen = up;
    tell({ type: "menu", open: up });
    if (!up) {
      closedAt = performance.now();
      // The keys go back to the world.
      document.querySelector("canvas")?.focus();
    }
  };
  c.onSignal((name) => {
    if (name === "menuOpen" || name === "menuClose") tellMenu();
  });
  onClientSignIn(() => tellMenu());
  // The client's window over the world comes up: the engine hears that they move the casual way, and as it goes, what
  // they chose. An engine lets go of the pointer at that word; this page lets go of it at once, whatever it does.
  onClientFreesMouse((free) => {
    if (moving !== "intense") return;
    tell({ type: "moving", moving: movesNow() });
    if (free && document.pointerLockElement) document.exitPointerLock();
  });
  // Moving the intense way, the pointer is the view's. When the visitor takes it back with Escape, that is the menu.
  document.addEventListener("pointerlockchange", () => {
    // Given a moment after the client's window came up: let go again.
    if (document.pointerLockElement && clientFreesMouse()) return document.exitPointerLock();
    if (document.pointerLockElement || movesNow() !== "intense" || vr.presenting || h.open || clientPanelOpen()) return;
    if (performance.now() - closedAt > 80) h.setOpen(true);
  });
  addEventListener("keydown", (e) => {
    if (e.code !== "Escape" || movesNow() !== "intense" || vr.presenting || h.open || document.pointerLockElement || clientPanelOpen()) return;
    if (performance.now() - closedAt > 80) h.setOpen(true);
  });
  return JSON.stringify({ moving: movesNow(), mouse: hasMouse(), handPointers: VISITOR_DEFAULTS.handPointers });
}

/** Who the visitor is here, as plain fields: a guest, or someone signed in with a name, a key, a picture and a line about them. */
const whoNow = (): { guest: boolean; name: string; pubkey: string; picture: string; about: string } => {
  const me = hereAs();
  return { guest: !me, name: me?.name ?? "", pubkey: me?.pubkey ?? "", picture: me?.picture ?? "", about: me?.about ?? "" };
};

/**
 * Who the visitor is here, now, as JSON: `guest` true, or `name`, `pubkey`, `picture` (an address, to be fetched the
 * way the kit fetches one or not at all) and `about`. It changes when they sign in or out in the menu: a `who`
 * event says so, with the same fields. A name is theirs only while they are signed in here.
 */
export function who(): string {
  return JSON.stringify(whoNow());
}

// ------------------------------------------------------------------ a paid world's gate
let gated: PaidGate | null = null;
let gateRows = false;
/** How a gate stands, as an engine is told it. A world with no gate is "free", and open. */
const gateNow = (): Record<string, unknown> =>
  gated ? { state: gated.state, open: gated.open, reason: gated.reason, why: gated.why, offers: gated.offers, until: gated.until } : { state: "free", open: true, reason: "", why: "", offers: [], until: null };
/** The gate's one control, in the kit's menu as in a Three.js world: added once there is both a gate and a menu. */
function rowsForGate(): void {
  if (!gated || !controls || gateRows) return;
  gateRows = true;
  addGateControls(controls, gated, {
    presenting: () => vr.presenting,
    // The owner's screen offers a keeper the people here now (named: their pass checked out) and the people they follow.
    here: () => enginePresence()?.session?.members.flatMap((m) => (m.identity ? [m.identity] : [])) ?? [],
    follows: () => worldPeople().follows(),
  });
}

/**
 * The gate of a paid world (protocol/10-identity.md, "The front room"), for a world made in another engine: the
 * same gate as a Three.js world's, since none of it is drawing. Call it once as the world comes up, after `start()`,
 * in a world that is paid. It asks what the visitor holds, reads what is for sale, and puts the one control that asks to buy
 * (`gate-buy`) in the kit's menu.
 *
 * Returns how the gate stands, as JSON, and a `gate` event with the same fields comes whenever that changes:
 * `state` ("checking", "shut", "open", "ending", or "free"), `open` (whether a visitor may go past it now: the one
 * thing to act on), `reason` and `why` (why it is shut: a stable word, and plain words for the visitor), `offers`
 * (what can be bought: `listing`, `name`, `sats`, `term`, `words`), and `until` (when a pass ends, in seconds, or null).
 *
 * The engine draws the gate and stops the visitor where it stands: everything before it is free, and where it
 * stands is the world's to choose. While `open` is false, nobody goes past. It is false until the gate knows.
 * `run("gate-buy")` presses the control, for a gate that is pressed in the world.
 *
 * What it is entered by, whose lists count and whether its rooms show only named people are the world's own
 * manifest's word (`access`, `keepers`, `named_only`); the gate stops someone its owner keeps out, and the room
 * takes the same rules. `options` is JSON: `paid` false says this world's own settings ask for none of that, and
 * then nothing is made, read or asked: the answer is "free". Such a world has no need to call this at all.
 */
export function gate(options?: string): string {
  if (!gated) {
    // For a trial on the maker's own network, a script may have a world that can have a gate use it: only on a local
    // address, never by a link, and all it can do is shut a gate. What the gate is entered by is still the manifest's.
    const trial = typeof window !== "undefined" && typeof location !== "undefined" && isLocalHost(location.hostname) && (window as { __nswpTrial?: { gate?: unknown } }).__nswpTrial?.gate === true;
    if (read(options).paid === false && !trial) return JSON.stringify(gateNow());
    const g = (gated = worldGate());
    let told = "";
    g.onChange(() => {
      const now = JSON.stringify(gateNow());
      if (now === told) return;
      told = now;
      tell({ type: "gate", ...gateNow() });
    });
    rowsForGate();
  }
  return JSON.stringify(gateNow());
}

/**
 * Keep this for the visitor (protocol/12-saves.md): text, the world's own, in a slot ("main" when none is named).
 * It is kept on this device at once, and with their account if they are signed in here. A `saved` event says
 * where it was kept: `{"type":"saved","slot":...,"kept":"account"|"device"|"nowhere","said":...}`.
 */
export function save(data: string, slot?: string): void {
  const name = slot || "main";
  void worldSaves()
    .save(String(data ?? ""), name)
    .catch(() => ({ kept: "nowhere" as const, said: "That wasn't saved." }))
    .then((r) => tell({ type: "saved", slot: name, kept: r.kept, said: r.said }));
}

/**
 * Ask for what was kept in a slot. The answer is a `loaded` event: `{"type":"loaded","slot":...,"found":true,
 * "data":...,"at":...,"from":"account"|"device"}`, or `"found":false` when there is nothing. The newer of this
 * device's and their account's is given.
 */
export function load(slot?: string): void {
  const name = slot || "main";
  void worldSaves()
    .load(name)
    .catch(() => null)
    .then((got) => tell(got ? { type: "loaded", slot: name, found: true, data: got.data, at: got.at, from: got.from, ...(got.away ? { away: true } : {}) } : { type: "loaded", slot: name, found: false, data: "", at: 0, from: "" }));
}

/** What happened since the engine last asked, as a JSON list, oldest first. Ask every frame. */
export function events(): string {
  if (!queue.length) return "[]";
  const out = JSON.stringify(queue);
  queue.length = 0;
  return out;
}

/**
 * What the place sounds like as a room (core `acoustics.ts`). With `acoustics` (JSON, as a world.json says it, or
 * "null" for a dry room), it changes, as a world drawn in Three.js does with `kit.acoustics`: a nave, then a crypt.
 * Returns the room's echo now, as JSON (`{ "reverb": { decay, wet, predelay, tone, way } }` or `{ "reverb": null }`).
 * The kit's own sounds and the people's voices ring with it. An engine that plays sound of its own through its own
 * audio (Godot does) can't join this page's room: it gives its own reverb these numbers, so the two rooms agree.
 */
export function acoustics(options?: string): string {
  if (typeof options === "string" && sounds) {
    let said: unknown = null;
    try {
      said = JSON.parse(options);
    } catch {
      said = null;
    }
    sounds.setAcoustics(said);
  }
  return JSON.stringify({ reverb: sounds?.room.reverb ?? null });
}

/** Play one of the kit's cues by name (`kit().cues`): the world's own sound for it, or the default. */
export function play(cue: string): void {
  // A landing (the Godot visitor's, nswp_visitor.gd) sounds as a jump does, unless the world named its own (`landed`).
  if (cue === "land") return void sounds?.landed();
  if ((CUES as readonly string[]).includes(cue)) sounds?.play(cue as Cue);
}

/** The visitor jumped: the kit's own sound for it, as in every world (two footsteps back to back, a little louder). */
export function jumped(): void {
  sounds?.jumped();
}

/** Say how far the visitor was moved this frame, in metres, by what moves them: their steps are heard. */
export function moved(metres: number): void {
  if (typeof metres === "number" && Number.isFinite(metres) && metres > 0) sounds?.moved(metres);
}

/** They walked into something. */
export function bump(): void {
  sounds?.bump();
}

/** A few words shown for a moment, where the menu shows them. */
/** What the world last said it is still loading, kept for a menu asked for after it (engine.ts `loading`). */
let loadingNow: { fraction?: number; words?: string } | null = null;
/** The line in the menu that says the world is still loading, though the visitor is in: null ends it. */
export function loadingLine(state: { fraction?: number; words?: string } | null): void {
  loadingNow = state;
  controls?.setLoading(state);
}

export function say(text: string): void {
  const t = words(text, 300);
  if (t) controls?.say(t);
}

/**
 * Say what the visitor is pointing at, or "" for nothing. `detail` is a JSON
 * list of a few more lines. On a flat screen it is shown beside the controls,
 * the same size wherever the thing is, so a world needn't hang a sign in
 * front of it.
 */
export function target(name: string, detail?: string): void {
  let lines: string[] = [];
  try {
    const d: unknown = detail ? JSON.parse(detail) : [];
    if (Array.isArray(d)) lines = d.filter((l): l is string => typeof l === "string").slice(0, 6).map((l) => l.slice(0, 200));
  } catch {
    /* no more lines */
  }
  controls?.setTarget(words(name, 120), lines);
}

/**
 * Tell the menu about a headset, as JSON: `supported` (this browser can start
 * a session, so the way in is offered), `presenting` (one is running, so
 * the page's menu is put away and the control becomes the way out) and
 * `failed` (a session was asked for and didn't start).
 *
 * A visitor who left a headset to come here is offered the way back in as
 * soon as the engine says one can start: the whole page is its button, as in
 * every world (ui/headset.ts). A press on it reaches the engine as the
 * menu's own control would: `{ type: "vr", enter: true }`.
 */
export function headset(state: string): void {
  const s = read(state);
  vr.supported = s.supported === true;
  vr.presenting = s.presenting === true;
  handsPresenting(vr.presenting);
  for (const fn of sessionWatchers) fn(vr.presenting);
  hud?.setHidden(vr.presenting);
  controls?.setTarget("");
  const put = () => {
    headsetOffer?.remove();
    headsetOffer = null;
  };
  if (vr.presenting) {
    headsetOffered = true;
    put();
  } else if (headsetOffer && s.failed === true) headsetOffer.failed();
  else if (vr.supported && controls && !headsetOffered && arrival.read().context?.immersive) {
    headsetOffered = true;
    headsetOffer = offerHeadset(named, () => tell({ type: "vr", enter: true }), put);
  }
}

/**
 * Everything in the visitor's console, as JSON, for an engine that wants to
 * draw some or all of it in an interface of its own: the home button on its
 * own pause menu, the volumes in its own settings screen, wherever it likes.
 *
 * `sections` is the whole menu, in order, each with its `items`; `hotbar` is
 * the few kept always at hand. An item has an `id` to press it by (`run`),
 * the words on it as they stand now (`label`, and `short` for a small
 * space), and `on` (true, false, or null for something that isn't on or
 * off). The words change as things do: "Music: low", "Fullscreen: on". Ask
 * again when a `changed` event comes.
 */
/**
 * What of the view the kit's menu covers just now, as JSON: `{ top, bottom, left, right }`, in CSS pixels from each
 * edge of the page. The world's own menu where it draws one, and what its client says it covers where a client has
 * the menu (`covers`, NSWP-02). For an engine with an interface of its own, to keep its own things clear of it, as a
 * world made with the kit does with `cover()`. Nothing covered before the menu is made.
 */
export function cover(): string {
  return JSON.stringify(hud?.cover() ?? { top: 0, bottom: 0, left: 0, right: 0 });
}

/**
 * The boxes the kit's menu draws over the view just now, as JSON: a list of `{ x, y, width, height }` in CSS pixels.
 * Finer than `cover()`: each mark, the bar and the sheet where they are, for an engine that would rather keep only
 * these places clear. Empty before the menu is made.
 */
export function bounds(): string {
  return JSON.stringify(hud?.bounds() ?? []);
}

export function view(): string {
  if (!controls) return JSON.stringify({ sections: [], hotbar: [], open: false });
  const v = controls.view();
  const item = (i: { id: string; label: string; short: string; on: boolean | null; tone: string }) => ({ id: i.id, label: i.label, short: i.short, on: i.on, tone: i.tone });
  return JSON.stringify({
    title: v.title,
    address: v.address,
    presence: v.presence,
    // Still loading, though the visitor is in (`loading`): the world's words and how far along, or null.
    loading: v.loading,
    open: hud?.open ?? false,
    sections: v.sections.map((s) => ({ id: s.id, label: s.label, note: s.note, items: s.items.map(item) })),
    hotbar: v.hotbar.map(item),
  });
}

/**
 * Press something in the visitor's console by its id, as pressing it there
 * would: "home", "fullscreen", "sound-music", "jump". It does exactly what
 * the console's own does, with the visitor's own settings and their own
 * home, which is the point: a button a world draws for itself is the same
 * button. Returns false if there is no such thing just now.
 */
export function run(id: string): boolean {
  return typeof id === "string" && !!controls?.run(id);
}

/** Bring the visitor's console up ("1" or true), or put it away: for a world's own button that opens it. */
export function open(on: unknown): void {
  hud?.setOpen(on === true || on === "true" || on === "1" || on === 1);
}

/**
 * How the controls are drawn: "full"; "quiet", the same HUD with the keyboard
 * the world's (the bar's number keys and the menu's own keys off); or "hidden"
 * (nothing at all), for a world with an interface of its own, which leads.
 * Every world has the same HUD (spec §21.3): for the length of a round, say
 * so with `playing`. Whatever is chosen, the visitor can still bring the
 * controls up with the summons, which is theirs in every world: the key left
 * of 1, or two fingers held still (protocol/11-the-visitors-console.md). The
 * engine hears `menu` events as they come and go, and should stop taking the
 * visitor's input while they are up.
 */
export function presence(level: string): void {
  if (level === "full" || level === "quiet" || level === "hidden") controls?.setPresence(level);
}

/**
 * A round is being played ("1" or "true"), or is over: while it is, the bar
 * and the world's name step aside, and one small mark in the corner opens
 * everything else; they are back the moment it ends (spec §21.3, the SDK's
 * `setPlaying`). On a phone the bar stays, and in a headset the wrist. For
 * the length of a round only, never a whole visit.
 */
function roundPlaying(on: unknown): void {
  controls?.setPlaying(on === true || on === "true" || on === "1" || on === 1);
}
// Named apart inside the script: `playing` is already a name inside the menu's own code, and a second would have the
// bundler rename that one throughout the engine script.
export { roundPlaying as playing };

/**
 * Take every key for the world ("1" or "true"), or give them back. While
 * claimed, the menu answers to none of its own keys. The summons still works.
 */
export function claim(on: unknown): void {
  controls?.claimInput(on === true || on === "true" || on === "1" || on === 1);
}

/** The tabs and rows the world's tile last added (`worldMenu`): the rows are taken away when it is given again, and a tab with no rows is drawn nowhere. */
const worldAdded = { tabs: [] as string[], rows: [] as string[] };

/**
 * The world's own tile beside BitPortal's arch, as JSON (docs/controls-kit.md, "The world's tile"; NSWP-02):
 * `{ name, icon, tabs: [{ id, label, icon, rows: [{ id, label, icon }] }], press }`, or "null" to take it away. An
 * engine that draws no menu of its own gives its tabs here, and the kit draws them in the world's colour, the same at a
 * desk, on a phone and on the arm; a press on a row tells the engine `{"type":"world-row","id":...}`. With `press`
 * true and no tabs, the tile is a press of the world's own, for a menu it draws itself: `{"type":"world-menu"}`. With
 * `toggle` true as well, the arch is a toggle with the game's own interface: no tile beside it, and while BitPortal's
 * menu is open the arch's own spot shows the tile, whose press puts that menu away (the menu's close, as Close).
 * Returns whether the tile was taken: one that could pass for BitPortal's ("BitPortal", "Menu", the arch's icon) or
 * names BitPortal's own tabs is refused.
 */
export function worldMenu(entry: string): boolean {
  if (!controls) return false;
  for (const id of worldAdded.rows) controls.remove(id);
  worldAdded.rows = [];
  worldAdded.tabs = [];
  if (entry === "null" || entry === "") return controls.worldMenu(null);
  const d = read(entry);
  const tabs: string[] = [];
  for (const t of (Array.isArray(d.tabs) ? d.tabs : []).slice(0, 6) as Record<string, unknown>[]) {
    const id = words(t?.id, 40);
    // BitPortal's own tabs are never the world's: the tile would be refused for them anyway.
    if (!id || tabs.includes(id) || STANDARD_TABS.includes(id)) continue;
    controls.addSection({ id, label: words(t.label, 40) || id, ...(typeof t.icon === "string" ? { icon: t.icon as never } : {}) });
    worldAdded.tabs.push(id);
    tabs.push(id);
    for (const r of (Array.isArray(t.rows) ? t.rows : []).slice(0, 30) as Record<string, unknown>[]) {
      const rowId = words(r?.id, 60);
      if (!rowId) continue;
      const menuId = `world-${id}-${rowId}`;
      controls.add({ id: menuId, section: id, label: words(r.label, 80) || rowId, ...(typeof r.icon === "string" ? { icon: r.icon as never } : {}), act: () => tell({ type: "world-row", id: rowId }) });
      worldAdded.rows.push(menuId);
    }
  }
  const press = d.press === true && !tabs.length ? () => tell({ type: "world-menu" }) : undefined;
  const taken = controls.worldMenu({ name: words(d.name, 40), ...(typeof d.icon === "string" && d.icon ? { icon: d.icon as never } : {}), ...(tabs.length ? { tabs } : {}), ...(press ? { press, ...(d.toggle === true ? { toggle: true } : {}) } : {}) });
  if (!taken) {
    for (const id of worldAdded.rows) controls.remove(id);
    worldAdded.rows = [];
    worldAdded.tabs = [];
  }
  return taken;
}

/**
 * List a door in the menu, as JSON: `id` and `label`. Choosing it there tells
 * the engine (`{"type":"door","id":...}`), which goes through it. With
 * `remove` true, the door is taken off the list.
 */
export function door(entry: string): void {
  const d = read(entry);
  const id = words(d.id, 60);
  if (!id || !controls) return;
  const menuId = `door-${id}`;
  if (d.remove === true) {
    doors.delete(id);
    controls.remove(menuId);
    return;
  }
  if (doors.has(id) || doors.size >= 24) return;
  doors.set(id, words(d.label, 80) || "A door");
  controls.add({ id: menuId, section: "travel", icon: "door", label: () => doors.get(id) ?? "A door", short: "Door", careful: true, act: () => tell({ type: "door", id }) });
}
