/**
 * What every world in sites/ runs on: the stage, arriving, doors, moving, the
 * controls, the room, and the preview picture. A world supplies its colours,
 * where its doors stand, and a `build` function that models what is in it.
 *
 * Works in a browser (click or tap), with a keyboard (W, A, S, D), and in any
 * WebXR headset: every action is one `select`, so a trigger, a pinch, and
 * gaze-and-pinch all work. `?xr=emulate` pretends to be a Meta Quest 3.
 * `window.__nswpTest` is for automation.
 */
import * as THREE from "three";
import { arrivalWait } from "./arrival-wait.js";
import { paletteRay } from "./palette-ray.js";
import { notesFirst } from "./item-notes.js";
import { createPerformanceMonitor, noteWorld, type CommentToolWorld, type PerformanceMonitor } from "nswp-sdk/three";
import { createMenuAim, deviceForms, lastHit, MENU_AIM, noteHit, pointsTo, SAID_MORE, type Comfort, type MenuSeen, type RayHit } from "nswp-sdk/three";
import { arrival, configure, createLeadHand, doorCard, portal, stayedLine, whyStayed, type PortalDestination, type StayedWhy } from "nswp-sdk";
// Loaded with the page, never later: it is what tells the page above that this world speaks the menu's words.
import { portAbove } from "nswp-sdk/menu-above";
import { helpWords, keepMenu } from "nswp-sdk/menu-above";
import { keepOpen, refuseShortcuts } from "nswp-sdk/keep-open";
import { savedStories, type Conversation, type DialogueHost, type StoryStore } from "nswp-sdk/dialogue";
import type { MadeStatus, Voice, VoiceSpec } from "nswp-sdk/voice";
import { Captions, type JukeboxChannel, type Performer } from "nswp-sdk/music";
import { keptJukeboxChannel, type JukeboxRoom } from "./jukebox-channel.js";
import { type NostrEvent, VISITOR_DEFAULTS, hypot, pressOf, doorLit, floorFar, PRESS, type PressHit, type PressWay, itemsOffered, offeredCoordinate, itemAllowed, checkDestination, checkPreviewBytes, cleanItemsRule, encodeNaddr, isLocalHost, ITEM_RULES, WORLD_KIND, worldOffers, type Achievement, type Board, type ItemsRule, type ItemInput, type Meaning, type MenuState, type Offer, ENTRY_PLACES_ROOMS, entryPlaces, type EntryPointSpec, type ItemLists, generatedLook, type Look, type ReceiptIssuer, SELLING_OPEN, doorGlowOf } from "@nswp/core";
import { halfViewOf, itemInReach, addBench, createAlloy, createEnvironment, createGlowWalls, type GlowWalls, type GlowWallsOptions, createHalo, createPortalGate, leadsToMainPlace, mainDoorSetting, mainDoorTries, centrepieceSetting, createSeats, createSolids, DOOR_GLOW_FADE_S, freePlace, frontOf, MeshBuilder, metalTone, placesOf, PORTAL_HEIGHT, PORTAL_WIDTH, routeTo, throughDoorway, SEAT_NEAR_M, SEAT_TAKEN_M, seatWords, type Alloy, type EnvironmentOptions, type Footprint, type PortalGate, type Seat, type SeatPlace } from "nswp-sdk/home";
import { createEarlyGrabs, createPortalWalk, type Contact, type DoorSurface, warmPrograms, addTalk, type Talk, type TalkView, worldPublish, worldSaves, arriveImmersive, floorIsClear as floorClearOf, hereAs, addDoorControls, createControls, type Controls, type ControlsMoving, type MenuDoor, addGateControls, worldGate, type PaidGate, addBagControls, addItemControls, type ItemControls, createBag, createItems, createDoorRatings, worldPersonLines, addAchievementControls, addCameraControls, addPanelControls, addRoomControls, addScoreControls, createAchievements, createScores, type Achievements, signerNamed, worldPeople, worldSigner, type Scores, lookScale, createFps, takingMouse, type Fps, addSoundControls, addWavlakeControls, createSounds, type SoundTheme, addJump, createFloorMarks, createDragLook, createDocent, addLookEditor, howHeld, type DocentFigure, HELD_HOLD, type ViewHold, createStepPace, createStroll, currentForm, KEY_TURN, reachOf, RUN, TAP_REACH, addViewControls, capturePanorama, createConsole, createCrossing, HOME_ROW, unableToOpen, type CrossingCard, createPanels, createPresence, viewCovers, createStay, createXrInput, createFrameGuard, WORLD_PART_STOPPED, createTouchPad, createCrouch, CROUCH_DROP, CROUCH_EASE_S, CROUCH_PACE, createDoorHall, followHall, type DoorHall, type HallDoor, type HallPage, padMeanings, offerItemFor, worldBagAdd, createSelling, type SellingSigner, createCancelled, createPaidShown, showsBought, onBoughtChange, type CancelledSource, type TouchPad, MEAN_REACH, type MeantThing, worldPlay, type WorldPlay, type Landed, type Play, type PanelContent, type PanelPlace, type Panels, type GrabOptions, type XrInput, decodePanorama, pictureAverage, ripplePortal, textSprite, DOOR_STAYED, fromDoorway, stepOutOfDoor, type Camera, type XrConsole, type LookBeside, checkHallDoor, pauseForStars, starsHeld, warmedInPieces, type Selling, stepAlong, createBrisk, tellOfCtrlW, BRISK, briskPace, type Brisk, type BriskBody, type BriskGround, type Feel, middleDotWanted, signerWho } from "nswp-sdk/three";
import previews from "../previews/index.json";
import sites from "../sites.json";
import { cutAcross } from "./cut-across.js";
import { createHeldLamps, createHeldLight, createItemLayer, type HeldLamps, type LaidItem, type LayItemOptions, type Lit } from "nswp-sdk/three";
import { stepHeld } from "./held-step.js";

type V3 = [number, number, number];

/**
 * Where a world's welcome sign may hang when the world names no spot of its own, from where a visitor arrives
 * (across, up from the floor, ahead), in the order tried: ahead and a little to the left first, as it always was.
 */
const WELCOME_SPOTS: V3[] = [
  [-1.75, 1.85, -3.4],
  [1.75, 1.85, -3.4],
  [-1.75, 2.6, -3.4],
  [1.75, 2.6, -3.4],
  [-2.4, 1.85, -2.9],
  [2.4, 1.85, -2.9],
  [0, 3, -3.6],
];
/**
 * `category` is what kind of place it is, as its own announcement says (the build checks the two agree). `modes`,
 * `capabilities` and `items` are what it offers, word for word from the same announcement and checked the same way:
 * a door says them from what its own site was told, and never asks the place it leads to.
 */
type Place = { d: string; url: string; title?: string; category?: string; modes?: string[]; capabilities?: string[]; items?: string };
const places: Record<string, Place> = { ...sites.worlds, ...sites.elsewhere };
/** Whether sites.json says what a place does with the things visitors carry, in one of the words there are. Saying nothing is not saying `allowed`. */
const isItemsRule = (rule: unknown): rule is ItemsRule => typeof rule === "string" && (ITEM_RULES as readonly string[]).includes(rule);

export interface Door {
  /** Which world it leads to: a name from sites.json. */
  to: string;
  /** What its sign says. */
  label: string;
  position: V3;
  /** Degrees about the vertical. Left out, it faces where visitors arrive. */
  rotation?: number;
}

import type { PlayerHands, PlayerHandOptions } from "nswp-sdk/own-hands";

export interface WorldKit {
  readonly playerHands?: PlayerHands;
  /** Translate the world origin on a verified terrain seam. Preserve XR pose and yaw. */
  shiftDistrict?(dx:number,dz:number):void;
  /** The same local XR monitor as the View tab. Worlds may supply optional LOD counters. */
  monitor?: PerformanceMonitor;
  /** Modal surfaces own editor inputs. Local model/view changes use the kit's comfort fade. */
  editingBlocked?(allowPalette?: boolean): boolean;
  editorPaletteOpen?(): boolean;
  /** Register controller listeners before immersive arrival attaches the session. */
  editorXR?(): THREE.WebXRManager;
  /** When this frame began (`performance.now()`): before hands, panels, doors and people, not when the world's turn comes. */
  readonly frameAt?: number;
  editorRayBlocked?(slot: number): boolean;
  /** What B or Y of this hand does with the thing it holds ("Reload"), or "": the press is that thing's then, and no editor's. */
  secondPress?(slot: number): string;
  /** How this visitor moves in a headset: which stick walks, and in steps or not. */
  readonly comfort?: Comfort;
  editorCovered?(): boolean;
  closeDialogue?(): boolean;
  gameArm?(): THREE.Group | undefined;
  gameHealth?(): { value: number; full: number } | undefined;
  gameItems?(): boolean;
  crossingActive?(): boolean;
  /** Every door standing now, the main place's among them, and the signs: for hanging something clear of them. */
  standing?(): { doors: readonly { group: THREE.Object3D; main: boolean }[]; signs: readonly THREE.Sprite[] };
  gamePosition?(): Readonly<THREE.Vector3>;
  /** How the visitor's body is held while the world's `feel` has it: feet over the floor they left, eye over the feet. */
  briskBody?(): Pick<BriskBody, "feet" | "tall" | "down" | "airborne" | "speed"> | null;
  /** Crouch is held by somebody who swims (`swims`): they want to go down. */
  crouchDives?(): boolean;
  /** Before the world puts them somewhere else: a jump is over, and they stand where it had taken them (`ground.land`). */
  plantBody?(): void;
  /** How many times closer the view is just now (`feel`'s closer look), 1 as usual. */
  closerLook?(): number;
  editMenu?(tab: string): void;
  closeEditor?(): void;
  visitWorld?(url: string | undefined, title: string, naddr: string, entryPoint?: string): void;
  editView?(change: () => void | false, landing?: [number, number], yaw?: number, recovery?: EntryPointSpec): void;
  scene: THREE.Scene;
  /**
   * The words of a performance on the visitor's screen and in a headset, as they are sung (protocol/18-performances.md,
   * "The words on screen"): the kit's captions for a singer, already following the visitor's own "Words of what is sung"
   * (off, they are hidden). Call `update(time, distance, xr)` each frame, and `dispose()` when it is over.
   */
  captions(performer: Performer, options?: { near?: number; far?: number }): Captions;
  accent: THREE.Color;
  /**
   * Make a thing solid: no one walks through it (docs/plans/seats.md). Its footprint, as the kit's pieces hand it
   * back (`addBench(...).footprint`) or as a world says it for a model of its own: `{ at: [x, z], w, d, facing, height }`.
   * The keys, a tap's walk, a stick and a headset's step all stop at its edge; a thing thrown passes over it above its
   * height. Returns how to take it away.
   */
  solid(footprint: Footprint): () => void;
  /**
   * A place to sit (docs/plans/seats.md): `addBench(...).seat`, or `{ at: [x, y, z], facing, height, w? }` for a seat of
   * a world's own. One press takes it (a click, a tap, a headset's trigger, or its row on the bar, "Sit down" or your
   * own `says`: "Sit in the third pew"): the visitor is walked to its front and seated, facing out, the view lowered at
   * a desk and on a phone, and everyone sees them seated on it. "Stand up", or any walk, stands them. `onSit` and
   * `onStand` are told as they do (a pew that starts the choir). Returns how to take it away.
   */
  seat(seat: Seat, options?: { says?: string; onSit?: () => void; onStand?: () => void }): () => void;
  /**
   * The kit's bench in one line (docs/plans/seats.md): drawn at `at` facing `facing` (degrees, 0 toward +z, 90 toward
   * +x; whoever sits on it faces that way), `length` metres across (1.4 left out, which seats two; kept to 0.6 to 12),
   * solid, and a seat for one person every 0.6 m of it. `says`, `onSit` and `onStand` are `seat`'s. Call it while
   * building, like `builder`; later it still comes, as a mesh of its own. Returns its footprint and its seat.
   */
  bench(at: V3, options?: { facing?: number; length?: number; says?: string; onSit?: () => void; onStand?: () => void }): { footprint: Footprint; seat: Seat };
  /**
   * A character that talks (docs/controls-kit.md, "Talking with a character"; `addTalk`): `use` on `who` opens its
   * conversation in a panel beside it, chosen by a click, a tap, the trigger, or ↑ ↓ and F; walking away ends it. The
   * story uses the visitor's saves unless a caller provides a store for a playtest. Check the conversation with `checkConversation` as you
   * write it. `host` is the rest of what the conversation may ask of the world (`DialogueHost`). `face`, a Docent's
   * (`createDocent`), speaks each line as it is said. `who` stands where its origin is and is what a press meets: for a
   * Docent (posed from its head, its group left at the origin), an unseen body standing where its head is.
   * `voice` (docs/controls-kit.md, "A character's voice"): its lines heard too, in the voice its name draws (`true`) or
   * one given (`"woman"`, or the numbers). Only in a world whose sites.json entry says `"voice": true`, which serves the
   * voice's files; anywhere else it is only shown.
   */
  talk(o: { who: THREE.Object3D; name: string; conversation: Conversation; frameReplies?: boolean; store?: StoryStore; says?: string; show?: (line: string) => string; face?: { speaking(seconds: number): void; readonly isSpeaking?: boolean }; host?: Partial<Omit<DialogueHost, "world" | "visitor" | "store">>; voice?: true | VoiceSpec }): Talk;
  /** One builder for everything that stays still. Its tone is this world's metal. */
  builder: MeshBuilder;
  /** This world's metal with a little of its accent in it: for seats, leaves, things to notice. */
  soft: THREE.Color;
  /** Where the visitor's head is, kept up to date. */
  head: THREE.Vector3;
  /** Everything a visitor can do here. Add to it, or say a few words with `controls.say()`. */
  controls: Controls;
  /** A surface to draw a mesh of your own in. It is kept in time with the rest. */
  alloy(options?: { gloss?: number; sheen?: number }): Alloy;
  /** A sign that faces the reader. The first line is its heading; the rest is wrapped to fit. */
  sign(heading: string, text: string, at: V3, width?: number): THREE.Sprite;
  /** A soft glow, for round anything that gives off light. */
  halo(at: V3, size?: number): THREE.Sprite;
  /**
   * Glowing walls where the place ends (nswp-sdk/home `createGlowWalls`): `segments` from one point on the floor to
   * another, `runs` for a corridor's two sides, with `color`, `height`, `density` and `motes`. A wall of light rising
   * from a line on the floor and fading to nothing, with traces running in lanes along it; light only (never pointed
   * at, pressed or stood on: what is solid is `kit.solid`), tinting what is seen through it, never covering it. Added
   * to the scene and kept in time here, standing still for a visitor with Motion off. For a hall of doors, its own
   * `walls: true`.
   */
  glowWalls(options: Omit<GlowWallsOptions, "motion">): GlowWalls;
  /**
   * Between two pieces of a heavy `build`: the stars of an arrival get a frame, where someone waits behind them in a
   * headset (`pauseForStars`). Settled at once anywhere else. A `build` that awaits it is `async`.
   */
  pause(): Promise<void>;
  /**
   * Fulfilled once everything round the world stands (its doors, the menu, the hands), before its first frame. A world that
   * loads something by itself waits for it before it touches any of those: the start may pause for the stars in between.
   * Never await it inside `build`: it comes after `build` has returned, so the world would wait for ever. Hang what is to
   * follow on it (`void kit.stands.then(…)`).
   */
  readonly stands: Promise<void>;
  /** What the world is drawn with, there before its first frame: for making its own programs ahead of it. */
  readonly drawnWith?: { renderer: THREE.WebGLRenderer; camera: THREE.Camera;
    /** End of the app callback, including tracking, rendering and cleanup. */
    afterFrame?(start: number, end: number): void;
    foreground?: () => readonly THREE.Object3D[];
  };
  /** Leave a note for tests: it shows up in `__nswpTest.state`. */
  note(key: string, value: unknown): void;
  /**
   * Play one of the kit's own sounds: at the visitor's own volume, and not at all where they have effects off.
   * A world plays the kit's sounds for its own moments rather than bring files of its own.
   */
  sound(cue: "grab" | "drop" | "notice" | "press" | "land"): void;
  /** Announce an error with the error cue instead of the ordinary notice. */
  warn?(text: string): void;
  /**
   * Change what the place sounds like as a room, as the visitor goes from one part of it to another: a nave's long
   * echo, a crypt's short one, none outside. `acoustics` as a world.json says it (`{ reverb: { decay, wet, predelay,
   * tone, way } }`), or null for a dry room. What was ringing fades out as the new room begins.
   */
  acoustics(acoustics: unknown): void;
  /**
   * Where this world's own sound goes in, to be heard as the place's (`sounds.input`): `music` at the visitor's music
   * volume (a choir, an organ), `effects` at their effects volume (a machine, a bell). Make nodes in `context` and
   * connect them here: they ring with the room's echo, pass the one limiter, and go quiet at "All sound off". Never
   * connect to the context's own destination: nothing of the visitor's would rule it.
   */
  audio: { context: BaseAudioContext; music: AudioNode; effects: AudioNode; readonly voices: AudioNode; canSpeak(): boolean };
  /** Advance this world’s playlist if available, keeping the visitor’s mix. */
  nextMusic?(): boolean;
  stopPlaylist?(): void;
  /**
   * Step the place's music back to a tenth for a moment of this world's own (a performance, a speech), and have it
   * back by calling what this returns. Counted with every other reason, the visitor's own music among them: the
   * music comes up only when all have let go.
   */
  holdMusicBack(reason: string): () => void;
  /**
   * The room's channel for a jukebox (protocol/18-performances.md, "A jukebox"): `new Jukebox(...).setChannel(it)`, so
   * everyone in the room hears one programme and may ask for what plays next. Null out of a room (the visitor is their
   * own host). The same object for as long as it is the same room: ask it each frame, and give it to `setChannel` only
   * when it is a different one (that listens to the room afresh). Only the jukebox's words: the room's others stay the kit's.
   */
  jukeboxChannel(): JukeboxChannel | null;
  /**
   * Where everybody else here has their head, in the world's own space, under the key by which `heard` names them. Read only, and only
   * who is seen here anyway. It is worked out anew at each call: ask a few times a second, not for each picture.
   */
  others(): { who: string; head: readonly [number, number, number] }[];
  /**
   * This world's scores (protocol/15-scores.md), where it names boards in its configuration; null where it names
   * none. `scores.record(board, score)` keeps a visitor's best on the device. Posting it is theirs to do, from
   * the Scores tab the kit adds to the menu.
   */
  scores: Scores | null;
  /**
   * This world's achievements (protocol/16-achievements.md), where it names some in its configuration; null where
   * it names none. `achievements.earn(id)` keeps what a visitor earned on the device. Showing it is theirs to do,
   * from the Achievements tab the kit adds to the menu.
   */
  achievements: Achievements | null;
  /**
   * Items in play (docs/a-game-with-items.md), where this world's items rule is "play"; null where it isn't. Where a
   * thing sent came to rest and on what, a say over how many of a thing are carried, and this world's own bodies
   * holding and firing an item. Nothing of it is said to the room.
   */
  play: WorldPlay | null;
  /** True when the held item consumes a primary press. Worlds can release overlapping use targets. */
  itemUsesPress?(): boolean;
  /**
   * Draw `object` only while some of `box` (in its own space: its geometry's `boundingBox`, say) is in view: tested
   * each frame, through the object's place in the world, against the camera about to
   * draw, both eyes at once in a headset, and drawn again for everything else (a preview). For a big merged piece
   * whose bounding sphere, all three.js tests a mesh by, is too large to ever leave the view (`cutAcross`).
   */
  cullByBox(object: THREE.Object3D, box: THREE.Box3): void;
  /**
   * Make something a visitor in a headset can pick up: with a controller's
   * grip, or a pinch of tracked fingers. Give the object a `name` to tell it
   * apart. Nobody needs to pick anything up to get around.
   *
   * Returns a function that takes it back, for something that comes and goes: held just then, the hand is free at once.
   * Taken back twice is no error.
   */
  grabbable(object: THREE.Object3D, options?: GrabOptions): () => void;
  /**
   * Let go of something a visitor holds, because your world says so: a wall in between, or somebody else has it. It just
   * drops, and is never thrown, however their hand moves (`onRelease` gets a throw of nought). True where a hand held it.
   */
  letGo(object: THREE.Object3D): boolean;
  /**
   * Name a board of your own that people read close by: a display, a lectern, a wall of text. In a headset nothing the kit
   * says comes up over it then. A `sign` and a `panel` count by themselves. Returns how to stop, for one you take away.
   */
  readable(object: THREE.Object3D): () => void;
  /**
   * Hang a panel: a note, a picture or a video in a frame a visitor can
   * move, resize and put away. Without a place it hangs in front of where
   * they arrive. A world's own panels are there for every visitor, and are
   * not kept by any of them. Returns how to put it away.
   */
  panel(content: PanelContent, place?: Partial<PanelPlace>): () => void;
  /**
   * Name a thing in the world as one this world offers (an item's coordinate, or an `naddr` naming one): a click or
   * a tap on it is one press, held and put in the visitor's bag at once (BitLogin's `bagAdd`, where no client writes
   * the bag). Only for an item this world's `itemsOffered` lists: anything else is refused, with one console line.
   * One offer for each thing: offering it again replaces its last; `offerItem(thing, "")` takes it away (as a scene
   * leaves a room whose things it offered).
   */
  offerItem(thing: THREE.Object3D, item: string): boolean;
  /**
   * Lay an item this world offers somewhere for visitors to pick up (sdk laid-item.ts): `place` is an object of your
   * scene's, and the item stands on the middle of its base there, its front toward -z. It is drawn as itself; a press on
   * it, or a hand that takes it in a headset, holds it as its tile in the Bag does; and its place is empty for a visitor
   * who has it in hand, until they put it away. `item` is its coordinate, or its own name alone (`"rifle"`). Null, and
   * nothing said, where this world's `itemsOffered` doesn't list it. `drawn` is told once its files have come and it is
   * there: put away what stood in for it then. The page looks after it each frame; `remove()` takes it away for good.
   */
  layItem(place: THREE.Object3D, item: string, opts?: LayItemOptions): LaidItem | null;
  /**
   * The lamps and the lasers on what people here hold (sdk held-lamp.ts): whose each is, whether it is on, and where it
   * is and which way it points, brought up to date each frame before this world's own `update`. The kit makes the lamps'
   * light (sdk held-light.ts), and a world that makes it in its own way says `lampLight: false` and `lightsLamps: true`, and reads them here. The
   * lasers' dots and beams are the kit's too (sdk laser.ts). One of this world's own bodies has them by its id:
   * `kit.lamps.set("guard", { laser: true })`.
   */
  readonly lamps: HeldLamps;
  /**
   * A hall of doors this world stands (`createDoorHall`): the page follows it (`followHall`). Its doorways are walked
   * into, aimed at and listed in a menu section of their own (`section`, "Doors here" unless named), as this world's
   * own doors are; the visitor may walk along it however far it runs; and the page steps it each frame. `section:
   * false` where the world lists its doors itself: then the menu gets none from here. The world
   * places it (`hall.group`) and adds it to its scene.
   */
  useHall(hall: DoorHall, opts?: { section?: string | false }): void;
  /** Go through a hall's door from a list of the world's own (`useHall` with `section: false`), whether its doorway stands just now or not. */
  takeDoor?(door: HallDoor): void;
  /**
   * Say a value of this world's own to everyone in the room, and to anyone who joins later (`presence.say`;
   * protocol/06-rooms.md, "A world's own values"): `name` is `<world>:<word>`, `value` JSON of 4096 bytes at most, and
   * `null` holds it no more. The latest of each, at most one a second, over the room's own connections. Kept for the
   * next room and said there by itself. False, and nothing said, outside the limits or with no room joined.
   */
  /** With roomOnly the value expires when leaving, before a new room can hear it. */
  say(name: string, value: unknown, options?: { roomOnly?: boolean }): boolean;
  /**
   * Be told each member's value of `name` (their session key and the value): at once for each held now, then each new
   * one, and `null` when they let it go, leave or drop, or when this visitor leaves the room (`presence.heard`). Stays
   * through leaving and joining again. Returns how to stop.
   */
  heard(name: string, fn: (sessionPubkey: string, value: unknown) => void): () => void;
}

export interface WorldHandle {
  /** Authored door panels use the same approach, with travel controlled by the world. */
  doorPanels?(): readonly DoorSurface[] | undefined;
  /** Optional first frame behind the arrival doors. The frame is fixed when the chamber is placed.
   * Return false while loading, and throw where the scene failed: the doors open once it is true, however late. */
  prepareArrival?(frame: { origin: THREE.Vector3; forward: THREE.Vector3 }, xr: boolean): boolean;
  update?(t: number, dt: number): void;
  /** Temporarily leave the cursor with a desktop editor, without changing the visitor's settings. */
  freeCursor?(): boolean;
  /** Model editors own pointer motion and navigation while orbiting a tabletop. */
  editingCanvas?(): boolean;
  /** Optional relative number edit. A tap opens the companion exact field. */
  xrNumber?(id:string,slot:number): ((meters:number,phase:"drag"|"release"|"cancel")=>boolean)|undefined;
  /** What they stand on is being changed: no walk goes on meanwhile. The view, a crouch and the closer look stay theirs. */
  holdsStep?(): boolean;
  /** Pause artificial motion and door crossings for a stationary measurement. */
  standingTest?(): boolean;
  /** Opt in only while authoring, never in a playable world. */
  xrEditor?(): "overview" | "tool" | "idle" | undefined;
  /** In a headset, a stick turns something they hold just now: it doesn't turn or move them as well. */
  stickBusy?(): boolean;
  jumpEnabled?(): boolean;
  /**
   * A livelier way of moving at a desk, asked for by name (nswp-sdk, brisk.ts). Asked every frame, so a world may want
   * it here and not there. Never in a headset or on a phone, whatever is said. Left out, everyone moves the usual way.
   */
  feel?(): Feel | undefined;
  /** With `feel`: this world's own floors and ceilings under and over the visitor. Left out, the floor is flat. */
  ground?: BriskGround;
  /** With `feel`: deep water has the visitor now, and this world moves them up and down in it. */
  swims?(): boolean;
  /** With `feel`: this world has Ctrl shortcuts of its own just now, so Ctrl alone waits a moment before it crouches. */
  shortcuts?(): boolean;
  /** With `feel`: the left button's press meant nothing here, so holding it may look closer. Left out, it may. */
  leftFree?(): boolean;
  /** May a visitor stand here? Asked on top of the world's `reach`. */
  canStand?(x: number, z: number): boolean;
  /** Things to leave out of the preview picture, such as a score. */
  hideFromPreview?: THREE.Object3D[];
}

export interface WorldConfig {
  /** Opt-in, so other worlds pay no glove renderer or art cost. */
  playerHands?: (options: Pick<PlayerHandOptions, "camera" | "rig" | "inXR" | "motion" | "blocked">) => PlayerHands;
  /** This world's name in sites.json. */
  site: string;
  title: string;
  /** One or two sentences: what this place is for. Shown on the sign where visitors arrive. */
  purpose: string;
  palette: { ground: number; accent: number; text: string };
  /**
   * This world's own sounds: a file of its own for any of the kit's cues, or null to silence one, and its own
   * music or null for none. Whatever it doesn't name keeps the kit's default.
   */
  sounds?: SoundTheme;
  manualMusic?: boolean;
  /** False for a world that makes the light of the lamps on held things itself, from `kit.lamps`. */
  lampLight?: false;
  /** Disable public and private room presence, including joins carried through doors. */
  roomPresence?: boolean;
  /** False for a world with comments of its own: no "Comment to an agent" from the kit (comment-tool.ts).
   * Otherwise what the kit's card is told of this site. */
  comments?: false | CommentToolWorld;
  /**
   * Whether leaving the page now would cost the visitor something they made. Left out: while a round is played
   * (`setPlaying`). For a place that is worked in, not played: then `playing` only holds the keys.
   */
  leavingCosts?(): boolean;
  /**
   * What this place sounds like as a room: `acoustics` from its world.json, such as
   * `{ "reverb": { "decay": 4.5, "wet": 0.35 } }` for a stone hall (core `cleanAcoustics`). Its cues, its music and the
   * voices of the people in it are heard with that echo; the visitor's own music and the menu's sounds stay dry, and
   * the visitor may turn it off ("Room echo"). Left out, a dry room.
   */
  acoustics?: unknown;
  /**
   * How the client's HUD is drawn in this world: `ui` from its world.json (protocol/11-the-visitors-console.md, "A
   * world's skin"; core `cleanUi`), `{ hud, skin, mark }`. Left out, the HUD as it always was, in this world's accent.
   */
  ui?: unknown;
  /** False where this world wants no music shared between visitors. Each still hears their own. */
  /**
   * The light this world's own doors give off: `"picture"`, the default, each door's own picture's colour, lifted
   * (`doorGlowOf`, docs/plans/door-glow-from-its-picture.md); `"accent"`, this world's colour for every door's light.
   */
  doorGlow?: "picture" | "accent";
  /**
   * False where this world wants no door to the visitor's main place by itself (docs/backlog/the-cyberspace-door.md):
   * left out, a visitor whose client names one (Cyberspace, under BitPortal) finds it near where they arrive
   * (`mainDoorSpot`), unless one of this world's own doors already leads there. `{ at: [x, z] }` stands it exactly
   * there instead, with `facing` in degrees where it shouldn't face the arrival (`mainDoorSetting`).
   */
  mainDoor?: boolean | { at: [number, number]; facing?: number };
  /**
   * What this world is about, on the floor: where its middle is, and half its width in metres as seen by those arriving.
   * The main place's door never stands in front of it (`centrepieceSetting`).
   */
  centrepiece?: { at: [number, number]; half?: number };
  sharedMusic?: boolean;
  /**
   * Where the world's own built mesh (`kit.builder`) is cut in two across the hall (a z, `cut-across.ts`): what lies
   * wholly beyond it, toward +z, is drawn only while it is in view (`kit.cullByBox`). For a long hall a visitor
   * stands at one end of and faces from. Nothing seen changes. Left out, one mesh.
   */
  cutAcross?: number;
  /**
   * The boards this world keeps score on, if it keeps score at all (protocol/15-scores.md). Optional: left out,
   * there is no Scores tab and nothing about scores anywhere.
   */
  boards?: Board[];
  /**
   * What this world does with the things visitors carry (protocol/17-items.md): "allowed" or "play". Left out,
   * nothing carried is drawn or works here. It must be what the world's announcement says.
   */
  items?: ItemsRule;
  /** A temporary restriction for authoring views. Can only narrow the manifest rule. */
  itemsActive?(): boolean;
  /** A local projectile came to rest on this world's own geometry. No player or item identity is exposed. */
  localImpact?(object: THREE.Object3D, point: THREE.Vector3):void;
  /**
   * What this world offers to put in its visitors' bags (`items_offered` in its world.json, which its manifest says
   * too): each an item's coordinate or an `naddr` naming one, at most 60. Left out, nothing. Its Bag shows them as
   * things offered here, and a scene may name a thing in the world as one of them (`kit.offerItem`).
   */
  itemsOffered?: string[];
  /**
   * Signed descriptions of items this page carries in its own files, for a test before their maker publishes them (item-notes.ts).
   * Checked as a relay's are. No relay is asked about them, and nobody's bag is read or written on this page. A published world leaves this out.
   */
  itemNotes?: readonly NostrEvent[];
  /** Which bullets glow as they fly in this world: `every` one, every `fourth` and a magazine's last three (left out), or `none`. */
  tracers?: "every" | "fourth" | "none";
  /**
   * This world makes the light of the flashlights people hold (it reads `kit.lamps`). Left out, it doesn't, and nobody is
   * offered one here: F goes on using things, and what is held has only its laser to turn on.
   */
  lightsLamps?: boolean;
  /**
   * This world's own lists of the items it takes (`items_only` and `items_refused` in its world.json, which its
   * announcement says too): each an item's coordinate or a maker's key. An item they refuse isn't drawn on anyone,
   * does nothing here, and says "Not allowed here" in its holder's Bag. Left out, every item its rule allows. It must
   * be what the world's announcement says.
   */
  itemLists?: ItemLists;
  /**
   * What this world draws of people's own models (protocol/05-looks.md, "A model of your own"), as its manifest's
   * `avatar` says it. Left out, everyone is drawn as their simple look, as in every world here for now.
   */
  avatar?: { formats: string[]; height?: [number, number]; dress?: "own" };
  /**
   * What this world marks, if it marks anything (protocol/16-achievements.md). Optional: left out, there is no
   * Achievements tab and nothing about achievements anywhere.
   */
  achievements?: Achievement[];
  /**
   * Where a visitor may arrive, by name (a door or link may name one; otherwise "main-entrance"). Positions in
   * metres; yaw in degrees, 0 facing -Z. Each is a set of places (protocol/01-worlds.md, "Places to arrive"): its
   * own spot first, then `places`, at least eight in all here (every world here has rooms), each a metre or more
   * from the others and where a visitor may stand. The build checks it (`checkEntryPlaces`).
   */
  entryPoints: Record<string, EntryPointSpec>;
  doors: Door[];
  /** How far from `middle` a visitor may go, in metres. Default 14 from the origin. */
  reach?: number;
  middle?: [number, number];
  environment?: EnvironmentOptions;
  /**
   * Where the sign that says what this place is for hangs. Left out: ahead of where the visitor arrives, at the first
   * of `WELCOME_SPOTS` (a little to the left first) that covers no door's name or other sign as they see it from there.
   */
  welcome?: V3;
  /** How much room the controls take: a game asks for "quiet". */
  quiet?: boolean;
  /**
   * A gate (protocol/10-identity.md, "The front room" and "A world's own lists"). The world puts it where it
   * likes: everything before it is free to anyone. Past it is for someone who holds a receipt, where the world is
   * paid; and never for someone its owner keeps out, where it keeps lists.
   *
   * `on` is whether this world needs one at all: whether its own world.json names what it is entered by
   * (`access`), whose lists count (`keepers`), or that its rooms show only named people (`named_only`). It is false
   * in every world here, and then there is no gate, nothing is read and nothing is asked: the world is exactly as
   * it was. Making a world paid, or giving it lists, is its owner's word.
   */
  gate?: {
    on: boolean;
    /** Whether a spot on the floor is past the gate. */
    past(x: number, z: number): boolean;
    /** Where the gate is drawn while it is shut: a sheet of light across the way. */
    veil: { position: V3; rotation?: number; width: number; height?: number };
  };
  /**
   * Told as the page goes because the visitor took a door here: with the world it leads to by its name in sites.json,
   * "main" for the main place, or "elsewhere" for a hall's door. Not told of a door only asked about, or one that
   * didn't open. Only told, as the page's last act: it can't hold them back.
   */
  onLeave?(to: string): void;
  /**
   * A hall's door somebody goes through, for a world whose halls lead to pages of its own site too: it says where the
   * door leads, and that goes through the visitor's Airlock as any door does; or it opens its own page there and then
   * and returns null. Left out, the doorway's own destination.
   */
  openDoor?(door: HallDoor, immersive: boolean): PortalDestination | null;
  build(kit: WorldKit): WorldHandle | void | Promise<WorldHandle | void>;
}

type TestHooks = {
  /** What is solid here, and where one may sit (docs/plans/seats.md): for a trial. */
  solids?: () => readonly Footprint[];
  seats?: () => readonly Seat[];
  /** Where the visitor sits (docs/plans/seats.md, part 3), whether they are being walked to a seat, and how far the seated view is down. */
  seating?: () => { place: { seat: number; place: number } | null; going: boolean; drop: number };
  /** A trial's: a kit bench at (x, z) facing `facing`, `length` long, as a world's code would make one (`kit.bench`): its seat's number. */
  addSeat?: (x: number, z: number, facing: number, says?: string, length?: number) => number;
  /** A trial's: a plain figure at (x, z) that talks this conversation (`kit.talk`), as a world's code would make one; its talk. */
  addTalk?: (x: number, z: number, conversation: Conversation, name?: string, voice?: true | VoiceSpec) => Talk;
  /** How the world's voice stands (`kit.talk`'s `voice`): lines made and played, and how loud the last was where it left; null before any character asked for it. */
  voice?: () => Promise<MadeStatus | null>;
  /** Each character that talks here (`kit.talk`), in the order made: its panel, and whether its face is speaking (null: no face, or one that doesn't say). */
  talks?: () => (TalkView & { speaking: boolean | null })[];
  /** Where the `i`th character's line hangs in the room (`Talk.whereIs`), or null. */
  talkLine?: (i: number, line: number | string) => [number, number, number] | null;
  /** The kit's touch pad: whether it is up, and each part's words and box. */
  touchPad?: () => ReturnType<TouchPad["info"]> | null;
  /** A trial's: the items in play this world's own code has (`kit.play`), as it has them. */
  worldPlay?: () => WorldPlay | null;
  /** A trial's: the world's own `update` throws every frame from now on (true), or is its own again (false). */
  breakWorldUpdate?: (on: boolean) => void;
  /** A trial's: say a value of the world's own (`kit.say`). */
  say?: (name: string, value: unknown) => boolean;
  /** A trial's: keep what is heard of a name (`kit.heard`), to read back with `heardLog`. */
  hear?: (name: string) => void;
  heardLog?: (name: string) => [string, unknown][];
  /** A trial's: how many frames have been drawn since the world opened. */
  framesDrawn?: () => number;
  marks?: () => { ring: [number, number] | null; dot: [number, number] | null; dots: number; turns: number };
  /** The way they are walking: each spot still ahead. */
  path?: () => number[][];
  jump?: { jump(): boolean; readonly height: number; readonly airborne: boolean };
  state: Record<string, unknown>;
  doors(): { label: string; to: string; url: string; position: number[]; at?: number[]; turn?: number }[];
  /** The tiles beside each door that say what its world offers: what each says, where it is, and where on the screen just now. */
  offers?(): { label: string; tiles: { id: string; on: boolean; words: string; where: number[]; screen: number[]; ahead: boolean }[] }[];
  goThrough(i: number): Promise<void>;
  /** Kept for older scripts: go through the first door. */
  goThroughPortal(): Promise<void>;
  roomInfo?: () => unknown;
  /** A trial's: join a room by name, an open one (as BitPortal's Cyberspace) or a private one, and what a door would carry now. */
  joinRoom?: (name: string | null, open?: boolean) => Promise<void>;
  travelling?: () => { joined: boolean; mic: boolean };
  /** How this visitor is seen now (`arrival.look`, `arrival.avatar`), and how many times it changed after the page came up. */
  seenAs?: () => { look: string | null; avatar: string | null; changed: number };
  /** Mute someone's voice, or not, by their key in the room (`Presence.mute`): what the visitor's own press does. */
  mute?: (pubkey: string, on: boolean) => void;
  /** How each person in the room is drawn: their own model or their simple look, and why (presence.lookInfo). */
  lookInfo?: () => unknown;
  /** This visitor's size as their headset has read it (`Presence.sizeRead`). */
  sizeRead?: () => unknown;
  /** Where each controller's target ray and grip are in the world, and whether each is tracked: for trials. */
  /** three's own controller spaces: each hand's ray, then its grip (`trials/arrive-immersive.mjs` hears what reaches them). */
  xrSpaces?: () => THREE.Object3D[];
  xrHands?: () => { head: number[]; floor: number[]; hands: { ray: number[]; aim: number[]; grip: number[]; rayShown: boolean; gripShown: boolean }[] };
  /** What this visitor holds in their own hand in a headset, for a trial (`Presence.ownHeld`). */
  ownHeld?: () => unknown;
  /** The tag over the holding hand in a headset, for a trial (`Presence.heldTag`). */
  heldTag?: () => unknown;
  heldSide?: () => "left" | "right";
  /** Where the room's other members are, as a world's scene is told (`Presence.roomHeads`). */
  roomHeads?: () => unknown;
  /**
   * A trial's: hold a block of the world's own as a Bag item is held (`Presence.holdOwn`), with a first and a second
   * press, or let it go (`null`); and where it is and how often its second press came.
   */
  holdOwn?: (on: boolean) => void;
  ownThing?: () => { side: "left" | "right"; inPalm: boolean; at: number[]; seconds: number; sides: string[] } | null;
  /** The hat this visitor wears, by its coordinate, or "": what the room is told. */
  wearing?: () => string;
  /** This visitor's key in the room, or null out of one: for a trial to find them in another's view. */
  selfKey?: () => string | null;
  /** How the visitor's own Docent shows them, for a selfie (`Presence.selfDocent`). */
  selfDocent?: () => unknown;
  /**
   * This page's own signer, or null where it names none: what any script of the world's already has. For a test
   * to ask what no control here asks yet (a purchase, whether something is held). Nothing is signed, paid or
   * handed over but at the visitor's press on their sign-in address's own page, whoever asks.
   */
  signer?: () => unknown;
  /** The gate of a paid world: how it stands, what it offers, why it is shut. Null where this world has none. */
  gate?: () => Record<string, unknown> | null;
  /** Items in play: what is in the air and stuck, this visitor's health, what their item shows. For tests. */
  play?: () => unknown;
  /** What is under the thumb on a touch screen (the sight and the item's buttons), or null. */
  thumbs?: () => unknown;
  /** The places of the entry point the visitor came by, and whether each may be stood on. */
  entryPlaces?: () => { at: number[]; ok: boolean }[];
  /** How far the view is tilted by dragging, in degrees: up is positive. */
  tilt?: () => number;
  itemUse?: () => void;
  /** What is on of the lamp and the laser someone holds ("": this visitor), once turned as said. */
  lit?: (who?: string, lit?: Partial<Lit>) => Lit;
  /**
   * One of the world's own bodies, as a game's code would stand one (`Play.bodyHolds`): a Docent at a place, facing a
   * way, holding an item by its coordinate; and it firing at a point (`Play.sendFor`). For trials.
   */
  body?: (id: string, at: [number, number], yaw: number, item: string) => Promise<{ ok: boolean; said: string }>;
  sendFor?: (id: string, at: [number, number, number]) => boolean;
  /** A headset's strike and block, for a trial: the last strike, who is blocking, a stick to swing and a post to strike. */
  lastStrike?: () => unknown;
  blocking?: () => number[];
  strikeStick?: (x: number, y: number, z: number) => void;
  strikePost?: (x: number, y: number, z: number) => void;
  /** How the last thing let go in a headset was thrown (`XrInput.lastThrow`), and a small box to throw, for a trial. */
  lastThrow?: () => unknown;
  throwBox?: (x: number, y: number, z: number) => void;
  /** How the visitor plays now, as a world's own code reads it (`controls.moving()`). */
  moving?: () => string;
  /** Try a hold for what a visitor holds on a flat screen (held-view.ts), in place of the kit's; null for the kit's. */
  heldHold?: (hold: ViewHold | null) => void;
  /** Where what the visitor holds shows on the page, in pixels (`Presence.heldOnView`). */
  heldDrawn?: () => unknown;
  viewCovers?: () => unknown;
  heldOnView?: () => unknown;
  /** The kit's own hold, for a trial to try others beside it. */
  heldHoldKit?: () => ViewHold;
  /** What the visitor's menu covers, as any world's code reads it (`controls.cover()`), and the CSS variables on the page's root. */
  cover?: () => { cover: unknown; css: Record<string, string> };
  /** What this visitor carries of a thing, as a world's own code says it (`Play.supply`), and a refill: for trials. */
  supply?: (name: string, given: { carried: number; most: number } | null) => void;
  refill?: (name: string, n: number) => void;
  /** What a bullet leaves that flies from one place to another (`Play.strike`), with nothing in hand. */
  strike?: (from: readonly [number, number, number], to: readonly [number, number, number]) => unknown;
  itemSecond?: () => void;
  /** Take an item in hand by its coordinate, as Hold in the bag does (`presence.setHolding`); "" puts it away. */
  hold?: (item: string) => Promise<{ ok: boolean; said: string }>;
  /** "Your look" in a trial (`__nswpTrial.lookEditor`): the look kept, and how often its preview has drawn and whether its view is held. */
  lookEditor?: () => unknown;
  /** Put a hat on by its coordinate, in colours of their own, as Wear in the bag does (`presence.setWearing`); "" takes it off. */
  wear?: (item: string, tints?: Record<string, string>) => Promise<{ ok: boolean; said: string }>;
  sight?: (on: boolean) => void;
  /** How what they hold is swaying just now, across and up (presence.heldBob). */
  heldBob?: () => [number, number];
  view?: () => { fov: number; sighting: boolean };
  /** What the visitor's hands are doing, as the input layer reads them. */
  input?: () => unknown;
  /** The panels hanging here. */
  panels?: Panels;
  /** What this place sounds like: cues, its music, and the visitor's own. */
  sounds?: unknown;
  /** Game controls on a desk: the mouse looks, keys walk. */
  fps?: Fps;
  /** The menu on a flat screen. */
  hud?: { readonly open: boolean; setOpen(open: boolean): void };
  /** Whether the page above this one draws the visitor's menu, so that this page draws none. */
  menuAbove?: () => boolean;
  /** Whether this page keeps itself open while played (nswp-sdk/keep-open), and asks for the game's keys now. */
  keepOpen?: () => { holding: boolean; refusing: boolean } | null;
  /** The kit's crouch now: down, and how far the eye is down in metres. */
  crouch?: () => { down: boolean; drop: number };
  /** How a brisk world's visitor is held now (nswp-sdk, brisk.ts), or null where the usual movement is on. */
  brisk?: () => { feet: number; tall: number; down: boolean; airborne: boolean; zoom: number; slow: boolean } | null;
  /** Whether this page is drawing the chat's pane by itself, its client having the rest of the menu. */
  chatPane?: () => boolean;
  /** Where a named thing is on the page, in pixels, or null if it is behind the visitor. */
  screenOf?: (name: string) => number[] | null;
  /** Stand a hall of doors (`kit.useHall`) at a spot, fed these pages. */
  standHall?: (o: { at: [number, number]; heading?: number; pages: HallPage[]; look?: "plain" | "neon"; section?: string; arriving?: boolean; endWords?: string | null; sharpen?: "near" | "never"; waterMost?: number; glow?: "picture" | "accent"; walls?: boolean }) => boolean;
  /** A trial's: the hall it stood starts over (`again()`), fed these pages from now. */
  hallAgain?: (pages: HallPage[]) => void;
  /** The hall stood, and its standing doorways. */
  hall?: () => unknown;
  /** Set a thing ahead of the visitor that this world offers (`kit.offerItem`), named "offered-thing". */
  offerThing?: (item: string) => boolean;
  /** The item they followed a link to see, where it stands (`itemInReach`): how far, how much to a side, and on the screen. */
  itemInReach?: () => { far: number; aside: number; inView: boolean; screen: number[]; look: number[] } | null;
  /** The doors' windows, where a preview is shown (null where none yet), and a ripple on one of them from a point. */
  windows?: () => (THREE.Mesh | null)[];
  /** The main place's door, where the kit placed one: where it is, and its middle and the floor before it on the screen. */
  mainDoorView?: () => { at: number[]; mid: { x: number; y: number; ahead: boolean }; front: { x: number; y: number; ahead: boolean }; draws: number; triangles: number; between: string[]; welcomeHidden: number } | null;
  rippleDoor?: (i: number, at: number[], strength?: number) => void;
  /** Where a crossing stands: arriving in the chamber, its doors opening, leaving, or none. */
  crossing?: () => string;
  /** How far a session carried through a door was turned to face the room, in degrees, or null before (`onFaced`). */
  faced?: () => number | null;
  /** Where the visitor's head looks in the world, as drawn (in a headset, the XR camera's): a yaw in degrees. */
  headLook?: () => { yaw: number };
  /** A trial's stand-in for a client's Airlock: the crossing's card (`crossing.ask`), and the answers it gave. Local hosts only. */
  crossingCard?: {
    ask(card: CrossingCard): void;
    update(part: Partial<CrossingCard>): void;
    stop(label?: string): void;
    leave(to: { title: string; address?: string }): Promise<void>;
    page(id: string | null): void;
    dismiss(): void;
    read(): unknown;
    whereIs(target: string): [number, number, number] | null;
    cardPlace(): { at: [number, number, number]; size: [number, number]; away: number; scroll: number; scrollsTo: number } | null;
    /** Where a point in the world is on a flat screen, in its pixels. */
    onScreen(at: [number, number, number]): [number, number];
    answers(): { answer: unknown; after: number }[];
  };
  /** What the hand in a slot points at: a button of the console, something on a panel, a door, or nothing. */
  pointedAt?: (slot: number) => string | null;
  /** Where on the floor the hand in a slot points, or null. */
  pointing?: (slot: number) => number[] | null;
  /** Which way the visitor has been turned, in degrees. */
  heading?: () => number;
  /** Where a named thing is: in the world, and in the space a headset's controllers are placed in. */
  thing?: (name: string) => { world: number[]; local: number[] } | null;
  /** Capture this world's preview panorama (spec §5.8), as a base64 WebP. `here`: from the visitor's own eyes. */
  capturePreview?: (width?: number, here?: boolean) => Promise<{ base64: string; width: number; height: number; bytes: number }>;
  teleport?: (x: number, z: number) => void;
  /** Turn the view: degrees to the left of -Z, and degrees up. */
  face?: (yaw: number, pitch?: number) => void;
  /** Point at a spot on the floor and select it, as a visitor would. */
  step?: (x: number, z: number) => void;
  /** The pace of stepping in a headset: whether a step may be taken now, and how long until one may. */
  pace?: { readonly ready: boolean; readonly wait: number };
  where?: () => number[];
  /** What the last frame cost to draw, and in how many views (each eye of a headset is one, drawn on its own). */
  drawn?: () => { calls: number; triangles: number; views: number };
  /** Every Docent drawn, nearest first: how far its mesh is from the eye, and which of its three meshes is shown. */
  docentMeshes?: () => { far: number; mesh: number }[];
  device?: unknown;
  controls?: Controls;
  console?: XrConsole;
  /** The visitor's camera: what it has taken. */
  camera?: Camera;
};

declare global {
  interface Window {
    __nswpTest?: TestHooks;
    /**
     * For a trial on the maker's own network, set by a script before the page starts: `gate: true` has a world that
     * can have a gate use it, with what it is entered by read from its own manifest as ever. It is looked at only
     * on a local address, so no link and no script can change what a published world is; and all it can do is shut
     * a gate, never open one. `looks` has a world draw people's own models for the trial, as its manifest's
     * `avatar` would.
     */
    __nswpTrial?: {
      /** A trial's stand-in clients, named by this page on the builder's own machine (`configure({ trustedClients })`). */
      trustedClients?: string[];
      /** A trial of a page that names no signer, on the builder's own machine: `""` is none, as a template world's `"signer": ""`. */
      signer?: string;
      gate?: boolean;
      looks?: { formats: string[]; height?: [number, number]; dress?: "own" };
      /**
       * For a trial on this machine only: the visitor is someone made up, whose bag holds these items, with nobody
       * signed in and no relay asked. So that what a client says is in hand can be tried against a world that has
       * a bag to check it by (trials/menu-client.mjs).
       */
      has?: string[];
      /**
       * For a trial on this machine only: this page is its client's own (`portAbove`'s `own`), as a client's room is,
       * so it says the visitor's own tabs upward, the Bag among them (trials/bag-timing.mjs).
       */
      own?: boolean;
      /**
       * For a trial on this machine only: what this world offers to put in a bag, in place of its own (none, in
       * every world here for now), as its manifest would say (trials/bag-add.mjs).
       */
      itemsOffered?: string[];
      /** For a trial on this machine only: this world's own lists of the items it takes, in place of its own (trials/item-lists.mjs). */
      itemLists?: ItemLists;
      /**
       * For a trial on this machine only: unsigned items to try (`createItems({ trying })`), which the kit takes only
       * on a host of its own local serving and shows in the Bag as seen only by you (trials/item-trying.mjs).
       */
      trying?: ItemInput[];
      /**
       * For a trial on this machine only: things for sale, bought through a stand-in for the visitor's sign-in address
       * (`have`, `buy`), believing the selling service given (a sandbox's), never the kit's own list
       * (trials/selling-in-a-world.mjs). And where the cancelled list is read from (`cancelled`), as this page's own
       * rules may not let it ask the sandbox itself (trials/proof-in-a-world.mjs). `open: false`: the stand-in answers,
       * and this world sells nothing, as every world does while the kit's `SELLING_OPEN` is false.
       */
      selling?: { signer: SellingSigner; issuers: ReceiptIssuer[]; cancelled?: CancelledSource; open?: boolean };
      /** For a trial on this machine only, with `has`: the stand-in visitor's key, in place of "e" × 64. */
      me?: string;
      /**
       * For a trial on this machine only: "Your look" in this page's menu (`addLookEditor`), with a store held in
       * memory (trials/look-editor.mjs). A world's own page doesn't offer it otherwise: a look is changed in the
       * visitor's own client (NSWP-05, "Changing a look"). With `hats`, a stand-in bag of hats for its Hat row, and with
       * `offered`, hats offered to everyone, both worn through this page's presence as the Bag's Wear does.
       */
      lookEditor?: boolean | { hats?: { item: string; title: string }[]; offered?: { item: string; title: string }[]; fromBag?: boolean };
    };
  }
}

/** Break a paragraph into lines of about `width` letters. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (line && (line + " " + word).length > width) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Whether a world's own world.json asks for a gate: it names what the world is entered by (`access`), whose lists
 * count (`keepers`), that its rooms show only named people (`named_only`), or that it is by invitation
 * (`by_invitation`). None of the worlds here does.
 */
export function needsGate(world: Record<string, unknown>): boolean {
  return (Array.isArray(world.access) ? world.access.length > 0 : world.access !== undefined) || world.keepers !== undefined || world.named_only === true || world.by_invitation === true;
}

export async function startWorld(cfg: WorldConfig): Promise<void> {
  // A headset session carried from the site before is asked for now, before anything is built, and held in the kit's
  // quiet room until the view below takes it over (docs/backlog/arrive-immersive-at-once.md).
  const wormhole = new URLSearchParams(location.search).get("crossing") !== "legacy";
  if (wormhole) document.body.classList.add("wormhole");
  arriveImmersive({ ...(wormhole ? { style: "wormhole" as const } : {}), title: cfg.title, accent: `#${new THREE.Color(cfg.palette.accent).getHexString()}` });
  // Read and scrub the arrival context before anything else (spec §4.4).
  const { context, warnings } = arrival.read();
  // And its home client's main place, for someone who opened this address themselves (`main` in sites.json).
  const siteMain = (sites as { main?: { title: string; url: string } }).main;
  // A trial's stand-in clients are named by this page, on the builder's own machine only: never by an arrival.
  const trialClients = isLocalHost(location.hostname) && Array.isArray(window.__nswpTrial?.trustedClients) ? window.__nswpTrial.trustedClients : null;
  const trialSigner = isLocalHost(location.hostname) && typeof window.__nswpTrial?.signer === "string" ? window.__nswpTrial.signer : undefined;
  // The clients these worlds name besides their Airlock's (sites.json, `trustedClients`): BitPortal at bitportal.network
  // while it moves there. The same that may show them in a frame (scripts/build-sites.mjs, `frame-ancestors`).
  const siteClients = (sites as { trustedClients?: string[] }).trustedClients ?? [];
  const clients = [...siteClients, ...(trialClients ?? [])];
  configure({ defaultAirlock: sites.airlock, defaultSigner: trialSigner ?? sites.signer, ...(siteMain ? { defaultMain: siteMain } : {}), ...(clients.length ? { trustedClients: clients } : {}) });

  const emulate = new URLSearchParams(location.search).get("xr") === "emulate";
  const state: Record<string, unknown> = { world: cfg.title, arrival: context, arrivalWarnings: warnings, emulate, xr: "idle", ready: false };
  const hooks: TestHooks = { state, doors: () => [], goThrough: async () => {}, goThroughPortal: async () => {} };
  window.__nswpTest = hooks;
  if (emulate) {
    const { XRDevice, metaQuest3 } = await import("iwer");
    const device = new XRDevice(metaQuest3, { stereoEnabled: false });
    device.installRuntime({ forceInstall: true });
    hooks.device = device;
  }

  // ------------------------------------------------------------- the stage
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  document.getElementById("stage")!.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.palette.ground);
  const accent = new THREE.Color(cfg.palette.accent);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 700);
  camera.position.set(0, 1.6, 0);
  const rig = new THREE.Group();
  rig.add(camera);
  scene.add(rig);

  const entryName = context?.entry && cfg.entryPoints[context.entry] ? context.entry : "main-entrance";
  const spawn = cfg.entryPoints[entryName]!;
  rig.position.set(...spawn.position);
  rig.rotation.y = THREE.MathUtils.degToRad(spawn.yaw);
  state.entryPoint = entryName;
  // A refresh is not an arrival: whoever was here is put back where they stood, facing the way they faced. Nor is
  // coming back from their own room, where the menu's Agents row took them (ui/agents-row.ts): the Airlock brings them
  // back, and they step out of its room where they stood.
  const stay = createStay();
  const stood = context && !stay.cameBack ? null : stay.before;
  if (stood) {
    // On the floor they stood on, which may not be the main entrance's: their head is that and their own height.
    rig.position.set(stood.x, stood.y ?? spawn.position[1], stood.z);
    rig.rotation.y = THREE.MathUtils.degToRad(stood.yaw);
  }
  state.stood = !!stood;
  /** The height of the floor they stand on: the rig's, with no jump, crouch or seat on top (set where the floor is). */
  let standingOn = rig.position.y;
  const keepPlace = () => stay.keep({ x: rig.position.x, y: standingOn, z: rig.position.z, yaw: THREE.MathUtils.radToDeg(rig.rotation.y), headset: renderer.xr.isPresenting });
  addEventListener("pagehide", keepPlace);
  setInterval(keepPlace, 1000);

  // Everything modelled is drawn without lights; this is for anything a world adds that needs one.
  scene.add(new THREE.HemisphereLight(0xffffff, cfg.palette.ground, 1.2));

  // ------------------------------------------------------------- the controls
  const controls = createControls({ title: cfg.title, address: location.host, theme: { accent: `#${accent.getHexString()}` }, ...(cfg.ui !== undefined ? { ui: cfg.ui } : {}) });
  // The visitor's menu (docs/plans/the-clients-menu.md). Shown in its client's frame, this world asks the page above
  // whether it has the menu (`portAbove`). If it does, this page draws none: it describes itself upward and takes
  // presses back. If not, or nothing is said in time, the menu is drawn here, from this world's own port. The menu
  // is a file of this build's own, fetched only then, so a world whose client draws it never fetches it.
  // What this world says of the things every place has and only it can run (the description's `state`). Each is
  // filled in further down, as the part that runs it starts: asked before then, it isn't so.
  const facts: { room?: () => MenuState["room"]; named?: () => boolean; guest?: () => boolean; signIn?: () => MenuState["signIn"]; holding?: () => string; items?: ItemsRule; hum?: () => boolean; echo?: () => boolean } = {};
  // While someone waits in a headset the start is built in pieces, with a frame of the stars between (`pauseForStars`).
  // A press in their client's menu can then come in between: it is kept until all it leads to stands.
  let allStand = false;
  let stands = () => {};
  const allThere = new Promise<void>((resolve) => (stands = () => ((allStand = true), resolve())));
  /** Every part is made (`WorldKit.stands`): the world's programs are still to come. */
  let partsThere = () => {};
  const partsStand = new Promise<void>((resolve) => (partsThere = resolve));
  // And no key or press reaches the page while the stars are held: it would find a door before the visitor has seen the
  // world. Without the stars every press goes through, and the start has no pause one could come in. (They may come after this line.)
  const presses = ["pointerdown", "pointermove", "pointerup", "click", "dblclick", "contextmenu", "wheel", "touchstart", "touchmove", "touchend", "keydown", "keyup"];
  const notYet = (e: Event) => {
    if (starsHeld()) return e.stopImmediatePropagation();
    if (allStand) for (const type of presses) removeEventListener(type, notYet, { capture: true });
  };
  for (const type of presses) addEventListener(type, notYet, { capture: true });
  // The visitor's own music, playing in the client's page above: this world's own steps back while it does. It may
  // be said before this world's sounds are made, so it is kept until they are.
  let musicAbove = false;
  let stepBack: (on: boolean) => void = () => {};
  const above = portAbove(controls, {
    ...(isLocalHost(location.hostname) && window.__nswpTrial?.own === true ? { own: true } : {}),
    playing: (on) => {
      musicAbove = on;
      stepBack(on);
    },
    state: () => ({
      headset: { supported: state.vrSupported === true, presenting: renderer.xr.isPresenting },
      ...(facts.room ? { room: facts.room() } : {}),
      named: facts.named?.() ?? false,
      guest: facts.guest?.() ?? false,
      signIn: facts.signIn?.() ?? "none",
      holding: facts.holding?.() ?? "",
      ...(facts.items ? { items: facts.items } : {}),
      hum: facts.hum?.() ?? false,
      echo: facts.echo?.() ?? false,
    }),
    // The client's own "Sign out here" was pressed: what signs for them here is locked, and they are a guest again.
    signOut: () => {
      if (signerNamed()) worldSigner().lock();
    },
    // What this world says of itself in Help. How to move is the client's own to say there.
    help: () => cfg.purpose,
    home: () => void allThere.then(() => goHome()),
  });
  // One menu, never two (menu-keeper.ts): this world's own where nobody above has it; none, but for the chat's
  // pane, where its client has; and whichever it is asked again each time this world's own menu arrives, which is a
  // file fetched here when it is needed, so a world whose client draws the menu never fetches it.
  const hud = keepMenu(controls, above, async (only) => {
    const { mountMenu, portHere } = await import("nswp-sdk/menu");
    return mountMenu(portHere(controls), only ? { only } : {});
  });
  // As before for a world with no client above: its own menu is up before anything else is set going.
  await hud.ready;
  hooks.controls = controls;
  hooks.signer = () => (signerNamed() ? worldSigner() : null);
  hooks.hud = hud;
  hooks.menuAbove = () => above.has;
  // A game a slip of the fingers can't close (nswp-sdk/keep-open): asked about before the page is left while a round
  // is played, the game's keys held in full screen at a desk, and the browser's Ctrl shortcuts for them refused while
  // they are in use. Only the top page: under a client, the client's page does it on this world's word.
  const topPage = (() => {
    try {
      return window.top === window;
    } catch {
      return false;
    }
  })();
  const desk = () => controls.moving() === "intense" || controls.moving() === "casual";
  /** The game's keys are in use: at a desk, while a round is played or a world here means something. */
  const keysInUse = () => desk() && (controls.view().playing || padMeanings(controls).meant().length > 0);
  const kept = topPage ? keepOpen({ playing: () => cfg.leavingCosts ? cfg.leavingCosts() : controls.view().playing, keysInUse, atDesk: desk, say: (w) => controls.say(w) }) : null;
  if (kept) controls.onMoving(() => kept.check());
  // Under a client, the client's page asks before leaving and holds the keys; a press while this frame has the focus
  // reaches this page, so the refusing alone runs here, by the same rule (nswp-sdk/keep-open, `refuseShortcuts`).
  const refusingHere = topPage ? null : refuseShortcuts({ keysInUse });
  hooks.keepOpen = () => (kept ? { holding: kept.holding, refusing: true } : refusingHere ? { holding: false, refusing: true } : null);
  /** The kit's crouch: the view down and a slower walk while a world means crouch and it is held. */
  const crouch = createCrouch(controls);
  /** The livelier way of moving, where this world asks for it (brisk.ts). Made further down, with what it stands on. */
  let brisk: Brisk | null = null;
  const crouched = () => (brisk?.on ? brisk.body.down : crouch.down);
  hooks.crouch = () => (brisk?.on ? { down: brisk.body.down, drop: 1.6 - brisk.body.tall } : { down: crouch.down, drop: crouch.drop });
  hooks.brisk = () => (brisk?.on ? { feet: brisk.body.feet, tall: brisk.body.tall, down: brisk.body.down, airborne: brisk.body.airborne, zoom: brisk.zoom, slow: brisk.slow } : null);
  hooks.chatPane = () => hud.chatPane;
  // The gate of a paid world, where this world is one. None here is: `on` is false in every world.json's reading,
  // so no gate is made and nothing of this runs. What it is entered by is read from the world's own manifest.
  const gate: PaidGate | null = cfg.gate && (cfg.gate.on || (isLocalHost(location.hostname) && window.__nswpTrial?.gate === true)) ? worldGate() : null;
  const pastGate = (x: number, z: number): boolean => !!gate && !gate.open && cfg.gate!.past(x, z);
  hooks.gate = () => gate?.info() ?? null;
  // Its one control, in the console like every other, so it is the same on a flat screen and in a headset. Added
  // here, ahead of this world's doors: where the way is shut, it is the first thing a visitor came to do.
  // The owner's screen offers a keeper the people here now (named: their pass checked out) and the people they follow.
  const gateRows = gate ? addGateControls(controls, gate, { presenting: () => renderer.xr.isPresenting, here: () => presence?.session?.members.flatMap((m) => (m.identity ? [m.identity] : [])) ?? [], follows: () => worldPeople().follows() }) : null;
  // Sound: the kit's cues unless this world names its own, the place's music, and the visitor's own. Their volumes
  // are theirs, kept for this site.
  // Settles when the world is drawn and ready to be walked into.
  let worldOpened = () => {};
  const opened = new Promise<void>((resolve) => (worldOpened = resolve));
  // Its sound files (cues, hum, music) are fetched once it is ready: not beside what it needs to be drawn.
  // Its room's echo is a tenth of a second's work on a slow device: worked out in pieces while the stars are up.
  const echoAfter = cfg.acoustics !== undefined && starsHeld();
  await pauseForStars();
  const audio = THREE.AudioContext.getContext() as unknown as AudioContext;
  await pauseForStars();
  const sounds = createSounds({ context: audio, seed: cfg.title, kit: "/sounds/kit/", manualMusic: cfg.manualMusic === true, theme: { music: ["/sounds/music.ogg", "/sounds/music-2.ogg"], ...cfg.sounds }, ...(cfg.acoustics !== undefined && !echoAfter ? { acoustics: cfg.acoustics } : {}), fetchAfter: opened });
  // Where this world's client has the menu, the client's page makes the menu's own sounds, so they aren't made twice.
  const MENU_CUES: readonly string[] = ["press", "menuOpen", "menuClose", "notice"];
  let warning=false;
  addSoundControls(controls, sounds, { quiet: (cue) => (warning && cue==="notice") || (above.has && MENU_CUES.includes(cue)) });
  // Music from Wavlake, searched and played through the visitor's own player: a tab of its own (sdk wavlake.ts). Not
  // where a client draws the menu above: its page plays the visitor's music there (BitPortal's shell), and Wavlake
  // belongs beside it.
  addWavlakeControls(controls, sounds, { hidden: () => above.has });
  facts.hum = () => sounds.hasHum;
  facts.echo = () => !!sounds.room.reverb;
  stepBack = (on) => sounds.stepBack(on);
  stepBack(musicAbove);
  hooks.sounds = sounds;
  // three's own controller spaces, for a trial to hear what reaches them (trials/arrive-immersive.mjs).
  hooks.xrSpaces = () => [0, 1].flatMap((i) => [renderer.xr.getController(i), renderer.xr.getControllerGrip(i)]);
  hooks.xrHands = () => ({
    head: camera.getWorldPosition(new THREE.Vector3()).toArray(),
    floor: rig.getWorldPosition(new THREE.Vector3()).toArray(),
    hands: [0, 1].map((i) => {
      const ray = renderer.xr.getController(i);
      const grip = renderer.xr.getControllerGrip(i);
      // `aim`: the way the ray points, its -Z in the world.
      return { ray: ray.getWorldPosition(new THREE.Vector3()).toArray(), aim: new THREE.Vector3(0, 0, -1).applyQuaternion(ray.getWorldQuaternion(new THREE.Quaternion())).toArray(), grip: grip.getWorldPosition(new THREE.Vector3()).toArray(), rayShown: ray.visible, gripShown: grip.visible };
    }),
  });
  if (cfg.quiet) {
    // A game has an interface of its own, and the keyboard is for playing (spec §21.3).
    controls.setPresence("quiet");
    controls.setCorner("top-right");
    controls.setKeys({ hotbar: false });
  }

  // ------------------------------------------------------------- the place
  if (echoAfter) await sounds.setAcousticsInTurns(cfg.acoustics, pauseForStars);
  await pauseForStars();
  const environment = createEnvironment(accent, { ground: cfg.palette.ground, ...cfg.environment, horizonLater: true });
  await environment.raiseHorizon(pauseForStars);
  scene.add(environment.group);
  const builder = new MeshBuilder();
  builder.tone = metalTone(cfg.palette.ground);
  const alloys: Alloy[] = [];
  const alloy: WorldKit["alloy"] = (options = {}) => {
    const made = createAlloy(accent, { ground: cfg.palette.ground, gloss: 0.55, ...options });
    alloys.push(made);
    return made;
  };
  const head = new THREE.Vector3();
  camera.getWorldPosition(head);
  // Hands in a headset are set up further down, once there is something to point with.
  let input: XrInput | null = null;
  const toHold = createEarlyGrabs();
  /** The halls of doors this world stands (`kit.useHall`), followed once the page can point at doors. */
  const halls: { hall: DoorHall; section?: string | false }[] = [];
  /** Once the page can point at doors: follows a hall stood after that. */
  let followLater: ((h: { hall: DoorHall; section?: string | false }) => unknown) | null = null;
  let panels: Panels | null = null;
  const toHang: (() => void)[] = [];
  // Scores, for a world that names boards (protocol/15-scores.md). The world's own code records what a visitor
  // scored; it is kept on the device, and posted only when the visitor says to, from the menu.
  const signedInHere = () => signerNamed() && worldSigner().state === "unlocked";
  // Whether this world has the visitor's name: something signs for them here, and has said who they are.
  facts.named = signedInHere;
  // Whether who signs for them here is a guest account: the client then says so under You, and offers to secure it.
  facts.guest = () => signedInHere() && worldSigner().guest === true;
  // Where this world's own way of signing in stands, as a fact: the client words its own row from it.
  facts.signIn = () => {
    if (!signerNamed()) return "none";
    const signer = worldSigner();
    return signer.asking ? "asking" : signer.unanswered ? "unanswered" : signer.state === "none" ? "none" : "ready";
  };
  const scores: Scores | null = cfg.boards?.length
    ? createScores({
        world: `${WORLD_KIND}:${sites.publisher}:${places[cfg.site]?.d ?? ""}`,
        // Where this page really is: on the world's own address that is the address it announced. A copy
        // somewhere else keeps a board of its own, and nothing posted there counts on the real one.
        worldUrl: location.origin,
        boards: cfg.boards,
        publish: worldPublish(),
        hand: { pubkey: () => (signedInHere() ? worldSigner().pubkey : null), sign: (world, board, score, said) => worldSigner().score(world, board, score, said) },
        // People this visitor follows are listed first, where they have let this world see who that is.
        counted: () => (signedInHere() && worldSigner().more.includes("follows") ? (worldPeople().follows() ?? []) : []),
      })
    : null;
  // Achievements, for a world that names some (protocol/16-achievements.md): kept on the device as they are
  // earned, and shown as the visitor's only when they say to.
  const achievements: Achievements | null = cfg.achievements?.length
    ? createAchievements({
        world: `${WORLD_KIND}:${sites.publisher}:${places[cfg.site]?.d ?? ""}`,
        worldUrl: location.origin,
        list: cfg.achievements,
        publish: worldPublish(),
        hand: { pubkey: () => (signedInHere() ? worldSigner().pubkey : null), sign: (world, id, title) => worldSigner().achieve(world, id, title) },
        counted: () => (signedInHere() && worldSigner().more.includes("follows") ? (worldPeople().follows() ?? []) : []),
      })
    : null;
  // What this world does with items. `?items=none` (or `play`) is for trying another rule on a copy of a world, on the
  // maker's own network: a published world is what its announcement says and nothing a link can change, or a
  // link could put someone in a place where items work with no warning on any door.
  const onMyNetwork = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
  const itemsRule = cleanItemsRule((onMyNetwork ? new URLSearchParams(location.search).get("items") : null) ?? cfg.items);
  // Its own lists of the items it takes (protocol/17-items.md, "A world's lists"), as its announcement says them; on
  // this machine, a trial's in their place.
  const activeRule = (): ItemsRule => cfg.itemsActive && !cfg.itemsActive() ? "none" : itemsRule;
  const trialLists = isLocalHost(location.hostname) && window.__nswpTrial?.itemLists ? window.__nswpTrial.itemLists : null;
  const itemLists = (): ItemLists => trialLists ?? cfg.itemLists ?? {};
  const trialTrying = isLocalHost(location.hostname) && Array.isArray(window.__nswpTrial?.trying) ? window.__nswpTrial.trying : null;
  const items = createItems({ ...(trialTrying ? { trying: trialTrying } : {}), ...(cfg.itemNotes?.length ? { query: notesFirst(cfg.itemNotes) } : {}) });
  // Items in play, for the world's own code (world-play.ts): made before the presence that runs them, so a world can
  // listen from its first line; each call asks for the play as it is then, and what comes to rest is handed on.
  let playNow: Play | null = null;
  const landedFns = new Set<(l: Landed) => void>();
  let meNow: () => string | null = () => null;
  // The visitor's room, once there is a presence to ask (it is made after the kit): for the jukebox's channel.
  let roomNow: () => JukeboxRoom | null = () => null;
  const jukeboxChannel = keptJukeboxChannel(() => roomNow());
  let othersNow: WorldKit["others"] = () => [];
  // What this world offers to put in a bag (its world.json's `items_offered`), and a scene's way to name a thing as one.
  const trialOffered = isLocalHost(location.hostname) && Array.isArray(window.__nswpTrial?.itemsOffered) ? window.__nswpTrial.itemsOffered : null;
  // Never what it refuses itself (the build refuses a world.json that offers one; a trial's offer is held to it too).
  const itemsHere = itemsOffered({ items_offered: trialOffered ?? cfg.itemsOffered ?? [] }).filter((e) => itemAllowed({ items: itemsRule, ...itemLists() }, offeredCoordinate(e)));
  /** The item they followed a link to see, once it stands (`itemInReach`). */
  let cameToSee = "";
  let pressOffered: (item: string, again?: string) => Promise<void> = async () => {};
  const offerItem = offerItemFor(controls, { offered: () => itemsHere, press: (item) => pressOffered(item) });
  const laidItems = createItemLayer({
    items,
    offered: () => itemsHere,
    holding: () => presenceNow?.holding ?? "",
    press: (item, again) => pressOffered(item, again),
    seen: (item) => playNow?.seen(item),
    lies: (thing, there) => heldLamps.awaits(thing, there),
    offerItem,
    grabbable: (object, options) => toHold.grabbable(object, options),
    letGo: (object) => toHold.letGo(object),
    hands: {
      side: () => presenceNow?.heldSide ?? "right",
      of: (slot) => {
        const hand = input?.info().slots[slot]?.hand;
        return hand === "left" || hand === "right" ? hand : null;
      },
      bare: (slot) => input?.info().slots[slot]?.kind === "hand",
      swap: () => presenceNow?.swapHands(),
    },
  });
  const worldsPlay: WorldPlay | null = itemsRule === "play" ? worldPlay(() => playNow, { items, listen: (fn) => void landedFns.add(fn), me: () => meNow() }) : null;
  // What no one walks through, and where one may sit (docs/plans/seats.md): one list each for this page, which its
  // walking asks (`canStand`, below).
  const solids = createSolids();
  // The world's signs (`kit.sign`): not solids, but drawn where they hang, so the main door is never put behind one.
  const signs: THREE.Sprite[] = [];
  /** Boards a world named itself (`kit.readable`). With the signs, what nothing said in a headset comes up over. */
  const readables = new Set<THREE.Object3D>();
  const seats = createSeats();
  hooks.solids = () => solids.list;
  hooks.seats = () => seats.list;
  // Sitting on them (docs/plans/seats.md, part 3; nswp-sdk/home seating.ts): each seat's words, what it does, and the
  // invisible box a press on it meets. What sitting does is made further down, once the page can walk and fade.
  const seatsHad = new Map<Seat, { says: string; onSit?: () => void; onStand?: () => void; box: THREE.Mesh; means: ReturnType<Controls["means"]> }>();
  const sitting = {
    /** Where they sit now, or null. */
    place: null as SeatPlace | null,
    /** Being walked to a seat: the place, the rest of the way, and where this leg of it ends. */
    going: null as { place: SeatPlace; route: [number, number][]; aim: [number, number] | null } | null,
    press: (_seat: Seat): void => {},
    standUp: (): void => {},
  };
  const seatBox = new THREE.BoxGeometry(1, 1, 1);
  const seatBoxLook = new THREE.MeshBasicMaterial({ visible: false });
  const addSeat = (seat: Seat, o: { says?: string; onSit?: () => void; onStand?: () => void } = {}) => {
    const before = seats.list.length;
    const remove = seats.add(seat);
    const kept = seats.list.length > before ? seats.list[seats.list.length - 1]! : null;
    if (!kept) return remove;
    // A box over the seat to press: as wide as it, half a metre deep, a little higher than it. Never seen.
    const box = new THREE.Mesh(seatBox, seatBoxLook);
    box.name = `seat-${seats.list.length - 1}`;
    const high = kept.height + 0.15;
    box.scale.set(Math.max(0.5, kept.w ?? 0.5), high, 0.5);
    box.position.set(kept.at[0], high / 2, kept.at[2]);
    box.rotation.y = (kept.facing * Math.PI) / 180;
    scene.add(box);
    const says = seatWords(o.says);
    const means = controls.means([{ meaning: "use", says, things: [box] }]);
    means.on("use", (on, which) => {
      if (on && which === box) sitting.press(kept);
    });
    seatsHad.set(kept, { says, ...(o.onSit ? { onSit: o.onSit } : {}), ...(o.onStand ? { onStand: o.onStand } : {}), box, means });
    return () => {
      if (sitting.place && seats.list[sitting.place.seat] === kept) sitting.standUp();
      remove();
      box.removeFromParent();
      means.done();
      seatsHad.delete(kept);
    };
  };
  const soft = builder.tone.clone().lerp(accent, 0.03);
  // The world's glowing walls (`kit.glowWalls`), kept in time each frame.
  const glowWalls = new Set<GlowWalls>();
  // What `kit.cullByBox` was given, and what the test each frame uses.
  const culledByBox: { object: THREE.Object3D; box: THREE.Box3 }[] = [];
  const cullView = new THREE.Frustum();
  const cullMatrix = new THREE.Matrix4();
  const cullBox = new THREE.Box3();
  // Whether the world's one mesh is built: a bench asked for after it is drawn into a mesh of its own.
  let builderBuilt = false;
  /** The room's presence, once it is made (after the world builds): `kit.say` and `kit.heard` go to it. */
  let presenceNow: { readonly holding: string; readonly heldSide: "left" | "right"; swapHands(): void; say(name: string, value: unknown, options?: { roomOnly?: boolean }): boolean; heard(name: string, fn: (k: string, v: unknown) => void): () => void } | null = null;
  const heardLater: { name: string; fn: (k: string, v: unknown) => void; stop?: () => void; gone?: boolean }[] = [];
  let pendingLanding: (() => void) | undefined;
  /** Characters that talk (`kit.talk`), moved each frame; and the visitor's stories, in their saves, once asked for. */
  const talks = new Set<Talk>();
  const talksUp: Talk[] = [];
  /** Those with their panel up now: kept in one list, since it is asked for several times a frame. */
  const openTalks = (): readonly Talk[] => {
    talksUp.length = 0;
    for (const talk of talks) if (talk.isOpen) talksUp.push(talk);
    return talksUp;
  };
  const talkFaces = new Map<Talk, { speaking(seconds: number): void; isSpeaking?: boolean }>();
  let stories: Promise<StoryStore> | null = null;
  // The world's one voice for its characters (nswp-sdk/voice), loaded when a character first asks for it: a world
  // whose characters don't speak never fetches it. Heard through the world's own sounds, at the visitor's volume.
  let voiceLoad: Promise<Voice> | null = null;
  const worldVoice = () =>
    (voiceLoad ??= import("nswp-sdk/voice").then((m) =>
      m.createVoice({ out: { context: sounds.context as AudioContext, destination: sounds.input("effects") } }),
    ));
  const monitor = createPerformanceMonitor(renderer, scene, {
    // The editing palette stays up while sculpting. Keep the meter
    // sampling this workload while still pausing for modal screens.
    blocked: () => !!kit.editingBlocked?.(true) || !!kit.crossingActive?.(),
  });
  let frameAt = 0;
  const heldLamps = createHeldLamps({ lights: cfg.lampLight !== false || !!cfg.lightsLamps });
  if (cfg.lampLight !== false) createHeldLight({ scene, lamps: heldLamps, fine: deviceForms().main === "desk" });
  const playerHands = cfg.playerHands?.({
    camera, rig, inXR: () => renderer.xr.isPresenting, motion: () => controls.theme.motion,
    blocked: () => crossing.state !== "none",
  });
  if (playerHands) addEventListener("pagehide", (event) => { if (!event.persisted) playerHands.dispose(); });
  const kit: WorldKit = {
    playerHands,
    monitor,
    lamps: heldLamps,
    gameArm: () => xrConsole.gameAnchor,
    gameHealth: () => playNow?.health,
    gameItems: () => activeRule() !== "none",
    crossingActive: () => crossing.state !== "none",
    standing: () => ({ doors: allGates().map((g) => ({ group: g.group, main: g === mainDoorGate })), signs }),
    gamePosition: () => rig.position,
    briskBody: () => (brisk?.on ? brisk.body : null),
    crouchDives: () => !!brisk?.dives,
    closerLook: () => (brisk?.on ? brisk.zoom : 1),
    plantBody: () => {
      if (!brisk?.on) return;
      brisk.endZoom();
      brisk.plant();
      rig.position.y = standingOn + brisk.body.raised - seatDrop;
      camera.getWorldPosition(head);
    },
    closeDialogue: () => {
      for (const talk of talks) if (talk.isOpen) { talk.close(); return true; }
      return false;
    },
    editorCovered: () => renderer.xr.isPresenting || hud.open || !!panels?.keyboard.open || crossing.holding,
    editMenu: (tab) => hud.setOpen(true, tab),
    closeEditor: () => renderer.xr.isPresenting ? xrConsole.setOpen(false) : hud.setOpen(false),
    visitWorld: (url, title, naddr, entryPoint) => void goLink(url, title, naddr, entryPoint),
    editorXR: () => renderer.xr,
    get frameAt() { return frameAt; },
    editorRayBlocked: (slot) => {
      if (sliderDrag?.slot === slot) return true;
      aimFrom(controllers[slot]!);
      return !!(xrConsole.pick(raycaster) || panels?.pick(raycaster) || crossing.pick(raycaster));
    },
    get comfort() { return input?.comfort; },
    secondPress: (slot) => (!xrConsole.open && presence.holdingHand === slot && presence.heldDoes?.second) || "",
    editorPaletteOpen: () => paletteOpen(),
    editingBlocked: (allowPalette = false) => (xrConsole.open && !(allowPalette && paletteOpen())) || !!panels?.keyboard.open || !!panels?.library.showing || crossing.holding,
    ...(cfg.site==="forge" && cfg.roomPresence===false ? {
      shiftDistrict(dx:number,dz:number){
        stroll.stop();
        doorWalk.reset();
        for(const p of [rig.position,movedFrom,head]){p.x+=dx;p.z+=dz;}
        rig.updateMatrixWorld(true);
      }
    } : {}),
    editView: (change, landing, yaw, recovery) => {
      const move = () => faded(() => {
        // A deferred landing may have been cancelled during the comfort fade.
        if (change() === false) return;
        stroll.stop();
        if (landing && canStand(...landing)) putHead(...landing, yaw === undefined ? undefined : yaw - 180);
      });
      if (!recovery) return move();
      // Terrain arrives asynchronously. Keep room arrivals on the same safe
      // formation and wait for the Airlock to finish before moving the rig.
      arrivalPlaces.splice(0, arrivalPlaces.length, ...entryPlaces(recovery, ENTRY_PLACES_ROOMS));
      pendingLanding = move;
    },
    scene,
    talk(t) {
      const talk = addTalk(controls, {
        who: t.who,
        name: t.name,
        conversation: t.conversation,
        ...(t.frameReplies ? { frameReplies: true } : {}),
        ...(t.says ? { says: t.says } : {}),
        ...(t.show ? { show: t.show } : {}),
        ...(t.face ? { face: t.face } : {}),
        ...(t.voice
          ? {
              voice: worldVoice().then((v) => {
                if (t.voice !== true) v.give(t.name, t.voice!);
                return v;
              }),
            }
          : {}),
        // One story for each world, in the visitor's own saves: the save is theirs, so `visitor` isn't part of it.
        host: { ...t.host, world: cfg.site, visitor: "visitor", store: t.store ?? (stories ??= savedStories(worldSaves())) },
        camera,
        parent: scene,
        presenting: () => renderer.xr.isPresenting,
      });
      const dispose = talk.dispose;
      talk.dispose = () => {
        if (!talks.delete(talk)) return;
        talkFaces.delete(talk);
        dispose();
      };
      talks.add(talk);
      if (t.face) talkFaces.set(talk, t.face);
      return talk;
    },
    solid: (footprint) => solids.add(footprint),
    seat: (seat, options) => addSeat(seat, options),
    bench(at, options = {}) {
      const b = builderBuilt ? new MeshBuilder() : builder;
      if (builderBuilt) b.tone = builder.tone;
      const made = addBench(b.at(at, options.facing ?? 0), soft, options.length !== undefined ? { length: options.length } : {});
      if (builderBuilt) scene.add(b.build(alloy()));
      solids.add(made.footprint);
      addSeat(made.seat, { ...(options.says !== undefined ? { says: options.says } : {}), ...(options.onSit ? { onSit: options.onSit } : {}), ...(options.onStand ? { onStand: options.onStand } : {}) });
      return made;
    },
    captions: (performer, options = {}) => new Captions(performer, document.body, { ...options, sounds }),
    accent,
    builder,
    soft,
    head,
    controls,
    alloy,
    acoustics(acoustics) {
      sounds.setAcoustics(acoustics);
    },
    audio: { context: sounds.context, music: sounds.input("music"), effects: sounds.input("effects"),
      get voices() { return sounds.input("voices"); },
      canSpeak: () => !sounds.levels.off && sounds.levels.voices > 0,
    },
    nextMusic: () => sounds.nextPiece(),
    stopPlaylist: () => sounds.stopPlaylist?.(),
    holdMusicBack: (reason) => sounds.holdBack(reason),
    jukeboxChannel,
    others: () => othersNow(),
    warn(text){
      warning=true;
      try{controls.say(text)}finally{warning=false}
      sounds.play("error");
    },
    sound(cue) {
      sounds.play(cue);
      state.sounded = [...((state.sounded as string[] | undefined) ?? []), cue].slice(-12);
    },
    sign(heading, text, at, width = 1.8) {
      const sprite = textSprite([heading, ...wrap(text, 38)].join("\n"), cfg.palette.text, width);
      sprite.position.set(...at);
      sprite.name = "nswp-sign";
      scene.add(sprite);
      signs.push(sprite);
      return sprite;
    },
    cullByBox(object, box) {
      culledByBox.push({ object, box: box.clone() });
    },
    glowWalls(options) {
      const made = createGlowWalls({ ...options, motion: () => controls.theme.motion });
      scene.add(made.group);
      glowWalls.add(made);
      const dispose = made.dispose;
      made.dispose = () => {
        glowWalls.delete(made);
        dispose();
      };
      return made;
    },
    halo(at, size = 1.5) {
      const halo = createHalo(accent, size);
      halo.position.set(...at);
      scene.add(halo);
      return halo;
    },
    pause: pauseForStars,
    stands: partsStand,
    drawnWith: { renderer, camera, foreground: () => [rig, xrConsole.group] },
    note(key, value) {
      state[key] = value;
    },
    scores,
    achievements,
    play: worldsPlay,
    itemUsesPress: () => !!playNow?.does?.use,
    grabbable: toHold.grabbable,
    letGo: toHold.letGo,
    readable(object) {
      readables.add(object);
      return () => void readables.delete(object);
    },
    panel(content, place) {
      let hung: { close(): void } | undefined, gone = false;
      const hang = () => {
        if (!gone) hung = panels!.open(content, { ...(place ? { place } : {}), keep: false });
      };
      if (panels) hang();
      else toHang.push(hang);
      return () => {
        if (gone) return;
        gone = true;
        hung?.close();
      };
    },
    offerItem: (thing, item) => offerItem(thing, item),
    layItem: (place, item, opts) => laidItems.lay(place, item, opts),
    say: (name, value, options) => presenceNow?.say(name, value, options) ?? false,
    heard: (name, fn) => {
      if (presenceNow) return presenceNow.heard(name, fn);
      // Asked while the world builds, before the room's presence is made: taken up as it is.
      const later: { name: string; fn: typeof fn; stop?: () => void; gone?: boolean } = { name, fn };
      heardLater.push(later);
      return () => {
        later.gone = true;
        later.stop?.();
      };
    },
    useHall: (hall, opts = {}) => {
      const h = { hall, ...(opts.section !== undefined ? { section: opts.section } : {}) };
      halls.push(h);
      followLater?.(h);
    },
  };
  await pauseForStars();
  const building = cfg.build(kit);
  const handle = (building instanceof Promise ? await building : building) ?? {};
  await pauseForStars();
  {
    const built = builder.build(alloy());
    if (cfg.cutAcross === undefined) scene.add(built);
    else {
      // Cut across the hall: the far piece drawn only while some of it is in view.
      const { near, beyond } = cutAcross(built.geometry, cfg.cutAcross);
      built.geometry.dispose();
      const far = new THREE.Mesh(beyond, built.material);
      scene.add(new THREE.Mesh(near, built.material), far);
      if (beyond.boundingBox) kit.cullByBox(far, beyond.boundingBox);
    }
  }
  builderBuilt = true;

  // What this place is for, where a visitor first looks: ahead and a little to the left.
  const yawAxis = new THREE.Vector3(0, 1, 0);
  // Hung further off, it is made larger, so it reads the same from where a visitor arrives.
  const away = cfg.welcome ? hypot(cfg.welcome[0] - spawn.position[0], cfg.welcome[2] - spawn.position[2]) : 0;
  const welcome = kit.sign(cfg.title, cfg.purpose, [0, 0, 0], Math.max(2.1, away * 0.36));
  if (cfg.welcome) welcome.position.set(...cfg.welcome);

  // ------------------------------------------------------------- the doors
  // The standard doorway, with the destination's preview inside it when this
  // site mirrors one. The preview is fetched from this site, never from the
  // destination, and checked against its hash before it is shown (spec §5.8).
  const gates: { gate: PortalGate; door: Door; destination: PortalDestination; place: Place; window: THREE.Mesh | null }[] = [];
  for (const door of cfg.doors) {
    const place = places[door.to];
    if (!place) throw new Error(`${cfg.site}: no world called "${door.to}" in sites.json`);
    const destination: PortalDestination = {
      naddr: encodeNaddr({ kind: WORLD_KIND, pubkey: sites.publisher, identifier: place.d, relays: sites.relays.slice(0, 2) }),
      url: place.url,
      entryPoint: "main-entrance",
    };
    const offered = worldOffers({ modes: place.modes ?? [], capabilities: place.capabilities ?? [], ...(isItemsRule(place.items) ? { items: place.items } : {}) });
    const gate = createPortalGate(destination, { label: door.label, category: place.category ?? null, color: accent, textColor: cfg.palette.text, offers: offered });
    gate.group.position.set(...door.position);
    if (door.rotation === undefined) gate.group.lookAt(spawn.position[0], door.position[1], spawn.position[2]);
    else gate.group.rotation.y = THREE.MathUtils.degToRad(door.rotation);
    scene.add(gate.group);
    const entry = { gate, door, destination, place, window: null as THREE.Mesh | null };
    gates.push(entry);
    const hash = (previews as Record<string, { sha256: string } | undefined>)[door.to]?.sha256;
    if (hash) {
      void (async () => {
        try {
          const res = await fetch(`/previews/${hash}.webp`);
          if (!res.ok) return;
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (!checkPreviewBytes({ url: res.url, type: "pano", sha256: hash }, bytes).ok) return;
          // Decoded off the page's thread, and uploaded as it is (`decodePanorama`): an <img> is decoded again at upload.
          const texture = await decodePanorama(bytes);
          // On a surface of water, still where the visitor turned Motion off.
          entry.window = gate.showThrough(texture, { motion: () => controls.theme.motion });
          // Its light in its own picture's colour (docs/plans/door-glow-from-its-picture.md), unless the world keeps its own.
          const average = cfg.doorGlow === "accent" ? null : pictureAverage(texture.image as CanvasImageSource);
          const glow = average ? doorGlowOf(average) : null;
          if (glow) gate.setGlow(glow, { fade: controls.theme.motion ? DOOR_GLOW_FADE_S : 0 });
          state.previews = ((state.previews as number | undefined) ?? 0) + 1;
        } catch {
          /* the doorway keeps its field of light */
        }
      })();
    }
  }
  await pauseForStars();
  // A world that names no spot for its welcome sign has it hung at the first of a few, ahead of where a visitor
  // arrives, that covers no door's name and no other sign as they see it from there. Read whole, with what is next
  // to read beside it. Where every spot covers something, the one that covers least.
  if (!cfg.welcome) {
    const eye = new THREE.Vector3(...spawn.position).add(camera.position);
    scene.updateMatrixWorld(true);
    const seen = (sprite: THREE.Object3D) => {
      const at = sprite.getWorldPosition(new THREE.Vector3());
      const size = sprite.getWorldScale(new THREE.Vector3());
      const d = at.sub(eye).applyAxisAngle(yawAxis, -rig.rotation.y);
      const far = d.length();
      return { yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, hypot(d.x, d.z)), w: Math.atan(size.x / 2 / far), h: Math.atan(size.y / 2 / far), ahead: -d.z > 0 };
    };
    const others: ReturnType<typeof seen>[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Sprite && o !== welcome && o.visible) others.push(seen(o));
    });
    // A little room round each, so two signs are never read as one.
    const GAP = 0.02;
    const covered = () => {
      const w = seen(welcome);
      let most = 0;
      for (const o of others) {
        if (!o.ahead) continue;
        const across = Math.min(w.yaw + w.w, o.yaw + o.w + GAP) - Math.max(w.yaw - w.w, o.yaw - o.w - GAP);
        const up = Math.min(w.pitch + w.h, o.pitch + o.h + GAP) - Math.max(w.pitch - w.h, o.pitch - o.h - GAP);
        if (across > 0 && up > 0) most = Math.max(most, (across * up) / (4 * o.w * o.h));
      }
      return most;
    };
    let best: { spot: V3; covers: number } | null = null;
    for (const spot of WELCOME_SPOTS) {
      welcome.position.set(...spawn.position).add(new THREE.Vector3(...spot).applyAxisAngle(yawAxis, rig.rotation.y));
      welcome.updateMatrixWorld(true);
      const covers = covered();
      if (!best || covers < best.covers) best = { spot, covers };
      if (covers === 0) break;
    }
    welcome.position.set(...spawn.position).add(new THREE.Vector3(...best!.spot).applyAxisAngle(yawAxis, rig.rotation.y));
  }
  hooks.doors = () =>
    gates.map((g) => ({
      label: g.door.label,
      to: g.door.to,
      url: g.place.url,
      position: g.gate.group.position.toArray(),
      // Where it stands in the world and which way it faces (its yaw, radians): for a trial to stand someone at it.
      at: g.gate.group.getWorldPosition(new THREE.Vector3()).toArray(),
      turn: new THREE.Euler().setFromQuaternion(g.gate.group.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y,
    }));
  hooks.windows = () => gates.map((g) => g.window);
  /** The main place's door, where the kit placed one: its middle and the floor 1.5 m before it, on the screen now. */
  hooks.mainDoorView = () => {
    if (!mainDoorGate) return null;
    const g = mainDoorGate.group;
    const at = g.getWorldPosition(new THREE.Vector3());
    const front = at.clone().add(g.getWorldDirection(new THREE.Vector3()).multiplyScalar(1.5));
    const screen = (v: THREE.Vector3) => {
      const p = v.clone().project(camera);
      return { x: Math.round(((p.x + 1) / 2) * innerWidth), y: Math.round(((1 - p.y) / 2) * innerHeight), ahead: p.z < 1 };
    };
    // What it costs to draw, as it is: the meshes it draws and their triangles.
    let draws = 0;
    let triangles = 0;
    g.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh && !(o as THREE.Sprite).isSprite) return;
      const material = m.material as THREE.Material | THREE.Material[];
      if (Array.isArray(material) ? !material.some((x) => x.visible) : !material.visible) return;
      draws++;
      const geo = m.geometry;
      triangles += (geo.index ? geo.index.count : (geo.getAttribute("position")?.count ?? 0)) / 3;
    });
    // What stands between the eyes and its face, as drawn: rays from where the camera is to nine points across its
    // opening, each naming the first thing it meets before the door (a plinth, a lamp, a table, a world's sign), if any.
    // Glows (added light), what isn't drawn, the visitor's own rig (camera, hands), and other floating words (names over
    // people, who move) don't count. For the trial's "nothing between".
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    ray.camera = camera;
    const mine = (o: THREE.Object3D) => {
      for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === g || x === camera.parent) return true;
      return false;
    };
    const drawn = (o: THREE.Object3D) => {
      for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      const ms = m === undefined ? [] : Array.isArray(m) ? m : [m];
      // A sky is a sphere seen from inside (BackSide), drawn far off by its shader but a metre round as a ray finds it.
      return ms.some((x) => x.visible && x.side !== THREE.BackSide && x.blending !== THREE.AdditiveBlending && !(x.transparent && x.opacity < 0.3));
    };
    const between = new Set<string>();
    for (const across of [-0.6, 0, 0.6])
      for (const up of [0.5, 1.3, 2.2]) {
        const to = g.localToWorld(new THREE.Vector3(across, up, 0.05));
        const way = to.clone().sub(eye);
        ray.set(eye, way.clone().normalize());
        ray.far = way.length();
        const hit = ray
          .intersectObjects(scene.children, true)
          .find((h) => ((h.object as THREE.Mesh).isMesh || h.object.name === "nswp-sign") && !mine(h.object) && drawn(h.object));
        if (!hit) continue;
        // What it is, by the names up its parents (a world's pieces, the kit's), for whoever reads the trial.
        const chain: string[] = [];
        for (let x: THREE.Object3D | null = hit.object; x && x !== scene; x = x.parent) chain.push(x.name || x.type);
        between.add(`${chain.join(" < ")} at ${hit.point.x.toFixed(1)}, ${hit.point.y.toFixed(1)}, ${hit.point.z.toFixed(1)}`);
      }
    // How much of the world's welcome sign it hides from the eyes: of nine points across the sign, how many a ray from the
    // eyes meets the door (its frame, its glow, its own sign) on the way to. For the trial's "hides not the welcome".
    let welcomeHidden = 0;
    welcome.updateMatrixWorld(true);
    const ws = welcome.getWorldScale(new THREE.Vector3());
    const wa = welcome.getWorldPosition(new THREE.Vector3());
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    for (const across of [-0.4, 0, 0.4])
      for (const up of [-0.35, 0, 0.35]) {
        const to = wa.clone().addScaledVector(right, across * ws.x).add(new THREE.Vector3(0, up * ws.y, 0));
        const way = to.clone().sub(eye);
        ray.set(eye, way.clone().normalize());
        ray.far = way.length();
        if (ray.intersectObject(g, true).some((h) => drawn(h.object))) welcomeHidden++;
      }
    return { at: [at.x, at.z], mid: screen(at.clone().setY(at.y + 1.3)), front: screen(front), draws, triangles, between: [...between], welcomeHidden };
  };
  hooks.rippleDoor = (i, at, strength) => {
    const w = gates[i]?.window;
    if (w) ripplePortal(w, new THREE.Vector3(...at), strength);
  };
  // The tiles beside each door, for automation: what each says, and where it is on the screen just now.
  hooks.offers = () =>
    gates.map((g) => ({
      label: g.door.label,
      tiles: g.gate.offers.targets.map((tile) => {
        const offer = g.gate.offers.offerOf(tile)!;
        const at = tile.getWorldPosition(new THREE.Vector3()).project(camera);
        const where = tile.getWorldPosition(new THREE.Vector3()).toArray();
        return { id: offer.id, on: offer.on, words: offer.words, where, screen: [Math.round(((at.x + 1) / 2) * innerWidth), Math.round(((1 - at.y) / 2) * innerHeight)], ahead: at.z < 1 };
      }),
    }));

  // ------------------------------------------------------------- leaving
  // Whether the visitor is in the room here, and heard: it goes with them, so the next place needn't ask again.
  let travelling = (): { joined: boolean; mic: boolean; blocked: string[] } => ({ joined: false, mic: false, blocked: [] });
  let movingNow = (): "intense" | "casual" => "casual";
  /**
   * Through a door. Chosen from where they stand (a click, a trigger, the menu), the crossing's room comes up round
   * them first, naming where the door says it leads. Walked into, there is nothing to bring up: they are already
   * going through it, so they go. Either way their Airlock shows the real address next, and the room they step out
   * of at the other end is the same.
   */
  /**
   * The doorway they went into, while the page waits on the browser to take them through it. Let go of when the door
   * didn't open (`stayed`: a step back out of it, and a line where there is something to tell them), or, walked into, once they walk away from it:
   * never a door that stays dead for the rest of a visit (docs/backlog/door-didnt-open.md).
   */
  let waitingOn: THREE.Object3D | null = null;
  /** The door being taken, for `onLeave`: told once the page really goes, and forgotten where they stay after all. */
  let headedTo: string | null = null;
  if (cfg.onLeave) addEventListener("pagehide", () => {
    if (headedTo) cfg.onLeave!(headedTo);
    headedTo = null;
  });
  /** Which side of it they came from (`fromDoorway` as they went in): the side they are put back on. */
  let cameFrom = 1;
  // It takes where they were and where they are now as one step. Whatever puts them somewhere else in one go calls
  // `doorWalk.reset()` as it does: else a doorway on the way there is walked through, and a door whose front they were
  // put before from behind it stays dead (the dev world, 2026-12-28).
  const doorWalk = createPortalWalk();
  /** Frames in which the headset itself still puts the visitor somewhere: VR begins or ends, or they recentered it. */
  let putByHeadset = 0;
  let attempt = 0, legacyWalk = false;
  const waitOn = (door: THREE.Object3D, contact?: Contact) => {
    waitingOn = door;
    cameFrom = contact?.side ?? fromDoorway(door, camera.getWorldPosition(new THREE.Vector3()));
    const id = ++attempt;
    return {
      stayed: (why: StayedWhy) => { if (attempt === id) letGo(why); },
      unanswered: () => { if (attempt === id && state.left === "walked") legacyWalk = true; },
    };
  };
  /** Let them go on. `why` the door stayed shut, or null where they walked away from it; `link`: they went by one. */
  const letGo = (why: StayedWhy | null, link = false) => {
    const door = waitingOn;
    if (!state.leaving) return;
    attempt++;
    headedTo = null;
    legacyWalk = false;
    doorWalk.reset();
    crossing.preview({ cover:false });
    waitingOn = null;
    state.leaving = false;
    document.body.classList.remove("leaving");
    if (crossing.state === "leaving" || crossing.state === "shut") crossing.dismiss();
    if (!why) return;
    if (door) stepOutOfDoor(door, rig, camera, cameFrom);
    // Nothing is said to someone who chose to stay, or whom their browser has told already.
    const line = stayedLine(why, link ? "link" : door ? "door" : "row");
    if (line) controls.say(line);
  };
  const go = async (i: number, how: "chosen" | "walked" = "chosen", contact?: Contact) => {
    if (!allStand) await allThere;
    if (i >= gates.length) return goHall(hallGates[i - gates.length], how, contact);
    const g = gates[i];
    if (!g || state.leaving) return;
    state.leaving = true;
    state.left = how;
    if (wormhole && how === "walked") crossing.coverNow();
    stroll.stop();
    sounds.play("cross");
    // The door's water ripples where they cross: from the point of it nearest them.
    if (g.window) ripplePortal(g.window, camera.getWorldPosition(new THREE.Vector3()));
    // What they hold that isn't in their bag stays here: said as they go, so it isn't a surprise on the other side.
    const left = bagging.leftBehind();
    if (left) controls.say(left);
    if (how === "chosen") await crossing.leave({ title: g.door.label, address: host(g.place.url) });
    document.body.classList.add("leaving");
    headedTo = g.door.to;
    const watcher = waitOn(g.gate.group, contact);
    // What the door shows of where it leads, for a browser that takes doors itself (`doorCard`): its sign, and the
    // place's picture this site was given (sites.json's previews), by its hash.
    const hash = (previews as Record<string, { sha256: string } | undefined>)[g.door.to]?.sha256;
    const card = doorCard({ title: g.door.label, ...(hash ? { image: { url: new URL(`/previews/${hash}.webp`, location.href).href, sha256: hash } } : {}) });
    await portal.go(g.destination, { xrSession: renderer.xr.getSession(), ...travelling(), moving: movingNow(), ...watcher, card }).catch((error) => watcher.stayed(whyStayed(error)));
  };
  /** Through a hall's doorway: as through one of this world's own, named as its sign names it. */
  const goHall = async (gate: PortalGate | undefined, how: "chosen" | "walked" = "chosen", contact?: Contact, listed?: HallDoor) => {
    // The door to the main place goes as the Travel tab's first row does.
    if (gate && gate === mainDoorGate) return goMain(how, contact);
    const door = listed ?? (gate ? hallOfGate.get(gate)?.doorOf(gate) : null);
    if (!door || state.leaving) return;
    state.leaving = true;
    state.left = how;
    if (wormhole && how === "walked") crossing.coverNow();
    stroll.stop();
    sounds.play("cross");
    const left = bagging.leftBehind();
    if (left) controls.say(left);
    if (how === "chosen") await crossing.leave({ title: door.label, address: door.destination.url ? host(door.destination.url) : "a world on Nostr" });
    document.body.classList.add("leaving");
    headedTo = "elsewhere";
    const id = attempt + 1;
    const watcher = gate ? waitOn(gate.group, contact) : { stayed: (why: StayedWhy) => { if (attempt === id) letGo(why); } };
    if (!gate) attempt = id;
    let to: PortalDestination | null = gate?.destination ?? door.destination;
    if (cfg.openDoor) {
      try {
        to = cfg.openDoor(door, renderer.xr.isPresenting);
      } catch (error) {
        return watcher.stayed(whyStayed(error));
      }
      if (!to) return;
    }
    // A hall's door: its sign, the summary of its announcement where the kit checked it names this place, its picture,
    // and the announcement itself, for the browser to verify against the place's own site.
    const card = doorCard({ title: door.label, summary: checkHallDoor(door).world?.summary, image: door.picture, announcement: door.announcement });
    await portal.go(to, { xrSession: renderer.xr.getSession(), ...travelling(), moving: movingNow(), ...watcher, card }).catch((error) => watcher.stayed(whyStayed(error)));
  };
  kit.takeDoor = (door) => void goHall(undefined, "chosen", undefined, door);
  const direct = (go: (stayed: (why: StayedWhy) => void) => Promise<boolean>) => {
    const id = ++attempt;
    const stayed = (why: StayedWhy) => { if (id===attempt) letGo(why); };
    return go(stayed).then(went => { if (!went) stayed("failed"); }, (error) => stayed(whyStayed(error)));
  };
  const goHome = async () => {
    const back = arrival.returnAirlock();
    if (!back || state.leaving) return;
    state.leaving = true;
    sounds.play("cross");
    const left = bagging.leftBehind();
    if (left) controls.say(left);
    await crossing.leave({ title: "home", address: new URL(back).host });
    document.body.classList.add("leaving");
    await direct((stayed) => portal.home({ xrSession: renderer.xr.getSession(), ...travelling(), moving: movingNow(), stayed }));
  };
  // The visitor's client's main place (protocol/03-arrival.md, "The main place"): the first row of the Travel tab and of
  // the bar, ahead of Home (the owner, 2026-12-03: "all travel tab UIs need to have it as the top link"). Going shows
  // where it leads as Home's crossing does: its title and its address's host, so a title can't hide where it goes.
  const mainPlace = arrival.mainPlace();
  const goMain = async (how: "chosen" | "walked" = "chosen", contact?: Contact) => {
    if (!allStand) await allThere;
    if (!mainPlace || state.leaving) return;
    state.leaving = true;
    state.left = how;
    stroll.stop();
    if (how === "walked" && mainDoorGate) {
      waitOn(mainDoorGate.group, contact);
      if (wormhole) crossing.coverNow();
    }
    sounds.play("cross");
    const left = bagging.leftBehind();
    if (left) controls.say(left);
    if (how === "chosen" || !wormhole) await crossing.leave({ title: mainPlace.title, address: new URL(mainPlace.url).host });
    document.body.classList.add("leaving");
    headedTo = "main";
    await direct((stayed) => portal.main({ xrSession: renderer.xr.getSession(), ...travelling(), moving: movingNow(), stayed }));
  };
  /**
   * Through a link someone wrote in the room's chat (docs/backlog/vr-chat-paste-and-links.md): a door chosen for the
   * visitor by someone else, so never gone through straight. The room shuts round them naming the address's host,
   * and their Airlock shows the whole card (`ask`), whatever "Ask at each door" says: where it really leads, and
   * whether it is a world at all. A link that didn't open lets them go on, as a door does, with nothing to step out of.
   */
  const goLink = async (url: string | undefined, title = "a link from the chat", naddr?: string, entryPoint?: string) => {
    if (!allStand) await allThere;
    if (state.leaving) return;
    state.leaving = true;
    state.left = "chosen";
    stroll.stop();
    sounds.play("cross");
    const left = bagging.leftBehind();
    if (left) controls.say(left);
    await crossing.leave({ title, address: url ? host(url) : "BitPortal" });
    document.body.classList.add("leaving");
    const id = ++attempt;
    const stayed = (why: StayedWhy) => { if (id===attempt) letGo(why, true); };
    await portal.go({ ...(url ? { url } : {}), ...(naddr ? { naddr } : {}), ...(entryPoint ? { entryPoint } : {}) }, {
      xrSession: renderer.xr.getSession(),
      ...travelling(),
      moving: movingNow(),
      ask: true,
      stayed,
    }).catch((error) => stayed(whyStayed(error)));
  };
  controls.chat.onFollow((url) => void goLink(url));
  hooks.goThrough = go;
  hooks.goThroughPortal = () => go(0);

  // Every door, in the Travel tab: chosen, it shows its details and what its world offers, as the tiles beside it do,
  // and "Travel here" takes it the same way pointing at it does (door-controls.ts).
  const menuDoors: MenuDoor[] = gates.map((g, i) => ({
    id: String(i),
    title: g.door.label,
    url: g.place.url,
    // A door in a world doesn't ask whether the place's site vouches for it: the Airlock does, on the way.
    vouched: "unknown",
    offers: worldOffers({ modes: g.place.modes ?? [], capabilities: g.place.capabilities ?? [], ...(isItemsRule(g.place.items) ? { items: g.place.items } : {}) }),
  }));
  addDoorControls(controls, { doors: () => menuDoors, travel: (door) => void go(Number(door.id)) });
  if (mainPlace) {
    // Standing in it already: the same first row, as a plain line, so the order is the same everywhere.
    const here = (() => {
      try {
        const u = new URL(mainPlace.url);
        return u.origin === location.origin && u.pathname === location.pathname;
      } catch {
        return false;
      }
    })();
    controls.add(
      here
        ? { id: "main", section: "travel", kind: "line", icon: "door", label: `You are in ${mainPlace.title}`, act: () => {} }
        : { id: "main", section: "travel", icon: "door", hotbar: true, label: `Go to ${mainPlace.title}`, short: mainPlace.title, act: () => void goMain() },
    );
  }
  controls.add({
    id: "home",
    section: "travel",
    icon: "home",
    hotbar: true,
    // Home is wherever the visitor's own client starts them: its own room, or a world of theirs they chose.
    ...HOME_ROW,
    // Offered when the visitor came from a client that said where to send them back to.
    hidden: () => !arrival.returnAirlock(),
    act: () => void goHome(),
  });
  controls.addSection({
    id: "help",
    label: "Help",
    icon: "help",
    note: () => `${cfg.purpose} ${helpWords("world", !!brisk?.on)}`,
  });
  // A row to type in, and the chat panel, ask for words on the headset's own keyboard (panels, below).
  const palette = (section: string) => section === "forge" && controls.menuOf === "world" && !!handle.xrEditor?.();
  const paletteOpen = (): boolean => xrConsole.open && palette(xrConsole.section);
  // Worlds shares the wrist's slider capture. It remains modal, so a
  // press beside the panel never becomes an edit to the open landscape.
  const wristSheet = (section: string) => palette(section) ||
    (cfg.site === "forge" && section === "my-worlds" && controls.menuOf === "world" && !!handle.xrEditor?.());
  const toolActive = () => {
    const mode = handle.xrEditor?.();
    return mode === "tool" || mode === "overview";
  };
  const xrConsole: XrConsole = createConsole(controls, { renderer, rig, keepWrist: wristSheet, reading: () => [...signs, ...readables], ask: (o) => panels?.keyboard.ask(o) ?? Promise.resolve(null) });
  scene.add(xrConsole.group);
  /** "Your look"'s body beside the headset's menu, where this page offers the editor (a trial's, for now). */
  let lookBeside: LookBeside | null = null;
  hooks.console = xrConsole;

  // ------------------------------------------------------------- moving
  const [midX, midZ] = cfg.middle ?? [0, 0];
  const reach = cfg.reach ?? 14;
  /** How the doors of this arrival wait for the world. */
  let entrance: ReturnType<typeof arrivalWait> | undefined;
  /** What leads home is called here: the menu in a headset has room for the whole words, the bar on a screen for one. */
  const homeRow = () => (!arrival.returnAirlock() ? undefined : renderer.xr.isPresenting ? HOME_ROW.label : HOME_ROW.short);
  // Leaving and arriving happen in the kit's chamber: the same small room at both ends of every trip.
  // The room is drawn over everything where it stands; the visitor's own hands and console are drawn over it.
  // Its card (`crossing.ask`) is a client's Airlock's, never a world's: this page never asks with it. Its presses are
  // routed here all the same, for a client's page made from this one, and for the trial that stands in for one.
  const crossing = createCrossing({
    ...(wormhole ? { style: "wormhole" as const, showControls: () => offered || !!entrance?.late, animated: new URLSearchParams(location.search).get("crossing") === "static" ? false : undefined } : {}),
    scene, camera, accent, textColor: cfg.palette.text, motion: () => controls.theme.motion, keep: [rig, xrConsole.group], look: () => controls.theme, session: () => renderer.xr.getSession(), homeRow });
  hooks.crossing = () => crossing.state;
  // Only where a trial stands in for a client (a local host, as `trialClients`): a live page carries no hook that draws
  // a card.
  if (isLocalHost(location.hostname)) {
    // Each answer with how long after the card last came up or changed: what the guard is about, whatever the trial's
    // own round trips took.
    let answers: { answer: unknown; after: number }[] = [];
    let since = 0;
    const heard = (answer: unknown) => void answers.push({ answer, after: Math.round(performance.now() - since) });
    hooks.crossingCard = {
      ask: (card: CrossingCard) => {
        since = performance.now();
        void crossing.ask(card).then(heard);
      },
      update: (part: Partial<CrossingCard>) => {
        since = performance.now();
        crossing.update(part);
      },
      stop: (label?: string) => {
        since = performance.now();
        void crossing.stop(label).then(() => heard("stopped"));
      },
      page: (id: string | null) => crossing.page(id),
      // The room shut round them for a door, as a client does before Stop alone: its sign says where it leads.
      leave: (to: { title: string; address?: string }) => crossing.leave(to),
      dismiss: () => crossing.dismiss(),
      read: () => crossing.read(),
      whereIs: (target: string) => crossing.whereIs(target),
      cardPlace: () => crossing.cardPlace(),
      onScreen: (at: [number, number, number]): [number, number] => {
        const v = new THREE.Vector3(...at).project(camera);
        return [Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)];
      },
      answers: () => {
        const got = answers;
        answers = [];
        return got;
      },
    };
  }
  // Past a shut gate nobody may stand: everything before it is free.
  // Within reach of the place, where the world lets them; or along a hall of doors it stands, however far it runs.
  const groundAllows = (x: number, z: number) => (legacyWalk || crossing.allows(x, z)) && !pastGate(x, z) && ((hypot(x - midX, z - midZ) <= reach && (handle.canStand?.(x, z) ?? true)) || halls.some((h) => wormhole ? h.hall.canStandThrough(x, z) : h.hall.canStand(x, z)));
  // And nobody stands in a solid thing (a bench, a plinth): the keys, a tap's walk, a stick and a headset's step all
  // stop at its edge, a person's width away.
  const canStand = (x: number, z: number) => groundAllows(x, z) && !solids.blocks(x, z);
  // A thing thrown goes where the ground lets it, and over a solid thing above its height, never through it.
  const canFlyThrough = (x: number, z: number, y: number) => groundAllows(x, z) && !solids.blocks(x, z, { y, pad: 0 });
  const headAt = new THREE.Vector3();
  /** A headset's step still looking for its way along an edge: asked again each frame until it lands. */
  let landing: (() => void) | null = null;
  /**
   * A headset's step towards (x, z): there, or as near as the edge in the way brings them (the kit's `stepAlong`). Faded,
   * for someone whose `fade` is on (casual's default): it is made while the view is dark. `landed` is called there.
   */
  const stepTowards = (x: number, z: number, landed?: () => void) => {
    camera.getWorldPosition(headAt);
    const where = stepAlong(headAt.x, headAt.z, x, z, canStand);
    const [rigX, rigZ] = [rig.position.x, rig.position.z];
    const land = ([toX, toZ]: [number, number]) => {
      doorWalk.reset();
      camera.getWorldPosition(headAt);
      rig.position.x += toX - headAt.x;
      rig.position.z += toZ - headAt.z;
      landed?.();
    };
    landing = () => {
      // Moved since by something else (a stick, a turn, a door): that counts, and this step is over.
      if (rig.position.x !== rigX || rig.position.z !== rigZ) return void (landing = null);
      const at = where();
      if (!at) return;
      landing = null;
      if (input) input.jump(() => land(at));
      else land(at);
    };
    landing();
  };
  // Stepping: point at the floor and select (click, tap, trigger or pinch) to
  // stand there. A jump, not a slide, which keeps it comfortable in a headset,
  // and the only way to move for a visitor with no keyboard.
  const raycaster = new THREE.Raycaster();
  raycaster.camera = camera; // signs are sprites, which can't be tested against a ray without it
  const STEP_MAX = 5;
  // A step in a headset lands at once, and the next waits as long as running there would have taken (the kit's
  // pace): nobody covers ground faster than a run, whatever they hold or wear.
  const pace = createStepPace();
  hooks.pace = pace;
  // On a flat screen a tap is a walk at the keys' pace, to a spot a few steps off at most (the kit's stroll).
  const moveRig = (dx: number, dz: number) => {
    rig.position.x += dx;
    rig.position.z += dz;
  };
  const headFloor = (): [number, number] => {
    camera.getWorldPosition(headAt);
    return [headAt.x, headAt.z];
  };
  // The livelier way of moving at a desk, for a world that asks (nswp-sdk, brisk.ts). It has the keys' walk, the jump,
  // the crouch and the closer look while it is on; everywhere else they are the kit's usual ones.
  brisk = createBrisk({
    controls,
    dom: renderer.domElement,
    camera,
    eye: 1.6,
    asked: () => handle.feel?.() === "brisk" && !renderer.xr.isPresenting && currentForm() !== "touch" && !handle.editingCanvas?.(),
    covered: () => hud.open || !!panels?.keyboard.open || crossing.holding,
    sight: () => ({ button: !!fps?.enabled && !!presence.play?.does, up: !!presence.sighting }),
    shortcuts: () => !!handle.shortcuts?.(),
    above: () => !!handle.editingCanvas?.(),
    swims: () => !!handle.swims?.(),
    onCtrlCrouch: () => tellOfCtrlW((words) => controls.say(words)),
    // In the room between places the floor is that room's.
    ground: () => (crossing.state === "none" ? handle.ground : undefined),
    where: headFloor,
    canStand,
    move: moveRig,
    onBlocked: () => sounds.bump(),
    onJump: () => sounds.jumped(),
    onLand: () => sounds.landed(),
  });
  const stroll = createStroll({
    where: () => {
      camera.getWorldPosition(headAt);
      return [headAt.x, headAt.z];
    },
    canStand,
    move: (dx, dz) => {
      rig.position.x += dx;
      rig.position.z += dz;
    },
    onBlocked: () => sounds.bump(),
    crouched,
    pace: (running) => (brisk!.afloat ? BRISK.swim : brisk!.on ? briskPace({ sprint: running, slow: brisk!.slow }, crouched()) : undefined),
    get part() {
      return brisk!.on ? BRISK.part : undefined;
    },
  });
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const spotAt = new THREE.Vector3();
  const floorHit = new THREE.Vector3();
  const floorUnder = (): THREE.Vector3 | null => {
    if (!raycaster.ray.intersectPlane(floor, spotAt)) return null;
    floorHit.copy(spotAt);
    camera.getWorldPosition(headAt);
    const dx = spotAt.x - headAt.x;
    const dz = spotAt.z - headAt.z;
    const far = hypot(dx, dz);
    if (far < 0.3) return null;
    const most = renderer.xr.isPresenting ? STEP_MAX : TAP_REACH;
    if (far > most) spotAt.set(headAt.x + (dx / far) * most, 0, headAt.z + (dz / far) * most);
    return spotAt;
  };
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }));
  reticle.name = "nswp-floor-reticle";
  reticle.rotation.x = -Math.PI / 2;
  reticle.renderOrder = 5;
  reticle.visible = false;
  scene.add(reticle);
  /** The sky, the ground and glows (the place's environment) and the reticle are never in the way. */
  const neverInTheWay = (o: THREE.Object3D) => o === environment.group || o === reticle;
  /**
   * Whether the ray reaches the floor it was last pointed at: pointing at a thing is not pointing at the floor behind
   * it. The kit's `floorIsClear`: shown, opaque things tried by their boxes, only large ones by their triangles.
   */
  const floorIsClear = () => floorClearOf(raycaster, floorHit, scene.children, { skip: neverInTheWay });
  // The gate itself, while it is shut: a sheet of light across the way, with a bright line where it meets the floor.
  let veil: THREE.Mesh | null = null;
  const pressGate = (): void => gateRows?.press();
  if (gate && cfg.gate) {
    const at = cfg.gate.veil;
    veil = new THREE.Mesh(new THREE.PlaneGeometry(at.width, at.height ?? 4), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    veil.name = "gate";
    veil.position.set(at.position[0], at.position[1] + (at.height ?? 4) / 2, at.position[2]);
    veil.rotation.y = THREE.MathUtils.degToRad(at.rotation ?? 0);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(at.width, 0.07), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.015 - (at.height ?? 4) / 2;
    veil.add(line);
    scene.add(veil);
    const tend = () => {
      veil!.visible = !gate.open;
      state.gate = gate.info();
      // Shut with them past it (their time ran out, or they came back to where they stood): they are stood in
      // the front room again, where they arrived. Nothing is loaded again under them.
      camera.getWorldPosition(headAt);
      if (gate.state === "shut" && cfg.gate!.past(headAt.x, headAt.z)) {
        const front = cfg.entryPoints["main-entrance"]!;
        stroll.stop();
        doorWalk.reset();
        rig.position.x += front.position[0] - headAt.x;
        rig.position.z += front.position[2] - headAt.z;
        state.putBack = ((state.putBack as number | undefined) ?? 0) + 1;
      }
    };
    gate.onChange(tend);
    tend();
  }
  /** Whether what was last pointed along reaches the shut gate, near enough to press it: as near as a door. */
  const gateAimed = (): boolean => {
    const far = gateAimedFar();
    return far !== null && doorLit(far);
  };
  /** How far along what was last pointed along the shut gate is, or null where it isn't pointed at. */
  const gateAimedFar = (): number | null => {
    if (!veil?.visible) return null;
    const hit = raycaster.intersectObject(veil, false)[0];
    if (hit) noteHit(raycaster, hit);
    return hit?.distance ?? null;
  };
  // Where a press would take them, where they are going and the way there: drawn for this visitor and nobody else.
  const marks = createFloorMarks(accent);
  scene.add(marks.group);
  hooks.marks = () => marks.info();
  hooks.path = () => stroll.path.map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
  const stepTo = (spot: THREE.Vector3, seen = false) => {
    // Seated, a step anywhere stands them first (docs/plans/seats.md, part 3): the walk is theirs again after. And a
    // step of their own puts aside a walk to a seat.
    sitting.going = null;
    if (sitting.place) return sitting.standUp();
    // A press on the floor: the floor where the ray meets it must be seen, nothing in front of it. A step towards a door
    // (`seen`) was aimed at the door itself, which the ray met: the floor the ray last met says nothing of that, and was
    // often none at all (a level ray at a far door), so a trigger on a far door stepped nowhere (2026-12-16).
    if (!seen && !floorIsClear()) return;
    camera.getWorldPosition(headAt);
    // In a headset a step is a jump, which is what sits well there, at the pace of someone running: a press that
    // comes too soon does nothing, and the ring on the floor is dim until one would. On a flat screen it is
    // always a walk, on a phone as at a desk, with motion on or off: the same walk the keys make.
    if (renderer.xr.isPresenting) {
      if (!pace.take(hypot(spot.x - headAt.x, spot.z - headAt.z))) return;
      stepTowards(spot.x, spot.z);
    } else stroll.tap(floorHit.x, floorHit.z); // where they pressed: standing, a walk there; walking, the path goes on from its end
    state.steps = ((state.steps as number | undefined) ?? 0) + 1;
  };
  hooks.step = (x, z) => {
    raycaster.ray.origin.copy(camera.getWorldPosition(new THREE.Vector3()));
    raycaster.ray.direction.set(x, 0, z).sub(raycaster.ray.origin).normalize();
    const spot = floorUnder();
    if (spot) stepTo(spot);
  };

  // ------------------------------------------------------------- input
  // Every door here, by its place in one list: this world's own first, then a hall's doorways as they stand (followed
  // below). A door's number is good for the frame it was found in: a hall's come and go.
  const hallGates: PortalGate[] = [];
  /** The door to the visitor's main place, where the kit placed one (below): among `hallGates`, in no hall. */
  let mainDoorGate: PortalGate | null = null;
  /** Which hall a standing doorway is in, and so what it is. */
  const hallOfGate = new Map<PortalGate, DoorHall>();
  const allGates = (): PortalGate[] => [...gates.map((g) => g.gate), ...hallGates];
  let targets: THREE.Object3D[] = [];
  // The tiles beside each door that say what its world offers: pointed at, never pressed.
  let offerTiles: THREE.Object3D[] = [];
  let surfaces: PortalGate[] = [];
  const retarget = () => {
    surfaces = allGates();
    targets = allGates().map((gt) => gt.target);
    offerTiles = allGates().flatMap((gt) => gt.offers.targets);
  };
  retarget();
  /** The tile the ray is on, and whose door it is beside. The ray is wherever the last aim left it. */
  const offerAt = (): { door: number; offer: Offer } | null => {
    const tile = raycaster.intersectObjects(offerTiles, false)[0]?.object;
    if (!tile) return null;
    const all = allGates();
    const door = all.findIndex((gt) => gt.offers.targets.includes(tile as THREE.Mesh));
    const offer = door >= 0 ? all[door]!.offers.offerOf(tile) : null;
    return offer ? { door, offer } : null;
  };
  /** Which door a pointed-at thing is, whether or not it is near enough to choose. */
  const anyDoorAt = (object: THREE.Object3D | undefined) => allGates().findIndex((gt) => gt.target === object);
  const gateAt = new THREE.Vector3();
  /** How far the visitor is from a door, over the floor. */
  const doorFar = (i: number) => {
    camera.getWorldPosition(headAt);
    allGates()[i]!.group.getWorldPosition(gateAt);
    return floorFar(headAt, gateAt);
  };
  /**
   * Which door a pointed-at thing is, if it is near enough to choose from where they stand: within ten feet. A door
   * across the place is not lit and can't be gone through by a press, so nobody leaves by a stray click on one.
   * Walking into a doorway goes through whatever this says.
   */
  const doorAt = (object: THREE.Object3D | undefined) => {
    const i = anyDoorAt(object);
    return i >= 0 && doorLit(doorFar(i)) ? i : -1;
  };
  const pointer = new THREE.Vector2(2, 2);
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  // A drag looks round: sideways it turns them, up and down it tilts the view, within about sixty degrees, and the
  // view comes back level as they walk (stroll.ts, `createDragLook`). Moving the intense way or in a headset, the
  // view is the mouse's or the head's, and this leaves it alone.
  const dragLook = createDragLook({ rig, camera, scale: () => lookScale() * (brisk!.on ? brisk!.look : 1) });
  let moved = 0;
  let downAt = 0;
  const setPointer = (e: PointerEvent) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  // A panel taken by its bar is dragged; anything else, and the drag turns the view.
  let panelDrag = false;
  /** Whether F, or E, would use what is under the middle dot now: the same things `use` below goes by. */
  let usesTick = 0;
  let usesThing = false;
  const usesUnderDot = (): boolean => {
    pointer.set(0, 0);
    raycaster.setFromCamera(pointer, camera);
    if (panels?.pick(raycaster) || presence.personAt(raycaster)) return true;
    if (presence.play?.does?.use) return (usesThing = false);
    // Every third frame, as the floor's ring is: a big world may name hundreds of things.
    if (usesTick++ % 3 === 0) {
      const thing = meantAt();
      usesThing =
        (thing?.meaning === "take" && thing.thing.name.startsWith("nswp-laid-") && farFromThing(thing.thing) <= MEAN_REACH) ||
        (!!cameToSee && presence.holding !== cameToSee && thing?.thing.name === "nswp-item-in-reach-thing" && farFromThing(thing.thing) <= 4);
    }
    return usesThing;
  };
  /** The white dot stands aside for the sight, and for the laser's own dot, of what they hold. */
  const middleDot = (): boolean => middleDotWanted({ sighted: presence.sighting, laserDot: !!presence.play?.laserDotSeen, uses: usesUnderDot });
  // Game controls, for a visitor who turned them on: the mouse looks, keys walk, F uses. While they are on, the
  // clicks and drags below stand down.
  let fps: Fps | null = null;
  const gameControls = () => !!fps?.enabled && !renderer.xr.isPresenting;
  /** Which of the two ways the visitor is moving now, on the device they are using: it goes with them through a door. */
  movingNow = () => ((renderer.xr.isPresenting ? input?.intense : fps?.enabled) ? "intense" : "casual");
  /** Use what the middle of the view points at: a panel, or a door. Says whether there was anything to use. */
  const use = (): boolean => {
    pointer.set(0, 0);
    raycaster.setFromCamera(pointer, camera);
    const onPanel = panels?.pick(raycaster);
    // An item laid here to be picked up (`kit.layItem`), under the dot and in reach: taken, as a press takes it the
    // casual way. Not under a panel or a person, not while what they hold is used by the same press, and not by the
    // click that takes the mouse, which may be meant for nothing else: taking it signs their bag.
    const laid = onPanel || takingMouse() || presence.play?.does?.use || presence.personAt(raycaster) ? null : meantAt();
    if (laid?.meaning === "take" && laid.thing.name.startsWith("nswp-laid-") && farFromThing(laid.thing) <= MEAN_REACH) return controls.meanOn("take", laid.thing), true;
    // The kit's one rule (`pressOf`): a panel, then someone's picture over their head, and nothing else. Moving the
    // intense way, a door is gone through by walking into it and no other way.
    const press = pressOf("use", { ...(onPanel ? { panel: true } : {}), ...(presence.personAt(raycaster) ? { person: true } : {}) });
    if (press.does === "panel") return panels!.press(onPanel!), true;
    if (press.does === "person") return presence.pressAt(raycaster), true;
    // The one item they followed a link to see, under the dot and in reach: its card says to press it, so a press takes
    // it this way of moving too, from anywhere it may stand by the arrival. Not while they hold it, nor while what they hold is used by the same press;
    // nor by the click that takes the mouse, which may be meant for nothing else: taking it signs their bag.
    if (!cameToSee || takingMouse() || presence.holding === cameToSee || presence.play?.does?.use) return false;
    const meant = meantAt();
    if (!meant || meant.thing.name !== "nswp-item-in-reach-thing" || farFromThing(meant.thing) > 4) return false;
    void pressOffered(cameToSee);
    return true;
  };
  /** F, E or a click, moving the intense way. In a brisk world a click on nothing, held, looks closer. */
  const useOrLook = (by: "click" | "key") => {
    const used = use();
    if (by === "click" && !used && !takingMouse() && !presence.play?.does?.use && handle.leftFree?.() !== false) brisk!.left();
  };
  // Where this world's client draws the menu, the client asks how they move at a desk, once, and says the answer.
  fps = createFps({ freeCursor: handle.freeCursor, mayAsk: () => !above.has, dom: renderer.domElement, camera, rig, controls, hud, canStand, presenting: () => renderer.xr.isPresenting, onUse: useOrLook, onBlocked: () => sounds.bump(), arrived: context?.moving === "intense" && !context.immersive, crouched: () => crouch.down, brisk: () => (brisk!.on ? brisk : null), middleDot });
  hooks.fps = fps;
  /**
   * A thing a world said a meaning of (`controls.means`, `things`) under the pointer: the meaning, the world's words
   * for it, the thing, and where it was met. Only the things are looked at, as doors are.
   */
  const meantAt = (): { meaning: Meaning; says?: string; thing: THREE.Object3D; point: THREE.Vector3 } | null => {
    const list = controls.meantThings().filter((m): m is MeantThing & { thing: THREE.Object3D } => m.thing instanceof THREE.Object3D);
    if (!list.length) return null;
    const hit = raycaster.intersectObjects(
      list.map((m) => m.thing),
      true,
    )[0];
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
      const m = list.find((x) => x.thing === o);
      if (m) noteHit(raycaster, hit!);
      if (m) return { meaning: m.meaning, ...(m.says ? { says: m.says } : {}), thing: m.thing, point: hit!.point.clone() };
    }
    return null;
  };
  /** A meaning clicked on a thing out of reach: walked to first, then meant, if they got there. */
  let meaningAfterWalk: { meaning: Meaning; thing: THREE.Object3D } | null = null;
  const meantThingAt = new THREE.Vector3();
  const farFromThing = (thing: THREE.Object3D) => {
    thing.getWorldPosition(meantThingAt);
    camera.getWorldPosition(headAt);
    return hypot(meantThingAt.x - headAt.x, meantThingAt.z - headAt.z);
  };
  /**
   * A click, a tap or a headset's trigger on a thing: its meaning, at once where it reaches (fire reaches anywhere),
   * else walked to first. In a headset the walk is a jump, as a step is there, and it is meant on landing if they got
   * within reach. Says whether it was meant or set going.
   */
  const meanThere = (m: { meaning: Meaning; thing: THREE.Object3D }): boolean => {
    meaningAfterWalk = null;
    const far = farFromThing(m.thing);
    if (m.meaning === "fire" || far <= MEAN_REACH) return controls.meanOn(m.meaning, m.thing), true;
    // Stopped just inside the reach, facing it: the same walk a press on the floor makes. Not nearer: a thing low
    // down, close by, is under the foot of the view, where the bar is.
    const back = (MEAN_REACH * 0.9) / far;
    const x = meantThingAt.x + (headAt.x - meantThingAt.x) * back;
    const z = meantThingAt.z + (headAt.z - meantThingAt.z) * back;
    if (renderer.xr.isPresenting) {
      if (!pace.take(far - MEAN_REACH * 0.9)) return false;
      stepTowards(x, z, () => {
        if (farFromThing(m.thing) <= MEAN_REACH + 0.25) controls.meanOn(m.meaning, m.thing);
      });
      state.steps = ((state.steps as number | undefined) ?? 0) + 1;
      return true;
    }
    stroll.to(x, z);
    meaningAfterWalk = m;
    return true;
  };
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (gameControls()) return;
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    panelDrag = !renderer.xr.isPresenting && !!panels?.pointer("down", raycaster);
    dragging = !panelDrag;
    lastX = e.clientX;
    lastY = e.clientY;
    moved = 0;
    downAt = performance.now();
  });
  addEventListener("pointerup", (e) => {
    dragging = false;
    if (panelDrag) {
      panelDrag = false;
      raycaster.setFromCamera(pointer, camera);
      panels?.pointer("up", raycaster);
      return;
    }
    if (moved > 6 || renderer.xr.isPresenting || gameControls() || e.target !== renderer.domElement) return;
    // In a brisk world the right button looks closer, and never walks.
    if (brisk!.on && e.button === 2) return;
    // Any other press puts aside a meaning they were walking to give.
    meaningAfterWalk = null;
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    // What the press does is the kit's one rule (`pressOf`, @nswp/core): the same order in every world and engine.
    const onPanel = panels?.pick(raycaster);
    const meant = onPanel ? null : meantAt();
    const doorHit = anyDoorAt(raycaster.intersectObjects(targets, false)[0]?.object);
    const way: PressWay = e.pointerType === "touch" ? "touch" : "click";
    const heldMs = performance.now() - downAt;
    const hit: PressHit = {
      ...(onPanel ? { panel: true } : {}),
      ...(meant ? { meant: { meaning: meant.meaning, far: farFromThing(meant.thing) } } : {}),
      ...(presence.play?.does?.use ? { item: { heldMs } } : {}),
      ...(presence.personAt(raycaster) ? { person: true } : {}),
      ...(doorHit >= 0 ? { door: { door: doorHit, far: doorFar(doorHit) } } : {}),
      ...(gateAimedFar() !== null ? { gate: { far: gateAimedFar()! } } : {}),
      floor: true,
    };
    let press = pressOf(way, hit);
    if (press.does === "panel") return void panels!.press(onPanel!);
    // A thing the world said a meaning of: a click or a tap means it (take it, press it, fire at it), on that thing.
    if (press.does === "mean") return meanThere(meant!);
    // With something in hand that does something, a quick click is its first press, sent where they clicked. A press
    // held is still how they walk, choose someone or go through a door.
    if (press.does === "item") {
      if (itemControls?.tap(raycaster.ray, heldMs, e.pointerType)) return;
      // The thing in hand didn't take it after all: the press is what it would be with nothing in hand.
      const { item: _notTaken, ...rest } = hit;
      press = pressOf(way, rest);
    }
    if (press.does === "person") return void presence.pressAt(raycaster);
    if (press.does === "door") return void go(press.door);
    if (press.does === "gate") return pressGate();
    if (press.does === "towards-door") {
      // A door too far off to choose: a press on it is a few steps towards it, like a press on the floor in front of
      // it. By its number in every door here, a hall's included (it was this world's own list only, and a far hall
      // door's press threw).
      allGates()[press.door]!.group.getWorldPosition(gateAt);
      camera.getWorldPosition(headAt);
      return void stroll.to(...reachOf(headAt.x, headAt.z, gateAt.x, gateAt.z));
    }
    const spot = floorUnder();
    if (spot) stepTo(spot);
  });
  renderer.domElement.addEventListener("pointerleave", () => pointer.set(2, 2));
  // A wheel turned over a client's Airlock card on a flat screen scrolls it, where it is longer than it can show.
  renderer.domElement.addEventListener(
    "wheel",
    (e) => {
      if (renderer.xr.isPresenting) return;
      const at = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      raycaster.setFromCamera(at, camera);
      if (!crossing.pick(raycaster)) return;
      const px = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      if (crossing.scrollBy(px)) e.preventDefault();
    },
    { passive: false },
  );
  addEventListener("pointermove", (e) => {
    if (dragging && !renderer.xr.isPresenting) {
      dragLook.drag(e.clientX - lastX, e.clientY - lastY);
      moved += Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
    }
    if (!gameControls()) setPointer(e);
    if (panelDrag) {
      raycaster.setFromCamera(pointer, camera);
      panels?.pointer("move", raycaster);
    }
  });

  // In a headset: a `select` from any input source.
  const rotation = new THREE.Matrix4();
  /** Point the ray where this hand points. */
  const rayFrom = (source: THREE.Object3D) => {
    rotation.identity().extractRotation(source.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(source.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rotation);
  };
  /** Point the ray where this hand points, and say which door it meets first, whatever its distance (`pressOf` decides). */
  const aimDoorFrom = (source: THREE.Object3D): number => {
    rayFrom(source);
    const hit = raycaster.intersectObjects(targets, false)[0];
    if (hit) noteHit(raycaster, hit);
    return anyDoorAt(hit?.object);
  };
  /** Point the ray where this hand points, and say which door it meets near enough to choose, or -1. */
  const aimFrom = (source: THREE.Object3D): number => {
    const i = aimDoorFrom(source);
    return i >= 0 && doorLit(doorFar(i)) ? i : -1;
  };
  const controllers: THREE.Group[] = [];
  // Pointing at the kit's menus, whole (`createMenuAim`): the button a hand means, what is lit, and the short line and dot.
  const menus = createMenuAim(scene, {
    crossing,
    // Made further down: asked for as they are used.
    get console() { return xrConsole; },
    get panels() { return panels ?? undefined; },
    // A conversation's lines are found as a menu's rows are.
    own: openTalks,
    tick: (hand) => input?.pulse(hand, ...MENU_AIM.tick),
    pressed: (hand) => input?.pulse(hand, ...MENU_AIM.pressed),
  });
  const triggerDown = [false, false];
  const handSide: (XRHandedness | "")[] = ["", ""];
  /** Hands whose trigger, still down, was pressed for an editor's tool: a stroke, or a thing being moved. */
  const toolHeld = [false, false];
  const rigWas = rig.position.clone();
  let rigSpeed = 0;
  // Things with a meaning and people are looked for every third frame, in turns, as a flat pointer looks for things: a
  // big place has hundreds. In between, the dot moves over the plane each was last met on. Kept for each hand by itself,
  // and nothing here is made anew each frame.
  const keptHit = (): RayHit => ({ point: new THREE.Vector3(), facing: new THREE.Vector3() });
  const keepHit = (into: RayHit) => {
    const met = lastHit(raycaster);
    if (met) into.point.copy(met.point), into.facing.copy(met.facing);
    return into;
  };
  const metDoor = keptHit();
  const metGate = keptHit();
  const metPlane = new THREE.Plane();
  let lookTick = 0;
  const lookedFor = <T,>(look: () => T | null, turn: number) => {
    const kept = [0, 1].map(() => ({ on: null as T | null, hit: keptHit(), was: -9 }));
    return (hand: number) => {
      const k = kept[hand]!;
      if ((lookTick + hand) % 3 === turn || lookTick - k.was > 3) {
        k.was = lookTick;
        k.on = look();
        if (k.on) keepHit(k.hit);
      } else if (k.on) raycaster.ray.intersectPlane(metPlane.setFromNormalAndCoplanarPoint(k.hit.facing, k.hit.point), k.hit.point);
      return k.on ? k : null;
    };
  };
  const thingFor = lookedFor(meantAt, 0);
  const personFor = lookedFor(() => presence.personAt(raycaster), 1);
  const controllerLines: THREE.Line[] = [];
  const guides: (THREE.Line | undefined)[] = [];
  const end = new THREE.Vector3();
  const pointAtPalette = (hand: number) => {
    let guide = guides[hand];
    const tracking = !!guide?.visible;
    if (guide) guide.visible = false;
    const sheet = xrConsole.guideSheet?.(hand);
    if (!sheet) return;
    if (!paletteRay(raycaster.ray, sheet.surface, end, tracking, sheet.layout)) return;
    if (!guide) {
      guide = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({ transparent: true, opacity: .92, fog: false, depthTest: false, depthWrite: false }),
      );
      guide.name = "forge-palette-ray";
      guide.renderOrder = 33;
      guide.frustumCulled = false;
      guides[hand] = guide;
      scene.add(guide);
    }
    const pos = guide.geometry.getAttribute("position");
    const start = raycaster.ray.origin;
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, end.x, end.y, end.z);
    pos.needsUpdate = true;
    guide.visible = true;
  };
  /** What hand `i`'s trigger would meet, for `pressOf`: the press itself and the line that shows it ask the same. */
  const triggerHit = (i: number, panel: boolean, meant: ReturnType<typeof meantAt>, person: boolean, doorHit: number): PressHit => {
    const gate = gateAimedFar();
    return {
      ...(panel ? { panel: true } : {}),
      ...(meant ? { meant: { meaning: meant.meaning, far: farFromThing(meant.thing) } } : {}),
      ...(presence.play?.does?.use ? { item: { hand: i === presence.holdingHand } } : {}),
      ...(person ? { person: true } : {}),
      ...(doorHit >= 0 ? { door: { door: doorHit, far: doorFar(doorHit) } } : {}),
      ...(gate !== null ? { gate: { far: gate } } : {}),
      floor: true,
    };
  };
  // Capture one slider and its world-space axis on trigger down. Turning the
  // pointer cannot steer this drag or press a different control on release.
  type Grab = NonNullable<ReturnType<NonNullable<XrConsole["grabSlider"]>>>;
  let sliderDrag: { slot: number; pose: THREE.Object3D; start: THREE.Vector3; grab: Grab; number?: ReturnType<NonNullable<WorldHandle["xrNumber"]>>; last: number; next: number } | undefined;
  const delta = new THREE.Vector3();
  const slide = (release = false) => {
    const drag = sliderDrag;
    if (!drag) return;
    const lost = !renderer.xr.isPresenting || !drag.pose.visible || crossing.state !== "none" ||
        !xrConsole.open || !wristSheet(xrConsole.section) || panels?.keyboard.open || panels?.library.showing;
    if (drag.number) {
      if (release || lost) sliderDrag = undefined;
      const meters = lost ? 0 : drag.pose.getWorldPosition(delta).sub(drag.start).dot(drag.grab.direction);
      if (drag.number(meters, lost ? "cancel" : release ? "release" : "drag"))
        xrConsole.press("sheet:act:" + drag.grab.id + "-exact");
      return;
    }
    if (release || lost) {
      sliderDrag = undefined;
      if (!release) return;
    }
    const now = performance.now();
    if (!release && now < drag.next) return;
    const { pose, start, grab } = drag;
    const distance = pose.getWorldPosition(delta).sub(start).dot(grab.direction);
    const value = Math.round(grab.max * THREE.MathUtils.clamp(grab.at + distance / Math.max(.10, grab.width), 0, 1));
    if (value === drag.last) return;
    drag.next = now + 60; // Limit expensive brush rebuilds, always flush the final position.
    drag.last = value;
    controls.run(grab.id, String(value));
  };
  // Which hand pointing follows when both point (`createLeadHand`): the one that last pressed, or moved of itself.
  const leadHand = createLeadHand();
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -5)]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
    );
    line.name = "nswp-controller-ray";
    line.visible = VISITOR_DEFAULTS.handPointers;
    controllerLines.push(line);
    c.add(line);
    c.addEventListener("connected", (e) => (handSide[i] = e.data.handedness));
    c.addEventListener("disconnected", () => (handSide[i] = ""));
    let capture: "ui" | "tool" | "slider" | undefined;
    // A trigger pressed on a client's Airlock card may drag what scrolls on it, until it is let go.
    c.addEventListener("selectstart", () => {
      // The hand that presses leads: what is lit is what it points at (`createLeadHand`).
      leadHand.pressed(i);
      triggerDown[i] = true;
      aimDoorFrom(c);
      crossing.dragStart(i, raycaster);
      // A key of the keyboard is typed as the trigger goes down, and that press is nobody else's (`MenuAim.down`).
      if (menus.down(raycaster, i)) {
        capture = "ui";
        toolHeld[i] = false;
        return;
      }
      // The surface under the initial press owns the gesture through release.
      capture = undefined;
      if (handle.xrEditor?.() && crossing.state === "none") {
        let hit = xrConsole.pick(raycaster);
        // A door or a thing behind the word More has this press (`menus.pick`), from its start to its release.
        if (hit === SAID_MORE && !menus.pick(raycaster)) hit = null;
        const grab = hit && !sliderDrag && !panels?.keyboard.open && xrConsole.grabSlider?.(hit);
        if (grab) {
          const grip = renderer.xr.getControllerGrip(i);
          const pose = grip.visible ? grip : c;
          capture = "slider";
          sliderDrag = { slot: i, pose, start: pose.getWorldPosition(new THREE.Vector3()), grab, number: handle.xrNumber?.(grab.id,i), last: -1, next: 0 };
          slide();
        } else if (hit || panels?.pick(raycaster)) capture = "ui";
        // Not while words are being typed: a trigger beside the keys paints and digs nothing behind them.
        else if (!panels?.keyboard.open && (toolActive() || paletteOpen())) capture = "tool";
      }
      toolHeld[i] = capture === "tool";
    });
    c.addEventListener("selectend", () => {
      triggerDown[i] = false;
      toolHeld[i] = false;
      crossing.dragEnd(i);
      menus.drop(i);
      if (sliderDrag?.slot === i) slide(true);
    });
    c.addEventListener("select", () => {
      if (input?.claimed(i)) return; // that pinch picked something up; it wasn't a press
      // A drag on the card ends as it is let go: that release is no press.
      if (crossing.dragEnd(i)) return;
      state.lastSelect = i;
      const doorHit = aimDoorFrom(c); // leaves the ray where this hand points
      if (menus.up(raycaster, i)) return;
      // What is lit is what is pressed: the same pick (`createMenuAim`), the button just beside the ray included. A
      // client's Airlock card in the chamber is in front of everything, then the keyboard, the menu and the panels.
      const on = menus.pick(raycaster);
      if (on?.of === "card") {
        if (crossing.press(on.id)) input?.pulse(i, 0.5, 30);
        return;
      }
      if (capture === "tool" || capture === "slider") return;
      const button = on?.of === "menu" ? on.id : null;
      const onPanel = on?.of === "panel" ? on.id : null;
      if (!button && !onPanel && (capture === "ui" || toolActive() || paletteOpen())) return;
      // The free hand on the front grip of what the other holds: its trigger goes round the lamp and the laser.
      if (!on && !onPanel && presence.onFront(i) && itemControls?.lamps()) return void input?.pulse(i, 0.4, 25);
      // A thing the world said a meaning of, where this hand points ("Press the bell to start"): the trigger means it,
      // as a click does.
      const meant = on ? null : meantAt();
      // The same rule as a click (`pressOf`): the console and the keyboard are a panel, and the hand that holds
      // something that does something has its trigger taken by it, on anything but a panel.
      const hit = triggerHit(i, !!on, meant, !!presence.personAt(raycaster), doorHit);
      let press = pressOf("trigger", hit);
      if (press.does === "item") {
        if (itemControls?.trigger(i)) return void input?.pulse(i, 0.4, 25);
        const { item: _notTaken, ...rest } = hit;
        press = pressOf("trigger", rest);
      }
      if (press.does === "panel" || press.does === "person" || press.does === "door" || press.does === "gate") input?.pulse(i, 0.5, 30);
      if (press.does === "mean") {
        if (meanThere(meant!)) input?.pulse(i, 0.5, 30);
      } else if (press.does === "panel") {
        menus.press(on!);
      } else if (press.does === "person") presence.pressAt(raycaster);
      else if (press.does === "door") void go(press.door);
      else if (press.does === "gate") pressGate();
      else if (press.does === "towards-door") {
        // A door too far off to choose: the step a press on the floor at its foot would make, just inside reach,
        // made the headset's way (a jump, faded for someone whose fade is on), facing as they were.
        allGates()[press.door]!.group.getWorldPosition(gateAt);
        camera.getWorldPosition(headAt);
        const back = Math.min(1, (PRESS.doorReach * 0.9) / Math.max(1e-6, floorFar(headAt, gateAt)));
        stepTo(new THREE.Vector3(gateAt.x + (headAt.x - gateAt.x) * back, 0, gateAt.z + (headAt.z - gateAt.z) * back), true);
      } else if (press.does === "floor") {
        const spot = floorUnder();
        if (spot) stepTo(spot);
      }
    });
    rig.add(c);
    controllers.push(c);
  }
  // Sticks, grips and buttons, for visitors who have them (the kit's input layer). Stepping with a stick is the
  // same step as pointing at the floor and selecting.
  input = createXrInput({
    renderer,
    scene,
    rig,
    camera,
    canStand,
    canFlyThrough,
    controls,
    // They left a headset moving the intense way: the same here.
    arrivedIntense: context?.moving === "intense" && !!context.immersive,
    accent,
    // The kit's held hands, copied beside the page at build (scripts/build-sites.mjs).
    handsAt: "/hands/kit/",
    solidHands: () => !!handle.xrEditor?.(),
    pace,
    stepFrom: (i) => {
      aimFrom(controllers[i]!);
      const spot = floorUnder();
      if (spot) stepTo(spot);
    },
    // While an item with a second press is held, B or Y on its hand is that press (Reload), and the menu is the free
    // hand's (the owner, 2026-12-01). Something held that has none (a lantern), and with the console open, either
    // hand's B or Y is the menu, as before. A world's own held thing (`presence.holdOwn`) is the same as a Bag item.
    holding: () => (presence.heldDoes?.second ? presence.holdingHand : -1),
    menuOpen: () => xrConsole.open,
    // No ring on what this hand could take while it holds an item, or while a panel or a crossing is in front.
    quiet: (slot) => presence.holdingHand === slot || !!panels?.keyboard.open || !!panels?.library.showing || crossing.state !== "none",
    onSecond: () => {
      if (presence.heldDoes?.second) presence.pressSecond();
    },
    onJump: () => { if (handle.jumpEnabled?.() !== false) jump.jump(); },
    // While a ray rests on the menu, a stick scrolls it and doesn't also walk or turn them.
    sticksTaken: () => xrConsole.scrolling || crossing.holding || handle.xrEditor?.() === "overview" || !!handle.stickBusy?.(),
  });
  toHold.begin(input);
  hooks.input = () => input!.info();
  // Panels: notes, pictures and video in frames a visitor can move about. Taken by the bar with a grip, or pressed
  // with a select like everything else.
  panels = createPanels({ scene, camera, accent, textColor: cfg.palette.text, input, session: () => renderer.xr.getSession() });
  for (const hang of toHang) hang();
  // The visitor's own panels, as in every world: a note, a picture or a video of theirs, hung where they like.
  addPanelControls(controls, panels, { presenting: () => renderer.xr.isPresenting });
  hooks.panels = panels;
  hooks.pointedAt = (slot) => {
    const door = aimFrom(controllers[slot]!);
    const key = panels?.keyboard.pick(raycaster);
    const button = key ? null : xrConsole.pick(raycaster);
    return key ?? (button ? `console:${button}` : (panels?.pick(raycaster) ?? (door >= 0 ? `door:${door}` : null)));
  };
  hooks.pointing = (slot) => {
    aimFrom(controllers[slot]!);
    const spot = floorUnder();
    return spot ? [Math.round(spot.x * 100) / 100, Math.round(spot.z * 100) / 100] : null;
  };

  // Walking into a doorway also goes through it.
  const local = new THREE.Vector3();
  const localB = new THREE.Vector3();
  /** Whether a straight walk over the floor goes through no doorway here: for a walk the kit makes, to a seat. */
  const clearOfDoors = (a: readonly [number, number], b: readonly [number, number]): boolean =>
    allGates().every((g) => {
      g.group.worldToLocal(local.set(a[0], 0, a[1]));
      g.group.worldToLocal(localB.set(b[0], 0, b[1]));
      return !throughDoorway([local.x, local.z], [localB.x, localB.z], PORTAL_WIDTH / 2);
    });
  const walkedInto = (): number => {
    const all = allGates();
    for (let i = 0; i < all.length; i++) {
      all[i]!.group.worldToLocal(local.copy(head));
      if (Math.abs(local.x) < PORTAL_WIDTH / 2 - 0.15 && local.y > 0 && local.y < PORTAL_HEIGHT && Math.abs(local.z) < 0.25) return i;
    }
    return -1;
  };

  // Without a headset: W, A, S, D, and the arrow keys. Up and down walk; left and right turn (the owner's ask of
  // 2026-11-20), so someone can get about with one hand and no mouse. A and D still step to the side.
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    if (!(e.target instanceof HTMLButtonElement)) keys.add(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  /** A key is down that walks the intense way, where all four arrows do (fps.ts, `heldKey`). */
  const walksIntense = () => ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].some((k) => keys.has(k));
  /** A touch screen's stick and buttons, made once the room's play is (touch-pad.ts); up while a place's pad is taken. */
  let touchPad: TouchPad | null = null;
  const stride = new THREE.Vector3();
  const walk = (dt: number) => {
    const forward = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const strafe = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const turn = (keys.has("ArrowLeft") ? 1 : 0) - (keys.has("ArrowRight") ? 1 : 0);
    if (turn) {
      stroll.stop(); // a walk a tap began turns them its own way
      rig.rotation.y += turn * KEY_TURN * dt;
    }
    // A touch screen's stick (touch-pad.ts): as far as it is pushed, and pushed right out, a run.
    const stick = touchPad?.up ? touchPad.stick : null;
    const pushed = !!stick && (stick.x !== 0 || stick.y !== 0);
    if (brisk!.on && !forward && !strafe) {
      // A tap's walk has them, or they come to a stop.
      if (stroll.going) brisk!.halt();
      else brisk!.walk(dt, {}, rig.rotation.y);
      return;
    }
    if (!forward && !strafe && !pushed) return;
    // A walk stands a sitter up (and is theirs once they are), and takes over from a walk to a seat.
    sitting.going = null;
    if (sitting.place) return sitting.standUp();
    stroll.stop(); // the keys take over from a walk a tap began
    if (brisk!.on) {
      const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
      return brisk!.walk(dt, { forward: forward > 0, back: forward < 0, left: strafe < 0, right: strafe > 0, sprint }, rig.rotation.y);
    }
    // Shift runs, moving the casual way as it does the intense way. Crouched, a slower walk and no run (crouch.ts).
    const pace = 2.4 * (crouch.down ? CROUCH_PACE : keys.has("ShiftLeft") || keys.has("ShiftRight") || (pushed && stick!.run) ? RUN : 1);
    if (forward || strafe) stride.set(strafe, 0, -forward).normalize();
    else stride.set(stick!.x, 0, -stick!.y).clampLength(0, 1);
    stride.multiplyScalar(pace * dt).applyAxisAngle(yawAxis, rig.rotation.y);
    // Try the whole step, then each direction alone, so a visitor slides along an edge instead of sticking to it.
    if (canStand(head.x + stride.x, head.z + stride.z)) rig.position.add(stride);
    else if (canStand(head.x + stride.x, head.z)) rig.position.x += stride.x;
    else if (canStand(head.x, head.z + stride.z)) rig.position.z += stride.z;
    else sounds.bump();
  };

  // ------------------------------------------------------------- the room
  await pauseForStars();
  // Other visitors appear only after someone presses Join (spec §9.4).
  let refreshRoom = () => {};
  let itemControls: ItemControls | null = null;
  // They are drawn to the others as they chose to arrive: wearing their look, or plain (spec §4.2).
  // An item's own logic runs here, in its locked box, where this world draws items at all.
  // Where they arrived: if they join and find themselves inside someone, the kit steps them to the first clear
  // place of the entry point they came by, once, while they are still (presence.ts, `arrival`).
  const arrivalPlaces = entryPlaces(spawn, ENTRY_PLACES_ROOMS);
  hooks.entryPlaces = () => arrivalPlaces.map((p) => ({ at: [p.position[0], p.position[2]], ok: canStand(p.position[0], p.position[2]) }));
  const stillMoving = () => {
    if (renderer.xr.isPresenting) {
      const info = input?.info();
      return !!info && (info.aiming.length > 0 || info.narrow > 0.01 || info.slots.some((sl) => hypot(sl.pad.stick[0], sl.pad.stick[1]) > 0.2));
    }
    return dragging || stroll.going || ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].some((k) => keys.has(k));
  };
  // Where a held thing sits, and what it keeps clear of (the bar, the thumb buttons, the touch pad, a client's menu
  // above), are the kit's own (held-view.ts, view-covers.ts): this page passes nothing but a trial's hold.
  /** A hold tried by a trial in place of the kit's, or null (`hooks.heldHold`). */
  let trialHold: ViewHold | null = null;
  // Paid things others hold or wear (paid-shown.ts): drawn on them only beside a proof that checks out, against the
  // services' lists of cancelled receipts, whether or not this world sells anything itself. A trial on this machine may
  // hand in the services believed and their lists (`__nswpTrial.selling`).
  const trialSelling = isLocalHost(location.hostname) ? window.__nswpTrial?.selling : undefined;
  const cancelledLists = createCancelled({ ...(trialSelling?.issuers ? { issuers: trialSelling.issuers } : {}), ...(trialSelling?.cancelled ? { source: trialSelling.cancelled } : {}) });
  const paidShown = createPaidShown({ note: (thing) => items.note(thing), cancelled: cancelledLists, ...(trialSelling?.issuers ? { issuers: trialSelling.issuers } : {}) });
  // ---- Sitting on the world's seats (docs/plans/seats.md, part 3). A press on a seat walks them to its front, from its
  // sitting side, then the view fades and they are on it, facing out; seated, the view is lower at a desk and on a phone
  // (a headset's is their own), and everyone is told they are seated. "Stand up", or any walk, stands them in front of
  // it, facing as they sat.
  /** The eye's drop while seated at a desk or on a phone: a crouch's (crouch.ts `CROUCH_DROP`). */
  const SEATED_DROP = CROUCH_DROP;
  /** How long the view takes to go dark, or come back, as they sit or stand at a desk or on a phone. */
  const SEAT_FADE_MS = 220;
  const fadeSheet = document.createElement("div");
  fadeSheet.setAttribute("aria-hidden", "true");
  Object.assign(fadeSheet.style, { position: "fixed", inset: "0", background: "#000", opacity: "0", pointerEvents: "none", transition: `opacity ${SEAT_FADE_MS}ms linear`, zIndex: "2147483000" });
  document.body.append(fadeSheet);
  /** A place change of the kit's: made while the view is dark, at a desk and on a phone as in a headset (its own fade). */
  const faded = (fn: () => void) => {
    if (renderer.xr.isPresenting) return input ? input.jump(fn) : fn();
    fadeSheet.style.opacity = "1";
    setTimeout(() => {
      fn();
      fadeSheet.style.opacity = "0";
    }, SEAT_FADE_MS);
  };
  /** Put the visitor's head at (x, z) over the floor, turned (where `facing` is given) to look that way: 0 toward +z. */
  const lookAhead = new THREE.Vector3();
  const putHead = (x: number, z: number, facing?: number) => {
    if (facing !== undefined) {
      camera.getWorldDirection(lookAhead).setY(0);
      const now = Math.atan2(-lookAhead.x, -lookAhead.z);
      rig.rotation.y += THREE.MathUtils.degToRad(facing + 180) - now;
    }
    rig.updateMatrixWorld(true);
    camera.getWorldPosition(headAt);
    doorWalk.reset();
    rig.position.x += x - headAt.x;
    rig.position.z += z - headAt.z;
  };
  const headXZ = (): [number, number] => {
    camera.getWorldPosition(headAt);
    return [headAt.x, headAt.z];
  };
  let seatDrop = 0;
  let standing = false;
  const sitOn = (place: SeatPlace) =>
    faded(() => {
      stroll.stop();
      putHead(place.at[0], place.at[2], place.facing);
      sitting.place = place;
      presence.setSeated(true);
      seatsHad.get(seats.list[place.seat]!)?.onSit?.();
      state.seated = true;
      seatRows();
    });
  /** Stood up where they sat: no fade, as in a headset where they walked off it in their own room. */
  const leftSeat = () => {
    const place = sitting.place;
    if (!place) return;
    sitting.place = null;
    presence.setSeated(false);
    state.seated = false;
    seatsHad.get(seats.list[place.seat]!)?.onStand?.();
    seatRows();
  };
  sitting.standUp = () => {
    const place = sitting.place;
    if (!place || standing) return;
    standing = true;
    faded(() => {
      standing = false;
      const [x, z] = frontOf(place);
      putHead(x, z);
      leftSeat();
    });
  };
  sitting.press = (seat) => {
    if (sitting.place) return;
    const from = headXZ();
    const place = freePlace(seats.list, presence.heads(), from, seats.list.indexOf(seat));
    if (!place) return void controls.say("Someone is sitting there.");
    // In a headset: there at once, faded, as a step there is.
    if (renderer.xr.isPresenting) return sitOn(place);
    sitting.going = { place, route: routeTo(seats.list, place, from, clearOfDoors), aim: null };
  };
  /** The free place nearest the visitor, within reach of a row: null where none is. */
  const nearFree = (): SeatPlace | null => {
    const from = headXZ();
    const p = freePlace(seats.list, presence.heads(), from);
    return p && hypot(p.at[0] - from[0], p.at[2] - from[1]) <= SEAT_NEAR_M ? p : null;
  };
  // Its row on the bar, for the keys, a reader and a headset's console: while a free seat is near, in its own words.
  // Added again as that changes, as every row that comes and goes is, so the menu is drawn again.
  let seatRowShows = false;
  const seatRows = () => controls.add({
    id: "seat-sit",
    icon: "sit",
    label: () => seatsHad.get(seats.list[nearFree()?.seat ?? -1]!)?.says ?? "Sit down",
    short: "Sit",
    hotbar: true,
    hidden: () => !!sitting.place || !nearFree(),
    act: () => {
      const p = nearFree();
      if (p) sitting.press(seats.list[p.seat]!);
    },
  },
  // And while seated, the way up leads the bar.
  { id: "seat-stand", icon: "stand", label: "Stand up", short: "Stand", hotbar: true, lead: true, hidden: () => !sitting.place, act: () => sitting.standUp() });
  hooks.addSeat = (x, z, facing, says, length) => {
    kit.bench([x, 0, z], { facing, ...(says ? { says } : {}), ...(length !== undefined ? { length } : {}) });
    return seats.list.length - 1;
  };
  hooks.voice = () => (voiceLoad ? voiceLoad.then((v) => v.status()) : Promise.resolve(null));
  hooks.addTalk = (x, z, conversation, name = "Guide", voice) => {
    // A plain figure: a body a ray can meet, standing on the floor and facing where the visitor came in.
    const who = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.6 }));
    body.position.y = 0.82;
    who.add(body);
    who.name = "nswp-trial-talker";
    who.position.set(x, floorY, z);
    scene.add(who);
    return kit.talk({ who, name, conversation, ...(voice ? { voice } : {}) });
  };
  hooks.talks = () => [...talks].map((t) => ({ ...t.describe(), speaking: typeof talkFaces.get(t)?.isSpeaking === "boolean" ? talkFaces.get(t)!.isSpeaking! : null }));
  hooks.talkLine = (i, line) => [...talks][i]?.whereIs(line) ?? null;
  hooks.seating = () => ({ place: sitting.place && { seat: sitting.place.seat, place: sitting.place.place }, going: !!sitting.going, drop: Math.round(seatDrop * 1000) / 1000 });
  /** Things for sale, to this visitor: made below, once their Bag is. */
  let selling: Selling | null = null;
  const presence = (presenceNow = createPresence({ lamps: heldLamps, ...(cfg.tracers ? { tracers: cfg.tracers } : {}), paid: paidShown, ownPaid: (item: string) => selling?.own(item) ?? null, showsBought, scene, camera, rig, renderer, controllers, floor: () => standingOn, arrival: () => ({ places: arrivalPlaces, canStand, moving: stillMoving, jump: (fn) => { const put = () => { doorWalk.reset(); fn(); }; if (input) input.jump(put); else put(); } }), seatAt: (x, z) => placesOf(seats.list).find((p) => hypot(p.at[0] - x, p.at[2] - z) <= SEAT_TAKEN_M + 0.1)?.at[1] ?? null, items, itemsRule: activeRule, itemLists, get itemScripts() { return activeRule() !== "none"; }, sounds, theme: () => ({ accent: controls.theme.accent, motion: controls.theme.motion }), labelColor: cfg.palette.text, look: () => arrival.look(), onLookChange: (fn) => arrival.onLook(fn), identity: () => hereAs(), looks: () => cfg.avatar ?? (isLocalHost(location.hostname) ? (window.__nswpTrial?.looks ?? null) : null), onChange: () => (refreshRoom(), itemControls?.refresh()), heldHold: () => trialHold, onLanded: (l) => {
    for (const fn of [...landedFns]) fn(l);
    if(cfg.localImpact && l.on==="world" && l.object && l.how==="flown" && l.by===(meNow()??"") && activeRule()!=="none")
      cfg.localImpact(l.object,new THREE.Vector3(...l.at));
  } }));
  presence.setTransit(wormhole && !!context);
  // Names a listener may be told to expect (speech.ts).
  if (panels) panels.keyboard.voice.names = [cfg.title, "BitPortal"];
  // What the world asked to be told while it was built (`kit.heard`), now that there is a presence to tell it.
  for (const h of heardLater.splice(0)) if (!h.gone) h.stop = presence.heard(h.name, h.fn);
  // A trial's: say a value, and keep what is heard of a name to read back.
  const heardLogs = new Map<string, [string, unknown][]>();
  hooks.say = (name, value) => kit.say(name, value);
  hooks.hear = (name) => {
    if (heardLogs.has(name)) return;
    const log: [string, unknown][] = [];
    heardLogs.set(name, log);
    kit.heard(name, (k, v) => void log.push([k, v]));
  };
  hooks.heardLog = (name) => [...(heardLogs.get(name) ?? [])];
  // The seats' rows, now that who is where can be asked (`presence.heads`).
  seatRows();
  playNow = presence.play;
  // The kit's own stick and buttons on a touch screen, while a place's pad is taken (controls.offer({ pad })): each
  // button its meaning, and the held item's own press where something is held.
  touchPad = createTouchPad({
    fire: (down) => {
      if (down && presence.play?.does?.use) presence.play.use();
      padMeanings(controls).give("fire", down);
    },
    reload: () => {
      if (presence.play?.does?.second) presence.play.second();
      padMeanings(controls).give("reload", true);
    },
    crouch: (down) => padMeanings(controls).give("crouch", down),
    light: () => void itemControls?.lamps(),
  });
  hooks.touchPad = () => touchPad?.info() ?? null;
  meNow = () => presence.session?.self.pubkey ?? null;
  roomNow = () => presence.session;
  othersNow = () => presence.info().flatMap(({ pubkey, head }) => (head ? [{ who: pubkey, head: head as [number, number, number] }] : []));
  // Someone else going through a door: its water ripples where they went, from the place they last sent, within
  // 1.5 m of its window (presence.ts, `onGone`). Only while in the room, never for someone blocked or not drawn.
  presence.onGone((_who, at) => {
    if (!at) return;
    for (const g of gates) {
      const w = g.window;
      if (!w) continue;
      w.geometry.computeBoundingBox();
      const box = w.geometry.boundingBox!;
      const local = w.worldToLocal(at.clone());
      const nearest = w.localToWorld(new THREE.Vector3(THREE.MathUtils.clamp(local.x, box.min.x, box.max.x), THREE.MathUtils.clamp(local.y, box.min.y, box.max.y), 0));
      if (nearest.distanceTo(at) <= 1.5) ripplePortal(w, at);
    }
  });
  await pauseForStars();
  // What someone has done here goes on their card, where this world keeps score or marks anything.
  const about = scores || achievements ? worldPersonLines({ scores, achievements }) : null;
  about?.onChange(() => refreshRoom());
  let followingTab: ReturnType<typeof addRoomControls>["following"];
  // A world not in sites.json (the Forge, which is only ever served on this machine) has no `.well-known/nswp.json`
  // of its own, and so takes no tips: not asked for a file that isn't there.
  ({ refresh: refreshRoom, travelling, following: followingTab } = addRoomControls(controls, presence, { about, ...(cfg.roomPresence === false ? { arrive: "offline" as const } : {}), onState: (room) => (state.room = room), arrived: context, panels, sounds, presenting: () => renderer.xr.isPresenting, ...(cfg.sharedMusic === false ? { sharedMusic: false } : {}), ...(cfg.site in sites.worlds ? {} : { tipsWorld: false }) }));
  // Its boards, where it keeps score: a tab of the menu, with the way to post and who else is on each.
  if (scores) {
    const scoring = addScoreControls(controls, {
      scores,
      profiles: followingTab.profiles,
      signedIn: signedInHere,
      // Someone on a board, chosen: who they are, in Following, where they can be followed or not.
      choose: (pubkey) => {
        followingTab.choose(pubkey);
        hud.setOpen(true, "following");
      },
    });
    if (signerNamed()) worldSigner().onChange(() => scoring.refresh());
  }
  // What the people this visitor follows thought of the places these doors lead to, on each door's sign
  // (protocol/13-ratings.md). Their own rating always counts; the people they follow do where they have let this
  // world see who that is. Asked of relays by world. For a guest nothing is asked or shown.
  const coordinateOf = (place: Place) => `${WORLD_KIND}:${sites.publisher}:${place.d}`;
  const doorRatings = createDoorRatings({
    doors: gates.map((g) => ({ world: coordinateOf(g.place), url: g.place.url })),
    me: () => (signedInHere() ? worldSigner().pubkey : null),
    counted: () => (signedInHere() && worldSigner().more.includes("follows") ? worldPeople().follows() : null),
  });
  const paintRatings = () => {
    for (const g of gates) g.gate.setRating(doorRatings.mark(coordinateOf(g.place)));
    // For tests: what each door's sign says of its place.
    state.rated = Object.fromEntries(gates.map((g) => [g.door.to, doorRatings.mark(coordinateOf(g.place))]));
  };
  doorRatings.onChange(paintRatings);
  // The halls of doors this world stands (`kit.useHall`): followed, their doorways walked into, aimed at and listed
  // as this world's own are, with what is said of each place only what the kit checked (follow-hall.ts).
  const follow = (h: { hall: DoorHall; section?: string | false }) =>
    followHall(h.hall, {
      add: (gt) => {
        hallGates.push(gt);
        hallOfGate.set(gt, h.hall);
        retarget();
      },
      drop: (gt) => {
        const k = hallGates.indexOf(gt);
        if (k >= 0) hallGates.splice(k, 1);
        hallOfGate.delete(gt);
        retarget();
      },
      travel: (gt) => void goHall(gt),
      // A world that lists its doors itself: these rows go to a menu nobody draws.
      controls: h.section === false ? createControls({ title: cfg.title, address: location.host }) : controls,
      ...(h.section ? { section: h.section } : {}),
      ratings: {
        me: () => (signedInHere() ? worldSigner().pubkey : null),
        counted: () => (signedInHere() && worldSigner().more.includes("follows") ? worldPeople().follows() : null),
      },
    });
  for (const h of halls) follow(h);
  followLater = follow;
  // The door to the visitor's main place (Cyberspace, under BitPortal), placed by the kit where the world placed none
  // (docs/backlog/the-cyberspace-door.md, State 2026-12-15): near where they arrive and in sight, on clear floor, clear
  // of this world's own doors (`mainDoorSpot`). It is the kit's main door by itself (taller, the warm neon, hyperspace
  // inside). Walked into, pointed at and pressed as any door here; it goes as the Travel tab's first row does.
  // Where the view across the floor is open, for the main door's sight line from the arrival: floor, no solid itself
  // (the room a visitor keeps round one is for walking, not seeing), and no sign of the world's low enough to cover a
  // door hanging there: within half its width of where it hangs (it turns to face whoever looks, so any way), a little
  // more. A sign over the door's top (3 m) doesn't count. (The Gallery, 2026-12-16: an exhibit's sign across its
  // opening looked as wrong as the plinth had.)
  const canSee = (x: number, z: number) =>
    groundAllows(x, z) &&
    !solids.blocks(x, z, { pad: 0 }) &&
    !signs.some((s) => s.visible && s.parent !== null && s.position.y - s.scale.y / 2 < 3 && Math.hypot(x - s.position.x, z - s.position.z) < s.scale.x / 2 + 0.15);
  if (mainPlace && cfg.mainDoor !== false && !gates.some((g) => leadsToMainPlace(g.destination.url))) {
    // Never in front of the world's welcome sign as they arrive (2026-12-16: the Workshop's).
    const keepSeen = [{ at: [welcome.position.x, welcome.position.z] as const, half: welcome.scale.x / 2 }];
    const tries = mainDoorTries({ at: [spawn.position[0], spawn.position[2]], yaw: spawn.yaw, exact: mainDoorSetting(cfg.mainDoor) || null, centrepiece: centrepieceSetting(cfg.centrepiece), canStand, canSee, keepSeen, doors: allGates().map((g) => g.group.getWorldPosition(new THREE.Vector3())).map((p) => [p.x, p.z] as const) });
    // Why each spot before the one taken was passed over: for the trials, and a world's maker wondering where it went.
    state.mainDoorTried = tries.filter((s) => s.why !== "not tried");
    const taken = tries.find((s) => s.why === null);
    // Nowhere near the arrival was clear, and the door stands on the least blocked spot: one line for the world's maker.
    if (taken?.leastBlocked) {
      const b = taken.leastBlocked;
      console.warn(`[nswp] The main door: no spot near where visitors arrive is clear, so it stands at (${taken.x}, ${taken.z}), the least blocked (${b.was}: ${b.blocked} of its ${b.of} points). Leave it clear floor in sight of the arrival, or set mainDoor: false.`);
    }
    if (taken?.but && mainDoorSetting(cfg.mainDoor)) console.warn(`[nswp] The main door stands where this world says, at (${taken.x}, ${taken.z}), which isn't clear: ${taken.but}.`);
    const spot = taken ? { x: taken.x, z: taken.z, facing: taken.facing ?? (Math.atan2(spawn.position[0] - taken.x, spawn.position[2] - taken.z) * 180) / Math.PI } : null;
    if (spot) {
      const gate = createPortalGate({ url: mainPlace.url }, { label: mainPlace.title, color: accent, textColor: cfg.palette.text, main: true });
      gate.group.name = "nswp-main-door";
      gate.group.position.set(spot.x, spawn.position[1], spot.z);
      gate.group.rotation.y = THREE.MathUtils.degToRad(spot.facing);
      scene.add(gate.group);
      mainDoorGate = gate;
      hallGates.push(gate);
      retarget();
    }
  }
  state.mainDoor = mainDoorGate ? { x: mainDoorGate.group.position.x, z: mainDoorGate.group.position.z, to: mainPlace?.url ?? null, from: [spawn.position[0], spawn.position[2]] } : null;
  if (signerNamed()) {
    const look = () => {
      // Who they follow is looked for once they have let this world see it, and the signs follow.
      if (signedInHere() && worldSigner().more.includes("follows") && worldPeople().follows() === null) void worldPeople().load();
      void doorRatings.load();
    };
    worldSigner().onChange(look);
    worldPeople().onChange(paintRatings);
    look();
  }
  // Their bag, and the one thing in their hand (protocol/17-items.md). It is looked through here, and changed
  // at their home. In a world that draws nothing carried, it says so.
  // For a client that draws the menu: what is in hand, the rule here for what is carried, and who is in the room.
  await pauseForStars();
  facts.items = activeRule();
  facts.holding = () => (cfg.itemNotes?.length ? "" : presence.holding ?? "");
  facts.room = () => {
    const now = travelling();
    return { has: true, joined: now.joined, mic: now.joined ? now.mic : null, count: presence.session ? presence.people().length : 0 };
  };
  // A made-up visitor's bag, for a trial on this machine and nowhere else (`__nswpTrial.has`, above).
  const trialHas = isLocalHost(location.hostname) && Array.isArray(window.__nswpTrial?.has) ? window.__nswpTrial.has.filter((i): i is string => typeof i === "string") : null;
  // A trial's stand-in visitor is "e" × 64, or the key it names (`__nswpTrial.me`): one a trial buying from a sandbox
  // holds, so that its receipts are this visitor's.
  const trialMe = trialHas && typeof window.__nswpTrial?.me === "string" && /^[0-9a-f]{64}$/.test(window.__nswpTrial.me) ? window.__nswpTrial.me : "e".repeat(64);
  const visitor = () => (trialHas ? trialMe : signedInHere() ? worldSigner().pubkey : null);
  // A page that carries items of its own to try (`itemNotes`) has nobody's bag, whoever is signed in: such an item belongs to this page
  // alone, and a bag is signed and public. As on a visit without a key, nothing is looked for, written or carried through a door.
  const bagOf = () => (cfg.itemNotes?.length ? null : visitor());
  const refuse = async () => ({ ok: false, said: "This bag is a stand-in: it can't be changed." });
  // The stand-in keeps the colours chosen for this visit, so a trial can choose them in the Bag.
  const trialTints = new Map<string, Record<string, string>>();
  // Where no client above writes the bag, a thing this world offers is added by the visitor's signer (bag-add.ts).
  const adding = worldBagAdd(controls, { presenting: () => renderer.xr.isPresenting, mayAdd: () => !above.has && !cfg.itemNotes?.length });
  const bag: ReturnType<typeof createBag> = trialHas
    ? { items: () => [...trialHas], looking: () => null, load: async () => [...trialHas], canChange: () => false, canAdd: () => false, add: refuse, remove: refuse, start: refuse, tints: (i) => ({ ...trialTints.get(i) }), setTints: (i, t) => void trialTints.set(i, { ...t }), onChange: () => () => {} }
    : createBag({ me: bagOf, publish: worldPublish(), addOne: adding.addOne, mayAdd: adding.mayAdd });
  // What a thing for sale is to this visitor, and buying it, through their own sign-in address (selling.ts). A trial on
  // this machine may hand in a stand-in and the selling service it believes (`__nswpTrial.selling`), nothing else.
  // While the kit's SELLING_OPEN is false this world sells nothing, and one for sale is held and worn only by who has it.
  selling = createSelling({
    note: (thing) => items.note(thing),
    signer: () => trialSelling?.signer ?? (signedInHere() ? worldSigner() : null),
    me: visitor,
    ...(trialSelling ? {} : { who: signerWho }),
    open: SELLING_OPEN || (!!trialSelling && trialSelling.open !== false),
    cancelled: cancelledLists,
    ...(trialSelling?.issuers ? { issuers: trialSelling.issuers } : {}),
  });
  // A proof that comes with a receipt, and showing what they bought turned on or off: said to the room again.
  selling.onChange(() => presence.retellPaid());
  onBoughtChange(() => presence.retellPaid());
  let stowing = false;
  const bagging = addBagControls(controls, {
    bag,
    items,
    selling,
    me: bagOf,
    rule: activeRule,
    itemLists,
    place: () => cfg.title,
    holding: () => presence.holding,
    hold: async (item, tints) => {
      const done = await presence.setHolding(item, tints);
      state.holding = presence.holding || null;
      return done;
    },
    // A hat is worn by its one press, in place of holding it (protocol/17-items.md, "Worn things").
    wearing: () => presence.wearing,
    wear: (item, tints) => presence.setWearing(item, tints),
    tinted: (item, tints) => {
      if (presence.holding === item) presence.setTints(tints);
      if (presence.wearing === item) void presence.setWearing(item, tints);
    },
    keyboard: () => panels?.keyboard ?? null,
    presenting: () => renderer.xr.isPresenting,
    // What this world offers, as tiles; added by the visitor's signer where it may: a guest, or an account asked once.
    // And the one thing they followed a link to see, once it stands.
    offered: () => [...itemsHere.map((e) => offeredCoordinate(e)), ...(cameToSee ? [cameToSee] : [])],
    allowed: adding.allowed,
    ask: adding.ask,
  });
  pressOffered = (item, again) => bagging.press(item, again);
  if (signerNamed()) worldSigner().onChange(() => bagging.refresh());
  // The one item they followed a link to see (`Arrival.item`; protocol/02-doors.md, "A door to one thing"), in reach of
  // where they arrive: for this visitor alone and this arrival. A press on it is the press on any thing offered here.
  if (context?.item) {
    const metal = alloy();
    const wanted = context.item;
    const blockedNow = () => [...(context.blocked ?? []), ...presence.blocked().map((b) => b.key)];
    void itemInReach({
      item: wanted,
      items,
      takes: (i) => activeRule() !== "none" && itemAllowed({ items: activeRule(), ...itemLists() }, i),
      blocked: blockedNow(),
      at: [spawn.position[0], spawn.position[2]],
      yaw: spawn.yaw,
      floor: spawn.position[1],
      // In a headset the eyes see further to a side than a flat screen does.
      ...(renderer.xr.isPresenting ? {} : { halfView: halfViewOf(camera) }),
      canStand,
      canSee,
      doors: allGates().map((g) => g.group.getWorldPosition(new THREE.Vector3())).map((p) => [p.x, p.z] as const),
      material: metal,
      card: (heading, words) => textSprite([heading, ...wrap(words, 34)].join("\n"), cfg.palette.text, 1.1),
    }).then((shown) => {
      state.itemInReach = shown.ok ? { item: shown.item.id, at: shown.group.position.toArray() } : { why: shown.why };
      if (!shown.ok) {
        // Known before the arrival's doors have opened, more often than not: said once they can see it.
        const tell = () => void (crossing.state === "none" ? controls.say(shown.said) : setTimeout(tell, 250));
        return tell();
      }
      cameToSee = wanted;
      scene.add(shown.group);
      solids.add(shown.footprint);
      controls.means([{ meaning: "take", says: "Take it", things: [shown.thing] }]).on("take", (on, which) => {
        if (on && which === shown.thing) void bagging.press(wanted);
      });
      bagging.refresh();
    });
  }
  // What is in their hand, pressed: on the bar, by the mouse and R at a desk, by the trigger in a headset.
  itemControls = addItemControls(controls, { play: () => presence.play, holdingHand: () => presence.holdingHand, dom: renderer.domElement, sight: (on) => {
    // The sight measures the view's own width as it comes up.
    if (on && brisk!.on) brisk!.endZoom();
    presence.setSighting(on);
  }, presenting: () => renderer.xr.isPresenting, swap: { holds: () => presence.holdsAnything, side: () => presence.heldSide, swap: () => presence.swapHands() }, lamps: { ready: () => heldLamps.ready, has: () => presence.lamps.has(""), lit: () => presence.lamps.lit(""), set: (lit) => presence.setLit(lit) }, keysAway: () => !!handle.editingCanvas?.() });
  hooks.thumbs = () => itemControls?.thumbs() ?? null;
  hooks.tilt = () => Math.round(THREE.MathUtils.radToDeg(dragLook.pitch) * 10) / 10;
  hooks.sight = (on) => presence.setSighting(on);
  hooks.heldBob = () => presence.heldBob;
  hooks.view = () => ({ fov: Math.round(camera.fov * 10) / 10, sighting: presence.sighting });
  hooks.play = () => presence.play?.info() ?? null;
  hooks.itemUse = () => presence.play?.use();
  hooks.lit = (who = "", lit) => {
    if (lit) who ? heldLamps.set(who, lit) : presence.setLit(lit);
    return heldLamps.lit(who);
  };
  // A world's own code giving what a visitor carries (`play.supply`, `play.refill`): for a trial, as a game would.
  hooks.moving = () => controls.moving();
  // A headset's throw, for a trial: how the last thing let go was thrown, and a small box to throw.
  hooks.lastThrow = () => input?.lastThrow ?? null;
  // A stick to swing and a post to strike, for a trial of a headset's strike and block (step 4); and what they said.
  hooks.lastStrike = () => input?.lastStrike ?? null;
  hooks.blocking = () => input?.blocking ?? [];
  hooks.strikeStick = (x, y, z) => {
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: 0x8ecae6 }));
    stick.name = "trial-stick";
    stick.position.set(x, y, z);
    scene.add(stick);
    const options: GrabOptions = { release: "stay", far: false, reach: 0.4, strikes: true, blocks: true };
    toHold.grabbable(stick, options);
  };
  hooks.strikePost = (x, y, z) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
    post.name = "trial-post";
    post.position.set(x, y, z);
    scene.add(post);
  };
  hooks.throwBox = (x, y, z) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0xff9f1c }));
    box.name = "trial-throw-box";
    box.position.set(x, y, z);
    scene.add(box);
    toHold.grabbable(box, { release: "throw", far: false, reach: 0.15 });
  };
  hooks.heldHold = (hold) => void (trialHold = hold);
  hooks.heldOnView = () => presence.heldOnView();
  hooks.heldDrawn = () => presence.heldDrawn();
  hooks.viewCovers = () => ({ bars: viewCovers(["bar"]), buttons: viewCovers(["buttons"]) });
  hooks.heldHoldKit = () => HELD_HOLD;
  hooks.cover = () => ({ cover: controls.cover(), css: Object.fromEntries(["top", "bottom", "left", "right"].map((e) => [e, getComputedStyle(document.documentElement).getPropertyValue(`--nswp-cover-${e}`).trim()])) });
  hooks.supply = (name, given) => presence.play?.supply(name, given);
  hooks.refill = (name, n) => presence.play?.refill(name, n);
  hooks.strike = (from, to) => presence.play?.strike(from, to) ?? null;
  hooks.itemSecond = () => presence.play?.second();
  hooks.hold = (item) => presence.setHolding(item);
  hooks.wear = (item, tints) => presence.setWearing(item, tints);
  // "Your look", for a trial on this machine only, kept in memory: the editor, its preview and what was kept.
  if (isLocalHost(location.hostname) && window.__nswpTrial?.lookEditor) {
    let kept: Look = generatedLook("look-editor trial visitor");
    const trial = window.__nswpTrial.lookEditor;
    const standInHats = typeof trial === "object" ? trial.hats : undefined;
    const standInOffered = typeof trial === "object" ? trial.offered : undefined;
    // Or the hats in the (stand-in) bag, as a client hands them: the Bag's own list, prices, wear and buy, and a model of
    // any hat for trying one on the preview (trials/selling-a-hat.mjs).
    const fromBag = typeof trial === "object" && trial.fromBag === true;
    const editor = addLookEditor(controls, {
      look: () => kept,
      save: (look) => void (kept = look),
      size: () => presence.sizeRead,
      ...(fromBag
        ? {
            hats: () => ({
              list: bagging.hats(),
              wearing: presence.wearing,
              showsBought: showsBought(),
              wear: (item: string) => bagging.wear(item),
              buy: (item: string) => bagging.buy(item),
              model: () => presence.selfDocent()?.hat?.() ?? null,
              modelOf: async (item: string) => {
                const known = items.known(item) ?? (await items.describe(item));
                return known ? items.model(known) : null;
              },
            }),
          }
        : {}),
      ...(!fromBag && (standInHats || standInOffered) ? { hats: () => ({ list: standInHats ?? [], ...(standInOffered ? { offered: standInOffered } : {}), wearing: presence.wearing, wear: (item: string) => presence.setWearing(item), model: () => presence.selfDocent()?.hat?.() ?? null }) } : {}),
    });
    // In a headset, their body beside the menu while "Your look" is open there.
    scene.add(editor.beside.group);
    lookBeside = editor.beside;
    hooks.lookEditor = () => ({ kept, preview: editor.preview.info(), beside: editor.beside.info(), menu: xrConsole.group.getWorldPosition(new THREE.Vector3()).toArray() });
  }
  if (achievements) {
    const achieving = addAchievementControls(controls, { achievements, signedIn: signedInHere });
    if (signerNamed()) worldSigner().onChange(() => achieving.refresh());
  }
  hooks.roomInfo = () => presence.info();
  if (cfg.roomPresence !== false) hooks.joinRoom = (name, open) => presence.join(name, open ? { open: true } : {});
  hooks.travelling = () => {
    const { joined, mic } = travelling();
    return { joined, mic };
  };
  let lookChanged = 0;
  arrival.onLook(() => void lookChanged++);
  hooks.seenAs = () => ({ look: arrival.look() ?? null, avatar: arrival.avatar() ?? null, changed: lookChanged });
  hooks.mute = (pubkey, on) => presence.mute(pubkey, on);
  hooks.ownHeld = () => presence.ownHeld;
  hooks.heldTag = () => presence.heldTag;
  hooks.heldSide = () => presence.heldSide;
  hooks.roomHeads = () => presence.roomHeads();
  {
    let held: { hold: ReturnType<typeof presence.holdOwn>; thing: THREE.Object3D; seconds: number; sides: string[] } | null = null;
    hooks.holdOwn = (on) => {
      held?.hold.release();
      held?.thing.removeFromParent();
      held = null;
      if (!on) return;
      // Its foot at its origin, as an item's is (`howHeld` works out its grip so).
      const thing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: "#e0a030" }));
      const mineNow = { hold: null as unknown as ReturnType<typeof presence.holdOwn>, thing, seconds: 0, sides: [] as string[] };
      mineNow.hold = presence.holdOwn(thing, howHeld({ size: [0.06, 0.16, 0.22], colliders: [], aim: null, carry: "aimed", muzzle: [0, 0.12, -0.11] }), { use: "Fire", second: "Reload", onSecond: () => void mineNow.seconds++, onSide: (s) => void mineNow.sides.push(s) });
      held = mineNow;
    };
    hooks.ownThing = () => {
      if (!held) return null;
      const p = held.thing.parent;
      const at = held.thing.getWorldPosition(new THREE.Vector3());
      return { side: held.hold.side, inPalm: !!p && p !== scene && p !== camera, at: at.toArray().map((n) => Math.round(n * 1000) / 1000), seconds: held.seconds, sides: [...held.sides] };
    };
  }
  hooks.wearing = () => presence.wearing;
  hooks.lookInfo = () => presence.lookInfo();
  hooks.selfDocent = () => presence.selfDocent();
  hooks.sizeRead = () => presence.sizeRead;
  hooks.selfKey = () => presence.session?.self.pubkey ?? null;
  // How loud other people are is the visitor's to set, with the rest of their volumes.
  sounds.onChange((levels) => presence.setVolume(levels.off ? 0 : levels.voices));
  // A camera of the visitor's own: pictures, selfies and clips, saved to their device.
  hooks.camera = addCameraControls(controls, {
    renderer,
    scene,
    camera,
    look: () => presence.selfLook(),
    docent: () => presence.selfDocent(),
    recording: (on) => presence.setRecording(on),
    hide: () => [xrConsole.group, reticle, welcome],
    name: cfg.title,
  });

  // ------------------------------------------------------------- for tests
  hooks.teleport = (x, z) => {
    // A walk or a step under way ends: it would carry them off from where they were put.
    stroll.stop();
    landing = null;
    doorWalk.reset();
    rig.position.x = x - camera.position.x;
    rig.position.z = z - camera.position.z;
  };
  hooks.where = () => {
    const at = camera.getWorldPosition(new THREE.Vector3());
    return [Math.round(at.x * 100) / 100, Math.round(at.z * 100) / 100];
  };
  hooks.heading = () => Math.round(THREE.MathUtils.radToDeg(rig.rotation.y) * 10) / 10;
  hooks.thing = (name) => {
    const object = scene.getObjectByName(name);
    // A key of the keyboard or a cell of the library has no object of its own: the kit says where it is.
    const world = object ? object.getWorldPosition(new THREE.Vector3()) : (panels?.pointOf(name) ?? null);
    if (!world) return null;
    return { world: world.toArray().map((n) => Math.round(n * 1000) / 1000), local: rig.worldToLocal(world.clone()).toArray() };
  };
  hooks.screenOf = (name) => {
    const object = scene.getObjectByName(name);
    if (!object) return null;
    const at = object.getWorldPosition(new THREE.Vector3()).project(camera);
    return at.z > 1 ? null : [Math.round(((at.x + 1) / 2) * innerWidth), Math.round(((1 - at.y) / 2) * innerHeight)];
  };
  hooks.drawn = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, views: renderer.xr.isPresenting ? Math.max(1, renderer.xr.getCamera().cameras.length) : 1 });
  hooks.docentMeshes = () => {
    // The visitor's camera: in a headset three.js sets it to the head's pose each frame, under the rig.
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const out: { far: number; mesh: number }[] = [];
    scene.traverse((o) => {
      if (o.name !== "LOD0" || !o.parent) return;
      const lods = ["LOD0", "LOD1", "LOD2"].map((n) => o.parent!.getObjectByName(n));
      out.push({ far: Math.round(o.getWorldPosition(new THREE.Vector3()).distanceTo(eye) * 100) / 100, mesh: lods.findIndex((l) => l?.visible) });
    });
    return out.sort((a, b) => a.far - b.far);
  };
  // A hall of doors stood where a trial says, fed the pages it gives, as a world's code would stand one (`kit.useHall`).
  hooks.standHall = (o) => {
    let pages = o.pages;
    const hall = createDoorHall({
      feed: async (cursor) => pages[Number(cursor ?? 0)] ?? { doors: [], next: null },
      device: () => (renderer.xr.isPresenting ? "headset" : currentForm() === "touch" ? "phone" : "desk"),
      ...(o.look ? { look: o.look } : {}),
      motion: () => controls.theme.motion,
      ...(o.arriving ? { arriving: true } : {}),
      ...(o.sharpen ? { sharpen: o.sharpen } : {}),
      ...(o.waterMost !== undefined ? { waterMost: o.waterMost } : {}),
      ...(o.glow ? { glow: o.glow } : {}),
      ...(o.walls ? { walls: true } : {}),
      // The trial's words over an empty hall's end (null: none), and the kit's once a door stands.
      ...(o.endWords !== undefined ? { endWords: (n: number) => (n === 0 ? o.endWords : undefined) } : {}),
    });
    hooks.hallAgain = (next) => {
      pages = next;
      hall.again();
    };
    hall.group.position.set(o.at[0], 0, o.at[1]);
    hall.group.rotation.y = o.heading ?? 0;
    scene.add(hall.group);
    kit.useHall(hall, o.section ? { section: o.section } : {});
    hooks.hall = () => ({
      ...hall.info(),
      standing: hall.gates().map((gt) => {
        const at = gt.group.getWorldPosition(new THREE.Vector3());
        const mid = gt.target.getWorldPosition(new THREE.Vector3()).project(camera);
        return { label: hall.doorOf(gt)?.label ?? "", glow: gt.glowColor, at: at.toArray().map((n) => Math.round(n * 100) / 100), screen: mid.z > 1 ? null : [Math.round(((mid.x + 1) / 2) * innerWidth), Math.round(((1 - mid.y) / 2) * innerHeight)] };
      }),
    });
    return true;
  };
  // The item they followed a link to see, for a trial: how far and how much to a side of the arrival, and on the screen.
  hooks.itemInReach = () => {
    const group = scene.getObjectByName("nswp-item-in-reach");
    if (!group) return null;
    // The item and its card: a plinth this near has its foot under the bottom of a flat view.
    const box = new THREE.Box3().setFromObject(group.getObjectByName("nswp-item-in-reach-thing")!.children.at(-1)!).expandByObject(group.children.at(-1)!);
    const corners = [box.min, box.max].flatMap((a) => [box.min, box.max].flatMap((b) => [box.min, box.max].map((c) => new THREE.Vector3(a.x, b.y, c.z).project(camera))));
    const model = group.getObjectByName("nswp-item-in-reach-thing")!.children.at(-1)!;
    const at = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    const mid = at.clone().project(camera);
    const to = at.sub(camera.getWorldPosition(new THREE.Vector3()));
    const [dx, dz] = [group.position.x - spawn.position[0], group.position.z - spawn.position[2]];
    const a = THREE.MathUtils.degToRad(spawn.yaw);
    return {
      far: hypot(dx, dz),
      aside: dx * Math.cos(a) - dz * Math.sin(a),
      inView: corners.every((c) => c.z < 1 && Math.abs(c.x) <= 1 && Math.abs(c.y) <= 1),
      screen: [Math.round(((mid.x + 1) / 2) * innerWidth), Math.round(((1 - mid.y) / 2) * innerHeight)],
      look: [Math.atan2(-to.x, -to.z), Math.atan2(to.y, hypot(to.x, to.z))],
    };
  };
  // A thing a scene offers, set a couple of metres ahead of the visitor as a world's code would (`kit.offerItem`).
  hooks.offerThing = (item) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xd8a24a }));
    box.name = "offered-thing";
    const ahead = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().multiplyScalar(1.6);
    box.position.copy(camera.getWorldPosition(new THREE.Vector3())).add(ahead).setY(1.1);
    scene.add(box);
    return kit.offerItem(box, item);
  };
  // A world's own body for a trial, run by this page as a game's code would run one: stood, holding, stepped each frame.
  const docents: DocentFigure[] = [];
  hooks.body = async (id, [x, z], yaw, coordinate) => {
    const docent = createDocent(id);
    docent.head.position.set(x, rig.position.y + 1.6, z);
    docent.head.rotation.y = THREE.MathUtils.degToRad(yaw);
    scene.add(docent.group);
    docents.push(docent);
    if (!(await docent.ready)) return { ok: false, said: "its body didn't arrive" };
    const described = await items.describe(coordinate);
    if (!described) return { ok: false, said: "no such item" };
    const model = await items.model(described);
    docent.hold(model, howHeld(described));
    if (!presence.play) return { ok: false, said: "no play here" };
    presence.play.bodyHolds({ id, head: docent.head, held: model }, described);
    return { ok: true, said: "" };
  };
  hooks.sendFor = (id, [x, y, z]) => presence.play?.sendFor(id, { at: new THREE.Vector3(x, y, z) }) ?? false;
  hooks.face = (yaw, pitch = 0) => {
    rig.rotation.y = THREE.MathUtils.degToRad(yaw);
    camera.rotation.x = THREE.MathUtils.degToRad(pitch);
  };

  // ------------------------------------------------------------- preview
  hooks.capturePreview = async (width = 2048, here = false) => {
    const main = cfg.entryPoints["main-entrance"]!;
    // Left out: the sign of welcome, anything about one visitor, and the views
    // through the doors, since a preview that held another world's preview
    // would change every time either was retaken. And the main door, which is the visitor's client's and in every
    // world the same: a picture is of this one.
    const hide: THREE.Object3D[] = [welcome, ...(mainDoorGate ? [mainDoorGate.group] : []), ...(monitor.panel ? [monitor.panel] : []), ...(handle.hideFromPreview ?? []), ...gates.flatMap((g) => (g.window ? [g.window] : []))];
    const blob = await capturePanorama(renderer, scene, here ? camera.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(main.position[0], 1.6, main.position[2]), { width, hide });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(binary), width, height: width / 2, bytes: bytes.length };
  };

  // Someone who came through an Airlock starts in the chamber, and its doors open when the world is ready. If they
  // left a headset session to get here, the one thing asked of them is whether to go back into one, and the doors
  // wait for that, so they are seen to open.
  // The same goes for someone whose headset session a refresh ended: the way back in is offered first, and alone.
  stands();
  const backToHeadset = !!context?.immersive || !!stood?.headset;
  let offered = backToHeadset;
  if (context) {
    camera.updateMatrixWorld(true);
    const prepare = handle.prepareArrival;
    const frame = prepare && {
      origin: camera.getWorldPosition(new THREE.Vector3()),
      forward: camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(),
    };
    const wait = arrivalWait(() => !frame || !prepare || prepare(frame, renderer.xr.isPresenting), (words) => {
      if (words === "waiting") return crossing.say([cfg.title, location.host, "Still getting ready…"]);
      const lost = () => crossing.say(unableToOpen(homeRow()));
      lost();
      for (const change of ["sessionstart", "sessionend"] as const) renderer.xr.addEventListener(change, lost);
      noteWorld("open", { step: "entrance", result: "failed", ms: performance.now() });
    });
    entrance = wait;
    crossing.arrive({ title: cfg.title, address: location.host, ready: opened, probeWhileHeld: !!prepare, hold: () => {
      if (!offered) return wait.hold();
      wait.rest();
      return true;
    } });
  }
  let facedBy: number | null = null;
  hooks.faced = () => facedBy;
  // Where the visitor's head looks in the world, as drawn (a yaw in degrees, 0 along -Z). In a headset three.js gives
  // the scene's camera, under the rig, the head's pose each frame, so this camera says it with the rig's turn in it.
  hooks.headLook = () => {
    const ahead = camera.getWorldDirection(new THREE.Vector3());
    return { yaw: Math.round(THREE.MathUtils.radToDeg(Math.atan2(-ahead.x, -ahead.z)) * 10) / 10 };
  };
  state.vrSupported = await addViewControls(controls, {
    monitor,
    renderer,
    rig,
    camera,
    hud,
    onState: (x) => (state.xr = x),
    onFaced: (degrees) => void (facedBy = degrees),
    ...(cfg.comments === undefined ? {} : { comments: cfg.comments }),
    ...(backToHeadset ? { arrived: { title: cfg.title } } : {}),
    onOffer: (showing) => {
      offered = showing;
      // "Launch" is across this view, and the client's menu is over it: the menu is asked to go, which also gives
      // this frame the keys, so that any key is the press.
      if (showing && above.has && above.menu.open) above.menu.setOpen(false);
    },
    // Who they are and how they look are their own client's to keep. They leave by the crossing's room, as through
    // any door, and come back the same way: in the room they were in, moving as they were.
    leaving: async (to) => {
      state.leaving = true;
      stroll.stop();
      sounds.play("cross");
      await crossing.leave(to);
      document.body.classList.add("leaving");
      const id = ++attempt;
      return { ...travelling(), moving: movingNow(), stayed: (why) => { if (id === attempt) letGo(why); } };
    },
  });
  if (!state.vrSupported) offered = false;

  const fitWindow = () => {
    // In a headset three.js leaves the page's canvas alone, and gives it the size of before as they leave.
    if (renderer.xr.isPresenting) return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener("resize", fitWindow);
  renderer.xr.addEventListener("sessionend", fitWindow);
  // A page nobody sees may not be told of its new size until it is seen.
  document.addEventListener("visibilitychange", () => {
    const now = renderer.getSize(new THREE.Vector2());
    if (!document.hidden && (now.x !== innerWidth || now.y !== innerHeight)) fitWindow();
  });

  // ------------------------------------------------------------- each frame
  const startedAt = performance.now();
  let lastT = 0;
  let wasBusy = false;
  /** The console was up when the keyboard or the library's board came: it comes back when they have gone. */
  let steppedAside = false;
  const movedFrom = rig.position.clone();
  let hoverKept: [number, number] | null = null;
  let hoverTick = 0;
  /** The thing a world named that the pointer was last found on (looked for every third frame), and the count. */
  let thingKept: ReturnType<typeof meantAt> = null;
  let thingTick = 0;
  /** What the touch pad last showed, so it is drawn again only when that changes. */
  let padShown = "";
  // A jump, the same however they are moving: Space, the Jump control where there is no keyboard, A or X in a headset.
  const floorY = rig.position.y;
  standingOn = floorY;
  const jump = addJump(controls, { enabled: () => handle.jumpEnabled?.() !== false, presenting: () => renderer.xr.isPresenting, sounds, hud, busy: () => !!panels?.keyboard.open, brisk: () => (brisk!.on ? brisk : null) });
  hooks.jump = jump;
  /** How the visitor plays now, told to the controls for a world's own code (`controls.moving()`). */
  const playingAs = (): ControlsMoving => (renderer.xr.isPresenting ? "headset" : currentForm() === "touch" ? "touch" : fps?.enabled ? "intense" : "casual");
  // Each step of a frame runs under a guard (frame-guard.ts): a step that throws is said once in the console and left
  // out of that frame, and every other step goes on, drawing last. A throw in a world's own `update`, or in any of
  // the kit's steps, every frame, is then not a world that stops drawing and can't be left: in a headset the worst
  // thing the kit could do to someone wearing it. The visitor is told once a visit, in the kit's own words.
  let toldStopped = false;
  const guard = createFrameGuard("world frame", (words, error) => {
    console.error(words, error);
    if (toldStopped) return;
    toldStopped = true;
    try {
      controls.say(WORLD_PART_STOPPED);
    } catch {
      // Nothing more to say it with.
    }
  });
  let worldUpdateBroken = false;
  hooks.breakWorldUpdate = (on) => void (worldUpdateBroken = on);
  hooks.worldPlay = () => worldsPlay;
  let drawn = 0;
  hooks.framesDrawn = () => drawn;
  // Every program the world's first frame draws, made now rather than inside that frame (kit warm.ts): where the browser
  // compiles on its own threads the page keeps running meanwhile. On BitPortal's Cyberspace arrival that first frame
  // spent 260 to 420 ms compiling (2026-12-15).
  partsThere();
  await warmPrograms(renderer, scene, camera);
  hooks.state.warmed = warmedInPieces();
  crossing.warm(renderer);
  // A headset recentered by its wearer moves them within the place in one go, as a jump does.
  // three.js puts the camera there only as that frame is drawn: the doors see the move one frame after the event.
  const recentered = () => renderer.xr.getReferenceSpace()?.addEventListener("reset", () => { putByHeadset = 2; });
  if (renderer.xr.isPresenting) recentered();
  renderer.xr.addEventListener("sessionstart", () => { putByHeadset = 2; recentered(); });
  renderer.xr.addEventListener("sessionend", () => { putByHeadset = 2; });
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    // The browser's own way back brought them here: they know, so nothing is said.
    if (state.leaving) letGo("dealt");
    doorWalk.reset();
  });
  renderer.setAnimationLoop(() => {
    frameAt = performance.now();
    const t = (frameAt - startedAt) / 1000;
    const dt = Math.min(t - lastT, 0.1);
    lastT = t;
    guard("how they play", () => controls.setMoving(playingAs()));
    // Hands, getting about and the menu button first (the headset's input guards its own parts too).
    guard("hands and the menu button", () => input!.update(dt));
    guard("panels", () => {
      panels!.update(t, dt);
      // A field of the menu's own is written in on the menu, with the keys under it. A keyboard for anything else and the
      // library's board come up where the console is: it steps aside for them, and comes back when they have gone, on
      // the same tab and with the chat panel beside it where that was up.
      const busy = (panels!.keyboard.open && !panels!.keyboard.inMenu) || panels!.library.showing;
      if (busy && !wasBusy) {
        steppedAside = xrConsole.open;
        xrConsole.setOpen(false);
      }
      if (!busy && wasBusy && steppedAside && renderer.xr.isPresenting) xrConsole.setOpen(true);
      if (!busy) steppedAside = false;
      wasBusy = busy;
    });
    guard("the crossing", () => crossing.update(t, dt));
    guard("walking", () => {
      camera.getWorldPosition(head);
      if (handle.standingTest?.()) { stroll.stop(); keys.clear(); movedFrom.copy(rig.position); doorWalk.reset(); return; }
      // Steps are made from how far the visitor was moved, not from how their head sways.
      // And not while they are in the air.
      if (state.ready && !jump.airborne && !brisk!.body.airborne) sounds.moved(hypot(rig.position.x - movedFrom.x, rig.position.z - movedFrom.z));
      movedFrom.copy(rig.position);
      // Crouched at a desk or on a phone, the eye goes down (crouch.ts); in a headset their own body does it. Seated,
      // the same (seats.md, part 3), eased as a crouch is.
      const seatedLow = !!sitting.place && !renderer.xr.isPresenting;
      seatDrop = seatedLow ? Math.min(SEATED_DROP, seatDrop + (SEATED_DROP * dt) / CROUCH_EASE_S) : Math.max(0, seatDrop - (SEATED_DROP * dt) / CROUCH_EASE_S);
      const raised = brisk!.update(dt);
      if (raised === null) rig.position.y = floorY + jump.update(dt) - crouch.update(dt, !renderer.xr.isPresenting) - seatDrop - brisk!.stoop;
      else {
        jump.land();
        crouch.update(dt, false);
        rig.position.y = floorY + raised - seatDrop;
        // The world's own step, further on, measures its ground from the head as it is now.
        camera.getWorldPosition(head);
      }
    });
    guard("seats", () => {
      if (handle.standingTest?.()) return;
      // Walking to a seat: each leg of the way in turn, then seated. Given up where a leg was stopped short of its end
      // (a wall, a crowd), and put aside by a walk of their own.
      const g = sitting.going;
      if (g && !stroll.going) {
        const [x, z] = headXZ();
        if (g.aim && hypot(g.aim[0] - x, g.aim[1] - z) > 0.6) {
          sitting.going = null;
          controls.say("Couldn't get to the seat.");
        } else {
          const next = g.route.shift();
          if (next) {
            g.aim = next;
            stroll.to(next[0], next[1]);
          } else {
            sitting.going = null;
            sitOn(g.place);
          }
        }
      }
      if (sitting.place && renderer.xr.isPresenting) {
        // In a headset: a stick pushed stands them; walking off it in their own room is standing up, with no fade.
        const pushed = input?.info().slots.some((sl) => hypot(sl.pad.stick[0], sl.pad.stick[1]) > 0.5);
        const [x, z] = headXZ();
        if (pushed) sitting.standUp();
        else if (hypot(sitting.place.at[0] - x, sitting.place.at[2] - z) > 0.5) leftSeat();
      }
      // Moving the intense way, the keys walk through its own code: a sitter is stood up first.
      if (sitting.place && fps?.enabled && walksIntense()) sitting.standUp();
      // Its row comes and goes as a free seat is near.
      const shows = !sitting.place && !!nearFree();
      if (shows !== seatRowShows) {
        seatRowShows = shows;
        seatRows();
      }
    });
    guard("people", () => {
      // Shut in the crossing's room, nobody else is in it with the visitor, wherever they happen to be standing.
      presence.setHidden(crossing.state !== "none");
      if (cfg.itemsActive) {
        const rule = activeRule();
        if (rule !== facts.items) {
          facts.items = rule;
          bagging.refresh();
        }
        // Also catch an asynchronous equip completing across a mode change.
        if (rule === "none" && presence.holding && !stowing) {
          state.holding = null;
          stowing = true;
          void presence.setHolding("").finally(() => { stowing = false; });
        }
      }
      presence.update(dt);
      laidItems.update();
    });
    guard("the place", () => {
      environment.update(t);
      for (const a of alloys) a.tick(t);
      for (const w of glowWalls) w.update(dt);
      for (const docent of docents) docent.step(dt);
      for (const talk of talks) talk.update(dt);
    });
    guard("the world's own update", () => {
      if (worldUpdateBroken) throw new Error("a trial's world update, thrown every frame");
      if (pendingLanding && crossing.state === "none") {
        const move = pendingLanding;
        pendingLanding = undefined;
        move();
      }
      handle.update?.(t, dt);
    });
    // Set by the steps below (as casts, so the checker doesn't take them for null after a step that set them).
    let aimed = -1;
    let tile = null as { door: number; offer: Offer } | null;
    let panelAimed = null as string | null;
    let hover = null as [number, number] | null;
    let going = null as readonly (readonly [number, number])[] | null;
    let thingAimed = null as ReturnType<typeof meantAt>;
    reticle.visible = false;
    if (sliderDrag) guard("wrist slider", slide);
    const editing = renderer.xr.isPresenting && !!handle.xrEditor?.() && crossing.state === "none" &&
        !panels?.keyboard.open && !panels?.library.showing;
    const editorPointers = editing && (!xrConsole.open || paletteOpen());
    const guiding = editing && xrConsole.open;
    for (const [i, guide] of guides.entries()) if (guide && (!guiding || !controllers[i]?.visible)) guide.visible = false;
    if (renderer.xr.isPresenting) {
      for (const line of controllerLines) line.visible = VISITOR_DEFAULTS.handPointers && !editorPointers;
      guard("looking", () => dragLook.update(dt, { walking: false, active: false }));
      const moved = Math.hypot(rig.position.x - rigWas.x, rig.position.z - rigWas.z);
      rigWas.copy(rig.position);
      // A jump isn't moving: over in one frame.
      if (dt > 0 && moved < 0.5) rigSpeed += (moved / dt - rigSpeed) * Math.min(1, dt * 12);
      const menuUp = xrConsole.open || !!panels?.keyboard.open || !!panels?.library.showing;
      lookTick++;
      const at = new THREE.Vector3();
      const toward = new THREE.Vector3();
      const poses = controllers.map((c) =>
        c.visible ? { at: c.getWorldPosition(at).toArray() as [number, number, number], toward: c.getWorldDirection(toward).toArray() as [number, number, number] } : null,
      );
      // Both hands may point: the lead hand's target is lit, and the other's only where the lead points at nothing. One
      // thing lit, never two, and always what a press of the lead would press (Worlds, 2026-12-16: the right hand's row
      // stayed lit while the left pressed another). The lead is the hand that last pressed, or moved of itself.
      const order = leadHand.order(poses, t);
      for (const hand of order) {
        rayFrom(controllers[hand]!);
        if (guiding) pointAtPalette(hand);
        crossing.dragMove(hand, raycaster);
      }
      let seen = null as MenuSeen | null;
      // What each hand asked is on of the world's. Both may be asked: only what the hand that has it is on is lit.
      const onWorld: { door: number; tile: typeof tile; spot: { x: number; z: number } | null }[] = [];
      guard("pointing at the menu", () => {
        seen = menus.update(dt, camera, order.map((hand) => ({ hand, side: handSide[hand]!, down: triggerDown[hand]! })), {
          ray: (hand) => (rayFrom(controllers[hand]!), raycaster),
          // On nothing of the kit's: a door, the floor, a thing with a meaning, a person.
          world: (hand) => {
            let found = null as { hit?: RayHit | null; what: string } | null;
            let doorHit = -1;
            guard("pointing at doors and the floor", () => {
              // The doors are cast at once for each hand: near enough to choose, and for the pointer whatever the distance.
              doorHit = aimDoorFrom(controllers[hand]!);
              if (doorHit >= 0) keepHit(metDoor);
              const door = doorHit >= 0 && doorLit(doorFar(doorHit)) ? doorHit : -1;
              const offer = offerAt();
              const spot = editorPointers || door >= 0 ? null : floorUnder();
              onWorld[hand] = { door, tile: offer, spot: spot && { x: spot.x, z: spot.z } };
              // With a menu up, a hand on the floor behind it is on nothing.
              if (offer || door >= 0 || (spot && !menuUp)) found = { what: door >= 0 ? "door" : offer ? "offer" : "floor" };
            });
            guard("what is pointed at by a hand", () => {
              // In an editor the trigger is the tool's everywhere but on a panel.
              if (crossing.state !== "none" || editing) return;
              rayFrom(controllers[hand]!);
              const thing = menuUp ? null : thingFor(hand);
              const person = menuUp ? null : personFor(hand);
              const gate = !menuUp && gateAimedFar() !== null;
              if (gate) keepHit(metGate);
              if (!thing && !person && !gate && doorHit < 0) return;
              const press = pressOf("trigger", triggerHit(hand, false, thing?.on ?? null, !!person, doorHit));
              const does = press.does;
              const hit = does === "mean" ? thing?.hit : does === "door" ? metDoor : does === "gate" ? metGate : does === "person" ? person?.hit : null;
              // A hand by something it could take has the ring there, and not the line and dot as well.
              if (hit && !input?.marking(hand) && pointsTo({ press, menuOpen: menuUp, speed: rigSpeed })) found = { hit, what: does };
            });
            return found;
          },
          shows: (hand, on) => {
            // The card has it in the chamber, and nothing else does.
            if (on?.of === "card" || (!on && crossing.boards().length)) return true;
            if (crossing.state !== "none" || input?.marking(hand)) return false;
            // A stroke that began on the ground stays the tool's when it crosses a panel, and the editor's open menu has a
            // guide of its own.
            return !editing || (!!on && !guides[hand]?.visible && !toolHeld.some(Boolean));
          },
        });
      });
      const on = seen?.on ?? null;
      const its = on || seen?.hand == null ? undefined : onWorld[seen.hand];
      if (its) {
        aimed = its.door;
        tile = its.tile;
        if (its.spot) {
          reticle.position.set(its.spot.x, 0.02, its.spot.z);
          reticle.visible = VISITOR_DEFAULTS.handPointers;
          // Dim while the last step is still being paid for: a press now would do nothing.
          (reticle.material as THREE.MeshBasicMaterial).opacity = pace.ready ? 0.8 : 0.22;
        }
      }
      panelAimed = on?.of === "panel" ? on.id : null;
      // For the trials: the hand whose target is lit, what it is, and what the line and dot say of it.
      state.aimLit = {
        hand: seen?.hand ?? null,
        lead: leadHand.lead,
        menu: on?.of === "menu" ? on.id : null,
        panel: panelAimed,
        door: aimed >= 0 ? aimed : null,
        card: on?.of === "card" ? on.id : null,
        points: !seen?.says || seen.says === "near" ? null : on ? (on.of === "card" ? "card" : "panel") : seen.what,
        says: seen?.says ?? null,
      };
    } else {
      menus.hide();
      guard("walking and looking", () => {
        // Game controls have the visitor's movement when they are on, and aim from the middle of the view.
        const activeFps = !handle.standingTest?.() && fps!.update(dt);
        if (stepHeld(handle, () => { stroll.stop(); keys.clear(); }, dragLook, dt)) {
          // An editor is at work.
        } else if (activeFps) {
          pointer.set(0, 0);
          dragLook.update(dt, { walking: false, active: false });
          // "Sit" pressed on the bar this way of moving: the kit walks them to the seat, the mouse still looking round.
          // Their own keys put it aside, as they do the casual way.
          if (sitting.going) {
            if (walksIntense()) {
              sitting.going = null;
              stroll.stop();
            } else stroll.update(dt);
          }
        } else {
          walk(dt);
          stroll.update(dt);
          // Walking, by a tap or by the keys, brings the view back level.
          const keyed = ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown"].some((k) => keys.has(k));
          dragLook.update(dt, { walking: stroll.going || keyed, active: true });
          // They face the way they walk, so the next press ahead is a press where they are looking. Not while they
          // are turning the view themselves.
          if (stroll.going && !dragging) rig.rotation.y = stroll.face(rig.rotation.y, dt);
        }
      });
      guard("pointing", () => {
        raycaster.setFromCamera(pointer, camera);
        panelAimed = panels!.pick(raycaster);
        aimed = panelAimed ? -1 : doorAt(raycaster.intersectObjects(targets, false)[0]?.object);
        tile = panelAimed || aimed >= 0 ? null : offerAt();
        // A thing the world said a meaning of, under a pointer that hovers: its words beside the controls.
        // Looked for every third frame, as the floor's ring is: a big world may name hundreds of things.
        if (fps!.enabled || panelAimed || aimed >= 0 || tile || currentForm() === "touch") thingKept = null;
        else if (thingTick++ % 3 === 0) thingKept = meantAt();
        thingAimed = thingKept;
        // The line of a conversation under a mouse is marked, as a hand's is in a headset.
        if (!fps!.enabled && !panelAimed && currentForm() !== "touch") for (const talk of openTalks()) talk.aim(talk.pick(raycaster));
        // Moving the intense way, the pointer's picture is the kit's to hide: the middle of the view is what points.
        if (!fps!.enabled) renderer.domElement.style.cursor = aimed >= 0 || panelAimed || thingAimed ? "pointer" : "grab";
        // The casual way, with a pointer that hovers: a ring on the floor where a press would take them. With a finger
        // there is nothing to hover with, so only where they are going is marked.
        const mayHover = !handle.editingCanvas?.() && !fps!.enabled && !dragging && !panelAimed && aimed < 0 && !tile && !thingAimed && Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1 && currentForm() !== "touch";
        if (!mayHover) hoverKept = null;
        else if (hoverTick++ % 3 === 0) {
          // Looked for every third frame: finding what is in the way means looking at everything in the place.
          const spot = floorUnder();
          // Where a press would lead: from their feet standing, from the end of the path they are walking.
          const led = spot ? stroll.reach(floorHit.x, floorHit.z) : null;
          hoverKept = led && floorIsClear() && canStand(led[0], led[1]) ? led : null;
        }
        hover = hoverKept;
        going = fps!.enabled ? null : stroll.path;
      });
    }
    guard("marks and doorways", () => {
      marks.update({ hover, from: [head.x, head.z], path: going, t });
      // Walking into a doorway goes through it, on foot or in a headset, with nothing brought up first. Not while the
      // kit walks them to a seat: that walk is the kit's, never a choice of a door (the Grove's bench, 2026-12-16).
      const through = !wormhole && state.ready && !sitting.going ? walkedInto() : -1;
      if (through >= 0) void go(through, "walked");
      // A doorway walked into that hasn't taken them: let go of once they walk away from it.
      if (waitingOn && (!wormhole || legacyWalk) && state.left === "walked" && Math.abs(fromDoorway(waitingOn, head)) >= DOOR_STAYED.back) letGo(null);
      panels!.aim(panelAimed);
    });
    guard("the touch pad", () => {
      // Up on a touch screen while a place's pad is taken, out of a headset and with the menu put away.
      const meant = padMeanings(controls).meant();
      const does = presence.play?.does ?? null;
      const want = !handle.editingCanvas?.() && controls.pad && currentForm() === "touch" && !renderer.xr.isPresenting && !hud.open;
      const buttons = want ? { fire: does?.use || (meant.includes("fire") ? "Fire" : ""), reload: does?.second || (meant.includes("reload") ? "Reload" : ""), crouch: meant.includes("crouch") ? "Crouch" : "", light: itemControls?.lampWords() ?? "" } : null;
      const key = buttons ? `${buttons.fire}|${buttons.reload}|${buttons.crouch}|${buttons.light}|${controls.theme.accent}` : "";
      if (key !== padShown) {
        padShown = key;
        touchPad?.show(buttons, controls.theme);
      }
    });
    guard("a meaning walked to", () => {
      // A step that looks for its way over more than one frame. Out of the headset, seated or leaving since, it isn't made.
      if (landing && renderer.xr.isPresenting && !sitting.place && !state.leaving) landing();
      else landing = null;
      // Clicked on out of reach, walked to: meant once they have stopped there, and put aside if they didn't get there.
      if (!meaningAfterWalk || stroll.going) return;
      const m = meaningAfterWalk;
      meaningAfterWalk = null;
      if (farFromThing(m.thing) <= MEAN_REACH + 0.25) controls.meanOn(m.meaning, m.thing);
    });
    guard("the menu", () => {
      xrConsole.update(dt, camera, renderer.xr.isPresenting);
      lookBeside?.update(dt, xrConsole, camera, rig.position.y);
      // The console's own button sits where a keyboard of its own comes up, and shows through it: away while typing there.
      if (panels!.keyboard.open && !panels!.keyboard.inMenu) xrConsole.group.visible = false;
    });
    guard("what is pointed at", () => {
      const at = gates[aimed];
      // A hall's doorway, pointed at: as its sign says it.
      const hallAt = aimed >= gates.length ? hallGates[aimed - gates.length] : undefined;
      const hallDoor = hallAt ? hallOfGate.get(hallAt)?.doorOf(hallAt) : null;
      const rated = at ? doorRatings.words(coordinateOf(at.place)) : "";
      // A tile pointed at says what it means: in the card on a flat screen, and in front of its door in a headset.
      const tileGate = tile ? allGates()[tile.door] : undefined;
      const besideLabel = !tile ? null : tile.door < gates.length ? gates[tile.door]!.door.label : tileGate ? (hallOfGate.get(tileGate)?.doorOf(tileGate)?.label ?? null) : null;
      if (tile && besideLabel) controls.setTarget(`${tile.offer.name}: ${besideLabel}`, [tile.offer.words]);
      else if (hallAt && hallAt === mainDoorGate && mainPlace) controls.setTarget(`${mainPlace.title}, at ${host(mainPlace.url)}`, []);
      else if (hallDoor) controls.setTarget(`${hallDoor.label}${hallDoor.destination.url ? `, at ${host(hallDoor.destination.url)}` : ""}`, hallDoor.why ? [hallDoor.why] : []);
      // A thing the world said a meaning of: its words ("Take the ball"), or the meaning's own.
      else if (thingAimed) controls.setTarget(thingAimed.says ?? meaningWord(thingAimed.meaning), []);
      // Pointed at the shut gate: what it is and why it is shut, beside the controls like anything pointed at.
      else if (!at && !panelAimed && gate && gateAimed()) controls.setTarget("The way in", [gate.why]);
      else controls.setTarget(at ? `${at.door.label}, at ${host(at.place.url)}` : "", rated ? [rated] : []);
    });
    guard("the doors", () => {
      gates.forEach((g, i) => {
        g.gate.offers.point(tile && tile.door === i ? tile.offer : null, renderer.xr.isPresenting);
        g.gate.aimed = i === aimed ? 1 : 0;
        g.gate.update(t, dt);
      });
      // A hall's doorways: pointed at and lit as these are; each hall steps its own, by where the visitor is.
      hallGates.forEach((gt, k) => {
        gt.offers.point(tile && tile.door === gates.length + k ? tile.offer : null, renderer.xr.isPresenting);
        gt.aimed = gates.length + k === aimed ? 1 : 0;
      });
      // The main door is in no hall: it steps itself (its tunnel, its light).
      mainDoorGate?.update(t, dt);
      camera.getWorldPosition(head);
      for (const h of halls) h.hall.update(dt, head);
    });
    if (wormhole) guard("door plane", () => {
      // Reconcile the final rig and gates after the last hall change and before either eye draws.
      const allowed = !!state.ready && !handle.standingTest?.() && !state.leaving && !sitting.going && !sitting.place && crossing.state === "none";
      if (putByHeadset) { putByHeadset--; doorWalk.reset(); }
      const { decision, index, active, surfaces: apertures } = doorWalk.update(surfaces, camera, renderer, rig, dt, allowed, handle.doorPanels?.());
      if (active >= 0 && active < surfaces.length) {
        const gate = surfaces[active]!;
        gate.aimed = Math.max(gate.aimed, decision.mix);
      }
      crossing.preview(allowed ? decision : { cover: false }, apertures[active]);
      if (index >= 0) void go(index, "walked", decision.commit);
      presence.maskDoors(apertures);
      presence.setTransit(crossing.frameMode() === "cover");
    });
    if (playerHands) guard("first-person hands", () => playerHands.present(undefined, dt));
    guard("drawing", () => {
      // What a world gave `cullByBox`: left out of this frame where none of its box is in view of the camera about
      // to draw (in a headset, both eyes' at once, brought to this frame's pose first), and back straight after.
      const hidden: THREE.Object3D[] = [];
      if (culledByBox.length) {
        let seeing: THREE.Camera = camera;
        if (renderer.xr.isPresenting) {
          renderer.xr.updateCamera(camera);
          seeing = renderer.xr.getCamera();
        } else camera.updateMatrixWorld();
        cullView.setFromProjectionMatrix(cullMatrix.multiplyMatrices(seeing.projectionMatrix, seeing.matrixWorldInverse));
        for (const c of culledByBox) {
          if (!c.object.visible || cullView.intersectsBox(cullBox.copy(c.box).applyMatrix4(c.object.matrixWorld))) continue;
          c.object.visible = false;
          hidden.push(c.object);
        }
      }
      try {
        crossing.renderFrame(renderer, () => {
          renderer.render(scene, camera);
          drawn++;
        });
      } finally {
        for (const o of hidden) o.visible = true;
      }
    });
    kit.drawnWith?.afterFrame?.(frameAt, performance.now());
  });
  // Out of a door, if they came through one. A browser may hold this back until their first touch.
  if (context) sounds.play("arrive");
  state.ready = true;
  worldOpened();
}

/** A meaning as a word to show where a world gave none: "Take", "Let go". */
const meaningWord = (meaning: string): string => {
  const w = meaning.replace("-", " ");
  return w[0]!.toUpperCase() + w.slice(1);
};

function host(url: string): string {
  const chk = checkDestination(url);
  return chk.ok ? chk.value.hostname : "an address that can't be read";
}
