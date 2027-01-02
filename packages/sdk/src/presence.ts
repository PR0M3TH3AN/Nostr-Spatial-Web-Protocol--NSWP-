/**
 * Other people in a room, for a world drawn with Three.js: their figures, their names and pictures, what they
 * write, what they hold, and their voices from where they stand (spec §9.4, §9.8). It sends the visitor's own
 * pose, and keeps personal space.
 *
 * Everything here that isn't drawing is the same for a world made with another engine: `drawn()` gives such a
 * world each person as plain shapes and pictures to draw for itself (engine-people.ts), from this one copy.
 */
import { equipmentOf, inputOf, routerOf, tellHolds } from "./hand-holds.js";
import type { HandContacts, PresentedItem } from "./hand-actions.js";
import { handsOff, heardPad } from "./hands-off.js";
import { createOwnGrips, type OwnGripsOptions } from "./own-grips.js";
import { letPinchGo, takePinch } from "./pinch-taken.js";
import { createHeldLamps, type HeldLamps, type Lit } from "./held-lamp.js";
import { createRoomMic, setSpeakRoomOfPage } from "./speak-room.js";
import * as THREE from "three";
import { buildLit, parseLit, hypot, bubbleSeconds, canBeWorn, docentScreens, emojiOnly, FACE_EMOJI_MS, buildTints, cleanItemsRule, itemAllowed, type ItemLists, cleanTints, ENTRY_CLEAR, itemCoordinate, isTryingItem, parseTints, pickEntryPlace, type EntryPlace, type Item, decodeLook, spawnOffset, type Pose, type Transform } from "@nswp/core";
import { createFigure, type Figure, type FigureStyle } from "./figure.js";
import { createStandIn } from "./stand-in.js";
import { createDocent, DOCENT_STANDING_EYES, docentFile, docentFileNow, docentPlan, docentStance, isDocent } from "./docent.js";
import { holdInHand, howHeld, mirroredGrip, palmOnGrip, type HowHeld } from "./held.js";
import { heldModelOn, type HeldModel } from "./held-hands.js";
import { createRoomSay } from "./room-say.js";
import { createHeldTag } from "./held-tag.js";
import { onSceneFrame } from "./scene-frame.js";
import { atShoulder, clearParts, HELD_HOLD, HELD_HOLD_SHOULDER, heldCounter, HELD_HOLD_TOUCH, heldSize, placeInView, type HeldCover, type HeldPart, type ViewHold } from "./held-view.js";
import { createHeldClear } from "./held-clear.js";
import { drawnOver } from "./held-over.js";
import { viewCovers } from "./view-covers.js";
import { currentForm } from "./form.js";
import { inPalette } from "./docent-paint.js";
import { prepareRoom, type JoinOptions, type Member, type RoomSession } from "./room.js";
import { arrivalOpacity, doorPrivacy, transitPose } from "./door-privacy.js";
import type { DoorSurface } from "./portal-threshold.js";
import { goneFrom } from "./gone.js";
import { loadBlocked, storeBlocked, withBlocked, withoutBlocked, type Blocked } from "./blocks.js";
import { MUSIC_DUCK, MUSIC_RANGE, musicFade, musicToHear, OTHERS_STEPS, stepsHeard, STRIDE } from "./sound-store.js";

import { loadPicture, loadPictureDots, onPicturesChange, showsPictures } from "./picture.js";
import { CHEST_DOTS, emojiDots, EYE_DOTS } from "./docent-screens.js";
import { onChatChange, showsChat, wrapWords } from "./ui/chat.js";
import { setAimScale } from "./desk.js";
import { applyTints, showsItems, type Items } from "./items.js";
import { mayHold } from "./hold.js";
import type { Play, PlayOptions } from "./play.js";
import { itemActs, latePlay } from "./play-late.js";
import { mayWear } from "./hold.js";
import { drawnAtOwnSize, keepSize, keptSize, onOwnSizeChange } from "./own-size.js";
import { createSizeReader, type SizeReader } from "./size-reader.js";
import type { PlayerSize } from "@nswp/core";
import type { ItemBoxOptions } from "./item-box.js";
import { devicesOut } from "./devices-out.js";
import { byName, identityKey, onPageRules, pageRules, signerNamed, worldSigner } from "./ui/identity.js";
import type { FileFault } from "./file-hosts.js";
import { chooseLooks, createLookModels, lookBudget, worldDrawsModels, onModelsChange, ownLookNote, showsModels, type LookModels, type LookRefusal } from "./look-models.js";
import { LOOK_HEIGHT, lookHeight, markGrid, type NostrEvent } from "@nswp/core";
import { createCancelled } from "./cancelled.js";
import { createPaidShown, type PaidShown } from "./paid-shown.js";
import { headYaw } from "./turn.js";
import { watchArrival, type ArrivalStill } from "./arrival-still.js";
import { makeLabel, setLabelText, type LabelMaker, type LabelOptions } from "./label-atlas.js";
import { noteHit } from "./press-pointer.js";


/** How long after joining a visitor counts as arriving, whatever they do: within this, someone found inside them moves them aside. */
const ARRIVING_SECONDS = 6;
/**
 * How near the free hand's grip must be to what the other hand holds for its grip press to take it, in metres from the
 * thing's bounding ball: on it, or a finger's width off. A tracked hand's pinch takes it within the same, measured from
 * where it pinches (between the thumb's and index's tips).
 */
export const SWAP_REACH = 0.06;
/** How near the front grip of what the other hand holds a free hand is on it, in metres: its trigger is the lamp's then. */
export const FRONT_REACH = 0.16;

export interface PresenceOptions {
  /**
   * Where the visitor arrived, for stepping them aside if they join and find themselves inside someone (protocol/
   * 01-worlds.md, "Places to arrive"): the places of the entry point they came by (`entryPlaces`), where they may
   * stand, and whether they are stepping or turning now. Asked when they join, and again when they join another
   * room than the last: somebody who walks from their own room into a place many are in arrives there too, where they
   * stand at one of its places. Anywhere else in it they are left where they are. Only the one arriving is ever moved,
   * once, soon after they join, and never while they are stepping or turning; in a headset it is the same jump a
   * step is, never a slide, made through `jump` where it is given (the headset input's, which fades it for someone
   * whose `fade` is on). Left out, they are stepped a little way round their spot as before (`spawnOffset`).
   */
  arrival?: () => { places: readonly EntryPlace[]; canStand?: (x: number, z: number) => boolean; moving?: () => boolean; jump?: (fn: () => void) => void } | null;
  /**
   * A seat of this world's under (x, z), over the floor (docs/plans/seats.md, part 3): its top's height. Someone whose
   * size says they are seated over one is drawn sitting on it, on its height, with no small seat of their Docent's
   * own. Left out, every seated Docent sits on its own.
   */
  seatAt?: (x: number, z: number) => number | null;
  /**
   * The height of the floor everyone here stands on. The room is told only where a head is, so somebody crouched at a
   * desk is a head lower down: their figure is kept with its feet on this floor, not sunk into it. Left out, a figure
   * stands its eyes' height under the head, wherever that is. Not for a headset, whose hands say where the body is.
   */
  floor?: () => number;
  /**
   * The world's own rules for its rooms (protocol/10-identity.md, "A world's own lists"), as its gate last read
   * them: the identity keys its owner keeps out, and whether its rooms show only named people. Asked each time a
   * room is joined, and again when `rulesChanged()` is called. Left out, the page's own gate's (`pageRules` in
   * ui/identity.ts), taken again whenever that gate reads a change; with no gate, a room is as it always was.
   */
  worldRules?: () => { blocked: readonly string[]; namedOnly: boolean; invited?: readonly string[] | null; takesGuests?: boolean; guestItems?: boolean };
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The object that moves the visitor around; the camera is inside it. */
  rig: THREE.Object3D;
  /**
   * What says whether the visitor is in a headset: a Three.js renderer, or for a world drawn by something else,
   * anything that answers the same two questions.
   */
  renderer: { xr: { readonly isPresenting: boolean; getSession(): XRSession | null; getControllerGrip?(i: number): THREE.Object3D; getFrame?(): XRFrame | null; getReferenceSpace?(): XRReferenceSpace | null } };
  /** XR controller target-ray spaces, as from `renderer.xr.getController(i)`: where each hand points, for aiming. */
  controllers: THREE.Object3D[];
  /**
   * Where each hand grips, as from `renderer.xr.getControllerGrip(i)` (WebXR's grip space): what the room is told of
   * a hand, and what a visitor's reach is read from. Left out, the renderer's own, put beside the controllers.
   */
  grips?: THREE.Object3D[];
  /** CSS colour for name labels. */
  labelColor?: string;
  /**
   * What fetches and checks items (items.ts), for a world that lets visitors carry things in
   * (protocol/17-items.md). Left out, nothing anyone holds is drawn.
   */
  items?: Items | null;
  /** The lamps and lasers on held things (held-lamp.ts), where the page made the list itself; left out, it is made here. */
  lamps?: HeldLamps;
  /**
   * What this world does with items: "none", "allowed" or "play". Asked each time. Left out, allowed, as a world
   * that says nothing is. With no `items` to fetch them with, it is always none: nothing could be drawn.
   */
  itemsRule?: () => string;
  /**
   * This world's own lists of the items it takes (protocol/17-items.md, "A world's lists": `items_only`,
   * `items_refused`), from its world.json or announcement. Asked each time. An item they refuse isn't drawn on anyone,
   * does nothing, and its holder is told "Not allowed here" on it. Left out, every item its rule allows.
   */
  itemLists?: () => ItemLists;
  /**
   * Paid things others hold or wear (`createPaidShown`; protocol/10-identity.md, "A paid thing held or worn shows its
   * proof"): one is drawn on a member only beside a proof that checks out, and they are seen holding or wearing
   * nothing otherwise. Left out, the kit makes one from `items` and the selling services' own cancelled lists.
   */
  paid?: PaidShown;
  /**
   * This visitor's own paid things: for a thing, null where it is free, or the proof they show beside it (null where
   * none has come yet). A paid thing is said to the room only with its proof, and only where they show what they
   * bought (`showsBought`). Left out, a paid thing of theirs is never said to the room: there is no proof to show.
   */
  ownPaid?: (item: string) => { proof: string | null } | null;
  /** Whether this visitor shows others what they bought (decision 14). Asked each time; left out, they do. */
  showsBought?: () => boolean;
  /**
   * Whether an item's own logic runs in this world, in its locked box (item-box.ts), and where the box's page is
   * served. Left out, items are shapes here and do nothing of their own.
   */
  itemScripts?: boolean | ItemBoxOptions;
  /**
   * For a trial only: what a held thing keeps clear of on a flat screen, in the page's pixels, in place of what the kit
   * knows covers the view (`viewCovers`: its bar, the thumb buttons, the touch pad, a client's menu). A page passes
   * nothing: the kit's own parts say themselves.
   */
  heldClearOf?: () => HeldCover[];
  /**
   * For a trial only: a hold in place of the kit's, or null for the kit's. The kit chooses it from the form it knows:
   * `HELD_HOLD_TOUCH` on a touch screen held upright (this page's own size: a frame's, under a client), else `HELD_HOLD`.
   */
  heldHold?: () => ViewHold | null;
  /** The world's sounds: an item's own sounds are played through them, at the visitor's own volume. */
  sounds?: PlayOptions["sounds"];
  /** Whether a shape of this world is solid to things items send out. Left out, every mesh that can be seen is. */
  solid?: PlayOptions["solid"];
  /** Be told when something an item sent out sticks to a shape of this world: what that means is the world's rule. */
  onStruck?: PlayOptions["onStruck"];
  /** Be told of every thing sent that comes to rest, on anything, and where on a person (`Landed`). */
  onLanded?: PlayOptions["onLanded"];
  /** Which bullets glow as they fly here: every one, every fourth and a magazine's last three (left out), or none. */
  tracers?: PlayOptions["tracers"];
  /** The world's own colour and whether things may move for the visitor, for what is drawn of how they are. */
  theme?: PlayOptions["theme"];
  /**
   * True for a world drawn by another engine: things in play are kept as places and directions, and that engine
   * draws them and says what each ran into (`play.snapshot()`, `play.met()`).
   */
  deferredPlay?: boolean;
  /**
   * Whether the item in hand is up at the visitor's eye, where something other than this draws it there. Left
   * out, this brings it up itself (`setSighting`).
   */
  sighting?: () => boolean;
  /**
   * The visitor's own look, in its inline form (spec §4.2), for the others in a
   * room to draw them by: usually `arrival.look()`. A function is asked each
   * time a room is joined. Left out, they are drawn as their session key generates.
   */
  look?: string | (() => string | undefined);
  /**
   * Be told when `look` says something new after the page came up (usually `arrival.onLook`: the visitor's client's
   * first word, under a client). The room they are in is told again; the next one is joined with it.
   */
  onLookChange?: (fn: () => void) => () => void;
  /**
   * Who the visitor is, if they came by name (protocol/10-identity.md):
   * usually `() => arrival.identity()`. Asked each time a room is joined.
   * Left out, they are a guest.
   */
  identity?: JoinOptions["identity"] | (() => JoinOptions["identity"] | undefined);
  /**
   * Draw other people in this world's own colours (spec §4.2, "What a world may change"): `palette`, each look's
   * colours the nearest of it, on the Docent. `material` and `omit` were the old figure's and are read and ignored
   * (one console line says so): people are the Docent in every world.
   */
  figureStyle?: FigureStyle;
  /**
   * What other people are drawn as, where they wear no model of their own (docs/plans/docent-figure.md): the Docent,
   * the kit's standard body, in each one's look's colours (and a world's `figureStyle.palette`), in every world. While
   * its file is on its way, or where it can't be had, a plain stand-in holds their place (stand-in.ts), never the old
   * figure of parts. `"simple"` is only for a world made with another engine, whose engine draws the old figure's
   * shapes until it draws the Docent (engine-presence.ts); a Three.js world doesn't set it.
   */
  figure?: "docent" | "simple";
  /**
   * Whether people's pictures are shown on the Docents' faces and chests here: their profile picture on the eye, their
   * banner (or picture) on the chest, as each one's look chooses (`eye`, `chest`). Left out, they are, for a visitor
   * who sees pictures at all; false, a face or a chest that would show a picture shows what their mark gives instead,
   * for everyone here (an emoji their look chose still shows). The visitor's own switch still turns pictures off
   * for them anywhere.
   */
  pictures?: boolean;
  /**
   * What this world draws of people's own models (protocol/05-looks.md, "A model of your own"): its manifest's
   * `avatar`, as `parseManifest` reads it. Asked each time it matters. Left out, or with no `vrm` or `glb` in its
   * `formats`, everyone is drawn as their simple look, as before; with `dress: "own"`, too, since the world dresses
   * everyone itself.
   */
  looks?: () => { formats: readonly string[]; dress?: "own"; height?: readonly [number, number]; maxFileSizeMb?: number; maxTriangles?: number } | null;
  /**
   * The visitor's own look note, signed by their own key, to hand to the room where it names a model of theirs.
   * Asked each time a room is joined. Left out, the one their arrival named (`ownLookNote`), in a world that draws
   * models; none in one that doesn't.
   */
  avatar?: NostrEvent | null | (() => NostrEvent | null | undefined | Promise<NostrEvent | null | undefined>);
  /** What fetches and checks people's models (look-models.ts). For tests; left out, the kit's own. */
  lookModels?: LookModels;
  /** Called whenever membership, status or the microphone changes. */
  onChange?: () => void;
  /** False where this world draws what people write in a way of its own: no line is drawn over anyone's head. */
  bubbles?: boolean;
}

/**
 * Where one of the room's other members is (`Presence.roomHeads`), for a world's own scene: its NPCs and bodies keeping
 * room from live players. `id` is this page's own name for them, the same for as long as the page is open (`m1`,
 * `m2`, ...), and never their key or their name: a scene is told where people are, not who.
 */
export interface RoomHead {
  id: string;
  /** Their head, in the world's own space: x, height, z (metres). */
  at: [number, number, number];
  /**
   * Where their head faces: its turn about up, in radians, in the world's own space (`headYaw`, -π to π), as three.js turns
   * things: 0 looking along -z, a quarter turn (π/2) looking along -x. Forward on the floor is
   * `[-Math.sin(yaw), -Math.cos(yaw)]` (x, z). From the head's rotation the room already sends; nothing more on the wire.
   */
  yaw: number;
  /**
   * Whether they are in a headset: the room's pose packet carries a hand (its float 21 isn't 0). At a desk or on a
   * phone it never does. In a headset with neither hand seen (both controllers put down and hands not tracked) it is
   * false until a hand is.
   */
  headset: boolean;
}


/**
 * Whether a member's latest pose says they are in a headset (`RoomHead.headset`): it carries a hand, which the room's
 * pose packet does only from a headset (its float 21 not 0). None yet, or at a desk or on a phone: false.
 */
export function inHeadset(pose: Pose | null | undefined): boolean {
  return !!(pose?.left || pose?.right);
}

/**
 * This page's own names for the room's members: `m1`, `m2`, ... in the order they were first seen, the same for each
 * while the page is open (one who leaves and comes back keeps theirs). Nothing of the key is in it.
 */
export function createRoomIds(): (key: string) => string {
  const ids = new Map<string, string>();
  return (key) => {
    let id = ids.get(key);
    if (!id) ids.set(key, (id = `m${ids.size + 1}`));
    return id;
  };
}

export interface AvatarInfo {
  pubkey: string;
  name: string;
  visible: boolean;
  opacity: number;
  /** Seated on one of this world's seats: its top's height; else null. */
  onSeat: number | null;
  /** Whether their Docent shows the small seat of its own (seated on nothing of the world's); null for no Docent. */
  ownSeat: boolean | null;
  head: number[] | null;
  hands: [boolean, boolean];
  audioLevel: number;
  /** How they are being drawn. */
  look: Member["look"];
  /** What their figure is: the Docent; a stand-in while its file is coming, or where it can't be had; or the simple figure, in an engine's world only. */
  figure: "docent" | "stand-in" | "simple";
  /** Steps their Docent has taken here: for tests. */
  steps: number;
  /** How their Docent stands now (`docentStance`): for tests. Null for the simple figure. */
  stance: ReturnType<typeof docentStance>;
  /** What their Docent's screens show now (`DocentFigure.showing`): for tests. Null for the simple figure. */
  screens: { face: "picture" | "set" | "named"; chest: "banner" | "mark" | "designation" } | null;
  /** The emoji their Docent's eye shows now (written alone in the room, set with `/face`, or their look's `eye`), or "": for tests. */
  faceEmoji: string;
  /** What their Docent's chest shows now (`docentScreens`): an emoji, or `banner`, `picture` or `mark`; "" before it is painted. For tests. */
  chestShows: string;
  /** True until their pass has checked out. */
  guest: boolean;
  /** The identity key behind them, if proven. */
  identity: string | null;
  /** What is written over their head now, or "". */
  saying: string;
  /** This visitor has stopped hearing them. */
  muted: boolean;
  /** They are offering their music to people nearby. */
  music: boolean;
  /** Their music is being asked for and played here. */
  hearing: boolean;
  /** How loud their music is being played here, after distance and ducking, from 0 to 1. */
  musicVolume: number;
  /** How loud their music is arriving, before any of that. */
  musicLevel: number;
}

/** How one person is being drawn: their own model, or their simple look and why. For tests and a person's card. */
export interface LookInfo {
  pubkey: string;
  /** The hash of the model they wear, or null for none. */
  model: string | null;
  drawn: "model" | "simple";
  /**
   * Why they are drawn simple: `none` (they wear no model), `world` (this world draws none of that format, or
   * dresses everyone), `off` (this visitor turned models off), `person` (this visitor chose their simple look),
   * `crowd` (more than `LOOK_MODELS_AT_ONCE` nearer), `loading`, or why the file was refused. Null when drawn.
   */
  why: "none" | "world" | "off" | "person" | "crowd" | "loading" | LookRefusal | null;
  /** How tall the model is drawn, in metres, or null. */
  height: number | null;
}

/**
 * What a world's own held thing does (`Presence.holdOwn`): the words of its two presses, as a Bag item's are said
 * ("Fire", "Reload"), and what its second press does. The first press is the world's own to take, from the holding
 * hand's trigger, as it does now.
 */
export interface OwnHeldDoes {
  /** Opt-in local contact anchors. Without a presenter, the legacy grab and swap rules still apply. */
  contacts?: HandContacts;
  /** The first press's word, for the tag over the holding hand: "Fire". None, and the tag doesn't say the trigger. */
  use?: string;
  /** The second press's word: "Reload". With it, B (Y on the left) on the holding hand is the second press. */
  second?: string;
  /** The second press: B or Y on the holding hand in a headset, as for a Bag item. */
  onSecond?(): void;
  /** The thing went into the other hand (the free hand took it, or "Swap hands"): draw it on that side at a desk. */
  onSide?(side: "left" | "right"): void;
}

/** A world's own thing held as a Bag item is (`Presence.holdOwn`). */
export interface OwnHold {
  /** The hand it is in now. */
  readonly side: "left" | "right";
  /** Let it go: the hand opens, and the thing is taken out of the palm (put it where you keep it). */
  release(): void;
}

export interface Presence {
  readonly session: RoomSession | null;
  /**
   * Whether a join is on its way with nobody in the room yet, whoever asked for it: true from `join` until the room is
   * joined, the join is refused, or `leave`. Going from one room to another counts: the room's keys keep their places on
   * the bar meanwhile (room-controls.ts).
   */
  readonly joining: boolean;
  /** Whether the visitor is in a headset now. */
  readonly presenting: boolean;
  /** The room's name where it was joined by one (a private room, or an open room by name), or null in a world's open room. */
  readonly roomName: string | null;
  /**
   * Whether the room is private: joined by a name that is its invitation (`#room=`), not the world's open room and not
   * an open room by name (`join(name, { open: true })`). A private room doesn't travel through doors.
   */
  readonly roomPrivate: boolean;
  readonly micOn: boolean;
  /**
   * Join the room. Refused, with plain words in the error, where the world's rules would keep this visitor out of
   * it: a guest in a world whose rooms show only named people, or someone the world's owner keeps out.
   */
  join(name: string | null, options?: { open?: boolean }): Promise<void>;
  /**
   * Say a value of the world's own to everyone in the room, and to anyone who joins later (protocol/06-rooms.md, "A
   * world's own values"): `name` is `<world>:<word>` (a-z, 0-9 and -, 32 characters at most, never the kit's own
   * `juke:` or `room:`), `value` anything JSON of 4096 bytes at most; `null` holds it no more. Only the latest of each
   * name goes, at most one a second (said oftener, the latest goes at the second), over the room's own connections and
   * never a relay. Kept for the next room joined, and said there by itself. False, and nothing said, for a name or
   * value outside those limits, or with no room joined.
   */
  /** With roomOnly the value expires when leaving, before a new room can hear it. */
  say(name: string, value: unknown, options?: { roomOnly?: boolean }): boolean;
  /**
   * Be told each member's value of `name` (their session key, and the value): at once for each held now, then each
   * new one, and `null` when they hold it no more, leave or drop (as `onGone`), or when this visitor leaves the room.
   * Of a name, the 64 most recent members' are held. Stays through `leave()` and the next `join`. Returns how to stop.
   */
  heard(name: string, fn: (sessionPubkey: string, value: unknown) => void): () => void;
  /** The world's rules for its rooms have changed (its gate read a newer list): the room here takes them at once. */
  rulesChanged(): void;
  leave(): void;
  setMicrophone(track: MediaStreamTrack | null): Promise<void>;
  /** For the keyboard's Speak (`voice.room`): the room doesn't hear them while they speak to it, whatever microphone it has then. */
  readonly speaking: { track(): MediaStreamTrack | null; hush(on: boolean): void };
  /** A quiet test tone to use in place of a microphone. */
  testTone(): MediaStreamTrack;
  /** Tell the others you are recording what you see, or have stopped. They are shown a light on your figure. */
  setRecording(on: boolean): void;
  /** The item this visitor is holding, by its coordinate, or "". */
  readonly holding: string;
  /**
   * Take an item in hand, or put it away with "" (protocol/17-items.md). It is drawn for the visitor and said to
   * the room. Refused, with a few words why, where the world has no items, the item can't be held, or it has to
   * be granted.
   */
  setHolding(item: string, tints?: Record<string, string>): Promise<{ ok: boolean; said: string }>;
  /**
   * Choose the colours of what is in hand (protocol/17-items.md, "A holder's own colours"): for each of the item's
   * tints, a colour. It is recoloured at once, and the room is told. A tint left out is as its maker made it.
   */
  setTints(tints: Record<string, string>): void;
  /** The colours chosen for what is in hand now. */
  readonly tints: Record<string, string>;
  /** The lamps and the lasers on what anyone here holds, kept in step each frame: whoever makes their light reads this. */
  readonly lamps: HeldLamps;
  /**
   * Turn the lamp or the laser of what is in hand on or off (protocol/17-items.md, "A lamp and a laser"). The room is
   * told. What the thing hasn't got stays off; each thing begins with both off, and once put away and taken up again
   * in this visit it has on what it had.
   */
  setLit(lit: Partial<Lit>): void;
  /** Whether that controller is the free hand's, on the front grip of what the other hand holds, in a headset. */
  onFront(hand: number): boolean;
  /** The hat this visitor wears on their head, by its coordinate, or "". */
  readonly wearing: string;
  /**
   * Put a hat on, in the colours they chose for it, or take it off with "" (protocol/17-items.md, "Worn things").
   * One at a time: another takes the place of the one worn. The same hat again only recolours it. It is drawn on
   * their Docent for the others, in place of their look's accessory, and said to the room. Refused, with a few words
   * why, where the world has no items, the thing isn't a hat, or its file is over a hat's limits.
   */
  setWearing(item: string, tints?: Record<string, string>): Promise<{ ok: boolean; said: string }>;
  /**
   * Say again what this visitor holds and wears, and the proofs beside paid things: when a proof comes, or they turn
   * showing what they bought on or off (`ownPaid`, `showsBought`).
   */
  retellPaid(): void;
  /**
   * Items in play (play.ts): what the item in hand does on a press, the things sent out, and how this visitor is.
   * Null in a world that draws no items.
   */
  readonly play: Play | null;
  /** Which hand holds the item in a headset: the index of its controller, or -1 at a desk or with nothing held. */
  readonly holdingHand: number;
  /**
   * Which hand the item is in: "right" until they take it in the other. In a headset the free hand's grip pressed on
   * the thing takes it (`SWAP_REACH`), or a tracked free hand's pinch on it; everywhere, `swapHands`. At a desk and on a phone it is the side of the view the
   * thing is drawn on.
   */
  readonly heldSide: "left" | "right";
  /** Take what is held into the other hand (the "Swap hands" press): nothing is dropped between. */
  swapHands(): void;
  /**
   * Hold a thing of the world's own as a Bag item is held (docs/backlog/worlds-own-held-things.md): in a headset it is
   * put in the holding hand's palm by its grip (`how`, as `howHeld` works it out), aimed along that hand's ray, each
   * frame, and the hand closes round it; the free hand's grip or pinch takes it (`SWAP_REACH`), as "Swap hands" does at
   * a desk and on a phone; the room is told which hand (`hand:left`, NSWP-06); the tag over the hand says its presses;
   * and B (Y on the left) on the holding hand is its second press. A Bag item held is put away first, and taking one
   * from the Bag lets this go. At a desk and on a phone the world still draws it, on the side `OwnHold.side` says.
   */
  holdOwn(thing: THREE.Object3D, how: Pick<HowHeld, "grips" | "carry">, does?: OwnHeldDoes): OwnHold;
  /** Whether anything is held: a Bag item, or a world's own thing (`holdOwn`). */
  readonly holdsAnything: boolean;
  /** What the held thing's two presses are, a Bag item's or a world's own: null where nothing held does anything. */
  readonly heldDoes: { use: string; second: string } | null;
  /** The held thing's second press (Reload), whichever holds it: a Bag item's logic, or a world's `onSecond`. */
  pressSecond(): void;
  /**
   * What they hold in their own hand in a headset, for tests: what it is, the palm it is in, how far its grip's point is from that
   * palm, how far its front is from the holding hand's ray and its up from the world's (degrees), how the kit's held
   * hand closes round it and whether its controller is drawn (null where no held hand is). Null at a desk or with
   * nothing held.
   */
  /**
   * The tag over the holding hand in a headset (held-tag.ts): which control does what ("Trigger Fire", "B Reload"),
   * the hand, and how far it has come in (0 away, 1 shown). For tests.
   */
  readonly heldTag: { lines: [string, string][]; side: "left" | "right" | null; k: number };
  readonly ownHeld: { item: string; palm: string; gripOff: number; offRay: number; tilt: number; inGrip: number[] | null; roll: number; hand: { pose: string; amount: number; clip: boolean } | null; controllerShown: boolean | null; side: "left" | "right" | null; otherHand: { pose: string; amount: number; clip: boolean } | null; otherControllerShown: boolean | null } | null;
  /**
   * How what they hold sways as they walk, across and up, as shares of how far off it is drawn: for another
   * engine to add to where it draws the thing. Nought and nought while they stand, aim along it, or want no motion.
   */
  readonly heldBob: [number, number];
  /**
   * Where what they hold shows on a flat screen, in the page's pixels (its box's corners projected), or null with
   * nothing in hand or in a headset: for a trial to see it is clear of what is pressed.
   */
  heldOnView(): { x: number; y: number; w: number; h: number } | null;
  /**
   * For tests: the held thing as it is drawn in a flat screen's view: the hash its model was made from (fetched and
   * checked against it), and where its parts that matter fall on the page, in pixels. Null with nothing in hand, or in
   * a headset.
   */
  heldDrawn(): { model: string; parts: { part: "sight" | "muzzle" | "counter"; x: number; y: number }[] } | null;
  /**
   * Aim along the sight of what is in hand, at a desk, or stop: it is brought up to the eye, and they see as much
   * narrower as the item asks (never narrower than a little under half). Nothing happens for an item with no sight.
   */
  setSighting(on: boolean): void;
  readonly sighting: boolean;
  /** Stop, or let again, what one person's items do from reaching this visitor. Nobody is told. For a place that only allows items. */
  muteItems(pubkey: string, on: boolean): void;
  isItemsMuted(pubkey: string): boolean;
  /** What this world does with items: "none", "allowed" or "play". */
  readonly itemsRule: string;
  /**
   * How this visitor's own Docent shows them to the others, for a selfie or a mirror: their picture and banner as their
   * pass says (in a room), and the emoji they set on their face. Null where this world draws people as the simple
   * figure, or the Docent's file couldn't be had.
   */
  selfDocent(): { picture?: string; banner?: string; face?: string; wearing?: string; hat?: () => THREE.Object3D | null; size?: PlayerSize } | null;
  /**
   * This visitor's size as their headset has read it so far (docs/plans/docent-figure.md, phase 2), or what it began
   * from; null at a desk, before a reading, or with "Drawn at my own size" off.
   */
  readonly sizeRead: PlayerSize | null;
  /** How this visitor looks to the others: for a selfie, or a mirror. */
  selfLook(): Member["look"] | string;
  /** Show for a few seconds where one member is: a column of light over their head. */
  pointOut(pubkey: string): void;
  /**
   * Whose picture a ray is on, by their session key, or null. A picture over someone's head is a button: a world
   * asks this wherever it asks what a pointer is on. The ray's `camera` must be set, as for any sprite.
   */
  personAt(raycaster: THREE.Raycaster): string | null;
  /**
   * Where someone is from the visitor's own head: how far in metres, and how far to one side (-1 is hard left, 1
   * hard right). For a sound they made. Null for someone not drawn yet.
   */
  whereIs(pubkey: string): { distance: number; pan: number } | null;
  /**
   * Be told when someone has gone from the room (their goodbye, or they dropped out), and where they last were in
   * the world: their head, from the place they last sent, or null where none was heard in the last 3 s, so a stale
   * place is never taken for where they went, and null while the others aren't drawn (`setHidden`). Not for anyone
   * the visitor blocked, nor for everyone at once when the visitor leaves the room themselves. Returns how to stop
   * being told.
   */
  onGone(fn: (pubkey: string, at: THREE.Vector3 | null) => void): () => void;
  /** Press whoever's picture the ray is on, as choosing them from the People list does. True if someone was. */
  pressAt(raycaster: THREE.Raycaster): boolean;
  /** What pressing a picture does. The room's controls set it. */
  onPerson(cb: (pubkey: string) => void): void;
  /** Everyone else in the room, as they are being drawn. */
  people(): Member[];
  /** How loud other people's voices are for this visitor, from 0 to 1. Theirs to set, and nobody else's. */
  setVolume(volume: number): void;
  /**
   * Stop drawing the others, or draw them again: for the moments a visitor is shut in the crossing's room, where
   * someone standing in the same spot would otherwise be in it with them. They are still there, and still heard.
   */
  setHidden(hidden: boolean): void;
  /** During a crossing, resend only a previously published head in this room. No arrival pose before release. */
  setTransit(held: boolean): void;
  /** After update and threshold sampling, before every drawing pass. */
  maskDoors(gates: readonly DoorSurface[]): void;
  /** Whether this visitor is offering their music to people nearby. */
  readonly musicOn: boolean;
  /** How many members their music is going to now. */
  readonly musicListeners: number;
  /**
   * Offer music to people nearby, or stop (null). It is sent only to members who are near and have turned on
   * hearing shared music. It ends when the visitor leaves the room.
   */
  shareMusic(track: MediaStreamTrack | null): Promise<void>;
  /** Whether to hear music people nearby share, and how loud. Off until the visitor turns it on. */
  setHearShared(on: boolean, volume: number): void;
  /** Stop hearing one member's music, or hear it again, whether or not they are sharing any now. Their voice is not affected. */
  muteMusic(pubkey: string, on: boolean): void;
  isMusicMuted(pubkey: string): boolean;
  /** Whether this visitor is offering their screen to the room. */
  readonly screenOn: boolean;
  /** How many members their screen is going to now. */
  readonly screenViewers: number;
  /**
   * Offer a screen to the room, or stop (null). It is sent only to members who ask to watch. It ends when the
   * visitor leaves the room, or stops it from the browser's own bar.
   */
  shareScreen(track: MediaStreamTrack | null): Promise<void>;
  /** Ask to be sent a member's screen, or stop. */
  watch(pubkey: string, on: boolean): void;
  isWatching(pubkey: string): boolean;
  /** The line a member's screen arrives on, or null before they are connected. It is empty unless watched. */
  screenOf(pubkey: string): MediaStream | null;
  /**
   * Stop hearing one member's voice, or hear it again. They are still seen, and still see and hear this
   * visitor. Their music, if they share any, is a separate choice (`muteMusic`). Nobody is told. It lasts while
   * they are here.
   */
  mute(pubkey: string, on: boolean): void;
  isMuted(pubkey: string): boolean;
  /** Draw one member as their simple look whatever model they wear, or as their own again. Nobody is told. It lasts while they are here. */
  showSimple(pubkey: string, on: boolean): void;
  isSimple(pubkey: string): boolean;
  /** Whether this world draws people's own models at all (its `looks`). */
  drawsModels(): boolean;
  /** How each member is being drawn: for tests. */
  lookInfo(): LookInfo[];
  /**
   * Why someone wearing a model of their own is drawn as their simple look because its file didn't come: its cause and
   * host, for their card (`fileFaultLine`). Null where it came, is on its way, or isn't drawn for another reason.
   */
  lookFault(pubkey: string): FileFault | null;
  /**
   * Stop being in a room with one member: the connection to them is closed and not made again. To them, this
   * visitor has left. Someone who came by name stays blocked on this site when they come back; a guest is a new
   * key each visit, so that block lasts this visit. Returns their name, or null if they aren't here.
   */
  block(pubkey: string): string | null;
  /** Let someone back, by the key `blocked()` lists them under. */
  unblock(key: string): void;
  /** Everyone this visitor has blocked: named people, kept on this site, and guests blocked this visit. */
  blocked(): { key: string; name: string; kept: boolean }[];
  /**
   * People the visitor has blocked everywhere: their own client's list, as it arrived with them. Nobody on it
   * is connected to during this visit. It isn't kept here, and isn't undone here: it is their client's.
   */
  blockAlso(keys: string[]): void;
  /** How many people are blocked by the visitor's own client's list. */
  readonly blockedElsewhere: number;
  /**
   * The named people blocked here during this visit, by identity key: what a world reports to the visitor's
   * client as they leave, so the client can ask whether to block them everywhere.
   */
  newlyBlocked(): string[];
  /** Call once per frame with the seconds since the last one. */
  update(dt: number): void;
  /** What this visitor currently sees of each member (for tests and debugging). */
  info(): AvatarInfo[];
  /** Where everyone else's head is now, over the floor (x, z): for a seat already taken. */
  heads(): [number, number][];
  /**
   * Where each of the room's other members is now, for a world's own scene (the template's `ctx.presence.heads()`):
   * this page's own id for each (`RoomHead`), their head in the world's space, where it faces, and whether they are in a
   * headset. Read only. Only those drawn here (a
   * member arriving unseen isn't), never the visitor themselves, and nothing presence doesn't already show: no key, no
   * name.
   */
  roomHeads(): RoomHead[];
  /**
   * This visitor is seated on one of the world's seats, or has stood up: the room is told they are seated (their size
   * says `sitting`, with their own measurements where a headset read them, else the Docent's), whatever their headset
   * reads, so everyone sees them seated.
   */
  setSeated(seated: boolean): void;
  /**
   * Everyone who is being drawn, as what they are drawn with: for a world that draws people with something other
   * than Three.js (engine-people.ts). Their figures, names, pictures and words are made here whatever draws them,
   * so they look the same in every world, and nothing about who is where is worked out twice.
   */
  drawn(): PersonDrawn[];
}

/** One person as they are being drawn now. Every part is where it is in the world: read it, and change nothing. */
export interface PersonDrawn {
  pubkey: string;
  name: string;
  /** Between 0 and 1: less as they come very close, so that nobody fills another's view. */
  opacity: number;
  /** Their head, body and hands. A change of look, or a pass that checked out, makes a new one. */
  figure: Figure;
  /** Their name, over their head. */
  label: THREE.Sprite;
  /** Their own picture, over their name. */
  picture: THREE.Sprite | null;
  /** What they last wrote, for a few seconds. */
  bubble: THREE.Sprite | null;
  /** Lit while they say they are recording. */
  light: THREE.Sprite | null;
  /** A column of light while they are being pointed out. */
  beam: THREE.Sprite | null;
  /** The item they say they hold, by its coordinate, or "": the colours they chose for it, and where it is. */
  holding: string;
  tints: Record<string, string>;
  held: THREE.Object3D | null;
  /** The hat they say they wear, by its coordinate, or "": the colours they chose for it, and what is drawn for it. */
  wearing: string;
  wornTints: Record<string, string>;
  worn: THREE.Object3D | null;
}

/** A size said this long after someone appears is grown or shrunk to slowly; sooner, it is theirs at once. */
const SIZE_EASE_AFTER_MS = 2000;
/** Where a person's eyes are above the floor they stand on, as worlds set it: their model's feet go this far below their eyes. */
const STANDING_EYES = 1.6;

/** A person's mark on a small plate, drawn over their own model by the kit, so no file can hide or replace it. */
function markSprite(mark: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "rgba(10,15,21,0.85)";
  g.beginPath();
  g.roundRect(2, 2, 60, 60, 12);
  g.fill();
  g.fillStyle = "#ffffff";
  markGrid(mark).forEach((row, y) => row.forEach((on, x) => on && g.fillRect(9 + x * 9.5, 9 + y * 9.5, 8, 8)));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.set(0.11, 0.11, 1);
  return sprite;
}

interface Avatar {
  member: Member;
  /** Their own model, drawn in place of their figure, with what it was made for (hash and height). */
  model?: THREE.Object3D;
  /** Their picture in the dots of the Docent's eye, while there is one to show, and an emoji they wrote, until when. */
  facePicture?: HTMLCanvasElement | null;
  /** Their banner, and their picture, as the chest's dots, once fetched; null where there is none to show. */
  chestBanner?: HTMLCanvasElement | null;
  chestPicture?: HTMLCanvasElement | null;
  /** What their chest shows now, for tests: an emoji, or `banner`, `picture` or `mark`. */
  chestShown?: string;
  /** What the chest was last drawn from, and on which figure: so it is drawn again only when either changes. */
  chestFrom?: HTMLCanvasElement | string | null;
  chestOn?: Figure;
  faceWritten?: { emoji: string; until: number };
  faceTimer?: ReturnType<typeof setTimeout>;
  /** The emoji their Docent's eye shows now, or "". */
  faceShown?: string;
  /** Their mark over their head, while they are drawn as the Docent. */
  docentMark?: THREE.Sprite;
  modelFor?: string;
  /** What is wanted of their model now, and the mark drawn over it. */
  wantModel?: string;
  mark?: THREE.Sprite;
  /** How far above where it is for a simple figure their name and picture are drawn: their model's height, less standard. */
  lift?: number;
  /** Their shared music, while this visitor hears it. */
  tune?: THREE.PositionalAudio;
  tuneElement?: HTMLAudioElement;
  tuneMeter?: AnalyserNode;
  tuneVolume?: number;
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  hands: [THREE.Mesh, THREE.Mesh];
  figure: Figure;
  label: THREE.Sprite;
  /** Their own picture, over their name, when their pass says where it is and this visitor sees pictures. */
  picture?: THREE.Sprite;
  /** The address the picture shown, or being fetched, came from. */
  pictureFrom?: string;
  /** What they last wrote, over their head for a few seconds. */
  bubble?: THREE.Sprite;
  bubbleText?: string;
  /** When the bubble went up and when it comes down, in milliseconds. */
  bubbleFrom?: number;
  bubbleUntil?: number;
  /** Shown while they say they are recording. */
  light?: THREE.Sprite;
  /** The item they say they hold, and what is drawn for it. */
  heldItem?: string;
  held?: THREE.Object3D;
  /** The colours they say they chose for it. */
  tints?: Record<string, string>;
  /** What they say is on of its lamp and laser. */
  lit?: Lit;
  /** When they said it (`performance.now()`). */
  litAt?: number;
  /** When they first appeared here, in milliseconds (`performance.now()`): a size said soon after is theirs at once. */
  madeAt?: number;
  /** The floor they stood on when last seen standing at their size (their head less their eye height): what they sit over. */
  stoodOn?: number;
  /**
   * Their footsteps, heard by others (`OTHERS_STEPS`): where their head was along the floor last frame, how far they
   * have walked since their last step, and how long they have kept a walking pace.
   */
  stepWas?: { x: number; z: number };
  walked?: number;
  walkingFor?: number;
  /** The hat they say they wear and its colours, and what is drawn for it: its model, its clips, its idle clip's name. */
  wornSaid?: { item: string; tints: Record<string, string> };
  worn?: { model: THREE.Object3D; clips: THREE.AnimationClip[]; idle: string };
  /** Shown while they are being pointed out. */
  beam?: THREE.Sprite;
  beamUntil?: number;
  target: Pose | null;
  placed: boolean;
  placedAt?: number;
  /** Every material, with its normal opacity, for the personal-space fade. */
  materials: { material: THREE.Material; opacity: number }[];
  /** How much of them is shown, from 0 to 1, by how near they are. */
  near?: number;
  audio?: THREE.PositionalAudio;
  element?: HTMLAudioElement;
  analyser?: AnalyserNode;
}

/** How long before word of what somebody holds may come what of it is on: that word is said three times, 700 ms apart. */
const LIT_AHEAD_MS = 2000;
const SEND_EVERY_MS = 66; // 15 poses a second
/** Personal space: avatars fade out between these distances from your head (metres). */
const FADE_START = 0.9;
const FADE_END = 0.45;
/** Two people arriving closer than this are moved apart to ARRIVAL_GAP. */
const TOO_CLOSE = 1.0;
const ARRIVAL_GAP = 1.4;

/** A text panel that always faces the viewer. `width` is in metres. Drawn from the shared label atlas (label-atlas.ts): `{ atlas: false }` for a sprite of its own. */
export function textSprite(text: string, color: string, width: number, opts: LabelOptions = {}): THREE.Sprite {
  return makeLabel(text, textLabel(color, width), { depthWrite: false }, opts);
}
const textLabel = (color: string, width: number): LabelMaker => ({
  paint(canvas, text) {
    const lines = text.split("\n");
    canvas.width = 1024;
    canvas.height = 64 + lines.length * 72;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "rgba(10,12,18,0.72)";
    g.beginPath();
    g.roundRect(0, 0, canvas.width, canvas.height, 32);
    g.fill();
    g.fillStyle = color;
    g.textBaseline = "top";
    lines.forEach((line, i) => {
      g.font = i === 0 ? "bold 56px system-ui, sans-serif" : "44px system-ui, sans-serif";
      g.fillText(line, 40, 32 + i * 72, canvas.width - 80);
    });
  },
  shape(sprite, canvas) {
    sprite.scale.set(width, (width * canvas.height) / canvas.width, 1);
  },
});

/**
 * A few written words in a speech bubble, facing the viewer: light paper, dark ink, a small tail underneath. It is
 * as wide as its words need, up to `width` metres, and stands on its own bottom edge. The words are drawn as text
 * and as nothing else. Drawn from the shared label atlas, as `textSprite`.
 */
export function speechSprite(text: string, width = 0.8, opts: LabelOptions = {}): THREE.Sprite {
  return makeLabel(text, speechLabel(width), { depthWrite: false, transparent: true }, opts);
}
const SPEECH_FULL = 768; // pixels across, at its widest
const speechLabel = (width: number): LabelMaker => ({
  paint(canvas, text) {
    const FULL = SPEECH_FULL;
    const PAD = 30;
    const LINE = 54;
    const TAIL = 22;
    const g = canvas.getContext("2d")!;
    const font = "500 42px system-ui, sans-serif";
    g.font = font;
    const rows = wrapWords(text, (t) => g.measureText(t).width, FULL - PAD * 2, 5);
    const wide = Math.ceil(Math.max(80, ...rows.map((r) => g.measureText(r).width))) + PAD * 2;
    canvas.width = Math.min(FULL, wide);
    canvas.height = rows.length * LINE + PAD * 1.4 + TAIL;
    const h = canvas.height - TAIL;
    g.fillStyle = "rgba(246,248,251,0.95)";
    g.beginPath();
    g.roundRect(0, 0, canvas.width, h, 26);
    g.moveTo(canvas.width / 2 - 18, h - 1);
    g.lineTo(canvas.width / 2, canvas.height);
    g.lineTo(canvas.width / 2 + 18, h - 1);
    g.fill();
    g.fillStyle = "#141a22";
    g.font = font;
    g.textBaseline = "middle";
    rows.forEach((row, i) => g.fillText(row, PAD, PAD * 0.7 + LINE * (i + 0.5), canvas.width - PAD * 2));
  },
  shape(sprite, canvas) {
    const metres = width / SPEECH_FULL;
    sprite.scale.set(canvas.width * metres, canvas.height * metres, 1);
    sprite.center.set(0.5, 0);
  },
});

/**
 * The parts of a held thing that matter to whoever holds it, in its own space as the kit draws it (stood on the middle
 * of its base): the eye of its sight, its muzzle, and its counter's card above it. Kept clear of the bar and the thumb
 * buttons (held-view.ts, `clearParts`). `aspect`: of the view, where it is held at the shoulder. A thing with none of them keeps its middle top clear.
 */
export function heldParts(described: { aim?: { at: readonly number[] } | null; muzzle?: readonly number[] | null; does?: { use?: string } | null; script?: unknown } | null, size: { tall: number }, aspect: number | null = null): HeldPart[] {
  const parts: HeldPart[] = [];
  const point = (p: readonly number[] | null | undefined) => (p && p.length === 3 && p.every(Number.isFinite) ? (p as unknown as HeldPart) : null);
  const sight = point(described?.aim?.at);
  if (sight) parts.push(sight);
  const muzzle = point(described?.muzzle);
  if (muzzle) parts.push(muzzle);
  // Its counter's card (`heldCounter`, 0.028 m tall): its foot and its middle.
  if (described?.does?.use || described?.script) {
    const [x, y, z] = heldCounter(size, aspect);
    parts.push([x, y - 0.014, z], [x, y, z]);
  }
  if (!parts.length) parts.push([0, size.tall, 0]);
  return parts;
}

/** The kit's own hold for a thing on a view so large, by the form the page is used in. */
const kitHoldFor = (view: { width: number; height: number }, described: Parameters<typeof atShoulder>[0]): ViewHold =>
  currentForm() === "touch" && view.height >= view.width ? HELD_HOLD_TOUCH : atShoulder(described) ? HELD_HOLD_SHOULDER : HELD_HOLD;

/**
 * Where the visitor's held thing sits in a flat screen's view, by the kit's one rule, in the camera's own space (x right,
 * y up, -z ahead): its base (`base`: a model stands on the middle of its base), its turn, how far off it is, and the hold
 * it came from. The hold is the kit's, by the form it knows: `HELD_HOLD_TOUCH` on a touch screen held upright (this
 * page's own size, which is a frame's under a client), `HELD_HOLD_SHOULDER` for a long gun, else `HELD_HOLD`. Only what matters on the thing (its sight, its
 * muzzle, its counter) is kept clear of what covers the view (`viewCovers`); a grip may run behind the bar (the owner,
 * 2026-12-03: "like cyberspace for the gun position"). `over` is a trial's alone.
 */
export function heldPlaceInView(
  view: { fov: number; aspect: number; width: number; height: number },
  described: { size?: readonly number[]; aim?: { at: readonly number[] } | null; muzzle?: readonly number[] | null; does?: { use?: string } | null; script?: unknown } | null,
  over: { hold?: ViewHold | null; covers?: HeldCover[] | null; side?: "left" | "right" } = {},
): { base: [number, number, number]; turn: [number, number, number]; depth: number; hold: ViewHold } {
  const size = heldSize(described?.size ?? [0.2, 0.3, 0.2]);
  const kitHold = kitHoldFor(view, described);
  const parts = heldParts(described, size, kitHold === HELD_HOLD_SHOULDER ? view.aspect : null);
  const covers = over.covers ?? viewCovers();
  if (over.side === "left") {
    // In the left hand: the whole of it the other way across, worked out on the view seen in a mirror (what covers it
    // too), and turned back. So it is low in the left-hand corner, turned in toward the middle, clear of the same things.
    const flipped = covers.map((c) => ({ ...c, x: view.width - c.x - c.w }));
    const hold = clearParts(view, over.hold ?? kitHold, size, parts, flipped);
    const at = placeInView(view, hold, size);
    const left = { ...hold, across: 1 - hold.across, turn: [hold.turn[0], -hold.turn[1], -hold.turn[2]] as [number, number, number] };
    return { base: [-at.x, at.y - size.tall / 2, at.z], turn: [...left.turn], depth: at.depth, hold: left };
  }
  const hold = clearParts(view, over.hold ?? kitHold, size, parts, covers);
  const at = placeInView(view, hold, size);
  return { base: [at.x, at.y - size.tall / 2, at.z], turn: [...hold.turn], depth: at.depth, hold };
}

/** How loud a meter's samples are: their root mean square. A plain loop, for it is read for every voice every frame. */
export function meterLevel(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  return Math.sqrt(sum / samples.length);
}

export function createPresence(d: PresenceOptions): Presence {
  // Whether paid things are drawn on others, and what the room is told of this visitor's own: the kit's own where the
  // world passes none, so that no world draws a thing for sale on someone who showed nothing for it.
  const paidThings = d.paid ?? (d.items?.note ? createPaidShown({ note: (thing) => d.items!.note(thing), cancelled: createCancelled() }) : undefined);
  const ownPaid = d.ownPaid ?? ((item: string) => (paidThings?.paid(item) ? { proof: null } : null));
  /** The world's rules for its rooms: as given, or as this page's gate last read them. */
  const rulesNow = (): { blocked: readonly string[]; namedOnly: boolean; invited?: readonly string[] | null; takesGuests?: boolean; guestItems?: boolean } => d.worldRules?.() ?? pageRules();
  /** A room here takes the world's rules as they now stand. */
  const takeRules = (): void => {
    const now = rulesNow();
    session?.setOwnerBlocked(now.blocked);
    session?.setInvited(now.invited ?? null);
  };
  // The page's gate read a newer list: a room here takes it at once.
  if (!d.worldRules) onPageRules(takeRules);
  const labelColor = d.labelColor ?? "#ffffff";
  const changed = () => d.onChange?.();
  const listener = new THREE.AudioListener();
  d.camera.add(listener);
  // The voices of the people here are heard in the place's room, with its echo, where it has one (room-echo.ts, the
  // world's `acoustics`): a choir in a cathedral rings as its stone would have it. In a dry room they go straight out,
  // as they always have. Only where the room is in this same sound context: one in another can't be joined to.
  let voicesInRoom = false;
  const placeVoices = () => {
    const room = d.sounds?.room;
    const want = !!room?.reverb && room.input.context === listener.context;
    if (want === voicesInRoom) return;
    voicesInRoom = want;
    const out = listener.getInput();
    try {
      out.disconnect();
    } catch {
      /* not joined to anything yet */
    }
    out.connect(want ? room!.input : ((listener.getFilter() as AudioNode | null) ?? listener.context.destination));
  };
  placeVoices();
  d.sounds?.onChange?.(() => placeVoices());
  // How they are seen, changed after they joined (their client's word came late): the room is told again.
  d.onLookChange?.(() => {
    if (!session) return;
    const look = typeof d.look === "function" ? d.look() : d.look;
    session.setLook(look ?? null);
    changed();
  });
  /** For other people's footsteps: which way the visitor faces, their right, and the way to someone walking. */
  const stepTurn = new THREE.Quaternion();
  const stepRight = new THREE.Vector3();
  const stepToward = new THREE.Vector3();

  // ---- Where each hand grips (WebXR's grip space, own-grips.ts), held or tracked: what the room is told of a hand
  // and what a reach is read from. A Docent's palm goes there (docs/plans/docent-figure.md, slice 3). The target rays
  // (`d.controllers`) are where a hand points: aiming, and the visitor's own held thing, which they aim.
  // Which button does what, over the hand that holds a thing that does something, in a headset (held-tag.ts).
  const heldTag = createHeldTag();
  d.scene.add(heldTag.group);
  // The world may lift or carry the visitor after `update`: it is over the hand as that is drawn.
  onSceneFrame(d.scene, (renderer, _scene, camera) => {
    if (renderer.xr.isPresenting && camera === renderer.xr.getCamera()) heldTag.place();
  });
  const ownGrips = createOwnGrips({ renderer: d.renderer as OwnGripsOptions["renderer"], controllers: d.controllers, rig: d.rig, ...(d.grips ? { grips: d.grips } : {}) });
  const gripOf = (side: "left" | "right"): THREE.Object3D | null => ownGrips.of(side);

  const badges: THREE.Sprite[] = [];
  const badgesMet: THREE.Intersection[] = [];
  const avatars = new Map<string, Avatar>();
  /** This page's own names for the room's members, for a world's scene (`roomHeads`). */
  const roomId = createRoomIds();
  const pendingStreams = new Map<string, MediaStream>();
  let session: RoomSession | null = null;
  /** The world's own values said and heard in the room (`say`, `heard`): through every room this presence joins. */
  const roomSay = createRoomSay();
  /** Who is told of someone gone (gone.ts), and whether this visitor is leaving the room themselves. */
  const goneFns = new Set<(pubkey: string, at: THREE.Vector3 | null) => void>();
  let quitting = false;
  let roomName: string | null = null;
  /** Whether the room joined by name is open to everyone in the place (Cyberspace's), not a private one. */
  let roomOpen = false;
  let sendTimer: ReturnType<typeof setInterval> | undefined;
  const roomMic = createRoomMic();
  setSpeakRoomOfPage(roomMic);
  /** The room they last arrived in, by its name: "" for the place's own lobby. Null before the first. */
  let arrivedIn: string | null = null;
  /** Their arrival, while it can still be put right: until when, and where they stood when they joined. */
  let arriving: { until: number; still: ArrivalStill; met: Set<string>; from: THREE.Vector3; places: readonly EntryPlace[]; canStand?: (x: number, z: number) => boolean; moving?: () => boolean; jump?: (fn: () => void) => void } | null = null;
  let clock = 0;
  const arrived = () => {
    arriving?.still.end();
    arriving = null;
  };
  /**
   * Step an arriving visitor aside if someone is within a person's room of them: once, and only them. For the first
   * `ARRIVING_SECONDS` whoever is drawn; after that, while they have done nothing at all, each person who was there
   * first is looked at once, as they are first drawn: their connection took longer (BitPortal, 2026-12-21).
   */
  const tendArrival = () => {
    if (!arriving) return;
    const late = clock > arriving.until;
    if (late && !arriving.still.still()) return arrived();
    // Those already here when they joined. Anyone who joined after them is the one arriving there, and steps aside
    // themselves: this visitor is never moved for them.
    const here = [...avatars.values()].filter((a) => a.target && !a.member.joinedAfterYou);
    const met = arriving.met;
    // Late, only those not looked at before: someone who comes up to them since moves nobody.
    const look = late ? here.filter((a) => !met.has(a.member.pubkey)) : here;
    if (late && !look.length) return;
    const head = d.camera.getWorldPosition(new THREE.Vector3());
    // Walked off on their own: they are not arriving any more.
    if (hypot(head.x - arriving.from.x, head.z - arriving.from.z) > ENTRY_CLEAR) return arrived();
    // Where each says they are: someone first drawn this frame isn't in their place in the scene yet.
    const others = here.map((a) => [a.target!.head.position[0], a.target!.head.position[2]] as [number, number]);
    const inside = look.some((a) => hypot(a.target!.head.position[0] - head.x, a.target!.head.position[2] - head.z) < ENTRY_CLEAR);
    if (!inside) return void look.forEach((a) => met.add(a.member.pubkey));
    // Never mid-step or mid-turn: wait for them to be still.
    if (arriving.moving?.()) return;
    const i = pickEntryPlace(arriving.places, others, arriving.canStand);
    const to = arriving.places[i];
    const { canStand, jump = (fn: () => void) => fn() } = arriving;
    arrived();
    // None they may stand on (a page's places can be wrong for where it is now): better beside someone than off the floor.
    if (!to || (canStand && !canStand(to.position[0], to.position[2]))) return;
    // Moved so that their head, not the rig's middle, is on the place: in a headset the head is off the middle. The
    // way they face is theirs, and stays. A jump, as a step is: nothing slides, and it fades for someone who fades.
    const dx = to.position[0] - head.x;
    const dz = to.position[2] - head.z;
    jump(() => {
      d.rig.position.x += dx;
      d.rig.position.z += dz;
    });
  };
  let plainSeed: string | undefined;

  // A soft dot of light: red over someone recording, in their own colour when they are pointed out.
  let dot: THREE.Texture | null = null;
  const glow = (color: THREE.ColorRepresentation): THREE.Sprite => {
    if (!dot) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const g = canvas.getContext("2d")!;
      const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fade.addColorStop(0, "rgba(255,255,255,1)");
      fade.addColorStop(0.35, "rgba(255,255,255,0.85)");
      fade.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
      dot = new THREE.CanvasTexture(canvas);
    }
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, depthWrite: false }));
  };
  /** The light that says a member is recording: over their name, where it can't be missed. */
  const showRecording = (a: Avatar, on: boolean) => {
    if (on && !a.light) {
      a.light = glow(0xff3b30);
      a.light.scale.setScalar(0.16);
      a.light.position.set(0, 0.46, 0);
    }
    if (a.light) {
      a.light.visible = on;
      a.head.add(a.light);
    }
  };

  // ---- What people hold (protocol/17-items.md). Each visitor says only an item's coordinate. Everyone who sees
  // them fetches the description and the model for themselves, checks both, and draws it or draws nothing.
  // A place with nothing to fetch items with has none, whatever it says or leaves unsaid.
  const itemsRule = () => (d.items ? cleanItemsRule(d.itemsRule?.()) : "none");
  /** Whether this world takes an item, by its rule and its own lists: the world decides, never the item. */
  const allows = (item: string) => itemAllowed({ items: itemsRule(), ...d.itemLists?.() }, item);
  const canBeHeld = (item: Item) => item.behaviors.includes("holdable") || item.fits.includes("hand-right") || item.fits.includes("hand-left");
  let mine = "";
  /** The last hold asked for, so the next waits its turn. */
  let holdTurn: Promise<unknown> = Promise.resolve();
  let mineModel: THREE.Object3D | null = null;
  // Faint while it is before a card or a key (held-clear.ts).
  const heldClear = createHeldClear(d);
  /** The hash the held model was made from, for a trial (`heldDrawn`). */
  let mineSha = "";
  let mineTints: Record<string, string> = {};
  /** The hat this visitor wears, its colours and what is drawn for it; and the last put on asked for, so the next waits its turn. */
  let myHat: { item: string; tints: Record<string, string>; model: THREE.Object3D; clips: THREE.AnimationClip[]; idle: string; title: string } | null = null;
  let wearTurn: Promise<unknown> = Promise.resolve();
  /**
   * What the room is told of a thing this visitor holds or wears: the thing itself where it is free; a paid thing only
   * with its proof and only where they show what they bought, and otherwise nothing, so nobody sees it on them.
   */
  const told = (item: string): string => {
    const paid = item ? ownPaid(item) : null;
    if (!paid) return item;
    return paid.proof && d.showsBought?.() !== false ? item : "";
  };
  /** The proofs beside what this visitor shows: one held, one worn, where each is paid and shown. */
  const sayProofs = (): void => {
    const proofs: string[] = [];
    for (const item of [mine, myHat?.item ?? ""]) {
      const paid = item ? ownPaid(item) : null;
      if (paid?.proof && told(item)) proofs.push(paid.proof);
    }
    session?.setProofs(proofs);
  };
  /** Someone said the colours of what they hold: it is recoloured, and what they send out next is too. */
  const heardTints = (a: Avatar | undefined, said: string): void => {
    const described = a?.heldItem ? d.items?.known(a.heldItem) : null;
    const tints = parseTints(said);
    if (!a || !tints) return;
    // Before what they hold has been read, their words are kept as they are, and tidied when it is drawn.
    a.tints = described ? cleanTints(described, tints) : tints;
    if (described && a.held) applyTints(a.held, described, a.tints);
  };
  const sayTints = (): void => {
    // An unsigned item tried here is the builder's alone: nothing of it is said to the room.
    if (mine && !isTryingItem(mine)) session?.tellPlay(buildTints(mineTints));
  };
  /** Someone said what is on of what they hold: kept, since it may come before what they hold is drawn. */
  const heardLit = (a: Avatar | undefined, said: string): void => {
    const lit = parseLit(said);
    if (!a || !lit) return;
    a.lit = lit;
    a.litAt = performance.now();
    lamps.heard(a.member.pubkey, lit);
  };
  /** What was on of each thing this visitor had in hand, by its coordinate: on again when it is taken up again. */
  const lamps = d.lamps ?? createHeldLamps();
  const wasLit = new Map<string, Lit>();
  const sayLit = (): void => {
    const has = lamps.has("");
    if (mine && (has.lamp || has.laser) && !isTryingItem(mine)) session?.tellPlay(buildLit(lamps.lit("")));
  };
  /** An item whose script this visitor was just asked about: a second press lets it run. */
  const askedScript = { sha: "" };
  const itemMutes = new Set<string>();
  /**
   * Which hand the item is in: the right until they take it in the other (a headset's free hand grabbing it, or the
   * "Swap hands" press, `swapHands`). At a desk and on a phone it says which side of the view it is drawn on.
   */
  let heldSide: "left" | "right" = "right";
  let ownership = 0;
  let binding: PresentedItem | null = null;
  const invalidateHands = () => {
    ownership++;
    binding = null;
    routerOf.get(d.rig)?.cancel();
  };
  /** In a headset the item is in a hand: the one it was put in (`heldSide`), where there is one, else the right. */
  const hand = (): number => {
    if (!d.renderer.xr.isPresenting || !d.controllers.length) return -1;
    const inSide = ownGrips.slot(heldSide);
    // A missing primary never promotes the other hand on an immersed rig.
    if (inSide >= 0 || routerOf.has(d.rig)) return inSide;
    return Math.max(0, ownGrips.slot("right"));
  };
  let inHand = -2;
  // ---- Where what they hold sits in their view, at a desk or on a phone, and bringing it up to the eye.
  /** Whether they are aiming along its sight, and how far the item has come up to the eye for it, from 0 to 1. */
  let sightWant = false;
  let sightK = 0;
  /** How wide they saw before they began to aim: put back when they stop. */
  let fovBase: number | null = null;
  const hip = new THREE.Vector3();
  const up = new THREE.Vector3();
  const endSight = () => {
    sightWant = false;
    sightK = 0;
    if (fovBase !== null) {
      d.camera.fov = fovBase;
      d.camera.updateProjectionMatrix();
      fovBase = null;
    }
    setAimScale(1);
  };
  /** Put what they hold where they see it from: in a hand in a headset, low and to the right of a screen. */
  /**
   * How what they hold sways as they walk, for whoever draws it: across and up, as shares of how far off it is
   * drawn. In pace with their steps: once across for every two, and a dip at each. It is what the thing looks
   * like in the hand and nothing else: where it is aimed is worked out from the view, so this moves no shot. None
   * while it is up at their eye, in a headset (their own hand moves it there), or where they asked for no motion.
   */
  const bob = { x: 0, y: 0 };
  const walked = { at: new THREE.Vector3(), has: false, far: 0, k: 0 };
  const sway = (dt: number, still: boolean): void => {
    const at = d.rig.getWorldPosition(new THREE.Vector3());
    const moved = walked.has ? hypot(at.x - walked.at.x, at.z - walked.at.z) : 0;
    walked.at.copy(at);
    walked.has = true;
    // A jump from one place to another is not walking.
    const speed = dt > 0 ? moved / dt : 0;
    const walking = speed > 0.25 && speed < 14;
    if (walking) walked.far += moved;
    walked.k += ((walking && !still ? 1 : 0) - walked.k) * (dt > 0 ? Math.min(1, dt * 7) : 0);
    const swing = d.theme?.().motion === false ? 0 : walked.k * (1 - sightK);
    const step = (walked.far / STRIDE) * Math.PI;
    bob.x = Math.sin(step) * 0.012 * swing;
    bob.y = -Math.abs(Math.sin(step)) * 0.016 * swing;
  };
  // ---- In a headset what they hold is in their own hand, by its grip (protocol/17-items.md, "Where it is held from"):
  // on the kit's held hand's palm where a Quest's controller is drawn with one (the artist's `palm`), else on a palm put
  // on the hand's grip, as a Docent's palm is (`palmOnGrip`). A thing aimed is turned along the ray of the hand that
  // holds it, so it points where its shots go; anything else hangs upright from the palm, facing the way the hand
  // points. The held hand closes round it by its grip's clip, its controller not drawn.
  /** Where the thing they hold is now: in which hand's palm, and the held hand closed round it, if one is drawn. */
  let ownHeld: { palm: THREE.Object3D; model: HeldModel | null } | null = null;
  const palmsOnGrips = new Map<"left" | "right", THREE.Object3D>();
  const letGoOwn = () => {
    ownHeld?.model?.hold(null);
    ownHeld = null;
  };
  /** Put what they hold in the hand at slot `i` by its grip, and true; false where that hand's grip isn't known yet. */
  const holdInOwnHand = (i: number, thing: THREE.Object3D, how: Pick<HowHeld, "grips" | "carry">): boolean => {
    const handed = ownGrips.source(i)?.handedness;
    const side = handed === "left" || handed === "right" ? handed : null;
    const grip = side ? gripOf(side) : null;
    const ray = d.controllers[i];
    if (!side || !grip || !ray) return false;
    const heldHand = heldModelOn(grip);
    const actions = routerOf.get(d.rig);
    let palm = actions ? actions.palm(side) : heldHand?.palm ?? null;
    if (actions && !palm) return false;
    if (!palm) {
      palm = palmsOnGrips.get(side) ?? palmOnGrip(side);
      palmsOnGrips.set(side, palm);
      if (palm.parent !== grip) grip.add(palm);
    }
    // A held hand that arrives (its files fetched) or goes takes the thing from the palm on the grip, and back; and so
    // does the other hand taking it: the first hand opens, and the thing is in the second's palm in the same frame.
    if (ownHeld && (ownHeld.palm !== palm || ownHeld.model !== heldHand)) letGoOwn();
    const points = new THREE.Vector3(0, 0, -1).applyQuaternion(ray.getWorldQuaternion(new THREE.Quaternion()));
    // A grip is said for the main hand, the right: in the left hand it is turned over (`holdInHand`).
    const handGrip = holdInHand(thing, palm, how, side, points);
    if (!ownHeld) {
      heldHand?.hold({ pose: handGrip.trigger ? "trigger" : handGrip.close, amount: handGrip.closed });
      ownHeld = { palm, model: heldHand };
    } else if (heldHand && !heldHand.closed) {
      // Found open while the thing is still in its palm: closed round it again (docs/backlog/hand-stuck-pointing.md;
      // the owner's Quest 3S, 2026-12-09: the hand stayed pointing after a press, holding the dart blaster). The hand
      // was posed only when it first took the thing, so whatever opened it was never undone. One test a frame, no
      // copy; the hand is posed again only when it is open.
      heldHand.hold({ pose: handGrip.trigger ? "trigger" : handGrip.close, amount: handGrip.closed });
    }
    return true;
  };
  /**
   * The free hand takes what the other holds (docs/backlog/hands-everywhere-and-hand-swap.md): in a headset, its grip
   * pressed (squeeze) with the hand on the thing, within `SWAP_REACH` of it, takes it into that hand by that hand's grip,
   * mirrored, and the first hand is free. It is never dropped between: the thing goes from one palm to the other in the
   * frame the grip is pressed. Read from the pads, a press as it begins, so a grip already held on arrival takes nothing.
   */
  //
  // A tracked hand has no grip to press: its pinch takes it instead, within the same reach of where it pinches. The pinch
  // is the hand's `select` as it begins (`selectstart`), as the kit's own grabbing takes it (input.ts). That pinch is
  // then no press of what the hand's ray points at, until it ends (pinch-taken.ts, `input.claimed`).
  const squeezedWas: Record<"left" | "right", boolean> = { left: false, right: false };
  const pinchBegan: Record<"left" | "right", XRInputSource | null> = { left: null, right: null };
  for (const c of d.controllers) {
    c.addEventListener("selectstart" as never, ((e: { data?: XRInputSource }) => {
      const source = e.data;
      if (!source?.hand || (source.handedness !== "left" && source.handedness !== "right")) return;
      const actions = routerOf.get(d.rig);
      if (actions) actions.begin(source);
      else pinchBegan[source.handedness] = source;
    }) as never);
    c.addEventListener("selectend" as never, ((e: { data?: XRInputSource }) => {
      if (!e.data) return;
      if (e.data.hand) routerOf.get(d.rig)?.end(e.data);
      letPinchGo(e.data);
      if (e.data.handedness === "left" || e.data.handedness === "right") if (pinchBegan[e.data.handedness] === e.data) pinchBegan[e.data.handedness] = null;
    }) as never);
    // A Presence used without createXrInput still hears controller events.
    for (const type of ["squeezestart", "squeezeend", "disconnected"]) {
      c.addEventListener(type as never, ((e: { data?: XRInputSource }) => {
        const actions = routerOf.get(d.rig);
        if (!actions || !e.data) return;
        if (type === "disconnected") actions.lost(e.data);
        else if (!e.data.hand) {
          if (type === "squeezestart") actions.begin(e.data);
          else actions.end(e.data);
        }
      }) as never);
    }
  }
  /** Whether a point is within `SWAP_REACH` of what is held. */
  const onHeld = (at: THREE.Vector3): boolean => {
    const thing = heldThing();
    if (!thing) return false;
    const ball = new THREE.Box3().setFromObject(thing).getBoundingSphere(new THREE.Sphere());
    return ball.center.distanceTo(at) - ball.radius <= SWAP_REACH;
  };
  const tendSwap = (): void => {
    const inHeadset = d.renderer.xr.getSession();
    const sources = [...(inHeadset?.inputSources ?? [])];
    for (const side of ["left", "right"] as const) {
      const source = sources.find((x) => x.handedness === side);
      const pad = source ? heardPad(inHeadset, source) : null;
      const now = !!pad?.buttons[1]?.pressed;
      const began = now && !squeezedWas[side];
      squeezedWas[side] = now;
      const pinched = pinchBegan[side];
      pinchBegan[side] = null;
      if ((!began && !pinched) || side === heldSide || !heldThing() || !ownHeld) continue;
      if (pinched) {
        const at = ownGrips.pinchAt(side) ?? gripOf(side)?.getWorldPosition(new THREE.Vector3()) ?? null;
        if (!at || !onHeld(at)) continue;
        takePinch(pinched);
        swapTo(side);
        continue;
      }
      const grip = gripOf(side);
      if (!grip || !onHeld(grip.getWorldPosition(new THREE.Vector3()))) continue;
      swapTo(side);
    }
  };
  // The arch comes to no wrist from the hand that holds it, nor to that hand's (hand-holds.ts, console.ts).
  tellHolds(d.rig, (side) => {
    if (!mine && !own) return false;
    const on = ownGrips.source(hand())?.handedness;
    return side === (on === "left" || on === "right" ? on : heldSide);
  });
  /** The item into the other hand: in a headset the thing moves at the next frame's placing, at a desk the view's side. */
  const swapTo = (side: "left" | "right"): void => {
    if (side === heldSide || (routerOf.has(d.rig) && inputOf.get(d.rig)?.grabbing(side))) return;
    invalidateHands();
    heldSide = side;
    // The room is told, and draws it there (protocol/06-rooms.md, `hand`).
    session?.setHeldSide(side);
    placeMine();
    own?.does.onSide?.(side);
    changed();
  };
  /** The tag over the holding hand: shown while something that does something is held in a headset (held-tag.ts). */
  const tendHeldTag = (dt: number): void => {
    const i = mine || own ? hand() : -1;
    const source = i >= 0 ? ownGrips.source(i) : undefined;
    const side = source?.handedness === "left" || source?.handedness === "right" ? source.handedness : null;
    // The thumb on B or Y (xr-standard's sixth button), touched or pressed.
    const upper = source?.gamepad?.buttons[5];
    heldTag.update(dt, { grip: side ? gripOf(side) : null, side, does: heldDoes(), touching: !!upper && (upper.touched || upper.pressed), camera: d.camera, accent: d.theme?.().accent });
    // Nor does its tag cover what is read through it.
    const thing = heldThing();
    if (thing && heldClear.faint(thing)) heldTag.group.visible = false;
  };
  /** What the visitor holds, drawn again in their hand: its files may have come since it was drawn as a box. */
  const redrawMine = async (item: string) => {
    const described = d.items?.known(item);
    if (!described || !d.items) return;
    const model = await d.items.model(described, mineTints);
    if (mine !== item) return;
    if (mineModel) drawnOver(mineModel, false);
    mineModel?.removeFromParent();
    invalidateHands();
    mineModel = model;
    mineSha = described.model.sha256;
    // Put in the hand anew: at a desk and on a phone `placeMine` only does that when the hand changes.
    inHand = -2;
    placeMine();
    lamps.hold("", model);
    lamps.set("", wasLit.get(item) ?? {});
    await play?.held(described, model);
  };
  // ---- A world's own thing, held as a Bag item is (`holdOwn`; docs/backlog/worlds-own-held-things.md). In a headset
  // it is put in the holding hand's palm by its grip each frame, as `mineModel` is; at a desk and on a phone the world
  // draws it itself, on the side it is told.
  let own: { thing: THREE.Object3D; how: Pick<HowHeld, "grips" | "carry">; does: OwnHeldDoes } | null = null;
  /** What is in hand to take with the other hand: the world's own thing, or the Bag item drawn. */
  const heldThing = (): THREE.Object3D | null => own?.thing ?? (mine ? mineModel : null);
  equipmentOf.set(d.rig, {
    source(side) {
      if (!d.renderer.xr.isPresenting) return null;
      const sources = d.renderer.xr.getSession()?.inputSources;
      if (sources) for (const source of sources) if (source.handedness === side) return source;
      return null;
    },
    grip: gripOf,
    pinch: (side) => ownGrips.pinchAt(side),
    blocked: () => inTransit || handsOff(d.renderer.xr.getSession()),
    transfer: swapTo,
    restore: () => placeMine(),
    near: (at) => !!ownHeld && onHeld(at),
    held() {
      const model = heldThing();
      if (!model) return null;
      if (binding?.revision === ownership && binding.model === model) return binding;
      const described = mine ? d.items?.known(mine) : null;
      const how = own?.how ?? (described ? howHeld(described) : null);
      if (!how) return null;
      binding = { model, side: heldSide, grips: how.grips, size: described?.size ?? [], revision: ownership,
        ...(own?.does.contacts ? { contacts: own.does.contacts } : {}) };
      return binding;
    },
  });
  /**
   * Out of the hand the kit put it in: the world places it again where it keeps it. Asked before `letGoOwn`, which
   * forgets which palm holds it (the drawn hand's own, `ownHeld.palm`): asked after, a thing in that palm was never
   * taken out, and stayed in the hand while the session was blurred, drawn far off (nswp-agents, 2026-12-10).
   */
  const outOfHand = (thing: THREE.Object3D): void => {
    const parent = thing.parent;
    if (parent && (parent.name === "nswp-palm-on-grip" || [...palmsOnGrips.values()].includes(parent) || ownHeld?.palm === parent)) thing.removeFromParent();
  };
  /** What the held thing's presses are: the world's own thing's words, or the Bag item's (`play.does`). */
  const heldDoes = (): { use: string; second: string } | null => {
    if (own) return own.does.use || own.does.second ? { use: own.does.use ?? "", second: own.does.second ?? "" } : null;
    return mine ? (play?.does ?? null) : null;
  };
  /** Let the world's own thing go: the hand opens and it is out of the palm. */
  const releaseOwn = (): void => {
    if (!own) return;
    const thing = own.thing;
    invalidateHands();
    own = null;
    outOfHand(thing);
    letGoOwn();
    // The world's own again, at true depth wherever it keeps it.
    drawnOver(thing, false);
    inHand = -2;
    changed();
  };
  const placeOwn = (now: number): void => {
    if (!own) return;
    // Over the world at a desk and on a phone, so a wall never cuts into it; true to depth in a headset (held-over.ts).
    drawnOver(own.thing, now < 0);
    if (now >= 0 && holdInOwnHand(now, own.thing, own.how)) return;
    // Out of the headset, or no grip known yet: the hand opens, and the world draws it as it does at a desk.
    outOfHand(own.thing);
    letGoOwn();
  };
  /** Where the counter of what they hold is, in its own space (`heldCounter`). */
  const counterNow = (): [number, number, number] => {
    const described = mine ? (d.items?.known(mine) ?? null) : null;
    const size = heldSize(described?.size ?? [0.2, 0.3, 0.2]);
    const view = { width: typeof innerWidth === "number" ? innerWidth : 0, height: typeof innerHeight === "number" ? innerHeight : 0 };
    if (hand() >= 0 || kitHoldFor(view, described) !== HELD_HOLD_SHOULDER) return heldCounter(size);
    const [x, y, z] = heldCounter(size, d.camera.aspect);
    return [heldSide === "left" ? -x : x, y, z];
  };
  const placeMine = (dt = 0) => {
    const now = hand();
    // Keep the item on its original, hidden grip while a source is missing.
    // Do not run desktop placement in a headset or give it to a support hand.
    const actions = routerOf.get(d.rig);
    if (actions && (own || mineModel) && d.renderer.xr.isPresenting && (now < 0 || !actions.grip(heldSide))) return;
    // Worked out whether or not this draws the thing: another engine draws it, and is told (`heldBob`).
    sway(dt, now >= 0);
    if (own) return void placeOwn(now);
    if (!mineModel) return;
    // Over the world at a desk and on a phone, so a wall never cuts into it; true to depth in a headset (held-over.ts).
    drawnOver(mineModel, now < 0);
    const described = mine ? (d.items?.known(mine) ?? null) : null;
    if (now < 0) {
      // By shares of the view, the same at a desk and on a phone either way up (held-view.ts): low to the right and
      // near, seen from behind, its grip off the foot of the view, turned in only a little (D178); moved the least it
      // can to keep clear of the bar and, on a touch screen, the thumb buttons.
      const size = heldSize(described?.size ?? [0.2, 0.3, 0.2]);
      // The view fills the page: its size in the page's pixels, what covers it is said in.
      const view = { fov: fovBase ?? d.camera.fov, aspect: d.camera.aspect, width: typeof innerWidth === "number" ? innerWidth : 0, height: typeof innerHeight === "number" ? innerHeight : 0 };
      // The kit's one place (`heldPlaceInView`), the same for an engine.
      const placed = heldPlaceInView(view, described, { hold: d.heldHold?.() ?? null, covers: d.heldClearOf?.() ?? null, side: heldSide });
      const hold = placed.hold;
      const far = placed.depth;
      hip.set(...placed.base);
      const aim = described?.aim ?? null;
      sightK += ((sightWant && aim ? 1 : 0) - sightK) * (dt > 0 ? Math.min(1, dt * 14) : 1);
      if (aim) {
        // Up to the eye: the mark of its sight on the middle of the view, an arm's length off.
        up.set(-aim.at[0], -aim.at[1], -0.36 - aim.at[2]);
        mineModel.position.lerpVectors(hip, up, sightK);
        if (sightK > 0.002 || fovBase !== null) {
          fovBase ??= d.camera.fov;
          const share = THREE.MathUtils.lerp(1, Math.max(0.45, aim.zoom), sightK);
          d.camera.fov = fovBase * share;
          d.camera.updateProjectionMatrix();
          setAimScale(share);
          if (sightK <= 0.002 && !sightWant) endSight();
        }
      } else mineModel.position.copy(hip);
      // In step with their walking, a little: scaled by how far off it is drawn, so it is the same in the picture.
      mineModel.position.x += bob.x * far;
      mineModel.position.y += bob.y * far;
      // Turned as it is held, a little toward the middle; straight while raised to the eye.
      mineModel.rotation.set(hold.turn[0] * (1 - sightK), hold.turn[1] * (1 - sightK), hold.turn[2] * (1 - sightK));
    }
    if (now >= 0) {
      if (now !== inHand) endSight();
      inHand = now;
      if (described && holdInOwnHand(now, mineModel, howHeld(described))) return;
      // No grip to hold it by yet: where the hand points, as before.
      letGoOwn();
      if (mineModel.parent !== d.controllers[now]) {
        mineModel.rotation.set(0, 0, 0);
        mineModel.scale.setScalar(1);
        mineModel.position.set(0, -0.06, 0.02);
        d.controllers[now]!.add(mineModel);
      }
      return;
    }
    if (now === inHand) return;
    inHand = now;
    letGoOwn();
    mineModel.scale.setScalar(1);
    d.camera.add(mineModel);
  };
  const play: Play | null = d.items
    ? latePlay({
        scene: d.scene,
        camera: d.camera,
        rig: d.rig,
        items: d.items,
        sounds: d.sounds ?? null,
        rule: () => itemsRule(),
        itemLists: () => d.itemLists?.() ?? {},
        // Asked each time it matters: an engine's world says whether items' own logic runs after this is made.
        get scripts() {
          return d.itemScripts ?? false;
        },
        ...(d.deferredPlay ? { deferred: true } : {}),
        me: () => session?.self.pubkey ?? null,
        // Everyone in the room this page has placed, unless the crossing hides them all: by what is so of them, never
        // by whether their figure is drawn this frame. A figure blinks while its person is out (play.ts), and a
        // person left out of this list at that moment had every hit they said in it dropped unheard.
        people: () =>
          [...avatars.values()]
            .filter((a) => a.target && a.placed && !hiddenAll)
            .map((a) => ({ pubkey: a.member.pubkey, head: a.head.getWorldPosition(new THREE.Vector3()), turn: a.head.getWorldQuaternion(new THREE.Quaternion()), body: a.torso, over: a.head, root: a.root, holding: a.heldItem ?? "", held: a.held ?? null })),
        itemsMuted: (pubkey) => itemMutes.has(pubkey),
        // Nothing an unsigned item tried here does is said to the room: only its builder sees it (TRYING_MAKER).
        tell: (said) => void (!isTryingItem(mine) && session?.tellPlay(said)),
        tintsOf: (pubkey) => (pubkey === null ? mineTints : (avatars.get(pubkey)?.tints ?? {})),
        presenting: () => d.renderer.xr.isPresenting,
        counterAt: counterNow,
        sighting: () => (d.sighting ? d.sighting() : sightK > 0.5),
        ...(d.theme ? { theme: d.theme } : {}),
        // In a headset a thing goes where the hand that holds the item points.
        aim: () => {
          const i = hand();
          const c = i >= 0 ? d.controllers[i] : null;
          if (!c) return null;
          const from = c.getWorldPosition(new THREE.Vector3());
          return { from, to: from.clone().add(new THREE.Vector3(0, 0, -18).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()))) };
        },
        ...(d.solid ? { solid: d.solid } : {}),
        ...(d.onStruck ? { onStruck: d.onStruck } : {}),
        ...(d.onLanded ? { onLanded: d.onLanded } : {}),
        ...(d.tracers ? { tracers: d.tracers } : {}),
        lamps,
        onChange: () => changed(),
      })
    : null;
  /**
   * Close someone's Docent's hands as theirs are (`hands`). What they hold is in the hand they said (`hand`, the right
   * where they said none), so a thing whose first press is a trigger is taken as in that hand: its index pulls it.
   */
  const closeHandsOf = (a: Avatar | undefined): void => {
    if (!a || !isDocent(a.figure)) return;
    const held = a.heldItem ? d.items?.known(a.heldItem) : null;
    a.figure.setHands(a.member.hands ?? null, { trigger: held?.aim ? (a.member.heldSide ?? "right") : null });
  };
  /**
   * Put what they hold where it is drawn: in their Docent's palm, by how it is held as worked out from what the item
   * says (`howHeld`, docs/backlog/how-things-are-held.md, piece A); at the side of the simple figure, or of a model of
   * their own, a little in front, where a hand that isn't being tracked rests. In the hand they said (`hand`): the
   * right, where they said none.
   */
  const placeHeld = (a: Avatar) => {
    const docent = isDocent(a.figure) ? a.figure : null;
    const thing = a.held;
    const described = thing && a.heldItem ? d.items?.known(a.heldItem) : null;
    const side = a.member.heldSide ?? "right";
    if (docent && thing && described && !a.model) return docent.hold(thing, howHeld(described), side);
    docent?.hold(null);
    if (!thing) return;
    thing.position.set(side === "left" ? -0.3 : 0.3, -0.12, -0.22);
    thing.quaternion.identity();
    thing.scale.setScalar(1);
    a.torso.add(thing);
  };
  const showHeld = async (a: Avatar | undefined, item: string) => {
    if (!a) return;
    // Their colours were for what they held before: what they hold now comes as its maker made it, until they say.
    if (a.heldItem !== item) {
      delete a.tints;
      // What is on is said right after what they hold. Where that word was lost and comes again (room.ts), what is on came first.
      if (performance.now() - (a.litAt ?? -Infinity) > LIT_AHEAD_MS) delete a.lit;
    }
    a.heldItem = item;
    a.held?.removeFromParent();
    delete a.held;
    lamps.hold(a.member.pubkey, null);
    if (isDocent(a.figure)) a.figure.hold(null);
    // Nothing of anyone's is fetched or drawn where the world has no items, or the visitor has turned them off.
    if (!item || !d.items || itemsRule() === "none" || !showsItems() || !allows(item)) return;
    const described = await d.items.describe(item);
    if (!described || a.heldItem !== item || !canBeHeld(described) || described.use === "granted") return;
    // A paid thing, beside no proof that checks out: drawn on nobody, as a refused item isn't.
    if (paidThings && !paidThings.shows(a.member, item)) return;
    // A guest account's item, where this world or its maker keeps guests from it: not drawn, as nobody here may use it.
    if (a.member.guestAccount && (rulesNow().guestItems === false || !described.guests)) return;
    const model = await d.items.model(described, a.tints);
    if (a.heldItem !== item) return;
    // They may have said their colours while it was being fetched.
    if (a.tints) applyTints(model, described, a.tints);
    a.held = model;
    play?.seen(described);
    lamps.hold(a.member.pubkey, model);
    if (a.lit) lamps.heard(a.member.pubkey, a.lit);
    placeHeld(a);
    closeHandsOf(a);
  };

  // ---- What people wear on their heads (protocol/17-items.md, "Worn things"): a hat, said as its coordinate and its
  // colours, fetched and checked by everyone who sees them, and drawn on their Docent at its head in place of their
  // look's accessory. On the simple figure, and on a model of their own, nothing is drawn.
  const stillHats = () => d.theme?.().motion === false;
  const hatMaterials = (model: THREE.Object3D): Set<THREE.Material> => {
    const out = new Set<THREE.Material>();
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) out.add(m);
    });
    return out;
  };
  const hatColours = (model: THREE.Object3D): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const m of hatMaterials(model)) {
      const slot = m.userData.nswpTint as string | undefined;
      if (slot) out[slot] = `#${(m as THREE.MeshStandardMaterial).color.getHexString()}${m.userData.nswpGlows ? ` glowing #${(m as THREE.MeshStandardMaterial).emissive.getHexString()}` : ""}`;
    }
    return out;
  };
  /** Put what they wear on their figure, where it is a Docent: its materials fade with the rest of them as they come close. */
  const putOnHat = (a: Avatar) => {
    if (!isDocent(a.figure)) return;
    a.figure.wear(a.worn?.model ?? null, a.worn ? { clips: a.worn.clips, idle: a.worn.idle, still: stillHats } : {});
    if (!a.worn) return;
    const known = new Set(a.materials.map((m) => m.material));
    for (const material of hatMaterials(a.worn.model)) {
      if (known.has(material)) continue;
      const opacity = material.opacity;
      material.transparent = true;
      a.materials.push({ material, opacity });
    }
  };
  /** Take what they wear off, and let its own colours go. */
  const takeOffHat = (a: Avatar) => {
    if (!a.worn) return;
    if (isDocent(a.figure)) a.figure.wear(null);
    const gone = hatMaterials(a.worn.model);
    a.materials = a.materials.filter((m) => !gone.has(m.material));
    for (const m of gone) if (m.userData.nswpTint) m.dispose();
    delete a.worn;
  };
  const showWorn = async (a: Avatar | undefined, said: { item: string; tints: Record<string, string> } | undefined) => {
    if (!a) return;
    a.wornSaid = said;
    takeOffHat(a);
    const item = said?.item ?? "";
    // A world that draws no items draws no hats, and a visitor who turned items off is shown none.
    if (!item || !d.items || itemsRule() === "none" || !showsItems() || !allows(item)) return;
    const described = await d.items.describe(item);
    if (!described || a.wornSaid !== said || !canBeWorn(described) || described.use === "granted") return;
    // A paid hat, beside no proof that checks out: on nobody's head.
    if (paidThings && !paidThings.shows(a.member, item)) return;
    // A guest account's hat, where this world or its maker keeps guests from it: not drawn.
    if (a.member.guestAccount && (rulesNow().guestItems === false || !described.guests)) return;
    const got = await d.items.worn(described, cleanTints(described, said!.tints));
    if (!got.ok || a.wornSaid !== said || !avatars.has(a.member.pubkey)) return;
    a.worn = { model: got.model, clips: got.clips, idle: described.clips.idle ?? "idle" };
    putOnHat(a);
    changed();
  };

  /**
   * Look again at a member's paid things, where an answer may have changed (a proof came, their pass checked out, a
   * newer cancelled list, a proof ran out): drawn where they now may be, put away where they now may not.
   */
  const regatePaid = (a: Avatar | undefined) => {
    if (!a || !paidThings) return;
    if (a.heldItem && paidThings.paid(a.heldItem) && paidThings.shows(a.member, a.heldItem) !== !!a.held) void showHeld(a, a.heldItem);
    const worn = a.wornSaid;
    if (worn?.item && paidThings.paid(worn.item) && paidThings.shows(a.member, worn.item) !== !!a.worn) void showWorn(a, worn);
  };
  paidThings?.onChange(() => {
    for (const a of avatars.values()) regatePaid(a);
  });
  // An item's files may come now (the visitor let files come from where their makers keep them, or their own list
  // arrived), or a newer note of it came: whatever of it is drawn as a box is drawn again, on everyone who has it.
  d.items?.onChange?.((coordinate) => {
    for (const a of avatars.values()) {
      if (a.heldItem === coordinate) void showHeld(a, coordinate);
      if (a.wornSaid?.item === coordinate) void showWorn(a, a.wornSaid);
    }
    if (mine === coordinate) void redrawMine(coordinate);
  });

  /** Put a member's figure together from how they look, in place of any they had. */
  const dress = (a: Avatar, look: Member["look"]) => {
    const was = a.figure;
    const docent = wantsDocent() ? docentFileNow() : null;
    if (docent === undefined) waitForDocent();
    const figure = docent ? createDocent(d.figureStyle?.palette?.length ? inPalette(look, d.figureStyle.palette) : look, { proven: !a.member.guest }) : wantsDocent() ? createStandIn(look) : createFigure(look, d.figureStyle, { proven: !a.member.guest });
    figure.head.position.copy(was?.head.position ?? figure.head.position);
    figure.head.quaternion.copy(was?.head.quaternion ?? figure.head.quaternion);
    figure.head.add(a.label);
    if (a.picture) figure.head.add(a.picture);
    figure.hands.forEach((h, i) => {
      h.visible = was?.hands[i]!.visible ?? false;
      if (was) {
        h.position.copy(was.hands[i]!.position);
        h.quaternion.copy(was.hands[i]!.quaternion);
      }
    });
    if (was) {
      if (a.audio) figure.head.add(a.audio);
      a.root.remove(was.group);
      was.dispose();
    }
    if (a.light) figure.head.add(a.light);
    if (a.beam) figure.head.add(a.beam);
    if (a.bubble) figure.head.add(a.bubble);
    a.root.add(figure.group);
    // The Docent wears their mark over its head, as a model of their own does: the one cue no file can hide.
    a.docentMark?.removeFromParent();
    a.docentMark?.material.map?.dispose();
    a.docentMark?.material.dispose();
    delete a.docentMark;
    if (isDocent(figure)) {
      a.docentMark = markSprite(look.mark);
      figure.head.add(a.docentMark);
    }
    if (isDocent(figure)) queueMicrotask(() => showDocentScreens(a));
    // Wearing their own model: the figure's own shape isn't drawn, only what hangs from it.
    if (a.model) showFigure(figure, false);
    if (a.mark) figure.head.add(a.mark);
    a.figure = figure;
    a.head = figure.head;
    a.torso = figure.torso;
    a.hands = figure.hands;
    // What they hold stays in their hand through a change of look.
    placeHeld(a);
    placeOverHead(a);
    a.materials = [...(isDocent(figure) ? figure.materials : [figure.metal]), a.label.material, ...(a.picture ? [a.picture.material] : [])].map((material: THREE.Material) => {
      const opacity = material === a.label.material || material === a.picture?.material ? 1 : material.opacity;
      material.transparent = true;
      return { material, opacity };
    });
    // A Docent is their size from the first moment, where they have said one; and its hands are closed as theirs.
    if (isDocent(figure) && a.member.size) figure.setSize(a.member.size);
    closeHandsOf(a);
    // What they wear stays on their head through a change of look, where the new figure is a Docent.
    if (a.worn) putOnHat(a);
  };

  /** Whether people are drawn as the Docent here: this world's choice, and whether it dresses everyone its own way. */
  // The Docent everywhere: a world's own material or parts left off (`figureStyle.material`, `.omit`) and a world that
  // dresses everyone its own way (`dress: "own"`) get it in their palette. Only an engine's world asks for "simple".
  const wantsDocent = (): boolean => d.figure !== "simple";
  if (wantsDocent() && (d.figureStyle?.material || d.figureStyle?.omit?.length)) console.info("nswp: figureStyle.material and .omit are the old figure's and are ignored: people are drawn as the Docent, in figureStyle.palette where given.");
  /** Fetch the Docent's file once, and dress everyone again as it arrives. Where it can't be had, nobody changes. */
  let waiting = false;
  const waitForDocent = () => {
    if (waiting) return;
    waiting = true;
    void docentFile().then((file) => {
      if (!file) return;
      for (const a of avatars.values()) if (!isDocent(a.figure) && wantsDocent()) dress(a, a.member.look);
      changed();
    });
  };
  /** Show or hide a figure's own shape, leaving what hangs from it: a model of their own is drawn in its place. */
  const showFigure = (figure: Figure, on: boolean) => {
    if (isDocent(figure)) figure.model.visible = on;
    else figure.metal.visible = on;
  };

  /** Take what a member wrote from over their head. */
  const dropBubble = (a: Avatar) => {
    if (!a.bubble) return;
    a.bubble.removeFromParent();
    a.bubble.material.map?.dispose();
    a.bubble.material.dispose();
    delete a.bubble;
    delete a.bubbleText;
  };
  /** Put what a member wrote over their head for a while: over their name, and over their picture if they have one. */
  const showBubble = (a: Avatar, text: string, seconds: number) => {
    dropBubble(a);
    if (d.bubbles === false || !showsChat()) return;
    a.bubble = speechSprite(text);
    a.bubbleText = text;
    a.bubbleFrom = performance.now();
    a.bubbleUntil = a.bubbleFrom + seconds * 1000;
    a.bubble.material.opacity = 0;
    a.head.add(a.bubble);
  };
  onChatChange(() => {
    if (!showsChat()) for (const a of avatars.values()) dropBubble(a);
    // What people show on their faces from the chat is the chat's: off with it, and back with it.
    for (const a of avatars.values()) paintFace(a);
  });
  /** Whether this world and this visitor show people's pictures on Docents at all. */
  const picturesOnDocents = () => d.pictures !== false && showsPictures();
  /**
   * What a Docent's eye and chest show (`docentScreens`, protocol/05-looks.md "The eye and the chest"): the eye, an
   * emoji they wrote alone in the room just now (`FACE_EMOJI_MS`), then the emoji they set on their face (`/face`, the
   * room word `face`), then their look's `eye`, then the face their mark chooses; the chest, their look's `chest`, then
   * their mark. Pictures where they are shown; an emoji only where this visitor shows the chat, each drawn by this
   * visitor's own emoji font.
   */
  const paintFace = (a: Avatar) => {
    const f = a.figure;
    if (!isDocent(f)) return;
    const { eye, chest } = docentScreens(a.member.look, { picture: a.member.picture, banner: a.member.banner, guest: a.member.guest, face: a.member.face, written: a.faceWritten }, Date.now(), { pictures: picturesOnDocents(), chat: showsChat() });
    a.faceShown = eye.shows === "emoji" ? eye.emoji : "";
    f.setFace(eye.shows === "emoji" ? emojiDots(eye.emoji) : eye.shows === "picture" ? (a.facePicture ?? null) : null);
    // The chest changes far less often than the eye: drawn again only when what it shows does.
    const from = chest.shows === "emoji" ? chest.emoji : chest.shows === "banner" ? (a.chestBanner ?? null) : chest.shows === "picture" ? (a.chestPicture ?? null) : null;
    const shown = chest.shows === "emoji" ? chest.emoji : chest.shows;
    if (a.chestShown === shown && a.chestFrom === from && a.chestOn === f) return;
    a.chestShown = shown;
    a.chestFrom = from;
    a.chestOn = f;
    f.setChest(typeof from === "string" ? emojiDots(from, CHEST_DOTS) : from);
  };
  /** An emoji written alone in the room, on the writer's face for a few seconds. */
  const faceFromChat = (a: Avatar, text: string) => {
    const emoji = emojiOnly(text)?.[0];
    if (!emoji || !showsChat() || !isDocent(a.figure)) return;
    a.faceWritten = { emoji, until: Date.now() + FACE_EMOJI_MS };
    clearTimeout(a.faceTimer);
    a.faceTimer = setTimeout(() => paintFace(a), FACE_EMOJI_MS + 20);
    paintFace(a);
  };

  /**
   * What a Docent's screens show of a member: their profile picture on its eye, their banner on its chest, as lit dots
   * (`loadPictureDots`: the picture rules, and nothing for a visitor who turned pictures off). Only where their pass
   * says so (a guest has neither), and where this world shows pictures on faces at all; otherwise the face their
   * mark chooses and their mark. A blocked person is never drawn, so nothing of theirs is shown.
   */
  const showDocentScreens = (a: Avatar) => {
    const f = a.figure;
    if (!isDocent(f)) return;
    const may = picturesOnDocents() && !a.member.guest;
    const show = (address: string | undefined, dots: readonly [number, number], set: (c: HTMLCanvasElement | null) => void) => {
      if (!may || !address) return set(null);
      void loadPictureDots(address, dots[0], dots[1]).then((c) => {
        // They may have changed, gone, or been dressed again while it was fetched.
        if (a.figure === f && avatars.has(a.member.pubkey)) set(c);
      });
    };
    show(a.member.picture, EYE_DOTS, (c) => {
      a.facePicture = c;
      paintFace(a);
    });
    show(a.member.banner, CHEST_DOTS, (c) => {
      a.chestBanner = c;
      paintFace(a);
    });
    // Their picture on the chest too, where their look says so: drawn to the chest's own dots.
    show(a.member.look.chest === "picture" ? a.member.picture : undefined, CHEST_DOTS, (c) => {
      a.chestPicture = c;
      paintFace(a);
    });
    paintFace(a);
  };

  /** Take a member's picture off them, and let go of what it was drawn with. */
  const dropPicture = (a: Avatar) => {
    if (!a.picture) return;
    a.picture.removeFromParent();
    a.picture.material.map?.dispose();
    a.picture.material.dispose();
    delete a.picture;
  };
  /**
   * A member's own picture, as a round badge over their name: theirs, because their own key signed where it is.
   * It is also a button: pressing it is choosing them (`pressAt`). Nothing is shown for a guest, for someone with
   * no picture, or to a visitor who has turned pictures off.
   */
  const showPicture = (a: Avatar) => {
    // The Docent's face and chest follow their pass and this visitor's switch too.
    showDocentScreens(a);
    const from = !a.member.guest && showsPictures() ? (a.member.picture ?? "") : "";
    if (from === (a.pictureFrom ?? "")) return;
    a.pictureFrom = from;
    dropPicture(a);
    if (!from) return void dress(a, a.member.look);
    void loadPicture(from).then((canvas) => {
      // They may have gone, or changed, while it was fetched.
      if (!canvas || a.pictureFrom !== from || !avatars.has(a.member.pubkey)) return;
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
      sprite.scale.set(0.2, 0.2, 1);
      sprite.position.set(0, 0.63, 0); // over the name, which is over the tallest head
      sprite.userData.person = a.member.pubkey;
      a.picture = sprite;
      dress(a, a.member.look);
      changed();
    });
  };
  onPicturesChange(() => {
    for (const a of avatars.values()) showPicture(a);
  });
  let onPerson: (pubkey: string) => void = () => {};

  // People's own models (protocol/05-looks.md, "A model of your own"): which may be drawn, and drawing them.
  const lookModels = d.lookModels ?? createLookModels();
  const simpleKeys = new Set<string>();
  let sinceModels = 1;
  const worldLooks = () => d.looks?.() ?? null;
  const drawsModels = (): boolean => worldDrawsModels(worldLooks());
  /** Who is drawn as their own model now, and why each of the others isn't (`chooseLooks`), by where they stand. */
  const chosenLooks = () => {
    d.camera.getWorldPosition(headAt);
    return chooseLooks(
      [...avatars.values()].map((a) => ({ key: a, format: a.target ? (a.member.model?.format ?? null) : null, metres: a.head.position.distanceTo(headAt), simple: simpleKeys.has(a.member.pubkey) })),
      worldLooks(),
      showsModels(),
    );
  };
  /** Why a member who isn't drawn as their own model isn't. */
  const whyNot = (a: Avatar): LookInfo["why"] => {
    const m = a.member.model;
    if (!m) return "none";
    const why = chosenLooks().get(a) ?? "none";
    return why === "draw" ? (lookModels.why(m) ?? "loading") : why;
  };
  const dropModel = (a: Avatar) => {
    a.model?.removeFromParent();
    a.mark?.removeFromParent();
    a.mark?.material.map?.dispose();
    a.mark?.material.dispose();
    delete a.model;
    delete a.modelFor;
    delete a.mark;
    a.lift = 0;
    showFigure(a.figure, true);
    placeHeld(a);
    if (a.docentMark) a.docentMark.visible = true;
    placeOverHead(a);
  };
  /** Their name, picture and mark over their head: over their model's head, where they wear one. */
  const placeOverHead = (a: Avatar) => {
    const lift = a.lift ?? 0;
    a.label.position.y = 0.42 + lift;
    if (a.picture) a.picture.position.y = 0.63 + lift;
    if (a.mark) a.mark.position.y = 0.3 + lift;
    // Clear of the Docent's antenna, under their name.
    if (a.docentMark) a.docentMark.position.set(-0.17, 0.3, 0);
  };
  const wearModel = (a: Avatar, key: string, model: THREE.Object3D, mark: string) => {
    dropModel(a);
    // Model loading can finish between frames. Wait for the next pose before showing it.
    model.visible = false;
    a.model = model;
    a.modelFor = key;
    a.root.add(model);
    showFigure(a.figure, false);
    placeHeld(a);
    if (a.docentMark) a.docentMark.visible = false;
    a.mark = markSprite(mark);
    a.figure.head.add(a.mark);
    a.lift = (model.userData.lookHeight ?? LOOK_HEIGHT.standard) - LOOK_HEIGHT.standard;
    placeOverHead(a);
    changed();
  };
  onModelsChange(() => (sinceModels = 1));
  /** Which members are drawn as their own models: chosen a couple of times a second, the nearest first. */
  const tendModels = (dt: number) => {
    sinceModels += dt;
    if (sinceModels < 0.5) return;
    sinceModels = 0;
    const w = worldLooks();
    const chosen = chosenLooks();
    const budget = lookBudget(w);
    for (const a of avatars.values()) {
      const m = a.member.model;
      if (!m || chosen.get(a) !== "draw") {
        delete a.wantModel;
        if (a.model) dropModel(a);
        continue;
      }
      const height = lookHeight(m.height, w?.height);
      const key = `${m.sha256}:${height}`;
      if (a.modelFor === key || a.wantModel === key) continue;
      a.wantModel = key;
      void lookModels.object({ ...m, height }, budget).then((model) => {
        // They may have gone, changed, or been left out, while it was fetched.
        if (!avatars.has(a.member.pubkey) || a.wantModel !== key) return;
        if (!model) {
          if (a.model) dropModel(a);
          changed();
          return;
        }
        wearModel(a, key, model, a.member.look.mark);
      });
    }
  };

  const makeAvatar = (member: Member): Avatar => {
    const root = new THREE.Group();
    root.visible = false;
    // A person is reached by what an item sends out as a simple shape (play.ts), never by their drawn figure.
    root.userData.nswpNoHit = true;
    const label = textSprite(member.name, labelColor, 0.5);
    label.position.set(0, 0.42, 0); // clear of the tallest head with a hat on it
    d.scene.add(root);
    const a = { member, root, label, target: null, placed: false, madeAt: performance.now() } as unknown as Avatar;
    dress(a, member.look);
    showPicture(a);
    if (member.wearing) void showWorn(a, member.wearing);
    return a;
  };

  // Music: what this visitor shares, the lines other members' music arrives on, and whether they want to hear any.
  let hiddenAll = false;
  let inTransit = false;
  const outbound = transitPose(), touchesDoor = doorPrivacy();
  let tuneTrack: MediaStreamTrack | null = null;
  const tunes = new Map<string, MediaStream>();
  const tuneMuted = new Set<string>();
  let hearShared = false;
  let sharedVolume = 0.7;
  let voiceVolume = 1;
  let duck = 1;
  let sinceChoosing = 0;
  const playTune = (a: Avatar, stream: MediaStream) => {
    if (a.tune) return;
    // As with a voice: Chrome feeds a remote line into Web Audio only while a media element holds it too.
    const el = new Audio();
    el.muted = true;
    el.srcObject = stream;
    void el.play().catch(() => {});
    const pa = new THREE.PositionalAudio(listener);
    pa.setMediaStreamSource(stream);
    // Where it comes from is heard; how it fades with distance is worked out here, to reach nothing at the edge.
    pa.setRefDistance(MUSIC_RANGE);
    pa.setVolume(0);
    a.head.add(pa);
    const meter = listener.context.createAnalyser();
    meter.fftSize = 512;
    listener.context.createMediaStreamSource(stream).connect(meter);
    a.tune = pa;
    a.tuneElement = el;
    a.tuneMeter = meter;
    a.tuneVolume = 0;
  };
  const stopTune = (a: Avatar) => {
    a.tune?.disconnect();
    a.tune?.removeFromParent();
    if (a.tuneElement) a.tuneElement.srcObject = null;
    delete a.tune;
    delete a.tuneElement;
    delete a.tuneMeter;
    a.tuneVolume = 0;
  };
  /**
   * How loud a meter is now. A plain loop: `reduce` with a function for each of its 512 numbers cost five times as much,
   * 0.47 ms a frame on a phone for 20 people's voices, 1.3 ms for 50 (2026-12-09).
   */
  const rms = (meter: AnalyserNode | undefined, buf: Float32Array<ArrayBuffer>): number => {
    if (!meter) return 0;
    meter.getFloatTimeDomainData(buf);
    return meterLevel(buf);
  };
  const levelBuf = new Float32Array(512);
  const headAt = new THREE.Vector3();
  const theirs = new THREE.Vector3();
  /** Whose music to ask for, and how loud each is: called every frame, choosing a couple of times a second. */
  const tendMusic = (dt: number) => {
    if (!session) return;
    d.camera.getWorldPosition(headAt);
    const away = (a: Avatar) => a.head.getWorldPosition(theirs).distanceTo(headAt);
    sinceChoosing += dt;
    if (sinceChoosing > 0.4) {
      sinceChoosing = 0;
      const sharing = [...avatars.values()].filter((a) => a.member.music).map((a) => ({ pubkey: a.member.pubkey, metres: away(a), refused: tuneMuted.has(a.member.pubkey) }));
      const want = new Set(musicToHear(sharing, hearShared));
      for (const a of avatars.values()) {
        const on = want.has(a.member.pubkey);
        session.listen(a.member.pubkey, on);
        const stream = tunes.get(a.member.pubkey);
        if (on && stream) playTune(a, stream);
        else if (!on && a.tune) stopTune(a);
      }
    }
    // Music steps back while anyone is speaking, and comes forward again after.
    let speaking = false;
    // Anyone at all: the rest are not read once one is heard.
    for (const a of avatars.values())
      if (a.analyser && !mutedKeys.has(a.member.pubkey) && rms(a.analyser, levelBuf) > 0.02) {
        speaking = true;
        break;
      }
    duck += ((speaking ? MUSIC_DUCK : 1) - duck) * Math.min(1, dt * (speaking ? 8 : 1.5));
    for (const a of avatars.values()) {
      if (!a.tune) continue;
      a.tuneVolume = sharedVolume * duck * musicFade(away(a));
      a.tune.setVolume(a.tuneVolume);
    }
  };
  // A screen this visitor is sharing, and the lines other members' screens arrive on.
  let screenTrack: MediaStreamTrack | null = null;
  const screens = new Map<string, MediaStream>();
  const stopScreen = () => {
    if (!screenTrack) return;
    screenTrack.onended = null;
    screenTrack.stop();
    screenTrack = null;
  };
  // Who this visitor won't be in a room with. Named people are kept on this site; guests only for this visit,
  // because a guest's key is new every time and a list of them would promise what it can't do.
  let keptBlocks: Blocked[] = loadBlocked();
  const blockedNow = new Map<string, string>(); // a session key from this visit -> what they were called
  /** The visitor's own client's list, for this visit. */
  const fromClient = new Set<string>();
  /** Named people blocked here during this visit. */
  const reported = new Set<string>();
  const blockedKeys = () => [...new Set([...keptBlocks.map((b) => b.key), ...blockedNow.keys(), ...fromClient])];
  // Whom they have stopped hearing, by session key: it lasts while that person is here.
  const mutedKeys = new Set<string>();

  const attachAudio = (avatar: Avatar, stream: MediaStream) => {
    if (avatar.audio) return;
    // Chrome only feeds a remote WebRTC stream into Web Audio while it is also
    // attached to a media element, so keep a muted one alongside.
    const el = new Audio();
    el.muted = true;
    el.srcObject = stream;
    void el.play().catch(() => {});
    const pa = new THREE.PositionalAudio(listener);
    pa.setMediaStreamSource(stream);
    pa.setRefDistance(1.5);
    pa.setRolloffFactor(1.2);
    avatar.head.add(pa);
    const analyser = listener.context.createAnalyser();
    analyser.fftSize = 512;
    listener.context.createMediaStreamSource(stream).connect(analyser);
    pa.setVolume(mutedKeys.has(avatar.member.pubkey) ? 0 : voiceVolume);
    avatar.audio = pa;
    avatar.element = el;
    avatar.analyser = analyser;
  };

  const removeAvatar = (pubkey: string) => {
    const a = avatars.get(pubkey);
    if (!a) return;
    avatars.delete(pubkey);
    clearTimeout(a.faceTimer);
    lamps.hold(pubkey, null);
    lamps.quiet(pubkey, false);
    play?.left(pubkey);
    a.audio?.disconnect();
    stopTune(a);
    if (a.element) a.element.srcObject = null;
    d.scene.remove(a.root);
    dropPicture(a);
    dropBubble(a);
    dropModel(a);
    takeOffHat(a);
    a.docentMark?.material.map?.dispose();
    a.docentMark?.material.dispose();
    a.figure.dispose();
  };

  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const worldTransform = (o: THREE.Object3D): Transform => {
    o.getWorldPosition(v);
    o.getWorldQuaternion(q);
    return { position: [v.x, v.y, v.z], quaternion: [q.x, q.y, q.z, q.w] };
  };
  // ---- This visitor's size, in a headset (docs/plans/docent-figure.md, phase 2): read from where their head and
  // hands are, said to the room and kept, while "Drawn at my own size" is on. Off, or at a desk, nothing is read or
  // said, and the room is told there is none.
  drawnAtOwnSize();
  let sizeReader: SizeReader | null = null;
  let sizeToldRoom: PlayerSize | null = null;
  /** On one of the world's seats (`setSeated`): what the room is told says `sitting`, whatever was read. */
  let seatedHere = false;
  /** What the room is told: what was read, said seated while on a world's seat (the Docent's own size where nothing was read). */
  const sizeSaid = (): PlayerSize | null => (seatedHere ? { ...(sizeToldRoom ?? { eye: DOCENT_STANDING_EYES, reach: 0.5 }), sitting: true } : sizeToldRoom);
  const saySize = (size: PlayerSize | null) => {
    sizeToldRoom = size;
    session?.setSize(sizeSaid());
  };
  const sizeHead = new THREE.Vector3();
  const sizeTurn = new THREE.Quaternion();
  const sizeFloor = new THREE.Vector3();
  const tendSize = (dt: number) => {
    if (!d.renderer.xr.isPresenting || !drawnAtOwnSize()) {
      sizeReader = null;
      if (sizeToldRoom) saySize(null);
      return;
    }
    if (!sizeReader) {
      // What they were last read as, here or by their client, is said at once; a reading replaces it once it differs.
      const reader = (sizeReader = createSizeReader(keptSize()));
      reader.onChange((size) => {
        if (sizeReader !== reader) return;
        keepSize(size);
        saySize(size);
      });
      if (reader.size) saySize(reader.size);
    }
    // Worked out only for the frames a reading is taken from (ten a second), not for every frame between.
    sizeReader.sampleWhenDue(dt, () => {
      d.camera.getWorldPosition(sizeHead);
      d.camera.getWorldQuaternion(sizeTurn);
      d.rig.getWorldPosition(sizeFloor);
      const sizeHand = (c: THREE.Object3D | null) => (c ? (c.getWorldPosition(v).toArray() as [number, number, number]) : null);
      return { eye: sizeHead.y - sizeFloor.y, head: sizeHead.toArray() as [number, number, number], turn: sizeTurn.toArray() as [number, number, number, number], hands: [sizeHand(gripOf("left")), sizeHand(gripOf("right"))] };
    });
  };
  onOwnSizeChange(() => {
    if (!drawnAtOwnSize() && sizeToldRoom) saySize(null);
  });

  const ownPose = (): Pose => {
    const pose: Pose = { head: worldTransform(d.camera) };
    if (d.renderer.xr.isPresenting) {
      // Where each hand grips: where a Docent's palm goes, and a held thing (docs/plans/docent-figure.md, slice 3).
      const left = gripOf("left");
      const right = gripOf("right");
      if (left) pose.left = worldTransform(left);
      if (right) pose.right = worldTransform(right);
    }
    return pose;
  };

  /**
   * When someone first appears almost on top of you, one of the pair (the one
   * with the higher session key, so only one moves) steps away. A person in a
   * headset is never moved.
   */
  const stepApart = (self: string, other: string, pose: Pose) => {
    if (self < other || d.renderer.xr.isPresenting) return;
    d.camera.getWorldPosition(v);
    const dx = v.x - pose.head.position[0];
    const dz = v.z - pose.head.position[2];
    const dist = hypot(dx, dz);
    if (dist >= TOO_CLOSE) return;
    const ux = dist > 0.01 ? dx / dist : 1;
    const uz = dist > 0.01 ? dz / dist : 0;
    d.rig.position.x += ux * (ARRIVAL_GAP - dist);
    d.rig.position.z += uz * (ARRIVAL_GAP - dist);
  };

  let joinVersion = 0;
  /** A join is on its way (`joining`): set before the room they are in is let go, so nobody is told of a gap between. */
  let joinGoing = false;
  const disconnect = () => {
    // Closing emits status and member changes synchronously. A room control may redirect
    // a default join from its change handler, so it must never see the closing session.
    const previous = session;
    session = null;
    if (sendTimer) clearInterval(sendTimer);
    sendTimer = undefined;
    outbound.reset();
    // Everyone is let go as the visitor leaves: nobody has gone anywhere, so nobody is said to have.
    quitting = true;
    try {
      previous?.leave();
    } finally {
      quitting = false;
    }
    // What the others held goes with the room; what this page holds is kept for the next.
    roomSay.left();
    // A screen is shared with a room, and stops with it. So is music.
    stopScreen();
    screens.clear();
    tuneTrack = null;
    tunes.clear();
    for (const key of [...avatars.keys()]) removeAvatar(key);
    pendingStreams.clear();
    changed();
  };

  const leave = () => {
    joinVersion++;
    joinGoing = false;
    arrived();
    disconnect();
  };

  const join = async (name: string | null, options: { open?: boolean } = {}) => {
    // Only the most recent request owns the room and its pose sender. Leave invalidates
    // a pending request even if it has not finished looking up its identity or TURN servers.
    const version = ++joinVersion;
    joinGoing = true;
    try {
      await joinAs(version, name, options);
    } finally {
      // A later join, or Leave, has its own word on it. Refused, the page is told: nothing else would say so.
      if (version === joinVersion) {
        joinGoing = false;
        if (!session) changed();
      }
    }
  };
  const joinAs = async (version: number, name: string | null, options: { open?: boolean }) => {
    disconnect();
    if (version !== joinVersion) return;
    roomName = name;
    roomOpen = !!name && options.open === true;
    void listener.context.resume();
    // Joined without a press (kept from the last world, or through a refresh), a browser holds sound back until the
    // visitor touches the page. So the first touch lets the others be heard.
    if (listener.context.state !== "running") {
      const wake = () => {
        void listener.context.resume();
        for (const a of avatars.values()) void a.element?.play().catch(() => {});
        removeEventListener("pointerdown", wake, true);
        removeEventListener("keydown", wake, true);
      };
      addEventListener("pointerdown", wake, true);
      addEventListener("keydown", wake, true);
    }
    const look = typeof d.look === "function" ? d.look() : d.look;
    // By name only while they are signed in here: where their client named a signer, a pass they arrived with counts
    // once that signer is unlocked for this world, as the same person (ui/identity.ts).
    const identity = await byName(typeof d.identity === "function" ? d.identity() : d.identity);
    if (version !== joinVersion) return;
    // The world's own rules: who its owner keeps out, and whether only named people are shown. A visitor they'd
    // keep out is told so here, before anyone else learns their address by being joined.
    const rules = rulesNow();
    const invitedOnly = rules.invited ?? null;
    if (invitedOnly && !identity) throw new Error("this world is by invitation. Sign in, then join.");
    if (rules.namedOnly && !identity) throw new Error("this world's rooms show only people who are signed in. Sign in, then join.");
    // Who they are is the identity behind a headset's own key, where it came with a grant that holds.
    const whose = identity ? identityKey(identity) : "";
    if (identity && rules.blocked.includes(whose)) throw new Error("the owner of this world has asked you not to come in.");
    if (identity && invitedOnly && !invitedOnly.includes(whose)) throw new Error("this world is by invitation, and its owner hasn't invited you.");
    // A world that takes no guests (its announcement's `"guests": false`): a guest account is told so here.
    const asGuest = !!identity && identity.pass.tags.some((t) => t[0] === "nswp:guest" && t[1] === "1");
    if (asGuest && rules.takesGuests === false) throw new Error("this world doesn't take guests. Secure your account to come in.");
    // Their own look note, where they came as themselves with one and this world draws models: handed to each member.
    const avatar = identity ? await (typeof d.avatar === "function" ? d.avatar() : d.avatar !== undefined ? d.avatar : drawsModels() ? ownLookNote() : null) : null;
    if (version !== joinVersion) return;
    // Going by a headset's pass: their own identity's list of devices signed out is read now and then, as everyone
    // else's is when they meet them; a device signed out is a guest here from the next look (`arrival.identity`).
    if (identity?.device) void devicesOut().ask(whose);
    const s = await prepareRoom({ devicesOut: devicesOut(), ...(name ? { name } : {}), ...(roomOpen ? { open: true } : {}), ...(look ? { look } : {}), ...(identity ? { identity } : {}), ...(avatar ? { avatar } : {}), blocked: blockedKeys(), ownerBlocked: rules.blocked, namedOnly: rules.namedOnly, invited: invitedOnly, ...(rules.takesGuests === false ? { takesGuests: false } : {}) });
    if (version !== joinVersion) {
      s.leave();
      return;
    }
    s.start();
    session = s;
    roomSay.attach(s);
    const room = roomName ? `${roomOpen ? "open" : "own"}:${roomName}` : "";
    if (arrivedIn !== room) {
      const first = arrivedIn === null;
      arrivedIn = room;
      const at = d.arrival?.() ?? null;
      const head = d.camera.getWorldPosition(new THREE.Vector3());
      // A second room: an arrival only where they stand at one of its places, else they are in the middle of something.
      if (!first) arrived();
      if (!first && !at?.places.some((p) => hypot(p.position[0] - head.x, p.position[2] - head.z) < ENTRY_CLEAR)) {
        // Left where they stand.
      } else if (at && at.places.length) {
        // Where they stand is checked against the people in the room as they come in (`tendArrival`).
        arriving = { until: clock + ARRIVING_SECONDS, still: watchArrival({ rig: d.rig, camera: d.camera, controllers: d.controllers, presenting: () => d.renderer.xr.isPresenting }), met: new Set(), from: head, places: at.places, ...(at.jump ? { jump: at.jump } : {}), ...(at.canStand ? { canStand: at.canStand } : {}), ...(at.moving ? { moving: at.moving } : {}) };
      } else {
        // A world that says nothing of its places: stepped a little way round its spot, as before.
        const off = spawnOffset(s.self.pubkey);
        (at?.jump ?? ((fn: () => void) => fn()))(() => {
          d.rig.position.x += off.x;
          d.rig.position.z += off.z;
        });
      }
    }
    s.on("status", changed);
    s.on("recording", (m, on) => {
      const a = avatars.get(m.pubkey);
      if (a) showRecording(a, on);
      changed();
    });
    s.on("holding", (m, item) => {
      void showHeld(avatars.get(m.pubkey), item);
      changed();
    });
    // Which hand they hold it in: what they hold moves to it.
    s.on("hand", (m) => {
      const a = avatars.get(m.pubkey);
      if (a?.held) {
        placeHeld(a);
        closeHandsOf(a);
      }
      changed();
    });
    // What this visitor already holds is said to the room they have just joined, with the proofs beside paid things.
    if (mine) s.setHolding(told(mine));
    // And which hand, where it isn't the right.
    s.setHeldSide(heldSide);
    sayProofs();
    s.on("wearing", (m, worn) => {
      void showWorn(avatars.get(m.pubkey), worn.item ? worn : undefined);
      changed();
    });
    // And what they wear.
    if (myHat) s.setWearing(told(myHat.item), myHat.tints);
    sayProofs();
    // Others' sizes: their Docents grow or shrink to them, eased.
    s.on("size", (m, size) => {
      const a = avatars.get(m.pubkey);
      // Someone who has only just appeared is their size from the first moment; a change seen after that grows or
      // shrinks their Docent slowly, never at a jump.
      if (a && isDocent(a.figure)) a.figure.setSize(size, { ease: performance.now() - (a.madeAt ?? 0) > SIZE_EASE_AFTER_MS });
      changed();
    });
    // And this visitor's own, where it has been read, or seated.
    if (sizeSaid()) s.setSize(sizeSaid());
    // Others' hands: their Docents' close as theirs do.
    s.on("hands", (m) => closeHandsOf(avatars.get(m.pubkey)));
    // A proof shown beside a paid thing: what they hold or wear is looked at again.
    s.on("proofs", (m) => regatePaid(avatars.get(m.pubkey)));
    s.on("play", (m, said) => (said.startsWith("tint:") ? heardTints(avatars.get(m.pubkey), said) : said.startsWith("lit:") ? heardLit(avatars.get(m.pubkey), said) : play?.heard(m.pubkey, said)));
    sayTints();
    sayLit();
    s.on("look", (m, look) => {
      const a = avatars.get(m.pubkey);
      if (a) dress(a, look);
      sinceModels = 1;
      changed();
    });
    // A pass checked out, or ran out: their name changes, and so does the frame round their mark.
    s.on("identity", (m) => {
      const a = avatars.get(m.pubkey);
      if (a) {
        // Their name drawn again on the same card: in the atlas, only its own rectangle is sent again.
        setLabelText(a.label, m.name);
        dress(a, m.look);
        showPicture(a);
        // Whose proofs they hold is who their pass now says they are.
        regatePaid(a);
      }
      changed();
    });
    s.on("member", (m) => {
      const a = makeAvatar(m);
      avatars.set(m.pubkey, a);
      const pending = pendingStreams.get(m.pubkey);
      if (pending) attachAudio(a, pending);
      changed();
    });
    // Someone gone, and where they went from: the last place they sent, if fresh (gone.ts). Nowhere while the visitor
    // sees nobody (`setHidden`, the crossing's room).
    goneFrom(s, {
      quitting: () => quitting,
      hidden: () => hiddenAll,
      tell: (pubkey, at) => {
        for (const fn of [...goneFns]) {
          try {
            fn(pubkey, at);
          } catch (err) {
            console.error("nswp-sdk onGone listener failed", err);
          }
        }
      },
    });
    s.on("leave", (m) => {
      screens.delete(m.pubkey);
      tunes.delete(m.pubkey);
      removeAvatar(m.pubkey);
      pendingStreams.delete(m.pubkey);
      changed();
    });
    // Someone wrote to the room: it goes over their head for a while. The visitor's own goes over nobody's.
    s.on("said", (m, line) => {
      const a = avatars.get(m.pubkey);
      if (a) showBubble(a, line.text, bubbleSeconds(line.text));
      // A line that is only emoji goes on the writer's face too, for a few seconds.
      if (a) faceFromChat(a, line.text);
    });
    // The emoji someone set on their face until they change it.
    s.on("face", (m) => {
      const a = avatars.get(m.pubkey);
      if (a) paintFace(a);
    });
    s.on("pose", (m, pose) => {
      const a = avatars.get(m.pubkey);
      if (!a) return;
      // A world that says where people arrive steps only the one arriving aside (`tendArrival`); without it, the pair
      // step apart as before.
      if (!a.target && !d.arrival) stepApart(s.self.pubkey, m.pubkey, pose);
      a.target = pose;
    });
    s.on("video", (m, stream) => {
      screens.set(m.pubkey, stream);
    });
    s.on("screen", () => changed());
    s.on("music", (m, stream) => {
      tunes.set(m.pubkey, stream);
    });
    s.on("tune", () => changed());
    s.on("audio", (m, stream) => {
      pendingStreams.set(m.pubkey, stream);
      const a = avatars.get(m.pubkey);
      if (a) attachAudio(a, stream);
    });
    const mic = roomMic.track();
    if (mic) await s.setMicrophone(mic);
    if (version !== joinVersion) return;
    sendTimer = setInterval(() => {
      if (session !== s) return;
      const pose = outbound.next(inTransit, ownPose);
      if (pose) s.sendPose(pose);
    }, SEND_EVERY_MS);
    changed();
  };

  const tp = new THREE.Vector3();
  const tq = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const apply = (o: THREE.Object3D, t: Transform, k: number) => {
    o.position.lerp(tp.set(...t.position), k);
    o.quaternion.slerp(tq.set(...t.quaternion), k);
  };

  return {
    get session() {
      return session;
    },
    get joining() {
      return joinGoing && !session;
    },
    get presenting() {
      return d.renderer.xr.isPresenting;
    },
    get roomName() {
      return roomName;
    },
    get roomPrivate() {
      return !!roomName && !roomOpen;
    },
    get micOn() {
      return !!roomMic.track();
    },
    get screenOn() {
      return !!screenTrack;
    },
    get screenViewers() {
      return session?.screenViewers ?? 0;
    },
    async shareScreen(track) {
      if (!session) {
        track?.stop();
        return;
      }
      stopScreen();
      screenTrack = track;
      if (track) {
        // Words on a screen should stay sharp.
        track.contentHint = "detail";
        // The browser's own "Stop sharing" ends it here too.
        track.onended = () => {
          if (screenTrack !== track) return;
          screenTrack = null;
          void session?.setScreen(null);
          changed();
        };
      }
      await session.setScreen(track);
      changed();
    },
    watch(pubkey, on) {
      session?.watch(pubkey, on);
      changed();
    },
    isWatching(pubkey) {
      return !!session?.isWatching(pubkey);
    },
    screenOf(pubkey) {
      return screens.get(pubkey) ?? null;
    },
    join,
    leave,
    speaking: roomMic,
    async setMicrophone(track) {
      if (!track) roomMic.track()?.stop();
      roomMic.take(track);
      await session?.setMicrophone(track);
      changed();
    },
    setRecording(on) {
      session?.setRecording(on);
    },
    get holding() {
      return mine;
    },
    get tints() {
      return mineTints;
    },
    setTints(tints) {
      const described = mine ? d.items?.known(mine) : null;
      if (!described) return;
      mineTints = cleanTints(described, tints);
      if (mineModel) applyTints(mineModel, described, mineTints);
      sayTints();
      changed();
    },
    setHolding(itemIn, tints) {
      // One at a time, in the order they were asked: taking a thing in hand waits on its files, and a second press
      // made meanwhile (another thing, or putting it away) must come after it, not in the middle of it.
      const turn = async (): Promise<{ ok: boolean; said: string }> => {
      const item = itemCoordinate(itemIn);
      const put = () => {
        invalidateHands();
        mine = "";
        letGoOwn();
        if (mineModel) drawnOver(mineModel, false);
        mineModel?.removeFromParent();
        mineModel = null;
        inHand = -2;
        endSight();
        lamps.hold("", null);
        void play?.held(null, null);
        session?.setHolding("");
        sayProofs();
      };
      if (!item) {
        const had = !!mine;
        put();
        return { ok: true, said: had ? "Put away." : "You are holding nothing." };
      }
      if (!d.items) return { ok: false, said: "Nothing carried is drawn or works in this place." };
      // The same rules, and the same words, in every world whatever draws it (`mayHold`).
      const described = itemsRule() === "none" || !showsItems() ? null : await d.items.describe(item);
      // A guest account, by its pass or its signer: held to what this world and the item's maker let guests use.
      const guest = session?.self.guestAccount === true || (signerNamed() && worldSigner().guest === true);
      const may = mayHold(described, { rule: itemsRule(), lists: d.itemLists?.() ?? {}, scripts: !!d.itemScripts, asked: askedScript, guest, guestItems: rulesNow().guestItems !== false });
      if (!may.ok || !described) return may.ok ? { ok: false, said: "That item's description couldn't be found." } : may;
      mineTints = cleanTints(described, tints ?? {});
      // What it does comes with it: a thing that acts is in hand once it can (play-late.ts).
      const [model] = await Promise.all([d.items.model(described, mineTints), itemActs(described) ? play?.ready?.(described) : undefined]);
      put();
      // A thing from the Bag takes the hand: the world's own thing in it is let go.
      releaseOwn();
      mine = item;
      mineModel = model;
      mineSha = described.model.sha256;
      placeMine();
      session?.setHolding(told(item));
      sayProofs();
      sayTints();
      lamps.hold("", model);
      lamps.set("", wasLit.get(item) ?? {});
      sayLit();
      await play?.held(described, model);
      return { ok: true, said: isTryingItem(item) ? `You are trying ${described.title}. It isn't published: only you see it, on this machine.` : `You are holding ${described.title}. People here can see it.` };
      };
      const result = holdTurn.then(turn, turn);
      holdTurn = result.then(() => changed(), () => changed());
      return result;
    },
    lamps,
    setLit(lit) {
      if (!mine) return;
      const was = lamps.lit("");
      lamps.set("", lit);
      const is = lamps.lit("");
      if (is.lamp !== was.lamp) play?.clicked("switch");
      if (is.laser !== was.laser) play?.clicked("laser");
      wasLit.set(mine, is);
      sayLit();
      changed();
    },
    onFront(i) {
      const described = mine ? d.items?.known(mine) : null;
      const front = described && mineModel && ownHeld ? howHeld(described).grips[1] : null;
      if (!front || i < 0 || i === hand()) return false;
      const handed = ownGrips.source(i)?.handedness;
      const grip = handed === "left" || handed === "right" ? gripOf(handed) : null;
      if (!grip) return false;
      return mineModel!.localToWorld(new THREE.Vector3(...front.at)).distanceTo(grip.getWorldPosition(new THREE.Vector3())) <= FRONT_REACH;
    },
    get wearing() {
      return myHat?.item ?? "";
    },
    setWearing(itemIn, tints) {
      const turn = async (): Promise<{ ok: boolean; said: string }> => {
        const item = itemCoordinate(itemIn);
        if (!item) {
          const had = myHat;
          myHat = null;
          session?.setWearing("");
          sayProofs();
          return { ok: true, said: had ? `${had.title} is off.` : "You are wearing nothing on your head." };
        }
        if (!d.items) return { ok: false, said: "Nothing carried is drawn or worn in this place." };
        const described = itemsRule() === "none" || !showsItems() ? null : await d.items.describe(item);
        const guest = session?.self.guestAccount === true || (signerNamed() && worldSigner().guest === true);
        const may = mayWear(described, { rule: itemsRule(), lists: d.itemLists?.() ?? {}, guest, guestItems: rulesNow().guestItems !== false });
        if (!may.ok || !described) return may.ok ? { ok: false, said: "That item's description couldn't be found." } : may;
        const chosen = cleanTints(described, tints ?? {});
        // The same hat again: only its colours change.
        if (myHat?.item === item) {
          myHat.tints = chosen;
          applyTints(myHat.model, described, chosen);
          session?.setWearing(told(item), chosen);
          return { ok: true, said: `${described.title}: its colours are changed.` };
        }
        const got = await d.items.worn(described, chosen);
        if (!got.ok) return got;
        myHat = { item, tints: chosen, model: got.model, clips: got.clips, idle: described.clips.idle ?? "idle", title: described.title };
        session?.setWearing(told(item), chosen);
        sayProofs();
        // Said plainly where this world draws nobody's hat.
        return { ok: true, said: wantsDocent() ? `You are wearing ${described.title}. People here see it on your head.` : `You are wearing ${described.title}. This place draws people without hats, so it shows in the next world that draws them.` };
      };
      const result = wearTurn.then(turn, turn);
      wearTurn = result.then(() => changed(), () => changed());
      return result;
    },
    retellPaid() {
      session?.setHolding(told(mine));
      if (myHat) session?.setWearing(told(myHat.item), myHat.tints);
      sayProofs();
    },
    get play() {
      return play;
    },
    get heldBob() {
      return [bob.x, bob.y] as [number, number];
    },
    heldDrawn() {
      if (!mineModel || hand() >= 0 || typeof innerWidth !== "number") return null;
      d.camera.updateMatrixWorld(true);
      mineModel.updateMatrixWorld(true);
      const described = mine ? (d.items?.known(mine) ?? null) : null;
      const size = heldSize(described?.size ?? [0.2, 0.3, 0.2]);
      const named: ["sight" | "muzzle" | "counter", readonly number[] | null | undefined][] = [
        ["sight", described?.aim?.at],
        ["muzzle", described?.muzzle],
        ["counter", described?.does?.use || described?.script ? counterNow() : null],
      ];
      const p = new THREE.Vector3();
      const parts = named.flatMap(([part, at]) => {
        if (!at || at.length !== 3) return [];
        p.set(at[0]!, at[1]!, at[2]!).applyMatrix4(mineModel!.matrixWorld).project(d.camera);
        return [{ part, x: Math.round(((p.x + 1) / 2) * innerWidth), y: Math.round(((1 - p.y) / 2) * innerHeight) }];
      });
      return { model: mineSha, parts };
    },
    heldOnView() {
      if (!mineModel || hand() >= 0 || typeof innerWidth !== "number") return null;
      d.camera.updateMatrixWorld(true);
      mineModel.updateMatrixWorld(true);
      // Its own points projected, as it is drawn: its silhouette's box, not its box's.
      const xs: number[] = [];
      const ys: number[] = [];
      const p = new THREE.Vector3();
      mineModel.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const at = mesh.isMesh && mesh.visible ? (mesh.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined) : undefined;
        if (!at) return;
        const every = Math.max(1, Math.floor(at.count / 2000));
        for (let i = 0; i < at.count; i += every) {
          p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).project(d.camera);
          // Beside or behind the eye, as the stock of a rifle at the shoulder is: nowhere on the page.
          if (Math.abs(p.z) > 1) continue;
          xs.push(((p.x + 1) / 2) * innerWidth);
          ys.push(((1 - p.y) / 2) * innerHeight);
        }
      });
      if (!xs.length) return null;
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x: Math.round(x), y: Math.round(y), w: Math.round(Math.max(...xs) - x), h: Math.round(Math.max(...ys) - y) };
    },
    get holdingHand() {
      return mine || own ? hand() : -1;
    },
    get heldSide() {
      return heldSide;
    },
    swapHands() {
      swapTo(heldSide === "right" ? "left" : "right");
    },
    holdOwn(thing, how, does = {}) {
      // What is in the Bag's hand is put away first, as taking another thing from the Bag would.
      if (mine) void this.setHolding("");
      releaseOwn();
      const mineNow = { thing, how, does };
      invalidateHands();
      own = mineNow;
      inHand = -2;
      session?.setHeldSide(heldSide);
      placeMine();
      changed();
      return {
        get side() {
          return heldSide;
        },
        release() {
          if (own === mineNow) releaseOwn();
        },
      };
    },
    get holdsAnything() {
      return !!mine || !!own;
    },
    get heldDoes() {
      return heldDoes();
    },
    pressSecond() {
      if (own) return void own.does.onSecond?.();
      if (mine) play?.second();
    },
    get heldTag() {
      return heldTag.shown;
    },
    get ownHeld() {
      const described = mine ? d.items?.known(mine) : null;
      const i = hand();
      if (!ownHeld || !mineModel || !described || i < 0) return null;
      const r = (n: number) => Math.round(n * 1000) / 1000;
      const how = howHeld(described);
      const handed = ownGrips.source(i)?.handedness;
      const handGrip = handed === "left" ? mirroredGrip(how.grips[0]!) : how.grips[0]!;
      mineModel.updateWorldMatrix(true, false);
      // The controller is the held hand's group's first part, the hand its second (held-hands.ts).
      const controller = ownHeld.model?.group.children[0] ?? null;
      const gripOff = mineModel.localToWorld(new THREE.Vector3(...handGrip.at)).distanceTo(ownHeld.palm.getWorldPosition(new THREE.Vector3()));
      const turn = mineModel.getWorldQuaternion(new THREE.Quaternion());
      const front = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
      const heldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
      const rayTurn = d.controllers[i]!.getWorldQuaternion(new THREE.Quaternion());
      const ray = new THREE.Vector3(0, 0, -1).applyQuaternion(rayTurn);
      // Where the thing's grip is in the controller's grip space (mm), and how far it is rolled about the ray from the
      // controller's own up: what a hand file's palm node, moved, moves (the artist's numbers are in grip space too).
      const side = handed === "left" || handed === "right" ? handed : null;
      const gripSpace = side ? gripOf(side) : null;
      const inGrip = gripSpace ? gripSpace.worldToLocal(mineModel.localToWorld(new THREE.Vector3(...handGrip.at))).multiplyScalar(1000).toArray().map((n) => Math.round(n * 10) / 10) : null;
      const across = (v: THREE.Vector3) => v.clone().sub(ray.clone().multiplyScalar(v.dot(ray))).normalize();
      const roll = Math.round((across(heldUp).angleTo(across(new THREE.Vector3(0, 1, 0).applyQuaternion(rayTurn))) * 1800) / Math.PI) / 10;
      // The other hand: open, its controller drawn again, once the thing has gone from it.
      const otherModel = side ? heldModelOn(gripOf(side === "left" ? "right" : "left")) : null;
      return { side, otherHand: otherModel?.holding ?? null, otherControllerShown: otherModel ? !!otherModel.group.children[0]?.visible : null, item: mine, palm: ownHeld.palm.name, gripOff: r(gripOff), offRay: Math.round((front.angleTo(ray) * 1800) / Math.PI) / 10, tilt: Math.round((heldUp.angleTo(new THREE.Vector3(0, 1, 0)) * 1800) / Math.PI) / 10, inGrip, roll, hand: ownHeld.model?.holding ?? null, controllerShown: ownHeld.model ? !!controller?.visible : null };
    },
    setSighting(on) {
      sightWant = on && !!mine && !d.renderer.xr.isPresenting;
    },
    get sighting() {
      return sightK > 0.5;
    },
    muteItems(pubkey, on) {
      if (on) itemMutes.add(pubkey);
      else itemMutes.delete(pubkey);
      changed();
    },
    isItemsMuted(pubkey) {
      return itemMutes.has(pubkey);
    },
    get itemsRule() {
      return itemsRule();
    },
    selfDocent() {
      if (!wantsDocent() || docentFileNow() === null) return null;
      const me = session?.self;
      const pictures = d.pictures !== false;
      const hat = myHat;
      return {
        ...(pictures && me?.picture ? { picture: me.picture } : {}),
        ...(pictures && me?.banner ? { banner: me.banner } : {}),
        ...(me?.face ? { face: me.face } : {}),
        // Their hat, as the others see it: a copy for the picture, its own clip at rest.
        ...(hat ? { wearing: hat.item, hat: () => hat.model.clone(true) } : {}),
        // Their size, as the others see it.
        ...(sizeToldRoom ? { size: sizeToldRoom } : {}),
      };
    },
    get sizeRead() {
      return sizeReader?.size ?? null;
    },
    selfLook() {
      if (session) return session.self.look;
      const mine = typeof d.look === "function" ? d.look() : d.look;
      const read = mine ? decodeLook(mine) : null;
      // Not in a room and wearing nothing: a figure of their own for this visit.
      return read?.ok ? read.value.look : (plainSeed ??= `plain-${Math.random().toString(36).slice(2, 12)}`);
    },
    personAt(raycaster) {
      // Asked while a hand points, in a room of hundreds: the two lists are kept, not made anew.
      badges.length = badgesMet.length = 0;
      for (const a of avatars.values()) if (a.picture && a.root.visible) badges.push(a.picture);
      if (!badges.length) return null;
      const hit = raycaster.intersectObjects(badges, false, badgesMet)[0];
      if (hit) noteHit(raycaster, hit);
      return hit ? String(hit.object.userData.person) : null;
    },
    whereIs(pubkey) {
      const a = avatars.get(pubkey);
      if (!a?.target) return null;
      d.camera.getWorldPosition(v);
      const to = new THREE.Vector3().fromArray(a.target.head.position).sub(v);
      const distance = to.length();
      if (distance < 0.001) return { distance: 0, pan: 0 };
      // How far to the right of where the visitor is facing. Someone very close is in the middle, whichever way they stand.
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(d.camera.getWorldQuaternion(q));
      const pan = THREE.MathUtils.clamp(to.normalize().dot(right), -1, 1) * Math.min(1, distance / 1.5);
      return { distance: Math.round(distance * 100) / 100, pan: Math.round(pan * 100) / 100 };
    },
    say: (name, value, options) => roomSay.say(name, value, options),
    heard: (name, fn) => roomSay.heard(name, fn),
    onGone(fn) {
      goneFns.add(fn);
      return () => goneFns.delete(fn);
    },
    pressAt(raycaster) {
      const who = this.personAt(raycaster);
      if (who) onPerson(who);
      return who !== null;
    },
    onPerson(cb) {
      onPerson = cb;
    },
    pointOut(pubkey) {
      const a = avatars.get(pubkey);
      if (!a) return;
      if (!a.beam) {
        a.beam = glow(a.member.look.light);
        a.beam.scale.set(0.5, 3.2, 1);
        a.beam.position.set(0, 2.1, 0);
      }
      a.head.add(a.beam);
      a.beam.visible = true;
      a.beamUntil = performance.now() + 4000;
    },
    people() {
      return [...avatars.values()].map((a) => a.member);
    },
    maskDoors(gates) {
      if (!gates.length || hiddenAll) return;
      for (const a of avatars.values()) if (a.placed && a.root.visible && touchesDoor(a.root, a.head.position, gates)) a.root.visible = false;
    },
    setTransit(held) {
      inTransit = held;
      if (held) routerOf.get(d.rig)?.cancel();
    },
    setHidden(hidden) {
      hiddenAll = hidden;
      if (hidden) for (const a of avatars.values()) a.root.visible = false;
    },
    setVolume(volume) {
      // Voices alone: other people's music has a volume of its own.
      voiceVolume = Math.min(1, Math.max(0, volume));
      for (const a of avatars.values()) a.audio?.setVolume(mutedKeys.has(a.member.pubkey) ? 0 : voiceVolume);
    },
    get musicOn() {
      return !!tuneTrack;
    },
    get musicListeners() {
      return session?.musicListeners ?? 0;
    },
    async shareMusic(track) {
      if (!session) return;
      tuneTrack = track;
      await session.setMusic(track);
      changed();
    },
    setHearShared(on, volume) {
      hearShared = on;
      sharedVolume = Math.min(1, Math.max(0, volume));
      sinceChoosing = 1; // choose again at once
    },
    muteMusic(pubkey, on) {
      if (on) tuneMuted.add(pubkey);
      else tuneMuted.delete(pubkey);
      sinceChoosing = 1;
      changed();
    },
    isMusicMuted(pubkey) {
      return tuneMuted.has(pubkey);
    },
    mute(pubkey, on) {
      if (on) mutedKeys.add(pubkey);
      else mutedKeys.delete(pubkey);
      avatars.get(pubkey)?.audio?.setVolume(on ? 0 : voiceVolume);
      changed();
    },
    isMuted(pubkey) {
      return mutedKeys.has(pubkey);
    },
    showSimple(pubkey, on) {
      if (on) simpleKeys.add(pubkey);
      else simpleKeys.delete(pubkey);
      sinceModels = 1;
      changed();
    },
    isSimple(pubkey) {
      return simpleKeys.has(pubkey);
    },
    drawsModels: () => drawsModels(),
    lookFault(pubkey) {
      const a = avatars.get(pubkey);
      const m = a?.member.model;
      if (!a || !m || a.model) return null;
      const why = whyNot(a);
      return why === "elsewhere" || why === "not-own" || why === "missing" || why === "refused" ? lookModels.fault(m) : null;
    },
    lookInfo() {
      return [...avatars.values()].map((a) => {
        const m = a.member.model;
        const drawn = !!a.model;
        return { pubkey: a.member.pubkey, model: m?.sha256 ?? null, drawn: drawn ? "model" : "simple", why: drawn ? null : whyNot(a), height: drawn ? (a.model?.userData.lookHeight ?? null) : null } as LookInfo;
      });
    },
    block(pubkey) {
      const gone = session?.block(pubkey);
      if (!gone) return null;
      mutedKeys.delete(pubkey);
      if (gone.identity) {
        // By name: the key behind the name is the same next visit, so this is kept.
        keptBlocks = withBlocked(keptBlocks, { key: gone.identity, name: gone.name });
        storeBlocked(keptBlocks);
        reported.add(gone.identity);
      } else blockedNow.set(gone.session, gone.name);
      changed();
      return gone.name;
    },
    unblock(key) {
      reported.delete(key);
      // Someone on the visitor's own client's list stays blocked: that list is undone there, not here.
      if (!fromClient.has(key)) session?.unblock(key);
      if (blockedNow.delete(key)) return changed();
      keptBlocks = withoutBlocked(keptBlocks, key);
      storeBlocked(keptBlocks);
      changed();
    },
    rulesChanged() {
      takeRules();
    },
    blocked() {
      return [...keptBlocks.map((b) => ({ key: b.key, name: b.name, kept: true })), ...[...blockedNow].map(([key, name]) => ({ key, name, kept: false }))];
    },
    blockAlso(keys) {
      for (const k of keys) if (/^[0-9a-f]{64}$/.test(k)) fromClient.add(k);
    },
    get blockedElsewhere() {
      return [...fromClient].filter((k) => !keptBlocks.some((b) => b.key === k)).length;
    },
    newlyBlocked() {
      return [...reported];
    },
    testTone() {
      const ctx = listener.context;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.2;
      const dest = ctx.createMediaStreamDestination();
      osc.connect(gain).connect(dest);
      osc.start();
      return dest.stream.getAudioTracks()[0]!;
    },
    update(dt) {
      clock += dt;
      tendArrival();
      tendMusic(dt);
      const actions = routerOf.get(d.rig);
      if (d.renderer.xr.isPresenting) {
        ownGrips.tend();
        if (!actions) tendSwap();
        else {
          // Keep the legacy latch current should the presenter be switched off mid-squeeze.
          for (const side of ["left", "right"] as const) {
            pinchBegan[side] = null;
            squeezedWas[side] = !!actions.source(side)?.gamepad?.buttons[1]?.pressed;
          }
        }
      }
      placeMine(dt);
      actions?.update(dt);
      heldClear.tend(dt, [heldThing()]);
      // A tracked hand's grip, read from the frame being drawn; and how closed each hand is, said to the room.
      if (d.renderer.xr.isPresenting) {
        tendHeldTag(dt);
        const open = { trigger: 0, squeeze: 0 };
        session?.setHands({ left: ownGrips.closed("left") ?? open, right: ownGrips.closed("right") ?? open });
      } else {
        session?.setHands(null);
        tendHeldTag(dt);
      }
      tendSize(dt);
      const k = 1 - Math.exp(-dt * 14);
      d.camera.getWorldPosition(v);
      const fadeIn = avatars.size > 0 && d.theme?.().motion !== false;
      const docents: { a: Avatar; far: number }[] = [];
      const walkers: { a: Avatar; far: number }[] = [];
      for (const a of avatars.values()) {
        if (!a.target) continue;
        // Measure the drawn pose, including the fresh peer's first position.
        const snap = a.placed ? k : 1;
        apply(a.head, a.target.head, snap);
        if (d.floor && (a.model || isDocent(a.figure)) && !a.target.left && !a.target.right && !a.member.size && (d.seatAt?.(a.head.position.x, a.head.position.z) ?? null) === null)
          a.head.position.y = Math.max(a.head.position.y, d.floor() + STANDING_EYES);
        a.placed = true;
        const fade = arrivalOpacity(a, clock, hiddenAll, fadeIn);
        const near = fade * THREE.MathUtils.clamp((a.head.position.distanceTo(v) - FADE_END) / (FADE_START - FADE_END), 0, 1);
        for (const m of a.materials) m.material.opacity = m.opacity * near;
        a.near = near;
        (a.materials[0]!.material as { tick?: (t: number) => void }).tick?.(performance.now() / 1000);
        if (a.beam?.visible && performance.now() > (a.beamUntil ?? 0)) a.beam.visible = false;
        if (a.bubble) {
          const t = performance.now();
          if (t > (a.bubbleUntil ?? 0)) dropBubble(a);
          else {
            // It arrives quickly and goes slowly, and is never in the face of someone standing close.
            a.bubble.material.opacity = near * Math.min(1, (t - (a.bubbleFrom ?? t)) / 160, ((a.bubbleUntil ?? t) - t) / 600);
            a.bubble.position.y = (a.picture ? 0.78 : 0.5) + (a.lift ?? 0);
          }
        }
        a.root.visible = !hiddenAll;
        // Their footsteps: how far they went along the floor this frame. Seated, a jump or an arrival (more than a
        // stride and a half at once), or slower than walking: not walking, and the count starts again.
        // Kept in the one object each person has, written over each frame: a hall of sixty makes none new.
        const was = a.stepWas;
        const moved = was ? hypot(a.head.position.x - was.x, a.head.position.z - was.z) : 0;
        if (was) {
          was.x = a.head.position.x;
          was.z = a.head.position.z;
        } else a.stepWas = { x: a.head.position.x, z: a.head.position.z };
        if (!was || dt <= 0 || a.member.size?.sitting || moved > STRIDE * 1.5 || moved / dt < OTHERS_STEPS.pace) {
          a.walkingFor = 0;
          a.walked = 0;
        } else {
          a.walkingFor = (a.walkingFor ?? 0) + dt;
          a.walked = (a.walked ?? 0) + moved;
          if (a.walkingFor >= OTHERS_STEPS.settle && a.root.visible) walkers.push({ a, far: a.head.position.distanceTo(v) });
        }
        euler.setFromQuaternion(a.head.quaternion, "YXZ");
        a.torso.position.set(a.head.position.x, a.head.position.y - 0.45, a.head.position.z);
        a.torso.rotation.set(0, euler.y, 0);
        if (a.model) {
          // Their own model stands where they stand, its feet on their floor, turned the way they face.
          a.model.position.set(a.head.position.x, a.head.position.y - STANDING_EYES, a.head.position.z);
          a.model.rotation.set(0, euler.y, 0);
          // Personal space, as for a figure: a model too close isn't drawn.
          a.model.visible = near > 0.5;
        }
        const hands = [a.target.left, a.target.right] as const;
        hands.forEach((t, i) => {
          const mesh = a.hands[i as 0 | 1];
          if (t) {
            apply(mesh, t, mesh.visible ? k : 1);
            mesh.visible = true;
          } else mesh.visible = false;
        });
        if (isDocent(a.figure) && !a.model && a.root.visible) {
          // Seated, their Docent sits over the floor they last stood on, or this visitor's own where never seen standing.
          const size = a.member.size;
          if (size && !size.sitting) a.stoodOn = a.head.position.y - size.eye;
          // On a seat of this world's: on it, at its height, with no seat of its own.
          const onSeat = size?.sitting ? (d.seatAt?.(a.head.position.x, a.head.position.z) ?? null) : null;
          a.figure.setSeat(onSeat);
          a.figure.setFloor(size?.sitting ? (onSeat !== null ? d.rig.getWorldPosition(new THREE.Vector3()).y : (a.stoodOn ?? d.rig.getWorldPosition(new THREE.Vector3()).y)) : null);
          docents.push({ a, far: a.head.position.distanceTo(v) });
        }
      }
      // Other people's footsteps: a step each stride, from where they are, for the nearest few walking (`OTHERS_STEPS`),
      // never for someone whose voice this visitor muted. Through the place's room, at the visitor's effects volume.
      if (walkers.length && d.sounds?.stepFrom) {
        const heard = new Set(stepsHeard(walkers.map((w) => w.far)).map((i) => walkers[i]!.a));
        d.camera.getWorldQuaternion(stepTurn);
        stepRight.set(1, 0, 0).applyQuaternion(stepTurn).setY(0).normalize();
        for (const w of walkers) {
          if ((w.a.walked ?? 0) < STRIDE) continue;
          w.a.walked = 0;
          if (!heard.has(w.a) || mutedKeys.has(w.a.member.pubkey)) continue;
          stepToward.subVectors(w.a.head.position, v).setY(0);
          const pan = stepToward.lengthSq() > 1e-6 ? stepToward.normalize().dot(stepRight) : 0;
          d.sounds.stepFrom({ distance: w.far, pan });
        }
      }
      // The Docents stand, walk and look from where their heads are: the nearest fully, the rest more simply.
      const plan = docentPlan(docents.map((x) => x.far));
      docents.forEach(({ a }, i) => isDocent(a.figure) && a.figure.step(dt, plan[i]!.level, plan[i]!.moves, plan[i]!.onScreen));
      tendModels(dt);
      // Muted, their things can't be seen to do anything: neither lamp, laser nor lens (play.ts, `muted`: only where items aren't the game).
      for (const pubkey of avatars.keys()) lamps.quiet(pubkey, itemMutes.has(pubkey) && itemsRule() === "allowed");
      lamps.update();
      play?.update(dt);
      // Once more after its clips have moved what is held.
      lamps.update();
    },
    drawn() {
      return [...avatars.values()]
        .filter((a) => a.target && a.placed && a.root.visible)
        .map((a) => ({
          pubkey: a.member.pubkey,
          name: a.member.name,
          opacity: a.near ?? 1,
          figure: a.figure,
          label: a.label,
          picture: a.picture ?? null,
          bubble: a.bubble ?? null,
          light: a.light?.visible ? a.light : null,
          beam: a.beam?.visible ? a.beam : null,
          holding: a.heldItem ?? "",
          tints: a.tints ?? {},
          held: a.held ?? null,
          wearing: a.worn ? (a.wornSaid?.item ?? "") : "",
          wornTints: a.wornSaid?.tints ?? {},
          worn: a.worn?.model ?? null,
        }));
    },
    heads() {
      return [...avatars.values()].filter((a) => a.root.visible).map((a) => [a.head.position.x, a.head.position.z] as [number, number]);
    },
    roomHeads() {
      const at = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      return [...avatars.values()]
        .filter((a) => a.root.visible)
        .map((a) => {
          a.head.getWorldPosition(at);
          a.head.getWorldQuaternion(turn);
          // Where they face, from the head as drawn (the rotation their pose packets bring, as `at` is their place);
          // and a headset where a packet carries a hand.
          return {
            id: roomId(a.member.pubkey),
            at: [at.x, at.y, at.z] as [number, number, number],
            yaw: headYaw(turn),
            headset: inHeadset(a.target),
          };
        });
    },
    setSeated(seated) {
      if (seatedHere === seated) return;
      seatedHere = seated;
      session?.setSize(sizeSaid());
    },
    info() {
      const buf = new Float32Array(512);
      return [...avatars.values()].map((a) => {
        let level = 0;
        if (a.analyser) {
          a.analyser.getFloatTimeDomainData(buf);
          level = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
        }
        return {
          pubkey: a.member.pubkey,
          name: a.member.name,
          visible: a.root.visible,
          opacity: Math.round((a.materials[0]?.material.opacity ?? 1) * 100) / 100,
          head: a.target?.head.position.map((n) => Math.round(n * 100) / 100) ?? null,
          // What they say they hold, and whether anything is drawn for it: for tests.
          holding: a.heldItem || null,
          heldDrawn: !!a.held,
          // The hand they said they hold it in.
          heldSide: a.member.heldSide ?? "right",
          // What they say they wear, and whether a hat is drawn on their head: for tests.
          wearing: a.wornSaid?.item || null,
          hatDrawn: !!a.worn && isDocent(a.figure) && a.figure.worn === a.worn.model && a.worn.model.visible,
          // How many proofs they showed beside paid things, and whether what they wear may be drawn on them: for tests.
          proofs: a.member.proofs?.length ?? 0,
          wornShown: a.wornSaid?.item && paidThings ? { paid: paidThings.paid(a.wornSaid.item), shows: paidThings.shows(a.member, a.wornSaid.item) } : null,
          // The size they said, and the size their Docent is drawn at now (eased toward it): for tests.
          size: a.member.size ?? null,
          drawnSize: isDocent(a.figure) ? a.figure.size : null,
          // Seated on one of this world's seats (its top's height), and whether their Docent shows a small seat of its own.
          onSeat: a.member.size?.sitting ? (d.seatAt?.(a.head.position.x, a.head.position.z) ?? null) : null,
          ownSeat: isDocent(a.figure) ? a.figure.seatUnder.visible : null,
          // How closed they said their hands are, and what their Docent's hands are doing about it: for tests.
          handsClosed: a.member.hands ?? null,
          closing: isDocent(a.figure) ? a.figure.closing : null,
          wearTints: a.wornSaid?.tints ?? null,
          // The colours its tinted parts are drawn in, by slot.
          hatColours: a.worn ? hatColours(a.worn.model) : null,
          tints: a.tints ?? null,
          hands: [!!a.target?.left, !!a.target?.right] as [boolean, boolean],
          audioLevel: Math.round(level * 1000) / 1000,
          saying: a.bubbleText ?? "",
          muted: mutedKeys.has(a.member.pubkey),
          music: !!a.member.music,
          hearing: !!a.tune,
          musicVolume: Math.round((a.tuneVolume ?? 0) * 1000) / 1000,
          musicLevel: Math.round(rms(a.tuneMeter, levelBuf) * 1000) / 1000,
          look: a.member.look,
          figure: isDocent(a.figure) ? ("docent" as const) : a.figure.group.name === "stand-in" ? ("stand-in" as const) : ("simple" as const),
          steps: isDocent(a.figure) ? a.figure.steps : 0,
          stance: isDocent(a.figure) ? docentStance(a.figure) : null,
          screens: isDocent(a.figure) ? a.figure.showing : null,
          faceEmoji: a.faceShown ?? "",
          chestShows: a.chestShown ?? "",
          guest: a.member.guest,
          identity: a.member.identity ?? null,
        };
      });
    },
  };
}
