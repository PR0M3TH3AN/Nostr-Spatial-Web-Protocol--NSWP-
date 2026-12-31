import { pageAddress } from "./address.js";
import {worldsSheet} from "./worlds-sheet.js";
import { lateWords, offerWords, openedWords, SLOW_MS, type OfferWords, type Step } from "./offer.js";
import { comingNext, tooNew } from "./new-kinds.js";
import { ourMaps } from "./map-label.js";
import {DistrictStage} from "./district-stage.js";
import {DoorDraft,doorRows} from "./door-draft.js";
import type {DoorDetails} from "./door-details.js";
import { mapSides } from "./map-size.js";
import { signedAtlas, remoteAtlas, stageAtlas } from "./atlas-network.js";
import type { PublicDistrict } from "./atlas-publish.js";
import { openRelease, prepareHosts } from "./release.js";
import { RELEASE } from "./release-codec.js";
import { canonical } from "./voxel/canonical.js";
import { exactPublicEvent, postAtlas } from "./cloud.js";
import {levelArrival, requestedLevel, levelTarget, refreshDoors, throughLevel, sources} from "./level-link.js";
import {openAtlasDevice} from "./atlas-device.js";
import {WorldAtlas} from "./world-atlas.js";
import {editDistrict,readDistrict,type AtlasHead,type Address} from "./atlas-editor.js";
import {motionOf, type Motion} from "./motion.js";
import { BlossomTiles } from "./blossom-tiles.js";
import {inputRows} from "./input-tools.js";
import { worldPictures } from "./world-pictures.js";
import { isFull as noSpace, Closed, device, moveOld, near } from "./device.js";
import { fernRoot } from "./fern.js";
import { isTestMap, testMaps } from "./test-maps.js";
import { deleteTestWorlds, testWorlds, type TestWorld } from "./test-worlds.js";
import { askOnce, endsHere, mayTest, NOTHING_PUBLIC, ONLY_FOLDER, savingTest, SAYS, startTest } from "./saving-test.js";
import {previewFor} from "./hud-tools.js";
import { prepareParts, savePart } from "./release.js";
import { PageReuse } from "./page-reuse.js";
import { type Pending, type Pin } from "./release-codec.js";
import { openForgePage, opening, newRooms } from "./opening.js";
import { leavingOnPurpose } from "nswp-sdk/keep-open";
import { asideName } from "./agent-guest.js";
import { costsSomething, writes } from "./leaving.js";
import { carry, type Test } from "./carried-test.js";
import { goesWhere } from "./share-tests.js";
import { outOfVr, refusedForNow, worldSigner, type Opened as Asking } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { type Beside, type Crossed, type Lists, type Look, Changed, Cloud, account, eventRef, headRef, inspectPost, openPost, resolveWorld, share, storageSize, POST_CHARS } from "./cloud.js";
import { SavedHere } from "./saved-here.js";
import { beforeLeaving } from "../../../packages/sdk/src/leaving.js";
import { handOverSaves, savesOwed } from "../../../packages/sdk/src/relay-room.js";
import { ASK_AGAIN, Caretaker } from "./copies.js";
import { Handing } from "./handing.js";
import { tourAt } from "./quest-tour.js";
import { speedAt } from "./speed-flag.js";
import { oldSpeedRow, rememberSpeedTool, speedScreen } from "./speed-tests.js";
import { departForTour } from "./quest-departure.js";
import { devMenu, goThrough } from "./dev-menu.js";
import { devWorld, hasDevWorld, type DevDoor } from "./dev-list.js";
import { allBack, allLeft, drawingLeft, dropLeft, KEEP_MS, markBack, mostLeft, noteTourLeft, noteWorldLeft, sealLeft, worldLeft, type Envelope, type Left } from "./room-and-back.js";
import { DEV_WORLD, noteDevDoor } from "./dev-way.js";
import { anyInTab, heldInTab, holdInTab, letGoInTab } from "./tab-shelf.js";
import { aloneCard, aloneSays, shutRow, type Alone } from "./alone.js";
import { Behind, type Lacking, Late, Newer, Since, Stuck, Unsigned, Unsure, Untabled, waitsFor, nextUp, notSent, overtaken, readLacking, readStayed, Round, Signings, stayedHere, unconfirmed, Unsent, versionOf, type Stayed, type Wanted, Full, Today, Waits } from "./sending.js";
import { levelOf, noteSize, readSizes, ROOM_FULL, ROOM_PAGE, roomFor, roomOffer, shareOf, toWeigh, writeSizes } from "./room.js";
import { allThatMayGo, daysLeft, earlierMayGo, goneFrom, keptName, lessRoom, roomQuestion, thisDevice, whichOnes, type Kept, type Older } from "./older.js";
import { getTagValue, isHex64, type NostrEvent } from "@nswp/core";
import { allGone, deletionOf, downQuestion, downWords, earlierPublic, HEADSET_MOST, isDeletionOf, lookOut, nobodyReached, readDowns, sendDown, stillTold, stillTried, withDown, type Down, type Out } from "./take-down.js";
import { isAside, ownerOf } from "./stroke-place.js";
import { type From, makerName, Missing, readFrom, STILL_YOURS, stillThere, TakenDown, takenWords } from "./taken-down.js";
import {
  checked,
  Library,
  fileOf, MAX_BYTES,
  fromFile,
  id,
  localPrefix,
  merge as mergeAll,
  title,
  deleted,
  BACK_DAYS,
  ONLY_HERE,
  behindWords,
  guestWords,
  backWords, countWords, sinceWords, deleteAgain, deleteQuestion, undoneWords,
  lookedWords,
  picture,
  plural,
  living,
  mergeMarks,
  released,
  type Document,
  type Entry,
  thumbnail,
  untouched,
  type Mark,
  validId,
} from "./library.js";
import { asBackdrop } from "./scenery.js";
import { libraryNames, exampleRow } from "./worlds-library.js";
import { newWorld } from "./new-world.js";
import { needsNewer, newerWords, newRecipe, stateRoot, type Recipe } from "./voxel/recipe.js";
import { worldText } from "./lasting-table.js";
import { madeOf, decalsOf, placedOf, scenesOf, type Draft } from "./drafts.js";
import { COMMENT_TOOL } from "../../../packages/sdk/src/comment-tool.js";
import { BROUGHT, type Brought, bringOver, guestsLeft, readBrought, withBrought } from "./guest-worlds.js";
import type { Author } from "./workshop-names.js";
import { covers, holds as numbersIn, numberOf, stampOf, type Made, type Table } from "./lasting-table.js";
import { Lasting, Lost, otherSide, retrieve as retrieveOf, tableFor, tableFrom, whenFree, withFiled, withOurs, withTable, withTheirs, besideFiled, type Base, type Opened } from "./stream-open.js";
import { Files, readInFolder, withInFolder, type Filed, type InFolder } from "./stream-own.js";
import { deviceEdits, dropEdits, editedWorlds } from "./stream-device.js";
import { inOrder } from "./stream-edits.js";
import { Outbox } from "./stream-outbox.js";
import { dayEnds, PACE } from "./stream-pace.js";
import { Saver, type Here } from "./stream-saver.js";
import { landsOn } from "./stream-state.js";
import { Writer } from "./stream-writer.js";
import { noRoomFor, type EditRecord } from "./workshop-records.js";
import { maxOwn } from "./effect-fields.js";
import { BROKEN, isUnsure, NewerForm, streamed, TWO_SIDES, UNASKED, UNREACHED, UNREAD } from "./streamed.js";
import { begunText, dayName, whole as wholeName } from "./day-names.js";
import { takeOut, takeBackWords, whose, type Back } from "./take-back.js";
import { along, CHANGES_HERE, IN_ACCOUNT, ACCOUNT_SILENT, clock, NOT_COMPLETE, NOT_FOUND, NONE_CAN_GO, NOT_HERE, ON_SHARED, ONLY_THIS_DEVICE, OPEN_NOW, PRESSES, ROOM_LATER, SAVING, standing, whereOf, type Said, type Standing, type Where, onlyHere as onlyInBrowser, OWN_KEY, ON_PHONE, NAMED_STAY, JOINED, NEWER_HERE, stopWords, type Stop, type Press } from "./standing.js";
import { draftSearch } from "./draft-search.js";
import { alsoWords, cameApart, deviceWords, editsWords, fromName, goingOnWords, madeFrom, otherWords, readPairs, refusedWords, sideWords, splitWords, TWO, twoWords, type Pair, type Which } from "./both.js";

import { browser } from "./browse.js";
import { catalog, currentDoors, type Door } from "./doors.js";
import { defaults, visitorPolicy, type Policy } from "./policy.js";
const pageSize = 4;
/** A world of its own that keeps how another stood before an agent built there. `of`: that other's id. */
type KeptAside = { world: string; of: string; at: number };
/** So many of them stay in the list for each world. */
const BESIDES = 3;
const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
const dated = (r: Entry) => when(r.date);
const key = (r: Entry) => r.world + r.root;

const CHECKING = "Checking My Worlds…";
/** Which version this page was loaded again for, because only a newer Forge opens it. */
const RELOADED = "forge:reloaded";
/** Something else was asked for meanwhile, or it is said in another place: nothing went wrong. */
class Aside extends Error {}
/** So long the empty map waits for the account before it offers this device's own last world, in ms. */
const OFFER_MS = 1500;
/** In the test of worlds that save by themselves nothing of the account's own list is a row here: only what stands in the new folder. */
const merge = (...sets: Entry[][]) => mergeAll(...(savingTest.who ? sets.map((rows) => rows.filter((r) => !r.event)) : sets));

export function myWorlds(kit: WorldKit, f: Forge, level?: Door, offerDraft = false) {
  const c = kit.controls,
    signer = worldSigner();
  let arriving = levelArrival();
  const params = new URLSearchParams(location.search);
  const route = tourAt(pageAddress()!), speedPage = speedAt(pageAddress()!);
  let tourOpen = route === "worlds";
  const link = level ? null : params.get("open") || params.get("nevent") || params.get("naddr");
  let who = account(signer),
    busy = false,
    job = "",
    status = "",
    page = 0;
  let rows: Entry[] = [],
    selected: Entry | undefined,
    active: Entry | undefined,
    history = "",
    // A world about to be deleted, asked once; the deleted worlds, and whether they are the ones on show.
    removing = false,
    bin = false,
    loose = false,
    marks: Mark[] = [],
    // The doors that are open now, once asked for. Until then, those this Forge was built with.
    openDoors: Door[] | undefined;
  // What the account let go and keeps by hand, as last read; the older versions that would go now; whether the owner is
  // being asked, and whether they said not now.
  let older: Older | undefined, going: Entry[] = [], earlier: Entry[] = [], makingRoom = false, notNow = false, whichShown = false, roomShare = 0, stuck = false, roomIs: string | undefined;
  const binned = () => deleted(rows, marks);
  // The worlds from before signing in: those not brought along yet, whether they are on show, the ones left out, and whether
  // deleting them is being asked. `openGuest`: the one on screen since then. `handing`: it is being kept with the others.
  let guests: Entry[] = [], choosing = false, droppingGuests = false, openGuest: Pick<Entry, "world" | "name"> | undefined, handing: Promise<unknown> | undefined;
  const leftOut = new Set<string>();
  /** The names of the pieces in the open world, where it came with any; and worlds with newer changes that can't be shown here, and why. */
  let lasting: { world: string; names: Lasting } | undefined;
  /** What was shown on opening, where edits were put onto the version: they are kept already, and need no draft. */
  let together: string | null = null;
  /** The version they were put onto, and up to which numbers: what is drawn from here on goes on from both. */
  let onTop: { root: string; knew: Record<string, number> } | undefined;
  /** Each finished change of the open world goes to this device through it, once edits are written (streamed.ts). */
  const writer = new Writer(), YOU = { name: "You", kind: "person" } as const;
  /** Saves the open world by itself, once that is on (streamed.ts). What it says of a world that waits, and what each version on its way holds: up to when. */
  const saver = new Saver({ here: () => byItself(), record: sendRecord, version: makeVersion, holds: recordHolds, store: near, key: () => localPrefix(who) + "by-itself", told: () => c.add() });
  const stops = new Map<string, Stop>(), cuts = new Map<string, number>();
  /** What was on screen when it was opened, before anybody changed it here. `plain`: that version is known to have no names. */
  let began: { recipe: Recipe; world?: string; plain: boolean } | undefined;
  /** The open world as the last change left it, while it has no names yet. From an agent's first change on it has some (`goesUnnamed`). */
  let firstNames: { began: typeof began; at?: Recipe; names?: Lasting } | undefined;
  /** Worlds that may have more than is shown, and what was said about it: these can be saved. */
  const unsure = new Map<string, string>();
  /** Versions that have no table, as this page found out; and what the last look at the list said about edits beside the worlds. */
  const tableless = new Set<string>();
  let beside: Beside = { asked: new Set(), found: new Set() };
  /** Their own folder, once they allow it one; when its worlds were last saved, as it said on this visit; and a version of it that came apart from the open one. */
  let files = new Files(() => signer.own), filedAt = new Map<string, number>();
  const filedApart = new Map<string, Filed>();
  const shut = new Map<string, string>(), isShut = () => !!active && shut.has(active.world);
  // One that never left this device has no limit.
  const inAccount = (m: Mark) => { const own = rows.filter((r) => r.world === m.world); return !own.length || own.some((r) => r.event); };
  const daysWords = (m: Mark) => {
    const n = who && inAccount(m) ? daysLeft(m.at, older) : undefined;
    return n === undefined ? "" : n ? " · " + plural(n, "day") + " left" : " · may make room for new saves";
  };
  /** Deleted worlds are on show, with the words about the days: from the first time on these count. A save goes first. */
  async function startDays() {
    const owner = who;
    if (!owner || !signed() || busy || !older || older.limit || !binned().some(inAccount)) return;
    await alone(owner, async () => {
      check(owner);
      const cloud = connect();
      await cloud.index();
      await cloud.startDays();
      check(owner);
      older = cloud.older ?? older;
    }, 0);
    c.add();
  }
  // Drawings on this device that no list shows, and the one somebody is asked about before it is deleted.
  let drafts: Draft[] = [], dropping: Draft | undefined, searched = 0;
  const search = draftSearch();
  // `sure`: the account's own list was there, so that nothing in it is called unsaved.
  let sure = true, asked = false;
  async function findDrafts(owner: string | null, listed = true) {
    // A test world's page measures: there it looks only once somebody asks for the list.
    if (!asked && isTestMap(f.performanceSample?.test)) return;
    const mine = ++searched, prefix = localPrefix(owner), current = () => mine === searched && owner === who;
    try {
      // What another page of this browser saved meanwhile is on the list too.
      await device.prepare(prefix);
      const beside = await withEditsHere(owner), found = await search.unsaved(prefix, () => new Set([f.root ?? "", ...beside, ...[...rows, ...library().list()].map((r) => r.root)]));
      if (!current()) return;
      drafts = found;
      sure = listed;
      if (!drafts.length) loose = false;
      c.add();
    } catch {
      /* Storage is closed to this page: there is nothing to show. */
    }
  }
  /** Worlds with edits beside them, as they were opened: such a state is on no list, and nobody drew it without saving. */
  async function withEditsHere(owner: string | null): Promise<string[]> {
    const lib = new Library(device, owner), last = device.getItem(lib.prefix + "last"), all = lib.openedLast() && last ? [last] : [];
    for (const world of await editedWorlds(owner).catch(() => new Set<string>())) {
      const row = lib.list().find((r) => r.world === world), doc = row && await lib.get(row).catch(() => undefined), got = doc && await withOurs(owner, world, doc);
      if (got?.kept) all.push(await stateRoot(got.recipe));
    }
    return all;
  }
  /** Brought along, but this browser doesn't keep the note of it: it holds for this visit. */
  let broughtNow: Brought[] = [];
  const guestLibrary = () => new Library(device, null);
  const noted = () => broughtNow.reduceRight((all, [world, root]) => withBrought(all, { world, root }), readBrought(near.getItem(BROUGHT)));
  const noteBrought = (it: Entry) => {
    const all = withBrought(noted(), it);
    try {
      near.setItem(BROUGHT, JSON.stringify(all));
      broughtNow = [];
    } catch {
      broughtNow = withBrought(broughtNow, it);
    }
  };
  async function findGuests(owner: string | null) {
    if (!owner || isTestMap(f.performanceSample?.test)) return;
    try {
      await handing;
      await device.prepare(localPrefix(null));
      const lib = guestLibrary();
      // A drawing nobody saved is one of them.
      await lib.recoverDraft(null, (...a) => tableFrom(null, ...a)).catch(() => { /* From a newer Forge, or damaged. */ });
      if (owner !== who) return;
      guests = guestsLeft(lib.list(), lib.marks(), noted());
      c.add();
    } catch {
      /* Storage is closed to this page: there is nothing to show. */
    }
  }
  /** Asked about already, with "Not now": a quiet row tells of them. One that is made later asks again. */
  const laterAt = () => localPrefix(who) + "guests-later";
  const later = () => { try { const all: unknown = JSON.parse(near.getItem(laterAt()) ?? "[]"); return new Set(Array.isArray(all) ? all : []); } catch { return new Set(); } };
  const quietGuests = () => { const said = later(); return guests.every((g) => said.has(g.world)); };
  const chosenGuests = () => guests.filter((g) => !leftOut.has(g.world)), asideGuests = () => guests.filter((g) => leftOut.has(g.world));
  /** What a guest has on screen as they sign in stands with their worlds first, as the newest version of its world. */
  function handOver() {
    openGuest = active;
    const root = f.root, session = f.recipe();
    if (!f.ready || f.stream || f.temporarySpeedScene || !f.canUndo || !root || root === active?.root || root === together || root === level?.root) return;
    let doc: Document;
    try {
      doc = snapshot();
    } catch {
      return;
    }
    openGuest = doc.info;
    handing = (async () => {
      await device.prepare(localPrefix(null));
      const lib = guestLibrary(), there = lib.list().find((r) => r.root === root);
      if (there) { if (f.recipe() === session) openGuest = there; }
      else await lib.put(doc.info, doc.recipe, true, doc.made);
    })().catch(() => { /* No room on this device: it is on screen, and Save still takes it. */ }).finally(() => { handing = undefined; });
  }
  /** Copies these to the account's place on this device and notes them as brought along. What can't be read stays, and is named. */
  async function bring(these: Pick<Entry, "world" | "name">[], owner: string) {
    if (!listed) throw Error("Your account's list couldn't be read just now. Your worlds are kept on this device. Try again.");
    await handing;
    const from = guestLibrary(), to = new Library(device, owner), came: Entry[] = [], failed: string[] = [];
    let why = "";
    for (const { world, name } of these) {
      const it = guestsLeft(from.list().filter((r) => r.world === world), [], [])[0];
      try {
        if (!it) throw Error(name + " isn't on this device any more.");
        const info = await bringOver(from, to, it, merge(rows, to.list()), marks);
        check(owner);
        noteBrought(it);
        rows = merge(rows, to.list());
        const row = rows.find((r) => key(r) === key(info))!;
        came.push(row);
        if (openGuest?.world === world) {
          active = row;
          if (lasting?.world === world) lasting = { ...lasting, world: row.world };
          openGuest = undefined;
        }
      } catch (e) {
        check(owner);
        failed.push(name);
        why = e instanceof Error ? e.message : "";
      }
    }
    guests = guestsLeft(from.list(), from.marks(), noted());
    return { came, failed, why };
  }
  function bringChosen() {
    const owner = who!, these = chosenGuests();
    let came: Entry[] = [];
    return run("Saving on this device…", async () => {
      const got = await bring(these, owner);
      came = got.came;
      reset();
      say((came.length ? plural(came.length, "world") + " from before you signed in " + (came.length === 1 ? "is" : "are") + " in My Worlds now." : "") +
        (got.failed.length ? (came.length ? " " : "") + "Not brought along: " + got.failed.join(", ") + ". " + got.why : ""));
    }).then(async () => {
      if (!came.length || owner !== who) return;
      const going = came.filter((r) => !r.event);
      if (going.length) sendBehind(going);
      // Somebody went on building since signing in: that is the newest of this world.
      if (active && came.some((r) => r.world === active!.world) && f.root !== active.root && !f.stream) await save();
    });
  }
  /** Save, on a world that was open when its owner signed in: it goes on as that world, with its name and versions. */
  async function saveGuest() {
    if (busy) return c.say("Please wait for My Worlds.");
    const owner = who!, it = openGuest!;
    await run("Saving on this device…", async () => { if (listed) await bring([it], owner); });
    if (owner !== who) return;
    // It couldn't be brought along just now: what is on screen is saved under its name all the same.
    const alone = !!openGuest;
    await save(undefined, true);
    if (!alone || owner !== who || active?.root !== f.root) return;
    openGuest = undefined;
    const kept = guestsLeft(guestLibrary().list().filter((r) => r.world === it.world), [], [])[0];
    if (kept) noteBrought(kept);
    await findGuests(owner);
  }
  /** Only those that were left out. The others still stand there, ready to be saved. */
  function dropGuests() {
    return run("Deleting…", async () => {
      const owner = who, these = asideGuests(), lib = guestLibrary();
      await lib.mark(...these.map((g) => ({ world: g.world, at: Math.max(Date.now(), g.date + 1), name: g.name })));
      check(owner);
      if (these.some((g) => g.world === openGuest?.world)) openGuest = undefined;
      guests = guestsLeft(lib.list(), lib.marks(), noted());
      reset();
      choosing = guests.length > 0;
      say("Deleted " + plural(these.length, "world") + " from this device · Signed out, Deleted worlds can bring " + (these.length === 1 ? "it" : "them") + " back");
    });
  }
  const whole = () => drafts.filter((d) => !d.small).length;
  const draftWords = (d: Draft) => [...madeOf(d.strokes, d.placed, d.decals, d.scenes), d.side + " m"].join(" · ");
  const goOn = (d: Draft) => load(async () => {
    const kept = JSON.parse(await device.body(localPrefix(who) + d.root) ?? "null");
    if (needsNewer(kept)) throw Error(newerWords(1));
    const recipe = checked(kept);
    if ((await stateRoot(recipe)) !== d.root) throw Error("Draft does not match its hash.");
    return { recipe };
  });
  const drop = (d: Draft) => run("Deleting the drawing…", async () => {
    const owner = who, prefix = localPrefix(owner);
    await device.prepare(prefix);
    check(owner);
    const keep = new Set([f.root, ...[...rows, ...library().list()].map((r) => r.root)]);
    if (keep.has(d.root)) {
      dropping = undefined;
      await findDrafts(owner, sure);
      throw Error("This drawing was saved meanwhile. Nothing was deleted.");
    }
    const last = device.getItem(prefix + "last"), roots = d.roots.filter((r) => !keep.has(r));
    if (last && roots.includes(last)) await device.write(prefix, [[prefix + "last", ""]]);
    await device.forget(prefix, roots);
    check(owner);
    dropping = undefined;
    drafts = drafts.filter((x) => x !== d);
    // What led up to it and to another drawing too is now the other's alone.
    await findDrafts(owner, sure);
    check(owner);
    if (!drafts.length) loose = false;
    page = 0;
    say("Deleted the drawing from this device");
  });
  f.reviewWorld = () => active?.world ?? level?.world ?? null;
  f.cameFrom = async () => {
    const prefix = f.prefix, root = f.root;
    if (!root || f.stream) return [];
    await device.prepare(prefix);
    return search.before(prefix, root, () => f.world());
  };
  f.reviewAbout = () => {
    const world = f.reviewWorld();
    return { name: active?.name ?? level?.name ?? null, versions: world ? rows.filter((r) => r.world === world) : [] };
  };
  let publishSize = "";
  let parts: Pending[] = [], pins: Pin[] = [];
  // Only remember previously confirmed public files during this account's visit.
  const reuse=new PageReuse(), districtReuse=new PageReuse();
  const verified = new Map<string, Pin>();
  function remember(pin:Pin) {
    // Two sets of scene, system, model, horizon, leaf and branch locations. Never reuse private files.
    if(verified.size>=322 && !verified.has(pin.hash))verified.delete(verified.keys().next().value!);
    verified.set(pin.hash,pin);
  }
  function clearParts() { parts = []; pins = []; }
  // This is an intent to reopen the review only. Signing always requires a
  // fresh press after sign-in, with the current account and exact revision.
  let reviewAfterLogin: string | undefined;
  let listing: Policy | undefined;
  let door: DoorDraft | undefined;
  let priorDoor: {author:string;world:string;root:string;details:DoorDetails}|undefined;
  let confirm: Document | undefined,
    shared = "";
  // The test is for the account that pressed, if that one may, also where another one was signed in before this page was built.
  const anew = () => { leavingOnPurpose(); location.reload(); };
  if (endsHere(who)) anew();
  else if (savingTest.who) void mayTest(savingTest.who).then((yes) => { if (!yes) streamed.open = false, anew(); });
  if (who) f.prefix = localPrefix(who);
  const initial = f.recipe();
  /** The world last built in here. */
  let suggested: Entry | null = null, seeking = {}, seekingFrom = 0;
  /** How it goes since it was pressed, and what ends that. */
  let step: Step | undefined, halt: (() => void) | undefined;
  /** It is from a newer Forge, as this device's own copy says. */
  let fromNewer = false;
  /** What this device has of the offered world, where that is another version. */
  const ownOf = (row: Entry) => {
    const lib = library(), last = lastHere();
    if (lib.has(row)) return;
    return last?.world === row.world && last.root !== row.root ? last : living(rows, marks).find((r) => r.world === row.world && lib.has(r));
  };
  if (offerDraft && !link && !level) {
    /** The version a press opens: as it is in the account, where that has a later one than this device. */
    const target = (row: Entry) => {
      const newest = row.event && signed() ? rows.find((r) => r.world === row.world) : undefined;
      return newest?.event && !library().has(newest) ? newest : row;
    };
    let reading: unknown[] = [], words: OfferWords | undefined;
    f.startOffer = {
      // It doesn't wait for the account's list: that may take as long as the slowest relay.
      visible: () => !!suggested && (step === "opening" || step === "slow" || !busy || job === CHECKING) && !f.exploring && !f.editing && !f.team?.active && f.recipe() === initial,
      name: () => suggested?.name ?? "",
      picture: () => suggested && image(suggested),
      now() {
        // Asked with every picture: worked out again only when something changed.
        const of = [suggested, step, rows, f.inXR, Math.floor(Date.now() / 60_000)];
        if (!words || of.some((v, i) => v !== reading[i])) {
          reading = of;
          const row = suggested!, own = step ? ownOf(target(row)) : undefined;
          words = offerWords({ name: row?.name ?? "", at: row?.date ?? 0, elsewhere: !!row?.event && !library().has(row), inAccount: !!row?.event, here: own?.date, two: !!row && twoIn(row.world), step, inXR: f.inXR });
        }
        return words;
      },
      go() {
        if (!suggested || step === "opening" || step === "slow" || !this.visible()) return;
        if (step === "newer" || step === "still-older") {
          try { sessionStorage.setItem(RELOADED, target(suggested).root); } catch { /* It says the same again. */ }
          leavingOnPurpose();
          return location.reload();
        }
        if (fromNewer) { step = tooOld(suggested); return c.add(); }
        void goOnWith(suggested, target(suggested));
      },
      other() {
        const row = suggested && ownOf(target(suggested));
        if (!row || !this.visible()) return;
        halt?.();
        void goOnWith(row, row);
      },
      dismiss() { offerDraft = false; suggested = null; halt?.(); c.add(); },
    };
  }
  /** Opening says nothing of its own: whoever asked for it has a sentence for the end. */
  let quietly = false;
  /** What is said once the world being opened is there, where the press has its own words. Empty: nothing, because more follows with the same press. */
  let openedAs: string | undefined;
  /**
   * The name of what is being opened. A copy is on screen before this device has kept it, and nobody reads another world's
   * name meanwhile. `after`: the drawing it takes the place of, which keeps its own name until then.
   */
  let coming: { name: string; after?: string | null } | undefined;
  const nameNow = () => active?.name ?? openGuest?.name ?? f.stream?.index.info.name ?? (coming && coming.after !== f.root ? coming.name : undefined);
  /** A shared world that isn't there any more, as somebody asked for it: what is said, and what they still have of it. */
  let taken: { words: string; down: boolean; mine?: From; copy?: Entry } | undefined;
  /** It is gone, and nothing of theirs is on screen: there is nothing to save, only somewhere else to go. */
  const nothingHere = () => !!taken && !taken.mine && !active && !openGuest && !f.stream && untouched(f.recipe());
  /** Shared worlds with strokes of theirs in this browser. */
  let built: From[] = [];
  const library = () => new Library(device, who);
  const local = () => library().list();
  const say = (text: string) => {
    status = text;
    c.say(text);
    c.add();
  };
  const signed = () => !!who && who === account(signer);
  const reset = () => {
    selected = undefined;
    removing = bin = loose = choosing = droppingGuests = false;
    leftOut.clear();
    dropping = droppingLeft = undefined;
    history = "";
    page = 0;
    clearParts();
    door = undefined;
    confirm = undefined;
  };
  let pictureVersion=0;
  const images = worldPictures(async root=>await device.body(localPrefix(who)+root) ?? (who ? device.body(localPrefix(null)+root) : null),()=>{pictureVersion++;c.add();});
  const image = images.image;
  const labels=libraryNames(()=>who);
  let alphabetical=false;
  let shown: Entry[] = [];
  const count = () => bin ? binned().length : loose ? drafts.length : choosing ? guests.length : shown.length;
  function display() {
    const seen = new Set<string>();
    shown = living(rows, marks).filter((r) => {
      if (history) return r.world === history;
      if (seen.has(r.world)) return false;
      seen.add(r.world);
      return true;
    });
    if(!history && alphabetical)shown.sort((a,b)=>labels.name(a).localeCompare(labels.name(b)));
    const aside = putAside();
    if (aside) shown.sort((a, b) => Number(b.root === aside.root) - Number(a.root === aside.root));
    page = Math.max(0, Math.min(page, Math.ceil(count() / pageSize) - 1));
    c.add();
  }
  // What a guest had made before signing in counts as theirs (the welcome card asks).
  let hadWorlds = false;
  f.hasWorlds = () => hadWorlds || living(rows, marks).length > 0 || (who === account(signer) && (listed || !who) ? false : undefined);
  let pendingRefresh = false;
  /** Lets go of the account's list while it is read. */
  let aside: (() => void) | undefined;
  // Returning to the same public key never revives a previous public review.
  let accountSession = Symbol();
  const check = (owner: string | null, session = accountSession) => {
    if (session !== accountSession || owner !== who || who !== account(signer)) throw Error("Account changed. Try again.");
  };
  async function run(text: string, task: () => Promise<void>, test?: AbortSignal) {
    if (shutIn) return;
    // A version is being made by itself: that takes a moment, and nobody has to press twice for it.
    if (versioning) await versioning;
    if (busy) {
      c.say("Please wait for My Worlds.");
      return;
    }
    busy = true;
    status = job = text;
    c.add();
    try {
      await task();
    } catch (e) {
      status=(e instanceof Error ? e.message : "World unavailable.").slice(0, 180);
      const unread = text === CHECKING && answer.silent && !answer.events;
      // Nothing is wrong when a maker takes a world down.
      // Above the list stands that the account doesn't answer, and beside the name of a world that it touches.
      if (e instanceof Aside || unread || test?.aborted) status = "";
      else if (!(e instanceof TakenDown)) f.warning(status,{tool:"world",operation:text.startsWith("Saving")?"save":text.startsWith("Opening")?"load":"other"});
    } finally {
      busy = false;
      coming = undefined;
      display();
      if (pendingRefresh) {
        pendingRefresh = false;
        void refreshNow();
      }
    }
  }
  /** The last drawing nobody saved, back in the list. A save of its world that is still on its way doesn't take it along. */
  async function comeBack(lib: Library, current?: string | null) {
    const row = await lib.recoverDraft(current, (...a) => tableFrom(lib.who, ...a));
    if (row && lib.who) unsent(lib.who).draft(row.world, row.root);
  }
  /** Drawings that had no room anywhere when their account went (tab-shelf.ts), as long as this device still has none for them. */
  let inTab: Document[] = [], waitsInTab = false, tabHolds = false;
  /** One of another account's, for whoever is here now: signed out, or signed in as somebody else. */
  async function othersInTab(owner: string | null) {
    // A page that opens for its own account knows that only once BitLogin has answered. Until then nothing is said.
    if (!owner && anyInTab()) await signer.whenAnswered(4000);
    if (owner !== who || owner !== account(signer)) return;
    const told = waitsInTab;
    if ((waitsInTab = anyInTab(owner ? localPrefix(owner) : undefined)) && !told) c.say("A drawing here isn't saved anywhere yet. Its account gets it back by signing in.");
    if (waitsInTab !== told) c.add();
  }
  async function fromTab(owner: string | null) {
    // Closing the tab asks from the first moment on: the question says nothing of whose it is.
    tabHolds = anyInTab();
    void othersInTab(owner);
    if (!owner) return;
    const prefix = localPrefix(owner), all = await heldInTab(prefix), lib = library(), left: Document[] = [], back: string[] = [];
    check(owner);
    for (const doc of all)
      try {
        if (!lib.has(doc.info)) await lib.put(doc.info, doc.recipe, false, doc.made);
        // It goes to the account when they press Save, as before.
        unsent(owner).draft(doc.info.world, doc.info.root);
        letGoInTab(prefix, doc.info.root);
        back.push(doc.info.name);
      } catch {
        left.push(doc);
      }
    check(owner);
    inTab = left;
    tabHolds = anyInTab();
    if (back[0]) c.say(back[0] + " is back. It's on this device now.");
  }
  /** Still no room for it: it is opened, so that it can be saved to the account or downloaded. */
  async function openFromTab(doc: Document) {
    roomLeft = undefined;
    if (tourLeft) comingBack = "failed";
    await soon(() => (f.recipe() === initial && inTab.includes(doc) ? load(async () => doc) : undefined));
  }
  /** The tab had no room for it either: it is in this page only, and stays closed until its account is back (alone.ts). */
  let shutIn: (Alone & { owner: string; active?: Entry; doc?: Document }) | undefined, card: ReturnType<typeof aloneCard> | undefined;
  function shutAway(owner: string, open: Entry | undefined, doc: Document | undefined) {
    const redraw = () => { card?.draw(); c.add(); };
    shutIn = {
      owner, active: open, doc, sure: false,
      signIn() { if (!c.run("signer")) c.say("Open BitPortal to sign in."); },
      keep() { shutIn!.sure = false; redraw(); },
      leave() {
        if (!shutIn!.sure) { shutIn!.sure = true; return redraw(); }
        shutIn = undefined;
        leavingOnPurpose();
        location.reload();
      },
    };
    f.team?.close?.();
    f.hide(true);
    card = aloneCard(shutIn);
    c.add();
    if (f.inXR) { kit.editMenu?.("my-worlds"); c.signal("show:my-worlds"); }
  }
  function comesOut() {
    const { owner, active: open, doc } = shutIn!;
    shutIn = undefined;
    card?.close();
    card = undefined;
    who = owner;
    active = open;
    if (doc) inHand.set(doc.info.root, doc);
    accountSession = Symbol();
    f.far?.close();
    f.hide(false);
    f.pen.reviews.restore(signer);
    c.say("Your drawing is back. It still isn't saved anywhere.");
    if (busy) pendingRefresh = true;
    else void refreshNow();
  }
  /** The account has it, or a version made from it. */
  function outOfTab() {
    inTab = inTab.filter((d) => {
      if (!rows.some((r) => r.event && r.world === d.info.world && (r.root === d.info.root || r.parent === d.info.root))) return true;
      letGoInTab(localPrefix(who), d.info.root);
      return false;
    });
    tabHolds = anyInTab();
  }
  // Only a world of one's own that is saved here. A drawing on anybody else's, or on one that nothing may be saved over, is a world of its own.
  f.goesOnFrom = () => {
    if (!active || isShut() || f.stream || f.prefix !== localPrefix(who) || (f.team?.active && !f.team.hosting)) return;
    const { world, root, event, parent } = active, knew = writer.knew(world) ?? (onTop?.root === root ? onTop.knew : undefined);
    return { world, root, parent: event ? root : parent, at: Date.now(), ...(knew ? { knew } : {}) };
  };
  // The same worlds, and no others: what goes on from nothing that is kept has nothing for an edit to stand on.
  f.beside = (r, by) => {
    const goes = !!active && !!f.goesOnFrom?.(), beside = goes ? writer.change(r, who, active!.world, by) : undefined;
    if (!beside) goesUnnamed(r, by);
    if (!streamed.open || !who || (active && !goes)) return beside;
    const world = active?.world ?? "";
    if (!beside) return void saver.changed(world);
    // What only came from the account isn't sent back there.
    return { entries: beside.entries, kept() { beside.kept(); if (beside.own !== false || !landing) saver.changed(world); } };
  };
  async function refresh() {
    const owner = who;
    await device.prepare(localPrefix(owner));
    await near.ready;
    check(owner);
    if(!arriving)await fromTab(owner);
    if (!arriving && !level && !active) {
      try {
        await comeBack(library(), f.root);
      } catch {
        /* From a newer Forge, or damaged: it stands under "Not saved yet". */
      }
      check(owner);
    }
    rows = local();
    marks = library().marks();
    readPublic();
    void findBuilt().then(() => c.add());
    if (asWritten && !owner) void resumed();
    if (inTab.length && offerDraft && f.recipe() === initial && !f.exploring && !f.editing && !f.team?.active) void openFromTab(inTab[0]!);
    goBack();
    if (offerDraft && f.startOffer && f.recipe() === initial && !comingBack && tourLeft?.prefix !== localPrefix(who)) {
      seekingFrom ||= Date.now();
      void offerLast(lastHere());
    }
    reset();
    display();
    // Another account's drawings, or none, until this one's are read.
    drafts = [];
    if (!owner) void findDrafts(owner);
    else void findGuests(owner);
    if (owner) {
      const cloud = connect(), remote = await Promise.race([new Promise<never>((_, no) => (aside = () => no(new Aside()))), cloud.index([...new Set(living(rows, marks).filter((r) => r.event).map((r) => r.world))])]).finally(() => (aside = undefined)).catch((e) => {
        if (owner === who && !(e instanceof Aside)) {
          answer.silent = true;
          void findDrafts(owner, false);
          goBack(true);
        }
        throw e;
      });
      check(owner);
      beside = cloud.beside;
      rows = merge(rows, remote);
      if(arriving){
        marks=mergeMarks(marks,cloud.marks);
        listed=true;
        listedThere=remote.length;
        status=counted=howMany();
        return;
      }
      outOfTab();
      await heed(cloud.marks);
      check(owner);
      await settle(cloud);
      check(owner);
      void findDrafts(owner);
      if (level && owner === level.author && level.root === f.root && !active) {
        const world = level.world;
        const latest = living(rows, marks).find(r => r.world === world);
        if (latest?.root === level.root) active = latest;
      }
      if (active) active = rows.find((r) => key(r) === key(active!)) ?? active;
      listed = true;
      goBack(true);
      if (offerDraft && f.startOffer && f.recipe() === initial && !comingBack) void offerLast(newestOffer());
      tellLate();
      void compare(cloud, remote);
      void lookInFiles();
      void tellTwo();
      goOnSending(4);
      saver.plan();
      takeCare();
      void tryDowns();
      readWhole();
      listedThere = remote.length;
      status = counted = howMany();
    } else
      status = signer.device
        ? OWN_KEY
        : guestWords(living(rows, marks).length);
  }
  /** Which version BitRelay lacks is heard only while it is sent: this device remembers it for the line beside its name. */
  const lackingAt = () => localPrefix(who) + "lacking";
  const lacksOf = (r: Pick<Entry, "world" | "root">) => readLacking(near.getItem(lackingAt())).find(([world, root]) => world === r.world && root === r.root)?.[2];
  function heardLacking(row: Entry, why?: Lacking[2]) {
    const all = readLacking(near.getItem(lackingAt())), rest = all.filter(([world]) => world !== row.world);
    if (!why && rest.length === all.length) return;
    try {
      near.setItem(lackingAt(), JSON.stringify([...(why ? [[row.world, row.root, why]] : []), ...rest].slice(0, 64)));
    } catch {
      /* The line says "In your account", as it does with it. */
    }
  }
  /** BitRelay is still taking it in: what it comes to is said beside the name by itself. */
  function hearLater(row: Entry, cloud: Cloud, times = 60) {
    const owner = who;
    setTimeout(() => {
      // A newer save of this world has its own word by now: this one says nothing any more.
      if (owner !== who || !times || !lacksOf(row)) return;
      if (cloud.bitrelay === "later") return hearLater(row, cloud, times - 1);
      heardLacking(row, cloud.bitrelay);
      c.add();
    }, 5000);
  }
  /** BitLogin gave no answer for it. The same records are handed over again on this visit, however long it lasts. */
  function askLater(row: Entry, cloud: Cloud, n = 0, seconds = ASK_AGAIN.gaps[Math.min(n, ASK_AGAIN.gaps.length - 1)]!) {
    const owner = who;
    if (isTestMap(f.performanceSample?.test)) return;
    setTimeout(async () => {
      const mine = () => owner === who && lacksOf(row) === "later" && cloud.bitrelay === "later";
      if (!mine()) return;
      if (busy || sending || !signed()) return askLater(row, cloud, n, ASK_AGAIN.busy);
      await cloud.askAgain(row).catch(() => {});
      if (mine()) return askLater(row, cloud, n + 1);
      if (owner !== who || lacksOf(row) !== "later") return;
      heardLacking(row, cloud.bitrelay);
      heardFull(cloud);
      c.add();
    }, seconds * 1000);
  }
  /** Of an earlier visit: once the kit has handed over all this device owed, BitRelay has it. Looked up a few times a minute at most. */
  let owing: { of: string; at: number; any: boolean } | undefined;
  function stillOwed() {
    if (!who) return false;
    if (owing?.of !== who || Date.now() - owing.at > 10_000) owing = { of: who, at: Date.now(), any: savesOwed(who).size > 0 };
    return owing.any;
  }
  /** Looks after versions in the account that aren't in two places yet, by itself: see copies.ts. One for each account. */
  let care: Caretaker | undefined;
  function caring(): Caretaker | undefined {
    if (!who) return;
    return care ??= new Caretaker(near, localPrefix(who), {
      rows: () => living(rows, marks).filter((r) => r.event && r.address), older: () => older, cloud: connect, changed: () => c.add(),
      free: () => signed() && !busy && !sending, quiet: () => listed && quiet(), slow: () => f.inXR,
    });
  }
  /** Hands saves from before to the person's own room at BitRelay, by itself: see handing.ts. One for each account. */
  let hands: Handing | undefined;
  function handsOn(): Handing | undefined {
    if (!who) return;
    return hands ??= new Handing(near, localPrefix(who), {
      rows: () => living(rows, marks).filter((r) => r.event && r.address), older: () => older, records: (r, newest) => connect().records(r, newest),
      account: async () => { const cloud = connect(); return living(await cloud.index(), cloud.marks); }, hand: (ids, o) => handOverSaves(signer, ids, o),
      quiet: () => signed() && !busy && !sending && listed && quiet(), can: () => !!signer.canRelayPublish && !isFull(),
    });
  }
  /** A test world's page measures: nothing goes on behind it. */
  const takeCare = (saved = false) => { if (!savingTest.who && !isTestMap(f.performanceSample?.test)) caring()?.start(saved), handsOn()?.start(); };
  const makers = new Map<string, string>();
  /** Somebody else's world on screen, as they made it: who that is, by their own profile. */
  function theirWorld(): { name: string; maker?: string } | undefined {
    const stream = f.stream && !f.stream.editing ? f.stream : undefined, author = level && level.root === f.root ? level.author : stream?.post?.pubkey;
    if (!stream && !(author && level) || (author && author === who)) return;
    if (author && !makers.has(author)) {
      makers.set(author, "");
      void makerName(author).then((name) => { makers.set(author, name || "somebody without a name yet"); c.add(); });
    }
    return { name: stream?.index.info.name ?? level!.name, maker: (author && makers.get(author)) || undefined };
  }
  /**
   * The account's newest version of the open world, where another device made it: this one never had it, and what is open
   * doesn't come from it. The dates alone don't say so: work here may be later and still know nothing of the other's.
   */
  let elsewhere: { of: unknown[]; row?: Entry } | undefined;
  /** Versions made on this page that the device had no room for. */
  const madeHere = new Set<string>();
  function newerElsewhere(): Entry | undefined {
    if (!active || !signed()) return;
    const lib = library(), of = [rows, active, device.getItem(lib.prefix + "library")];
    if (!elsewhere || of.some((v, i) => v !== elsewhere!.of[i])) {
      const row = rows.find((r) => r.world === active!.world && r.event), here = row && lib.list().some((r) => key(r) === key(row));
      elsewhere = { of, row: row && !here && !madeHere.has(row.root) && ![active.root, active.parent].includes(row.root) ? row : undefined };
    }
    return elsewhere.row;
  }
  /** The version of a world that another device of theirs opens: the newest one the account has. */
  const newestThere = (world?: string) => world ? rows.find((r) => r.world === world && (r.event || isFiled(r))) : undefined;
  /** The world on screen whose automatic saves are used up for today, as the line last said it. */
  let usedUp: string | undefined;
  function whereKept(): Said | undefined {
    if (shutIn) return;
    if (isTestMap(f.performanceSample?.test) || (f.team?.active && !f.team.hosting)) return;
    const theirs = theirWorld(), root = f.root, author = f.stream?.post?.pubkey;
    // The tools are out, and nothing is built yet. It stands here and not in a message: that would still be up once the copy is open.
    if (f.stream?.editing && !f.stream.overlay.length) return { name: f.stream.index.info.name, line: author && makers.get(author) ? "Made by " + makers.get(author) : "A shared world", more: ON_SHARED, presses: ["full-copy"], warn: false };
    if (theirs) return theirs.maker ? standing({ ...theirs, account: signed(), built: true, kept: true }) : { name: theirs.name, line: "", more: "Yours once you change it.", presses: [], warn: false };
    const built = !!f.stream || !!active || !untouched(f.world());
    // Those of this world that went to the account, up to the one that is open.
    const sent = active && signed() ? rows.filter((r) => r.world === active!.world && (r.event || isFiled(r))) : [];
    const open = (of: Entry[]) => of.find((r) => r.root === root) ?? (root === together ? of.find((r) => r.root === active!.root) : undefined);
    // Remembered is not the same as there. Until it has answered, nothing is said against it.
    const inside = sent.filter(shownThere), once = open(sent), sure = open(inside);
    const doubt = once && !sure ? (answer.torn.has(once.event!) ? "torn" : "gone") : !answer.events && answer.silent ? "silent" : undefined;
    const it = sure ?? once, last = it ?? inside.find((r) => r.date <= active!.date);
    // Only once the account itself has shown the newer one on this visit: what is remembered here says nothing about their other devices.
    const newest = answer.events && newestThere(active?.world), later = it && newest && newest.root !== it.root && shownThere(newest) ? newest.date : undefined;
    const two = twoNow(), theirSide: Which = two?.pair.on === "here" ? "there" : "here", settled = pairOf(active?.world);
    const lacks = it && lacksOf(it), mine = byItself(), says = mine && saver.says(mine.world), here = active?.world ?? "";
    // Without the folder a first save is theirs to press, and the line asks for it.
    const signs = streamed.open && held && !!active, stop: Stop | undefined = signs ? { is: "sign-in" } : stops.get(here) ?? (says?.until && !says.all ? { is: "today", at: says.until } : undefined);
    usedUp = stop?.is === "today" ? here : undefined;
    const self = signs ? { waits: true, stop } : mine && (mine.folder || !mine.unsaved) ? { waits: !says!.all, at: says!.at, keep: mine.folder && !!active, stop } : undefined, ask = self ? undefined : askable();
    const others = cameIn();
    return standing({
      ...(self ? { self } : {}), ...(ask ? { ask } : {}), ...(f.groundWaits ? { ground: f.groundWaits } : {}), ...(arrived?.world === here && f.inXR && !arrived.later ? { arrived: !arrived.show ? "waits" as const : f.playing ? "walking" as const : "opens" as const } : {}), ...(others ? { came: others } : {}), ...(joinedNow() ? { joined: true } : {}),
      ...(sending && who && !(sending.root === root && sending.world === active?.world) ? { also: { name: sending.name, part: sending.part } } : {}), part: sending?.part, slow: !!sending && Date.now() - sending.moved > 10_000, failed: active && !signs ? failed.get(active.world) : undefined,
      name: nameNow() ?? (built ? unnamed() : ""), account: signed(), ...(signer.device ? { ownKey: true } : {}), built,
      kept: !f.unwritten || !!sure, doubt, keptAt: Math.max(f.keptAt ?? active?.date ?? 0, last?.date ?? 0) || undefined, inXR: f.inXR,
      saved: last && { at: last.date, all: !!it }, later, going: !!sending && sending.root === root && sending.world === active?.world, newer: !!newerElsewhere() && !(settled?.chose && newerElsewhere()!.root === settled.there), thin: sure && caring()?.since(sure),
      ...(two ? { two: { looked: !!two.pair.looked,
        now: { label: "On screen now", small: two.pair.edits ? editsWords(two.pair.on) : deviceWords(two.pair.on, two.pair.on === "here" ? f.keptAt ?? active!.date : active!.date), picture: () => mapNow(active!.world, root ?? active!.root) },
        other: { label: "The other one", small: two.pair.edits ? editsWords(theirSide) : deviceWords(theirSide, two.other.date), picture: picturesOf(two.other) } } } : {}),
      ...(settled?.chose && lately?.world === active!.world && lately.until > Date.now() ? { chosen: goingOnWords(active!.name, asideOnlyHere(settled), asideOnlyHere(settled) && !settled.edits) } : {}),
      ...(lacks && (lacks !== "later" || stillOwed()) ? { bitrelay: lacks === "full" ? { full: smaller() ? LESS_ROOM : ROOM_FULL + " Only public relays have this version." } : {} } : {}),
      ...roomNow(),
    });
  }
  /**
   * What the account itself has shown on this visit: the versions its list names, and those of them that couldn't be read
   * whole. `silent`: it was asked and didn't answer.
   */
  const unasked = () => ({ events: undefined as Set<string> | undefined, at: 0, torn: new Set<string>(), whole: new Set<string>(), silent: false });
  let answer = unasked();
  function heardList(list: Entry[], at: number) {
    // Relays differ: one that is behind takes nothing back of what another has shown.
    if (at < answer.at) return;
    Object.assign(answer, { events: new Set(list.map((r) => r.event!)), at, silent: false });
    c.add();
  }
  /** What this device knows to be in their own folder. */
  let inFolderRead: { of: string | null; at: string; has: Set<string>; all: InFolder[] } | undefined;
  function inFolder() {
    const at = localPrefix(who) + "in-folder", of = near.getItem(at);
    if (inFolderRead?.of !== of || inFolderRead.at !== at) { const all = readInFolder(of); inFolderRead = { of, at, all, has: new Set(all.map(([world, root]) => world + root)) }; }
    return inFolderRead;
  }
  const isFiled = (r: Entry) => !!who && inFolder().has.has(key(r));
  /** A version of the folder is on this device from here on, and My Worlds has it. `over`: the version it takes the place of here. */
  async function takeIn(filed: Filed, over?: Entry): Promise<Entry> {
    const owner = who, info: Entry = { ...filed.info, ...(over ? { date: Math.max(filed.info.date, over.date + 1), parent: over.event ? over.root : over.parent } : {}) };
    await library().put(info, filed.recipe, false, filed.made);
    check(owner);
    noteFiled(filed);
    if (streamed.open) madeItself(info);
    rows = merge(rows, local());
    return rows.find((r) => key(r) === key(info)) ?? info;
  }
  function noteFiled({ info, front }: Pick<Filed, "info" | "front">) {
    try {
      near.setItem(localPrefix(who) + "in-folder", JSON.stringify(withInFolder(inFolder().all, [info.world, info.root, front.sha256, front.at])));
    } catch {
      /* Closed storage: it is looked up again. */
    }
  }
  /** The worlds of the folder: when each was last saved there. One that no list has, on this device or in the account, comes to My Worlds. */
  async function lookInFiles() {
    const owner = who, its = files;
    if (!owner || !its.here) return;
    try {
      const all = await its.worlds();
      if (owner !== who) return;
      filedAt = new Map(all.map((w) => [w.world, w.at]));
      for (const { world, at } of all.filter((w) => !rows.some((r) => r.world === w.world)).slice(0, 32)) {
        // Deleted, and nothing was saved since.
        if (marks.some((m) => m.world === world && m.name !== null && m.at >= at)) continue;
        try {
          const front = await its.newest(world), filed = front && await its.open(front);
          if (owner !== who) return;
          if (filed && !rows.some((r) => r.world === world)) {
            await takeIn(filed);
            if (status === counted) status = counted = howMany();
            else counted = howMany();
            display();
          }
        } catch (e) {
          if (owner !== who) return;
          console.warn("Forge: a world in their own files couldn't be read.", e);
        }
      }
    } catch {
      /* No answer. Opening a world asks about that one, and a save does before it writes. */
    }
  }
  /** Whether the account has it, as far as anybody knows. */
  const shownThere = (r: Entry) => isFiled(r) || !!r.event && (!answer.events || answer.events.has(r.event)) && !answer.torn.has(r.event);
  /** The list can name a version of which a piece is gone. The open one is read once in a visit, when nothing else is going on. */
  let reading: ReturnType<typeof setTimeout> | undefined;
  function readWhole() {
    clearTimeout(reading);
    reading = setTimeout(async () => {
      const row = active && rows.find((r) => r.event && key(r) === key(active!)), owner = who, mine = answer;
      if (!row || !signed() || !answer.events?.has(row.event!) || answer.whole.has(row.event!) || answer.torn.has(row.event!)) return;
      if (busy || sending || !f.ready) return readWhole();
      const how = await new Cloud(signer).exact(row.event!).then((d) => d.info.root === row.root ? "whole" : "torn", (e) => /missing/i.test(String(e)) ? "torn" : undefined);
      if (owner !== who || mine !== answer || !how) return;
      answer[how].add(row.event!);
      if (how === "torn") c.add();
    }, 4000);
  }
  /** Nothing is being made, but for strokes that wait until somebody steps aside: what is there is saved without them. */
  const calm = () => f.ready || !!f.waitsAside;
  /** Pressed while the list is read, or a stroke is still made: it goes ahead right after, instead of not at all. */
  async function soon(act: () => unknown) {
    const owner = who, world = active?.world, until = Date.now() + 15_000;
    if (await whenFree(() => !busy && calm(), () => owner === who && active?.world === world && Date.now() < until, () => false, 200)) return act();
    c.say("Please wait for My Worlds.");
  }
  /** Worlds changed on two devices: what this browser remembers of them (both.ts). */
  let pairsRead: { of: string | null; at: string; all: Pair[] } | undefined;
  function pairs(): Pair[] {
    const at = localPrefix(who) + "both", of = near.getItem(at);
    if (pairsRead?.of !== of || pairsRead.at !== at) pairsRead = { of, at, all: readPairs(of) };
    return pairsRead.all;
  }
  const pairOf = (world?: string) => (who && world ? pairs().find((p) => p.world === world) : undefined);
  function keepPair(it: Pair | string) {
    const world = typeof it === "string" ? it : it.world, rest = pairs().filter((p) => p.world !== world), all = typeof it === "string" ? rest : [it, ...rest].slice(0, 64);
    try {
      if (all.length) near.setItem(localPrefix(who) + "both", JSON.stringify(all)); else near.removeItem(localPrefix(who) + "both");
    } catch {
      /* Closed storage: both versions are kept all the same, and it is asked again. */
    }
    c.add();
  }
  /** What is on screen, by the version it is: one with edits beside it is called by the version below them. */
  const onScreen = () => (f.root === together && active ? active.root : f.root);
  const listedHere = () => living(merge(rows, library().list()), marks);
  type Two = { pair: Pair; other: Entry };
  let twoSeen: { of: unknown[]; two?: Two } | undefined;
  /** The open world, where it was changed here and on another device, and nobody has chosen yet. */
  function twoNow(): Two | undefined {
    if (!active || !signed()) return;
    const lib = library(), of = [rows, marks, active, onScreen(), device.getItem(lib.prefix + "library"), near.getItem(lib.prefix + "both")];
    if (!twoSeen || of.some((v, i) => v !== twoSeen!.of[i])) twoSeen = { of, two: findTwo() };
    return twoSeen.two;
  }
  function findTwo(): Two | undefined {
    const { world } = active!, theirs = newerElsewhere(), had = pairOf(world), mine = onScreen(), all = listedHere().filter((r) => r.world === world);
    // A later save of the other device makes it two again. One made from what is open is only newer.
    if (theirs && mine && theirs.root !== had?.there && cameApart(all, theirs, mine, rows.some((r) => r.world === world && r.root === mine && r.event)))
      return { pair: { world, there: theirs.root, on: "here" }, other: theirs };
    if (!had || had.chose) return;
    const at = (root?: string) => !!root && (mine === root || active!.root === root), on: Which = at(had.there) ? "there" : at(had.here) ? "here" : had.on;
    const other = on === "here" ? all.find((r) => r.root === had.there) : all.find((r) => r.root === had.here) ?? all.find((r) => !r.event && r.root !== had.there && r.root !== mine);
    return other && { pair: { ...had, on }, other };
  }
  /** The other one is being opened. */
  let seeing = false;
  /** The other one stands there to be looked at, at the same spot. Pressed again, the first one is back. */
  function seeOther() {
    const two = twoNow(), mine = onScreen();
    if (!two || !mine) return;
    const { pair, other } = two, on: Which = pair.on === "here" ? "there" : "here";
    openedAs = "";
    return load(() => retrieve(other)).finally(() => {
      openedAs = undefined;
      if (active?.world !== pair.world || onScreen() !== other.root) return;
      keepPair({ ...pair, here: pair.on === "here" ? mine : other.root, on, looked: true, said: true });
      const words = pair.edits ? editsWords(on) : sideWords(on, other.date);
      say(words[0]!.toUpperCase() + words.slice(1) + ".");
    });
  }
  /** Until when "Undo" stands beside the choice, and for which world. */
  let lately: { world: string; until: number } | undefined;
  /** They go on with what is on screen. The other one stays among the world's versions. Nothing is lost by it, and it can be taken back. */
  async function goOnWithThis(pair = twoNow()?.pair) {
    const mine = onScreen(), name = active?.name;
    if (!pair || !mine || !name) return;
    const top = rows.find((r) => r.world === pair.world && r.event), over = top && !madeFrom(listedHere(), pair.world, mine).has(top.root) ? top.root : undefined;
    keepPair({ ...pair, ...(pair.on === "here" ? { here: mine } : {}), chose: pair.on, over, named: false, looked: true, said: true });
    lately = { world: pair.world, until: Date.now() + 120_000 };
    heedSides();
    turned();
    // The account goes on from this one, too: its other devices open it from now on.
    if (over) await save(); else {
      // Their folder's is the one, and has no save of its own in the list: it is the first in it from here on.
      const row = rows.find((r) => r.world === pair.world && r.root === mine);
      if (row && !row.event && !isNewest(row) && (filedApart.has(pair.world) || inFolder().all.some(([world]) => world === pair.world))) {
        const owner = who, lib = library(), doc = await lib.get(row).catch(() => undefined);
        if (doc && owner === who) {
          const first = { ...row, date: Date.now() };
          await lib.put(first, doc.recipe, false, doc.made);
          check(owner);
          rows = merge(rows, local());
          if (active && key(active) === key(first)) active = first;
        }
      }
      void compare();
    }
    say(goingOnWords(name, asideOnlyHere(pairOf(pair.world)), asideOnlyHere(pairOf(pair.world)) && !pair.edits));
  }
  /** This device's own version is the one put aside, and the account never had it. */
  const asideOnlyHere = (pair?: Pair) => pair?.chose === "there" && !rows.some((r) => r.world === pair.world && r.root === pair.here && r.event);
  function undoChoice() {
    const pair = pairOf(active?.world);
    lately = undefined;
    if (pair) keepPair({ ...pair, chose: undefined, over: undefined });
    heedSides();
  }
  /** The edits that didn't go onto the open version, put onto theirs: what `otherSide` found, by world. `names`: for going on without them. */
  const sides = new Map<string, { there: string; names: Lasting }>(), piecing = new Set<string>();
  /** Chosen: the next save has the numbers of all those edits, and nothing is shut for them any more. Taken back: it is shut again. */
  function heedSides() {
    const it = active && sides.get(active.world), pair = pairOf(active?.world);
    if (!it || !active || active.root !== it.there || pair?.there !== it.there) return;
    if (pair.chose === "there") {
      shut.delete(active.world);
      lasting = { world: active.world, names: it.names };
    } else if (!pair.chose) shut.set(active.world, TWO_SIDES);
  }
  /**
   * The open version is shut for edits that don't go onto it. What they do go onto is looked for among the world's versions, and
   * with them it stands beside this one: the same choice as between two devices. Until somebody has chosen, nothing is saved over
   * either. Without an account there is no such choice: the other side becomes a world of its own, once.
   */
  async function findOther(row: Entry, shown: Base) {
    const owner = who, still = () => owner === who && active?.world === row.world && active.root === row.root, lib = library();
    if (!still() || piecing.has(row.world)) return;
    piecing.add(row.world);
    try {
      const ours = await deviceEdits(owner, row.world), slot = owner && signed() ? await new Cloud(signer).edits(row.world) : undefined;
      const versions = async function* () {
        for (const r of listedHere().filter((r) => r.world === row.world).slice(0, 48)) {
          // One without names can't have edits, and its first piece says so.
          if (r.event && !lib.has(r) && await new Cloud(signer).tableOf(r.event).catch(() => undefined) === "none") continue;
          const doc = await retrieve(r).catch(() => undefined);
          if (!still()) return;
          if (doc) yield doc;
        }
      };
      const theirs = owner ? filedApart.get(row.world) : undefined;
      const got = theirs ? await besideFiled(owner!, row.world, shown, theirs, slot?.edits) : await otherSide(shown, ours, slot?.edits ?? [], versions());
      if (!got || !still()) return;
      const { recipe, made } = got.side, root = await stateRoot(recipe), had = pairOf(row.world);
      const info: Entry = { world: row.world, root, name: row.name, date: Math.min(got.at, row.date - 1), thumb: thumbnail([], recipe), seed: recipe.seed, count: recipe.edits.length, parent: null };
      if (!owner) {
        if (!lib.list().some((r) => r.root === root && r.world !== row.world)) {
          const world = id(), name = fromName(row.name, got.at);
          await lib.put({ ...info, world, name }, recipe, false, (await Lasting.open(recipe, made, { name: "You", kind: "person" })).table(recipe, world));
          rows = merge(rows, local());
          if (still()) say(splitWords(row.name, name));
        }
        if (!still()) return;
        shut.delete(row.world);
        lasting = { world: row.world, names: got.names };
        return;
      }
      // On this device before anything is said of it.
      await lib.put(info, recipe, false, made);
      unsent(owner).draft(row.world, root);
      if (!still()) return;
      if (theirs?.info.root === root) noteFiled(theirs);
      rows = merge(rows, local());
      sides.set(row.world, { there: row.root, names: got.names });
      if (had?.there !== row.root || had.here !== root) keepPair({ world: row.world, here: root, there: row.root, on: "there", edits: true });
      heedSides();
      c.add();
      void tellTwo();
    } catch (e) {
      // Nobody answered, or no room: it stays shut, and the next opening looks again.
      console.warn("Forge: the version these changes belong to couldn't be put together.", e);
    } finally {
      piecing.delete(row.world);
    }
  }
  /** The one made on this device becomes a world of its own, named by its day. The other keeps the name. What is on screen stays there. */
  async function keepBoth() {
    const two = twoNow(), name = active?.name, mine = onScreen();
    if (!two || !name || !mine) return;
    const { pair, other } = two;
    // Edits stay where they are until a save has their numbers: this browser remembers that both are worlds now.
    const settled = () => keepPair(pair.edits ? { ...pair, chose: "there", over: undefined, looked: true, said: true, apart: true } : pair.world);
    if (pair.on === "here") {
      const called = fromName(name, f.keptAt ?? listedHere().find((r) => r.root === mine)?.date ?? Date.now());
      await save(called);
      if (active?.world === pair.world) return;
      settled();
      return say(splitWords(name, called));
    }
    const called = fromName(name, other.date);
    let done = false;
    await run("Keeping both…", async () => {
      const owner = who, { recipe, made } = await retrieve(other), world = id(), { event: _, address: __, ...was } = other;
      const info: Entry = { ...was, world, name: called, parent: other.root, date: Date.now() };
      const table = made && (await Lasting.open(recipe, made, { name: "You", kind: "person" })).table(recipe, world);
      check(owner);
      await library().put(info, recipe, false, table);
      check(owner);
      rows = merge(rows, local());
      pressedNow(info);
      const next = { info, over: [] };
      note(next);
      tries = 0;
      held = false;
      presses++;
      waiting = next;
      done = true;
    });
    if (!done) return;
    settled();
    heedSides();
    say(splitWords(name, called));
    if (!sending && waiting) void sendNext(who!);
  }
  /** The one they didn't go on with is kept like a version named by hand, once the account has the chosen one. */
  async function nameOthers(cloud: Cloud) {
    for (const pair of pairs().filter((p) => p.chose && !p.named && !p.apart)) {
      const owner = who, top = rows.find((r) => r.world === pair.world && r.event), root = pair.chose === "here" ? pair.there : pair.here;
      const other = rows.find((r) => r.world === pair.world && r.root === root && r.event);
      if (!other?.event || top === other || top?.root === pair.over) continue;
      if (!keptName(older, other.event)) {
        await cloud.keep(other.event, fromName(other.name, other.date));
        check(owner);
        await settle(cloud);
      }
      const now = pairOf(pair.world);
      if (now && now.chose === pair.chose) keepPair({ ...now, named: true });
    }
  }
  /** Worlds whose save was just refused for it: that sentence said it already. */
  const saidRefused = new Set<string>();
  /** Learned while the world is open: said once, and never while a hand is drawing. */
  async function tellTwo() {
    const two = twoNow(), owner = who;
    if (!two || two.pair.said) return;
    const { world, there } = two.pair, still = () => owner === who && active?.world === world && twoNow()?.pair.there === there && !twoNow()!.pair.said;
    if (!saidRefused.delete(world)) {
      if (!await whenFree(() => f.ready && !busy && !f.unfinished && !f.busyDrawing, still, () => false, 500)) return;
      c.say(alsoWords(active!.name));
    }
    if (still()) keepPair({ ...twoNow()!.pair, said: true });
  }
  /** Before it is open: whether this device has something of it that the account's newest version doesn't come from. */
  function twoIn(world: string): boolean {
    const had = pairOf(world);
    if (had) return !had.chose;
    if (!signed()) return false;
    const lib = library(), top = rows.find((r) => r.world === world && r.event), own = lib.list().find((r) => r.world === world);
    return !!top && !!own && !lib.has(top) && !rows.some((r) => r.world === world && r.root === own.root && (r.event || isFiled(r))) && own.parent !== top.root;
  }
  /**
   * Both versions as the same small map from above, which shows where they differ. The finer pictures of My Worlds look at a world
   * from one side, and leave out its lamps.
   */
  const maps = new Map<string, HTMLCanvasElement>();
  const picturesOf = (row: Entry) => () => {
    const had = maps.get(row.root) ?? picture(row);
    if (maps.size > 8) maps.clear();
    maps.set(row.root, had);
    return had;
  };
  /** What is on screen: not a new one with every stroke, as each is made in the background. */
  let shot: { world: string; root: string; at: number; map?: HTMLCanvasElement } = { world: "", root: "", at: 0 };
  function mapNow(world: string, root: string) {
    if (shot.world !== world || !shot.map || (shot.root !== root && performance.now() - shot.at > 5000))
      shot = { world, root, at: performance.now(), map: picture({ ...active!, thumb: f.ready && root !== active!.root ? f.fromAbove() : active!.thumb }) };
    return shot.map!;
  }
  /** The world's other version, first among its versions, once they went on with the first. */
  const putAside = () => {
    const pair = history ? pairOf(history) : undefined, root = pair?.chose && !pair.apart ? (pair.chose === "here" ? pair.there : pair.here) : undefined;
    return root ? { pair: pair!, root } : undefined;
  };
  const isOther = (row?: Entry) => !!row && putAside()?.root === row.root;
  /** From the world's versions: the choice the other way round. */
  async function goOnInstead(row: Entry) {
    const { pair } = putAside()!, on: Which = pair.chose === "here" ? "there" : "here";
    openedAs = "";
    await load(() => retrieve(row)).finally(() => { openedAs = undefined; });
    if (active?.world !== pair.world || onScreen() !== row.root) return;
    await goOnWithThis({ ...pair, on, chose: undefined, over: undefined });
  }
  async function madeItsOwn(row: Entry) {
    const { pair } = putAside()!;
    copyAs = fromName(row.name, row.date);
    await load(() => retrieve(row), true).finally(() => { copyAs = undefined; });
    if (active && active.world !== pair.world && onScreen() === row.root) keepPair({ ...pair, apart: true });
  }
  /** What a copy is called, where the press has its own name for it. */
  let copyAs: string | undefined;
  // Asked with every picture until it was said: the storage is read once, and a drawing looked at once.
  /** Which worlds a guest heard it of, and on how many visits: twice for each, since a first note is easily missed. */
  const toldAt = localPrefix(null) + "told-here", toldHere = (): Record<string, number> => {
    try {
      const said = near.getItem(toldAt), all: unknown = said && said !== "1" ? JSON.parse(said) : {};
      return all && typeof all === "object" && !Array.isArray(all) ? all as Record<string, number> : {};
    } catch { return {}; }
  };
  /** What was said on this visit, by what it was and which world. */
  const saidNow = new Set<string>();
  /** A drawing without a name yet is told apart by when it was begun. */
  const guestsWorld = () => active?.world ?? "begun " + (f.begun ?? "");
  /** What needs the person now, or what they are asked: said once in a visit, in a pause. Asked with every picture, so it looks at nothing slow. */
  const toTell = (): string | undefined => {
    if (!streamed.open || !who || !signed() || f.stream || busy) return;
    const world = active?.world ?? "", ask = f.begun && !sending && (!active || f.root !== active.root || !shownThere(active)) ? askable() : undefined;
    const is = held && active ? "sign-in " + world : stops.get(world)?.is === "full" ? "full " + world : usedUp === world ? "today " + world : ask === "now" ? "ask " + world : ask === "phone" ? "phone" : undefined;
    return is && !saidNow.has(is) ? is : undefined;
  };
  /** A speed test has the page: nothing is asked in it, and nothing read beside it. */
  const measured = () => f.temporarySpeedScene || isTestMap(f.performanceSample?.test);
  /** The room for worlds, once for each time it is asked and once while it is full: when nothing is in hand, and never in a game. */
  const roomToTell = (): string | undefined => {
    if (!who || !signed() || measured() || busy || sending || makingRoom || f.playing || f.placing || f.pen.speaking || f.team?.active && !f.team.hosting) return;
    return roomIs && !saidNow.has(roomIs) ? roomIs : undefined;
  };
  let heardHere: Record<string, number> | undefined, lookedAt: Recipe | undefined, bare = true;
  f.keeping = {
    said: whereKept,
    part: () => (sending && who ? sending.part : undefined),
    picture: () => (active ? image(active) : null),
    press(p) {
      // These take each other's place, too, and what they mean depends on which version is on screen.
      if (p === "see-other" || p === "go-on-this" || p === "keep-both" || p === "undo-choice") {
        if (seeing || !still()) return false;
        turned();
      }
      if (p === "save" || p === "save-again") return void soon(async () => {
        // A shared world open in pieces becomes one of theirs first, and goes to the account with the same press.
        if (f.stream) { openedAs = ""; await fullCopy().finally(() => { openedAs = undefined; }); }
        if (!f.stream) await save();
      });
      // On this device alone: whether it goes to the account is another press.
      if (p === "full-copy") return void soon(() => fullCopy());
      if (p === "download") return void c.run("fg-download");
      if (p === "files") return void c.run("fg-backup");
      if (p === "keep-this") return void soon(keepThis);
      if (p === "by-itself") return saveItself();
      if (p === "not-now") return notThisWorld();
      if (p === "go-on") return void soon(() => save());
      if (p === "show-ground") return void f.show().then(() => c.add());
      if (p === "show-newer") {
        if (!arrived) return;
        const { world, root } = arrived;
        arrived.show = true;
        // They drew on since, or it couldn't be opened: what waits has to be looked up again.
        if (root !== f.root) void lookAgain(world).catch(() => {}).then(() => offerAgain(world));
        return void c.add();
      }
      if (p === "later") { if (arrived) arrived.later = true; return void c.add(); }
      if (p === "undo-joined") return void soon(undoJoined);
      if (p === "take-back") return void soon(takeBack);
      if (p === "older") return versionsBefore();
      if (p === "let-go" || p === "delete-world") return toRoom(p === "let-go");
      if (p === "room-later") return notNowRoom();
      if (p === "more-room") return void window.open(ROOM_PAGE, "_blank", "noopener");
      if (p === "make-room") return void window.open("https://bitlogin.network/connect/#files-largest", "_blank", "noopener");
      if (p === "ask-again") return void soon(refreshNow);
      if (p === "sign-in") {
        if (signer.device) return say(OWN_KEY);
        if (!c.run("signer")) return say("Open BitPortal to sign in.");
        // Signing in was asked for to keep this world: no second press for that.
        saveOnceIn = Date.now();
        return;
      }
      if (p === "see-other") {
        seeing = true;
        return void soon(seeOther).finally(() => { seeing = false; turned(); });
      }
      if (p === "go-on-this") return void soon(() => goOnWithThis());
      if (p === "keep-both") return void soon(keepBoth);
      if (p === "undo-choice") return undoChoice();
      const newer = newerElsewhere();
      if (p === "keep-own") return void soon(() => save(title(Array.from(active!.name).slice(0, 29).join("") + " copy")!));
      if (newer) void soon(() => load(() => retrieve(newer)));
    },
    untold() {
      if (toTell() || roomToTell()) return true;
      if (who || signer.device) return false;
      const world = guestsWorld();
      if (saidNow.has("guest " + world)) return false;
      heardHere ??= toldHere();
      if ((heardHere[world] ?? 0) >= 2) return false;
      const r = f.world();
      if (r !== lookedAt) bare = untouched(lookedAt = r);
      return !bare || !!active || !!f.stream;
    },
    tell() {
      const is = toTell();
      if (is) {
        saidNow.add(is);
        const said = whereKept();
        return !said || said.warn || !said.more ? "" : is.startsWith("ask") || is === "phone" ? said.more : said.line + ". " + said.more;
      }
      const room = roomToTell();
      if (room) {
        const said = whereKept();
        // Something else is being asked: this comes after it.
        if (!said?.presses.some((p) => p === "let-go" || p === "delete-world")) return "";
        saidNow.add(room);
        return said.more;
      }
      const world = guestsWorld();
      if (who || signer.device || saidNow.has("guest " + world)) return "";
      // Another page may have said it meanwhile.
      heardHere = toldHere();
      if ((heardHere[world] ?? 0) >= 2) return "";
      const said = whereKept();
      if (!said || said.warn || !said.presses.includes("sign-in")) return "";
      saidNow.add("guest " + world);
      heardHere[world] = (heardHere[world] ?? 0) + 1;
      try { near.setItem(toldAt, JSON.stringify(Object.fromEntries(Object.entries(heardHere).slice(-64)))); } catch { /* It is said again on the next visit. */ }
      return onlyInBrowser(wholeName(said.name));
    },
  };
  /** How many worlds there are, as last said. It isn't said over a question. */
  let counted = "";
  /** How many versions there are in the account, in its list or in their own folder, and how many are here alone. */
  const howMany = () => countWords(listedThere + rows.filter((r) => !r.event && isFiled(r)).length, living(rows, marks).filter((r) => !shownThere(r)).length);
  let listedThere = 0;
  /** The rows whose file this device doesn't have any more, or not whole. */
  const lost = new Set<string>();
  /** What this device has of a version, at a glance: opening it checks the rest. "unread": its storage says nothing just now. */
  /** How many things stand in the versions somebody has looked at, and how many decals and scenes are in them, by root. */
  const holds = new Map<string, [placed: number, decals: number, scenes: number]>();
  const heldBy = (r: unknown): [number, number, number] => [placedOf(r), decalsOf(r), scenesOf(r)];
  async function hereOf(row: Entry): Promise<"whole" | "newer" | "lost" | "unread"> {
    const lib = library();
    const got = await lib.peek(row).then((kept) => (kept && holds.set(row.root, heldBy((kept as { recipe?: unknown }).recipe ?? kept)), !kept) ? "lost" as const : needsNewer(kept) ? "newer" as const : "whole" as const, () => "unread" as const);
    if (lib.who === who && got === "lost") lost.add(row.root);
    return got;
  }
  /** The version the last drawing here is, or shows with the edits beside it. */
  function lastIn(last: string, lib = library()) {
    const all = living(rows, marks), opened = all.some((r) => r.root === last) ? undefined : lib.openedLast();
    return all.find((r) => r.root === last || (opened && key(r) === key(opened)));
  }
  /** The world last open on this device. */
  function lastHere(): Entry | null {
    const last = device.getItem(localPrefix(who) + "last");
    return (last && last !== f.root && lastIn(last)) || null;
  }
  /** The account's newest world that another device saved. */
  const newestTheirs = () => { const lib = library(); return living(rows, marks).find((r) => r.event && !lib.has(r) && isNewest(r)); };
  /** That one, or the account's newest where another device saved it later. */
  function newestOffer(): Entry | null {
    const own = lastHere(), theirs = newestTheirs();
    if (!own || !theirs) return own ?? theirs ?? null;
    // An agent was building in this one when the page closed: they come back to it, and a later one elsewhere is told.
    if (f.guest?.waitsIn(own.root, own.world)) return own;
    // What this device has of the same world and never sent comes first: it is nowhere else.
    return theirs.date > own.date && (theirs.world !== own.world || own.event) ? theirs : own;
  }
  /** This device's own world stands there, or was opened, before the account named a later one: nothing moves, but it is said once. */
  let toldLate = false;
  function tellLate() {
    const theirs = newestTheirs(), first = living(rows, marks)[0];
    if (toldLate || !suggested || !theirs || first !== theirs || theirs.world === suggested.world || (f.recipe() !== initial && active?.world !== suggested.world)) return;
    toldLate = true;
    c.say(lateWords(theirs.name));
  }
  /** The page was loaded again for this version, and still can't read it: nobody is sent round in circles. */
  function tooOld(row: Entry): Step {
    try { return sessionStorage.getItem(RELOADED) === row.root ? "still-older" : "newer"; } catch { return "newer"; }
  }
  /** Opens the offered world, or `it`, the version of it that was asked for. "Start new" ends it at any moment before it is here. */
  async function goOnWith(row: Entry, it: Entry) {
    let stop!: (e: Error) => void, over = false;
    const stopped = new Promise<never>((_, no) => (stop = no)), slow = setTimeout(() => { if (!over && step === "opening") { step = "slow"; c.add(); } }, SLOW_MS);
    stopped.catch(() => {});
    const end = halt = () => { over = true; stop(new Aside()); };
    step = "opening";
    c.add();
    const theirs = !library().has(it) && !!it.event, owner = who, mine = lastHere() === it;
    try {
      // The list is read on afterwards: a world that is on this device needn't wait for it.
      if (job === CHECKING) aside?.();
      await soon(() => load(async () => {
        if (over) throw new Aside();
        if (!theirs && mine) return await Promise.race([stopped, draftOf(it.root)]);
        const doc = await Promise.race([stopped, retrieve(it)]).catch((e) => {
          check(owner);
          if (e instanceof Aside || !theirs) throw e;
          step = /newer Forge/.test(String(e)) ? tooOld(it) : e instanceof Late ? "unreached" : "failed";
          // The card says it.
          throw new Aside();
        });
        const all = await Promise.race([stopped, complete(it, doc)]);
        if (theirs) openedAs = openedWords(it.name, it.date);
        return all;
      }));
    } finally {
      clearTimeout(slow);
      over = true;
      if (halt === end) {
        halt = undefined;
        if (step === "opening" || step === "slow") step = undefined;
      }
      // Damaged so that only opening it shows it: it has said so, and isn't offered again.
      if (suggested === row && !row.event && lost.has(row.root)) suggested = null;
      openedAs = undefined;
      c.add();
      if (who && !listed && !busy) void refreshNow();
    }
  }
  /**
   * Offers this world once it's known to open. Read when the page has nothing else to do: nobody waits for it. What stands
   * there once stays: nothing changes under a finger.
   */
  async function offerLast(row: Entry | null) {
    if (suggested || !row) return;
    const owner = who, last = (seeking = {});
    // Signed in, the account may know of a later one.
    await new Promise<void>((done) => {
      setTimeout(done, owner && !listed ? Math.max(0, seekingFrom + OFFER_MS - Date.now()) : OFFER_MS);
      if (!owner || listed) globalThis.requestIdleCallback?.(() => done());
    });
    const still = () => owner === who && last === seeking && offerDraft && f.recipe() === initial;
    if (!still()) return;
    const got = await hereOf(row);
    if (!still() || (got !== "whole" && got !== "newer" && !row.event)) return;
    // An agent was building in it when the page closed: they come back to its work, not to an empty map.
    if (got === "whole" && f.guest?.waitsIn(row.root, row.world)) {
      // The account's list may still be on its way, and nothing opens beside that. If it can't be opened, it is offered.
      if (await whenFree(free, still, () => false, 100)) await resume(row.root);
      if (!still()) return;
    }
    suggested = row;
    fromNewer = got === "newer";
    c.add();
  }
  /** Back from their own room, where the menu's BitAgents tab took them, or from the dev world or a tour: the world they left opens by itself, unless they began something else. */
  const backFrom = offerDraft && !link && !level ? (route === "return" ? "tour" as const : "room" as const) : undefined;
  let roomLeft = backFrom === "room" ? worldLeft() : undefined, tourLeft = backFrom === "tour" ? worldLeft(true) : undefined;
  /** This tab's envelope is being opened, or couldn't be: then it waits in My Worlds with the others. */
  let comingBack: "opening" | "failed" | undefined;
  /** What this owner left and never got back, from any trip (room-and-back.ts). */
  let envelopes: Envelope[] = [];
  /** The one they are asked about, before it is removed for good, and since when. */
  let droppingLeft: Envelope | undefined, askedAt = 0;
  /** Tried on this page, and not open. */
  const stayedShut = new Set<string>();
  /** Those that were back, and this device has something else in their place now: they are shown again. */
  const astray = new Set<string>();
  const lookLeft = async () => {
    const prefix = localPrefix(who), show = () => { envelopes = [...allLeft(prefix), ...allBack(prefix).filter((e) => astray.has(e.key))]; c.add(); };
    show();
    for (const e of allBack(prefix)) {
      if (Date.now() - e.back!.at > KEEP_MS) await dropLeft(e.key);
      else if (await hasStill(e).catch(() => false)) astray.delete(e.key);
      else astray.add(e.key);
    }
    if (prefix === localPrefix(who)) show();
  };
  /** Whether this device still has what came back with this envelope, also where they went on from it. */
  async function hasStill(e: Envelope) {
    const { prefix, back } = e, lib = new Library(device, prefix === "forge:" ? null : who), text = JSON.stringify;
    if (!("root" in e) && (e.strokes ?? "[]") === "[]") return true;
    // Its world has it, in this version or an earlier one, or Deleted worlds does.
    if ([...lib.list(), ...lib.marks()].some((r) => r.world === back!.in) || ("root" in e && await standsHere(prefix, e.root, e.drawn))) return true;
    if ("root" in e) await device.prepare(prefix);
    else await device.prepare(back!.in.replace(/last$/, ""));
    const was = "root" in e ? JSON.parse(await drawingLeft(e.key) ?? "null") as Recipe : undefined, now = "root" in e ? await drawnHere(prefix, device.getItem(prefix + "last") ?? "") : undefined;
    if ("root" in e && (!was || !now || text(was.studio) !== text(now.studio))) return false;
    const has = new Set((now?.edits ?? JSON.parse(device.getItem(back!.in) ?? "[]") as unknown[]).map((s) => text(s)));
    return (was?.edits ?? JSON.parse((e as { strokes: string }).strokes) as unknown[]).every((s) => has.has(text(s)));
  }
  /** The world that a drawing on screen is kept in. */
  const keptIn = () => active?.world ?? library().list().find((r) => r.root === f.root)?.world ?? "";
  /** `all`: the account's list has come, or won't. */
  function goBack(all = !who) {
    if (arriving) return;
    // One that had no room in the small store is known a moment later.
    if (backFrom === "tour" && !comingBack) tourLeft ??= worldLeft(true);
    lookLeft();
    const prefix = localPrefix(who), free = offerDraft && !suggested && f.recipe() === initial && !f.exploring && !f.editing && !f.team?.active;
    if (tourLeft && !comingBack && tourLeft.prefix === prefix) {
      const left = tourLeft;
      // They began something else, and what they left isn't lost by that: a row opens it.
      if (!free) return void (comingBack = "failed", c.add());
      if ("root" in left && !all && !living(rows, marks).some((r) => r.root === left.root)) return;
      return void openLeft(left);
    }
    if (roomLeft?.prefix !== prefix) return;
    const { root } = roomLeft, row = living(rows, marks).find((r) => r.root === root);
    // Only in the account, whose list comes later.
    if (free && !row) return;
    roomLeft = undefined;
    if (!free) return;
    suggested = row!;
    void goOnWith(row!, row!);
  }
  /** Opens exactly what this envelope holds, for its owner. It is marked only once that is on screen and kept in its own place; until then it waits. */
  async function openLeft(left: Envelope) {
    const session = accountSession, { root, stream } = f, mine = () => session === accountSession && localPrefix(who) === left.prefix;
    /** Nothing else was opened or drawn meanwhile, and nobody signed in or out. */
    const still = () => mine() && f.root === root && f.stream === stream;
    comingBack = "opening";
    c.add();
    const back = await ("root" in left ? openDrawing(left, still) : openLevel(left, still, mine)).catch(() => false);
    if (back && mine()) markBack(left.key, typeof back === "string" ? back : keptIn());
    comingBack = back && mine() ? undefined : "failed";
    if (comingBack) stayedShut.add(left.key);
    else { tourLeft = undefined; astray.delete(left.key); }
    void lookLeft();
    return !comingBack;
  }
  async function openDrawing(left: Envelope & { root: string; drawn: string }, still: () => boolean) {
    // The saved world, if that is what was on screen: with the edits beside it, and no other tab's.
    const row = living(rows, marks).find((r) => r.root === left.root);
    const doc = row && await retrieve(row).then((doc) => complete(row, doc)).catch(() => undefined), saved = doc && await stateRoot(doc.recipe);
    if (doc && saved === left.drawn && still()) {
      // What was looked at is what opens: another tab may add to it meanwhile.
      await soon(() => (still() ? load(async () => doc) : undefined));
    } else {
      const recipe = await drawingLeft(left.key).then((text) => checked(JSON.parse(text ?? "null"))).catch(() => undefined);
      if (!recipe || await stateRoot(recipe) !== left.drawn || !still()) return false;
      // It says something else by now: that stays as it is, and this is a copy of its own.
      await soon(() => (still() ? load(async () => ({ recipe, ...(saved ? { info: row } : {}) }), !!saved) : undefined));
    }
    return f.root === left.drawn && await standsHere(left.prefix, left.root, left.drawn);
  }
  async function openLevel(left: Envelope & Exclude<Left, { root: string }>, still: () => boolean, mine: () => boolean) {
    let doc: Awaited<ReturnType<typeof BlossomTiles.example>>;
    try {
      doc = await ("map" in left ? BlossomTiles.example(left.map) : fromPost(left.post));
    } catch (e) {
      if (mine()) f.warning(e instanceof Error ? e.message : "This landscape can't be loaded right now.", { tool: "world", operation: "load" });
      return false;
    }
    const { stream } = doc, key = stream.draftKey(left.prefix), { strokes } = left, here = () => mine() && f.stream === stream;
    // The device has one place for what all tabs build on this landscape. What stands there is never opened instead.
    const there = async () => { await device.prepare(key); return device.getItem(key + "last") ?? "[]"; };
    let free = still;
    if (strokes === undefined || strokes === "[]" || await there() === strokes) {
      if ("post" in left && strokes && strokes !== "[]") stream.postKept = key;
      quietly = strokes !== undefined;
      try {
        await soon(() => (still() ? "map" in left ? load(async () => doc, false, false, left.map) : load(async () => doc, true) : undefined));
      } finally {
        quietly = false;
      }
      if (!here() || strokes === undefined) return here();
      // They were sculpting it: the ground comes in first.
      if (await whenFree(() => !busy && f.ready && !f.hydrating, here, () => false, 200)) await editStream(strokes);
      if (!here()) return false;
      const same = await there() === strokes;
      if (same && stream.editing && JSON.stringify(stream.overlay) === strokes) return key + "last";
      // Nothing was built, and another tab did since: to look at, it is what they left.
      if (same || strokes === "[]") return !same && !stream.editing;
      free = here;
    }
    // Another tab built on the same landscape meanwhile. Theirs stays in its place, and this is a copy of its own.
    stream.overlay = JSON.parse(strokes);
    const recipe = await stream.editable(), root = await stateRoot(recipe), info = { ...stream.index.info };
    await soon(() => (free() ? load(async () => ({ info, recipe }), true) : undefined));
    if (!mine() || f.root !== root || active?.root !== root || !await standsHere(left.prefix, root, root)) return false;
    c.say("Another tab built on " + info.name + " too. What you built is a copy of its own now, in My Worlds. What the other tab built is still in " + info.name + ".");
    return true;
  }
  /** Whether this device gives back exactly this drawing: by itself, or as a saved version with the edits beside it. */
  async function standsHere(prefix: string, root: string, drawn: string) {
    if (await drawnHere(prefix, drawn)) return true;
    const lib = new Library(device, prefix === "forge:" ? null : who), row = lib.prefix === prefix && lib.list().find((r) => r.root === root);
    return !!row && await lib.get(row).then(async (doc) => !!doc && await stateRoot((await complete(row, doc)).recipe) === drawn).catch(() => false);
  }
  /** A drawing that was left by any trip is open again, by whatever way: its envelope is marked, and the tab that left it can still open it. */
  async function settleLeft() {
    const { root, prefix } = f, all = f.stream ? [] : allLeft(prefix).filter((left) => "root" in left && left.drawn === root);
    for (const left of all) if ("root" in left && await standsHere(prefix, left.root, left.drawn) && f.root === root && f.prefix === prefix) markBack(left.key, keptIn());
    if (all.length) void lookLeft();
  }
  /** What is open, as an envelope holds it, or nothing where a new page has the same anyway. Where it couldn't be opened again it is said why, and nobody leaves. */
  async function whatIsOpen(): Promise<Left | null> {
    const { stream, root, prefix } = f, recipe = f.world();
    if (stream) {
      const base = stream.post ? { post: stream.post } : stream.bundled && stream.map === "bellwater640" ? { map: stream.map } : undefined;
      if (!base) throw Error("This landscape can't be opened again as it is now. Save a full copy of the landscape before leaving.");
      return { ...base, name: stream.index.info.name, ...(stream.editing ? { strokes: JSON.stringify(stream.overlay) } : {}) };
    }
    const flat = newRecipe(1);
    flat.terrain.heightMm = 0;
    if (!root || root === await stateRoot(flat)) return null;
    const shown = onScreen()!;
    // Another tab took it off this device. It comes back only where that brings nothing back they deleted.
    if (!untouched(recipe) && !(active?.event && active.root === shown) && !await standsHere(prefix, shown, root))
      throw Error("Another tab deleted this drawing from this device. Save a copy before leaving.");
    return { root: shown, drawn: root, ...(active ? { name: active.name } : {}) };
  }
  /** A drawing as it stands on this device under its hash, whole and unchanged. */
  async function drawnHere(prefix: string, root: string): Promise<Recipe | undefined> {
    const text = await device.body(prefix + root).catch(() => null);
    return Promise.resolve().then(() => checked(JSON.parse(text ?? "null"))).then(async (r) => await stateRoot(r) === root ? r : undefined).catch(() => undefined);
  }
  /** Any of the kit's ways out, which wait up to a second: what is drawn here is kept as a world of its own first, as with the Forge's own ways out. */
  if (!level) beforeLeaving(async () => {
    const free = () => f.ready && !f.busyDrawing && !f.hydrating;
    for (let n = 0; n < 16 && !free(); n++) await new Promise((r) => setTimeout(r, 50));
    if (f.stream || f.team?.active || f.recipe() === initial || !f.root) return;
    // First the note: it takes no time. A stroke not finished by now stays out, the ones before it are kept already.
    noteWorldLeft(f.prefix, onScreen()!);
    await preserveDraft(who, f.root);
  });
  /** The account's saves, with what this device knows of older versions. */
  /** What this device saved and deleted in the account: one for the visit, so that each is put back once. */
  let ownNote: { owner: string | null; of: SavedHere } | undefined;
  const savedHere = (owner: string | null) => (ownNote?.owner === owner ? ownNote : (ownNote = { owner, of: new SavedHere(near, localPrefix(owner) + "saved-here") })).of;
  /** Deletions that didn't hold, until somebody has said what is to become of the world. */
  let undone: (Crossed | { world: string; how: "back"; versions: number })[] = [];
  const undoneLine = () => { const u = undoneNow(), name = u && undoneRow()!.name; return !u ? "" : u.how === "back" ? backWords(name!, u.versions) : undoneWords(name!, u.how); };
  const undoneNow = () => (who && !main() && !selected ? undone.find((u) => living(rows, marks).some((r) => r.world === u.world)) : undefined);
  const undoneRow = () => living(rows, marks).filter((r) => r.world === undoneNow()?.world).sort((a, b) => b.date - a.date)[0];
  function tellCrossed(cloud: Cloud) {
    for (const c of cloud.crossed.splice(0)) {
      undone = [...undone.filter((u) => u.world !== c.world), c];
      turned();
      const row = living(rows, marks).find((r) => r.world === c.world);
      if (row) say(undoneWords(row.name, c.how));
    }
  }
  /** What another device's list left out goes back in (`Cloud.mend`). `read`: the account's list, as this cloud just had it. */
  async function putBack(cloud: Cloud, read: Entry[]) {
    const owner = who, put = await cloud.mend(read);
    check(owner);
    if (put === read && !cloud.crossed.length) return;
    rows = merge(rows, put);
    await heed(cloud.marks);
    await settle(cloud);
    check(owner);
    tellCrossed(cloud);
    c.add();
  }
  let comparedAt = 0;
  /** Beside everything else, and never in the way of a save. It isn't said when it doesn't work out: the next visit does it. */
  async function compare(cloud = connect(), read?: Entry[]) {
    const owner = who;
    if (!owner || !signed()) return;
    comparedAt = Date.now();
    // A save that somebody has just pressed waits for nothing that can be looked at later.
    const wanted = (cloud.yields = () => !!asking || !!waiting);
    await alone(owner, async () => {
      check(owner);
      if (sending || wanted()) return;
      await putBack(cloud, read ?? await cloud.index());
      if (!wanted()) await nameOthers(cloud);
    }, 0).catch(() => {});
  }
  // Back in this tab: another device may have saved meanwhile.
  document.addEventListener?.("visibilitychange", () => { if (!document.hidden && listed && !busy && !sending && Date.now() - comparedAt > 60_000) void compare(); });
  /** The account's lists this page has opened. Another account begins with none. */
  let openedLists: Lists = new Map();
  function connect() {
    const cloud = new Cloud(signer), name = localPrefix(who) + "kept";
    cloud.device = thisDevice(localStorage, localPrefix(who));
    cloud.signings = new Signings(near, localPrefix(who) + "signed");
    cloud.slow = refusedForNow;
    cloud.lists = openedLists;
    const owner = who;
    cloud.here = savedHere(owner);
    cloud.heard = (list, at) => { if (owner === who) heardList(list, at); };
    cloud.refusals = caring()?.refusals;
    cloud.wrote = () => { if (owner === who) saver.wrote(); };
    // As the last save heard it: a page just opened knows it, too, and lets nothing go in a smaller room.
    if (isFull() > 1) cloud.roomSize = isFull();
    cloud.open = () => new Set([active?.root, f.root, level?.root].filter((r): r is string => !!r));
    try {
      const all: unknown = JSON.parse(near.getItem(name) ?? "[]");
      cloud.kept = (Array.isArray(all) ? all : []).filter((k: Kept) => k && isHex64(k.event) && Number.isSafeInteger(k.at) && (k.name === null || !!title(k.name)));
    } catch {
      /* Only what the account says is known. */
    }
    return cloud;
  }
  /** What the account said about older versions holds here: one that left it stays only where its drawing is on this device. */
  async function settle(cloud: Cloud) {
    const owner = who;
    if (!cloud.older) return;
    older = cloud.older;
    try {
      near.setItem(localPrefix(owner) + "kept", JSON.stringify(older.kept));
    } catch {
      /* The account has them. */
    }
    const was = goneFrom(older), gone = new Set([...rows, ...library().list()].filter((r) => was(r.event)).map((r) => r.event!));
    if (gone.size) {
      const here = new Set(await device.roots(localPrefix(owner)).catch(() => []));
      check(owner);
      rows = released(rows, gone, here);
      await library().release(gone, here).catch(() => {});
    }
    offer(cloud);
  }
  /** What could make room if the owner said yes: too many versions, or, where BitRelay is full, the earlier days. */
  function offer(cloud: Cloud) {
    const all = living(rows, marks), may = older && cloud.device;
    going = may && !older!.agreed ? allThatMayGo(all, older!, cloud.open()) : [];
    earlier = may && isFull() && !smaller() && !earlierMayGo(older, isFull()) ? allThatMayGo(all, older!, cloud.open(), 0) : [];
    if (!offered()) makingRoom = false;
    // Full, and not even an earlier day is left that could go.
    stuck = !!may && isFull() > 0 && !smaller() && !offered() && !older!.free.length && !allThatMayGo(all, older!, cloud.open(), 0).length;
    if (!going.length) roomShare = 0;
    roomTurned();
  }
  /** What there is to say of the room, worked out when it changes: whether something is unsaid is asked with every picture. */
  function roomTurned() {
    roomIs = isFull() ? (offered() || stuck ? "room full" : undefined) : roomAsks() ? "room " + levelOf(roomShare) : undefined;
  }
  /** What the last no was said to, in percent: it holds until the room is clearly fuller. */
  const refused = () => { try { return Number(near.getItem(localPrefix(who) + "room-no")) || 0; } catch { return 0; } };
  /** It asks by itself: how full the room is, or nothing. Once somebody agreed, older versions make room without being asked about. */
  const roomAsks = () => (going.length && !isFull() && levelOf(roomShare) > refused() ? roomShare : 0);
  /** For the line beside the name. */
  function roomNow(): Pick<Standing, "room"> {
    if (!who || !signed()) return {};
    if (isFull()) return offered() || stuck ? { room: { full: offered() ? "go" : "stuck", waits: !!active && !!unsent(who).of(active.world) } } : {};
    return roomAsks() ? { room: { share: roomAsks() } } : {};
  }
  /** After a save: how full the room is by now. What isn't known of the versions there is read once, a few at a time, and remembered. */
  async function weigh(cloud: Cloud, row: Entry) {
    const owner = who, at = localPrefix(owner) + "sizes", sizes = readSizes(near.getItem(at));
    if (cloud.size && row.event) noteSize(sizes, row.event, cloud.size);
    const there = rows.filter((r) => r.event && lacksOf(r) !== "full"), mine = () => owner === who && !waiting && !busy && !f.playing && !measured();
    if (going.length && !isFull()) for (const r of toWeigh(there, sizes).slice(0, f.inXR ? 4 : 12)) {
      const bytes = mine() ? await cloud.sizeOf(r.event!).catch(() => undefined) : undefined;
      if (bytes) noteSize(sizes, r.event!, bytes);
    }
    if (owner !== who) return;
    try { near.setItem(at, writeSizes(sizes, rows)); } catch { /* It is read again after the next save. */ }
    roomShare = going.length ? shareOf(there, sizes, roomFor(!!signer.canRelayPublish)) : 0;
    roomTurned();
    c.add();
  }
  function notNowRoom() {
    notNow = true;
    if (levelOf(roomShare)) try { near.setItem(localPrefix(who) + "room-no", String(levelOf(roomShare))); } catch { roomShare = 0; }
    roomTurned();
    makingRoom = false;
    display();
  }
  /** From the line beside the name to the question itself, or to the worlds one of which could go. */
  function toRoom(asks: boolean) {
    if (f.inXR) c.signal("show:my-worlds"); else f.openWorlds?.();
    reset();
    reviewRoom(asks && offered());
    display();
  }
  const offered = () => going.length > 0 || earlier.length > 0;
  /** BitRelay said at the last save that the account is full there, at so many bytes (1: it didn't say how many). 0: it isn't. This device remembers it. */
  const isFull = () => { try { return Number(near.getItem(localPrefix(who) + "full")) || 0; } catch { return 0; } };
  /** It has less room there than when older versions were allowed to go. One that goes doesn't bring it under its limit then: nobody is asked for one. */
  const smaller = () => lessRoom(older, isFull());
  function heardFull(cloud: Cloud) {
    try {
      if (cloud.bitrelay === "full") near.setItem(localPrefix(who) + "full", String(cloud.roomSize ?? (isFull() || 1)));
      // In the place of an older one there is room in a full account, too: that says nothing.
      else if (!cloud.bitrelay && !cloud.inPlace) near.removeItem(localPrefix(who) + "full");
    } catch {
      /* Asked after the next save, then. */
    }
  }
  let reviewedRoom = "";
  const currentOffer = () => roomOffer(going, !!isFull(), earlier);
  function reviewRoom(open: boolean) {
    makingRoom = open;
    whichShown = false;
    reviewedRoom = open ? currentOffer() : "";
  }
  function makeRoom() {
    if (!makingRoom) return;
    const approved = reviewedRoom;
    if (approved !== currentOffer()) {
      reviewRoom(offered());
      c.say("The list of saves changed. Check it again before making room.");
      display();
      return;
    }
    const asked = new Set(going.map((r) => r.event!));
    const owner = who;
    return run("Making room…", async () => {
      await hold();
      check(owner);
      await alone(owner!, async () => {
        check(owner);
        if (approved !== currentOffer()) throw Error("The saves changed. Open Make room again.");
        const cloud = connect(), n = await cloud.makeRoom(asked, isFull());
        check(owner);
        await settle(cloud);
        check(owner);
        makingRoom = false;
        // One that waits for room can go in their place a little later.
        tries = 0;
        fullUntil.clear();
        goOnSending(320);
        say(n ? plural(n, "older version") + " let go · New saves take their place" : "Older versions make room for new ones from now on");
      });
    });
  }
  function keepVersion(row: Entry, name: string | null) {
    const owner = who;
    return run(name === null ? "Changing…" : "Keeping this version…", async () => {
      await hold();
      check(owner);
      await alone(owner!, async () => {
        check(owner);
        const cloud = connect();
        await cloud.keep(row.event!, name);
        check(owner);
        await settle(cloud);
        say(name === null ? "It makes room like any other version now" : "Kept as “" + name + "”");
      });
    });
  }
  // What another device deleted or brought back holds here too, and is kept for when the account can't be reached.
  async function heed(news: Mark[]) {
    marks = mergeMarks(marks, news);
    await library().mark(...news).catch(() => {});
  }
  /** The versions the question before a deletion was about. `again`: others came in, and it was asked once more. */
  let about = { rows: [] as Entry[], again: false, previous: -1 };
  const askAbout = (world: string, again = false) => {
    about = { rows: rows.filter(r => r.world === world), again, previous: marks.find(m => m.world === world)?.at ?? -1 };
  };
  // Unlike a cache of a confirmed account decision, this write is the
  // only record. Leave the question or Undo available if it fails.
  async function decideHere(mark: Mark, previous: number, confirmed?: Entry[]) {
    const lib = library();
    let kept: boolean;
    try {
      kept = await lib.decideHere(mark, previous, confirmed);
    } catch {
      throw Error("This device couldn't keep the change. Free some space and try again.");
    }
    check(lib.who);
    if (!kept) rows = merge(rows, lib.list());
    marks = mergeMarks(marks, lib.marks());
    return kept;
  }
  function remove() {
    const row = selected!, question = about;
    return run("Deleting " + labels.name(row) + "…", async () => {
      await hold();
      const owner = who, at = Math.max(Date.now(), ...rows.filter((r) => r.world === row.world).map((r) => r.date));
      let own = false;
      // One whose first save is on its way may be in the account by now.
      const begun = signed() && !!unsent(owner!).of(row.world) && (await new Cloud(signer).index().catch(() => [])).some((r) => r.world === row.world);
      check(owner);
      if (begun || rows.some((r) => r.world === row.world && r.event)) {
        if (!signed()) throw Error("Sign in first. This world is in your account too.");
        const cloud = connect();
        let remote: Entry[];
        try {
          remote = await cloud.remove(row.world, question.rows);
        } catch (e) {
          if (!(e instanceof Changed)) throw e;
          check(owner);
          rows = merge(rows, e.rows);
          askAbout(row.world, true);
          removing = true;
          return say(deleteAgain(labels.name(row)));
        }
        check(owner);
        own = true;
        older = cloud.older ?? older;
        rows = merge(rows, remote);
        await heed(cloud.marks);
        if (cloud.crossed.length) {
          check(owner);
          reset();
          return tellCrossed(cloud);
        }
      } else {
        const mark = { world: row.world, at: Math.max(at, question.previous + 1), name: row.name };
        // Their folder has it: the account's list says so to their other devices, before it goes here.
        if (streamed.open && signed() && rows.some((r) => r.world === row.world && isFiled(r))) {
          await connect().decide(mark);
          check(owner);
          own = true;
          await library().mark(mark);
          marks = mergeMarks(marks, [mark]);
        } else if (!await decideHere(mark, question.previous, question.rows)) {
          askAbout(row.world, true);
          removing = true;
          return say(deleteAgain(labels.name(row), true));
        }
      }
      check(owner);
      if (owner) unsent(owner).drop(row.world, true);
      if (streamed.open && owner) void new Outbox(() => signer.own, files, device, owner).forget(row.world);
      undone = undone.filter((u) => u.world !== row.world);
      // What is on screen stays, and is a new world from here on.
      wasOpen = active?.world === row.world ? active : undefined;
      if (wasOpen) active = undefined;
      reset();
      justGone = row.world;
      say(labels.name(row) + " was deleted." + (own ? " You can bring it back for " + BACK_DAYS + " days." : " You can bring it back."));
    });
  }
  /** Deleted a moment ago on this page: the way back stands right there, not only among the deleted worlds. */
  let justGone = "";
  /** The one of them that was on screen. It is still there, and Undo makes it that world again. */
  let wasOpen: Entry | undefined;
  const goneNow = () => (justGone ? binned().find((m) => m.world === justGone) : undefined);
  const deletedName = (mark?: Mark) => mark ? labels.name({world: mark.world, name: mark.name ?? "World"}) : "it";
  function bringBack(mark: Mark) {
    return run("Bringing back " + deletedName(mark) + "…", async () => {
      await hold();
      const owner = who;
      const own = rows.filter((r) => r.world === mark.world);
      let inAccount = own.some((r) => r.event);
      if (streamed.open && signed() && !inAccount && library().list().some((r) => r.world === mark.world && isFiled(r))) {
        const back = { world: mark.world, at: Math.max(Date.now(), mark.at + 1), name: null };
        await connect().decide(back);
        check(owner);
        await heed([back]);
        inAccount = true;
      } else if (signed()) {
        const cloud = connect();
        await cloud.index();
        inAccount ||= cloud.marks.some((m) => m.world === mark.world);
        if (inAccount) {
          const remote = await cloud.restore(mark.world);
          check(owner);
          rows = merge(rows, remote);
          await heed(cloud.marks);
        }
      } else if (inAccount) throw Error("Sign in first. This world is in your account.");
      if (!inAccount && !await decideHere({world: mark.world, at: Math.max(Date.now(), mark.at + 1), name: null}, mark.at))
        return say("This world changed in another tab. Check My Worlds again.");
      check(owner);
      if (wasOpen?.world === mark.world && !active) active = rows.find((r) => key(r) === key(wasOpen!)) ?? wasOpen;
      wasOpen = undefined;
      reset();
      say(deletedName(mark) + " is back in My Worlds");
    });
  }
  // "going" while the look for missing worlds runs, "stop" once it was asked to end.
  let looking: "" | "going" | "stop" = "";
  // Where the last look ended, when there is more to look at.
  let further: { who: string | null; look: Look } | undefined;
  const lookForMissing = (on: boolean) => run("Looking through your saves…", async () => {
    const owner = who, cloud = connect(), from = on && further?.who === owner ? further.look : undefined;
    looking = "going";
    let last = 0;
    try {
      const got = await cloud.lookForMissing((looked, found) => {
        if (Date.now() - last < 250) return;
        last = Date.now();
        status = "Looked at " + plural(looked, "save") + (found ? " · " + plural(found, "world") + " found" : "") + "…";
        c.add();
      }, () => looking === "stop", from);
      check(owner);
      further = got.next && { who: owner, look: got.next };
      rows = merge(rows, got.rows);
      await heed(cloud.marks);
      check(owner);
      void findDrafts(owner);
      say(lookedWords(got));
    } finally {
      looking = "";
    }
  });
  /** When they pressed to sign in so that the world on screen is kept. Whoever signs in much later meant something else. */
  let saveOnceIn = 0;
  const refreshNow = async () => {
    await run(CHECKING, refresh);
    if (arriving && !busy && who && who===account(signer)) {
      const wanted=requestedLevel(), until=Date.now()+15000;
      arriving=false;
      if(!f.ready)await whenFree(()=>f.ready&&!busy,()=>Date.now()<until&&f.recipe()===initial&&wanted?.owner===who,()=>false,100);
      const row=wanted?.owner===who ? levelTarget(living(rows,marks),wanted) : undefined;
      if (!f.ready || busy || !row || f.recipe()!==initial || f.unfinished || f.team?.active) {
        say("Your world or account changed. Choose the latest version in My Worlds.");
        kit.editMenu?.("my-worlds");
        return;
      }
      await load(async()=>{
        const doc=await complete(row,await retrieve(row));
        if(f.recipe()!==initial || f.unfinished || f.team?.active)throw Error("Finish your drawing first.");
        return doc;
      });
      if(active?.world!==row.world)kit.editMenu?.("my-worlds");
      return;
    }
    if (saveOnceIn && signed() && !busy) {
      const meant = Date.now() - saveOnceIn < 10 * 60_000;
      saveOnceIn = 0;
      if (meant && whereKept()?.presses.includes("save") && !f.stream) await save();
    }
    if (!reviewAfterLogin || !signed() || busy) return;
    const root = reviewAfterLogin;
    reviewAfterLogin = undefined;
    if (f.root !== root || !f.ready) return say("Your world changed. Choose Share again to review it.");
    reset();
    c.run("fg-share");
  };
  /** For what nobody has named yet. */
  const unnamed = () => dayName(f.begun ?? Date.now(), (name) => rows.some((r) => r.name === name));
  /** `into`: the world a copy goes to, instead of one of its own. */
  function snapshot(name?: string, into?: string): Document {
    if (f.team?.blocked) throw Error("Wait for the host to confirm changes.");
    // What a builder has just put in is theirs, also in a version made before the device wrote it down.
    f.tellBuilt?.();
    const { root, recipe, thumb } = f.snapshot();
    const copy = name !== undefined;
    // Nothing is saved over newer changes: what was drawn here becomes a world of its own.
    const apart = isShut() && root !== active!.root;
    const label = copy
      ? title(name)
      : apart ? title(Array.from(active!.name).slice(0, 29).join("") + " copy") : active?.name || openGuest?.name || (level && level.root === root ? level.name + " copy" : unnamed());
    if (!label) throw Error("Enter a name for your copy.");
    const world = into ?? ((!copy && !apart && active?.world) || id()), made = namesOf(recipe, world);
    return {
      recipe,
      ...(made ? { made } : {}),
      info: {
        root,
        name: label,
        date: Date.now(),
        thumb,
        seed: recipe.seed,
        count: recipe.edits.length,
        world,
        parent: copy ? root : apart ? active!.root : active?.event ? active.root : (active?.parent ?? null),
      },
    };
  }
  /**
   * The table for what is saved now, in a world that came with one. The names never keep a world from being saved. A copy is
   * a world of its own: its table has its name and comes from no version, and its pieces keep their numbers.
   */
  function namesOf(recipe: Recipe, world: string) {
    if (streamed.open) return tableNow(recipe, world);
    try {
      return lasting && (active?.world ?? lasting.world) === lasting.world ? lasting.names.table(recipe, world) : undefined;
    } catch (e) {
      console.warn("Forge: this world is saved without its names.", e);
    }
  }
  const namesHere = () => (lasting && (active?.world ?? lasting.world) === lasting.world ? lasting : undefined);
  /** Whether the open world gets its first names with its next save. */
  const nameless = () => !namesHere() && (!active || (!!began?.plain && began.world === active.world));
  /**
   * Before its first save nothing in a world is an edit, and that save names all there is. So that it says who made what, a world
   * that an agent builds in is followed from change to change from then on. What was there before is the person's.
   */
  function goesUnnamed(r: Recipe, by?: Author) {
    if (!streamed.open || f.stream || !nameless() || (f.team?.active && !f.team.hosting)) return;
    if (!firstNames || firstNames.began !== began) firstNames = { began };
    const it = firstNames;
    try {
      if (by && !it.names) {
        it.names = Lasting.begin(began?.recipe ?? initial, YOU, active?.world);
        if (it.at) it.names.goes(it.at);
      }
      it.names?.goes(r, by);
    } catch (e) {
      console.warn("Forge: who made what couldn't be told here.", e);
      it.names = undefined;
    }
    it.at = r;
  }
  /**
   * The same once edits are written. A world without names gets them here, if it was changed on this visit: all of that is one
   * edit, so the first table says that there are some. Whether it has none is known, or nothing is said: before it goes to
   * the account it is looked up there (`withTable`). A table that can't be made stops the save: without it the edits beside
   * this world would belong to no version. They stay on this device, with the drawing.
   */
  function tableNow(recipe: Recipe, world: string): Made | undefined {
    const known = namesHere();
    if (!known && !nameless()) return;
    try {
      const names = known?.names ?? (firstNames?.began === began ? firstNames?.names : undefined) ?? Lasting.begin(began?.recipe ?? initial, YOU, active?.world), made = writer.table(names, recipe, world);
      if (made) lasting = known ?? { world: active?.world ?? world, names };
      return made;
    } catch (e) {
      console.warn("Forge: this world's names couldn't be told, so it isn't saved.", e);
      throw Error("Device save failed. Download a world copy.");
    }
  }
  async function keep(doc: Document) {
    const lib = library(), names = doc.made && lasting?.names, on = names && await stampOf(doc.recipe, doc.made);
    // Before the device has it: without room there the version still goes to the account.
    if (names) names.saved(on!, doc.recipe, doc.made!);
    await lib.put(doc.info, doc.recipe,true,doc.made);
    if (doc.made && lasting) lasting.world = doc.info.world;
    check(lib.who);
    // The next edits stand on this one. Until it was kept they stood on the one before.
    if (names) writer.goOn(names, lib.who, doc.info.world, on!, doc.made);
    else if (!active || (began?.plain && began.world === active.world)) began = { recipe: doc.recipe, world: doc.info.world, plain: true };
    images.forget(doc.info.root);
    f.prefix = lib.prefix;
    rows = merge(rows, lib.list());
    active = rows.find((r) => key(r) === key(doc.info))!;
    f.begun = undefined;
  }
  /** This device had no room for it. It is what is on screen all the same: the next save goes on from it, instead of beginning another world. */
  function unkeptHere(doc: Document) {
    if (doc.made && lasting) lasting.world = doc.info.world;
    active = doc.info;
    madeHere.add(doc.info.root);
    f.begun = undefined;
  }
  /** The versions this one takes the place of, that the account never confirmed. */
  function takesPlaceOf(doc: Document): string[] {
    const over = doc.info.world === active?.world ? unconfirmed(living(rows, marks), active) : [];
    // They chose this one, and it goes over the other device's: from here on that one is in its past.
    const pair = pairOf(doc.info.world);
    if (pair?.over && doc.info.world === active?.world && rows.find((r) => r.world === pair.world && r.event)?.root === pair.over) {
      over.push(pair.over);
      if (doc.info.root !== pair.over) doc.info.parent = pair.over;
    }
    // The one before had no room on this device either, so it stands on no list.
    if (doc.info.world === active?.world && !active.event && !over.includes(active.root)) over.unshift(active.root);
    return over;
  }
  /** `byItself`: nobody pressed Save for it, so it never brings back what was deleted meanwhile without asking. */
  function save(name?: string, brought = false, byItself = false): Promise<void> | void {
    if(f.stream)return fullCopy(name);
    if (openGuest && who && name === undefined && !brought) return saveGuest();
    return run("Saving on this device…", async () => {
      check(who);
      if (name === undefined && isShut()) throw Error(shut.get(active!.world));
      const doc = snapshot(name ?? (f.team?.active && !f.team.hosting ? "Co-op copy" : undefined)), fresh = !active;
      const owner = who, over = takesPlaceOf(doc);
      cuts.set(versionOf(doc.info), Date.now());
      let localSaved=true;
      try{await keep(doc)}catch(e){
        check(owner);
        if(!owner)throw Error("Device save failed. Download a world copy or sign in for account saves.");
        localSaved=false;
        unkeptHere(doc);
      }
      // Saved although it was deleted elsewhere: this press undoes that, also where the other device's clock is ahead of this one's.
      const gone = !byItself && marks.find((m) => m.world === doc.info.world && m.name !== null && m.at >= doc.info.date);
      if (gone) await heed([{ world: gone.world, at: gone.at + 1, name: null }]);
      check(owner);
      reset();
      if (!who) return say("Saved. " + ONLY_HERE + " Sign in for account saves." + (unsure.has(doc.info.world) ? " " + unsure.get(doc.info.world) : ""));
      const { event: _, address: __, ...info } = doc.info as Entry, next = { info, over };
      if (localSaved) noRoom.delete(info.root); else noRoom.add(info.root);
      inHand.set(info.root, doc);
      if (!byItself) pressedNow(info);
      note(next);
      await near.done;
      check(owner);
      tries = 0;
      held = false;
      presses++;
      toldOf.delete(versionOf(info));
      if (streamed.open) {
        stops.delete(info.world);
        if (!byItself) madeItself(info, false);
        if (fresh) saver.named(info.world);
      }
      const unread = unsure.get(info.world) === UNREAD ? " " + UNREAD : "";
      if (sending || unread) say((sending ? nextWords(info.root) : safeHere(info.root) + savingWords(info.name)) + unread);
      else sayGoing(info);
      waiting = next;
    }).then(() => { if (!sending && waiting) void sendNext(who!); });
  }
  // Saves go to the account while building goes on, one after the other. What the account hasn't confirmed goes on by
  // itself: a while after it stopped, and on the next visit.
  const unsent = (owner: string) => new Unsent(near,
    localPrefix(owner) + "sending");
  /** Versions on their way, by root, those of them this device had no room for, and those it couldn't note down: they go on only while this page is open. */
  const inHand = new Map<string, Document>(), noRoom = new Set<string>(), unnoted = new Set<string>(), gaps = [15, 45, 120, 300];
  let tries = 0, nextTry: ReturnType<typeof setTimeout> | undefined;
  /** The save that is going to the account now, and how it stands. */
  /** Worlds whose last save waits for a press, and why. */
  const failed = new Map<string, string>();
  let sending: { world: string; root: string; name: string; part: number; moved: number; cloud: Cloud; done: Promise<void> } | undefined, sendingNow = "";
  /**
   * BitLogin gave no signature. No world that waits asks again until the person saves something, presses "Save it to your
   * account", signs in again or opens the Forge the next time. `presses`: one made while another save was on its way
   * still has its own try.
   */
  let held = false, presses = 0;
  const heldBack = () => held ? Math.max(unsent(who!).all().length, waiting ? 1 : 0) : 0;
  /** What a message said about a save that waits: not again at every try. */
  const toldOf = new Map<string, string>();
  /** The one that was just saved, for a browser that can't note it down. */
  let waiting: Wanted | undefined;
  function note(next: Wanted) {
    if (unsent(who!).want(next, sending?.world === next.info.world ? sending.root : undefined)) unnoted.delete(next.info.root);
    else unnoted.add(next.info.root);
  }
  // Saving by itself. Nothing below does anything while `streamed.open` is false.
  /** A version that is being made, or a record on its way, without a press. */
  let versioning: Promise<void> | undefined, recording: Promise<unknown> | undefined;
  /** Their own folder can take this account's worlds. */
  const intoFiles = () => streamed.open && files.here;
  /** No answer. Without a connection the browser knows why. */
  const unheard = (): Stop => ({ is: globalThis.navigator?.onLine === false ? "offline" : "silent" });
  /** How it is with the world on screen. Nothing: it isn't theirs to save, or somebody has to choose or press first. */
  function byItself(): Here | undefined {
    if (!streamed.open || !who || !signed() || held || shutIn || f.stream || openGuest || isTestMap(f.performanceSample?.test) || f.team?.active || isShut()) return;
    // Without the folder only what they said yes to goes by itself.
    if (!files.here && (savingTest.who || !saidOf().yes)) return;
    const row = active, folder = files.here, now = { folder, large: folder && files.large, walked: f.playing || f.inXR, ...(files.today ? { today: files.today } : {}) };
    if (!row) return { ...now, world: "", based: false, unsaved: true, going: !!sending || !!waiting };
    // An older version, or one beside a newer one of another device: looking at it, or trying something, changes nothing for the
    // others. Deleted elsewhere: they are asked, and nothing comes back meanwhile.
    const newer = newerElsewhere(), settled = pairOf(row.world);
    if (!isNewest(row) || twoNow() || (newer && !(settled?.chose && newer.root === settled.there)) || since().some(([w]) => w === row.world)) return;
    const going = sending?.world === row.world || waiting?.info.world === row.world || !!unsent(who).of(row.world);
    return { ...now, world: row.world, based: !!writer.on(who, row.world) && shownThere(row), unsaved: !rows.some((r) => r.world === row.world && (r.event || isFiled(r))), going };
  }
  /** The version that is open, with its names, as this device keeps it. */
  async function versionHere(world: string) {
    const row = active, doc = row?.world === world ? await library().get(row).catch(() => null) : null;
    return doc && active === row ? { row: row!, doc } : undefined;
  }
  /** The edits since the version, into their place in the account. */
  async function sendRecord(world: string) {
    const owner = who!, on = writer.on(owner, world);
    if (busy || sending || waiting || !calm() || !on || active?.world !== world) return;
    const sent: { is?: Awaited<ReturnType<Cloud["keepEdits"]>> } = {}, work = alone(owner, async () => {
      const at = await versionHere(world);
      if (!at?.doc.made || await stampOf(at.doc.recipe, at.doc.made) !== on) return;
      const edits = inOrder(await deviceEdits(owner, world, at.doc.made), [...writer.unkept]);
      check(owner);
      const cloud = connect();
      cloud.asksOnce = true;
      sent.is = await cloud.keepEdits(world, on, at.doc.made, edits);
    }, 0);
    recording = work.catch(() => {});
    try {
      await work;
      check(owner);
      if (sent.is?.fits) stops.delete(world);
      if (sent.is?.others) void lookAgain(world);
      return sent.is;
    } catch (e) {
      check(owner);
      if (e instanceof Unsigned) {
        // No answer, or a no: it isn't asked again until somebody presses.
        held = true;
      } else if (e instanceof Newer || e instanceof NewerForm) {
        void lookAgain(world);
        throw new Late("Another device has something newer.", Date.now() + PACE.version);
      } else if (e instanceof Late && !(e instanceof Today && files.here)) stops.set(world, e.after ? { is: "later", at: e.after } : unheard());
      throw e;
    } finally {
      recording = undefined;
    }
  }
  async function recordHolds(world: string, upTo: Record<string, number>) {
    const slot = await new Cloud(signer).edits(world), has = slot?.upTo ?? {};
    // A later version may have them all: then the record is another one, and nothing is missing.
    if (slot && !covers(upTo, has)) void lookAgain(world);
    return covers(has, upTo) || active?.world !== world;
  }
  /** Another device left something for the open world: it comes in as at the opening, once nobody has anything in hand. */
  async function lookAgain(world: string) {
    // What this device couldn't keep is on screen alone: nothing opens over that.
    if (f.unwritten || writer.unkept.length || !lasting) return;
    const at = await versionHere(world);
    if (!at || !lasting || (f.unfinished && !f.waitsAside)) return;
    f.tellBuilt?.();
    const recipe = f.world();
    await lookAfter(at.row, at.doc, { recipe, made: lasting.names.table(recipe) });
  }
  /** What is on screen becomes a version on this device, as with a press on Save, and goes on its way. No message, no window, and no menu that closes. */
  async function makeVersion(world: string): Promise<boolean> {
    const owner = who!, ready = () => !busy && !sending && !waiting && calm() && !f.hydrating && (!f.unfinished || !!f.waitsAside) && !f.placing && !f.team?.blocked;
    if (!ready() || (active?.world ?? "") !== world) return false;
    let done!: () => void;
    versioning = new Promise<void>((yes) => (done = yes));
    busy = true;
    try {
      const doc = snapshot(), cut = Date.now(), over = takesPlaceOf(doc);
      try { await keep(doc); } catch { check(owner); unkeptHere(doc); noRoom.add(doc.info.root); }
      check(owner);
      const { event: _, address: __, ...info } = doc.info as Entry, next = { info, over };
      if (!world) saver.named(info.world);
      cuts.set(versionOf(info), cut);
      madeItself(info);
      inHand.set(info.root, doc);
      note(next);
      await near.done;
      check(owner);
      tries = 0;
      waiting = next;
    } finally {
      busy = false;
      versioning = undefined;
      done();
      if (owner === who) display();
      if (pendingRefresh) { pendingRefresh = false; void refreshNow(); }
    }
    void sendNext(owner);
    return true;
  }
  /** The versions nobody pressed for, by world, the latest first. `itself` false: somebody did, for this one. */
  const madeAt = () => localPrefix(who) + "made-itself";
  function madeItself({ world, root }: Pick<Entry, "world" | "root">, itself = true): string[] {
    const all = readStayed(near.getItem(madeAt()), 512).filter(([w, r]) => w !== world || r !== root), now: Stayed[] = itself ? [[world, root], ...all] : all;
    try { near.setItem(madeAt(), JSON.stringify(now.slice(0, 512))); } catch { /* They stay on the list, then. */ }
    return now.flatMap(([w, r]) => (w === world ? [r] : []));
  }
  /** My Worlds doesn't fill with what saved itself: the eight latest of a world stay on this device's list, and the folder has the others. */
  async function thinOut({ world, root }: Entry) {
    const open = new Set([root, active?.root, f.root, together]), had = readStayed(near.getItem(madeAt()), 512).flatMap(([w, r]) => (w === world ? [r] : []));
    const goes = new Set(had.slice(8).filter((r) => !open.has(r) && inFolder().has.has(world + r)));
    if (!goes.size) return;
    await library().letGo(world, goes);
    rows = rows.filter((r) => r.world !== world || r.event || !goes.has(r.root));
  }
  /** What they said to "Let it save by itself?" on this device: a no to BitLogin's question, a yes where there is no folder, and the worlds with a "Not now". */
  let saidRead: { of: string | null; at: string; looked: number; no?: 1; yes?: 1; not: string[] } | undefined, drawingNot = false;
  function saidOf() {
    // Asked with every picture: the storage is read again after a while, for what another page heard.
    const at = localPrefix(who) + "self-said", looked = Date.now();
    if (saidRead?.at === at && looked - saidRead.looked < 2000) return saidRead;
    const of = near.getItem(at);
    if (saidRead?.of === of && saidRead.at === at) { saidRead.looked = looked; return saidRead; }
    let all: { no?: 1; yes?: 1; not?: unknown } = {};
    try { all = JSON.parse(of ?? "{}") ?? {}; } catch { /* Asked again, then. */ }
    return (saidRead = { of, at, looked, ...(all.no ? { no: 1 } : {}), ...(all.yes ? { yes: 1 } : {}), not: Array.isArray(all.not) ? all.not.filter((w): w is string => typeof w === "string") : [] });
  }
  function sayOf(change: { no?: 1; yes?: 1; not?: string[] }) {
    const { no, yes, not } = { ...saidOf(), ...change };
    try { near.setItem(localPrefix(who) + "self-said", JSON.stringify({ no, yes, not: not.slice(-256) })); } catch { /* Asked again, then. */ }
    saidRead = undefined;
    c.add();
  }
  /** Whether this world could save by itself once they say so, and how they can. */
  function askable(): "now" | "phone" | "later" | undefined {
    if (!streamed.open || !who || !signed() || files.here || saidOf().yes || held || shutIn || f.stream || openGuest || isTestMap(f.performanceSample?.test) || f.team?.active || isShut() || (active && !isNewest(active))) return;
    const own = signer.own;
    return own && !own.canAsk ? "phone" : saidOf().no || (active ? saidOf().not.includes(active.world) : drawingNot) ? "later" : "now";
  }
  function notThisWorld() {
    if (active) sayOf({ not: [...saidOf().not, active.world] }); else { drawingNot = true; c.add(); }
  }
  /** "Save by itself". BitLogin's question opens in the press itself, or a browser holds it back. After a yes this world goes up at once. */
  function saveItself() {
    const owner = who, own = signer.own;
    if (!own) { sayOf({ yes: 1 }); return void soon(() => save()); }
    void own.ask().then((got) => {
      if (owner !== who) return;
      if (got.is === "done") { c.add(); return void soon(() => save()); }
      if (got.is === "refused" && got.why === "not-allowed") { sayOf({ no: 1 }); return c.say("Nothing goes by itself. Save works as before."); }
      c.say((got.is === "refused" && got.words) || "Nobody answered BitLogin's question. Press Save by itself to be asked again.");
    }, () => c.say("BitLogin's question couldn't be shown. Try again in a moment."));
  }
  /** What another device built, put together with what was built here: what was on screen before that, by world, until the opening. */
  const joins = new Map<string, Recipe>();
  let joined: { world: string; root: string; before: Recipe; until: number } | undefined;
  const joinedNow = () => (joined && active?.world === joined.world && f.root === joined.root && Date.now() < joined.until ? joined : undefined);
  /** What somebody else did in the open world on this visit. For `NEW_FOR` the small line under the name says whose it is. */
  const NEW_FOR = 120_000;
  type Names = NonNullable<typeof lasting>["names"];
  let came: { at: Recipe; names: Names; turn: number; back: Back | undefined; work?: ReturnType<Names["looking"]> } | undefined, cameAt = 0;
  /** What can go back, looked up once for each world. In a large one that goes on between the pictures, and until then the answer from before stands. */
  function goesNow(): Back | undefined {
    const names = lasting!.names, at = f.world(), was = came?.names === names ? came.back : undefined;
    if (f.busyDrawing || (came?.at === at && came.names === names && came.turn === names.turn)) return was;
    const it = came = { at, names, turn: names.turn, back: was, work: names.looking(at) };
    lookOn(it, true);
    return it.back;
  }
  function lookOn(it: NonNullable<typeof came>, asked = false) {
    const end = performance.now() + 2;
    do {
      const got = it.work!.next();
      if (!got.done) continue;
      it.work = undefined;
      it.back = got.value;
      if (!asked) c.add();
      return;
    } while (performance.now() < end);
    setTimeout(() => { if (came === it) lookOn(it); }, 8);
  }
  function cameIn(): (Back & { new?: boolean }) | undefined {
    if (!lasting || !active || lasting.world !== active.world) return;
    // While some of it waits at their feet, that has its own line. In a game and in a room the drawing can't be exchanged.
    if (f.holds || f.playing || f.team?.active) return;
    const back = goesNow();
    if (!back || (back.is === "older" && rows.filter((r) => r.world === active!.world).length < 2)) return;
    return Date.now() - cameAt < NEW_FOR ? { ...back, new: true } : back;
  }
  /** One step of the person's own: their Undo brings it back. */
  async function takeBack() {
    const names = lasting?.names, back = f.holds ? undefined : names?.back(f.world());
    came = undefined;
    if (back?.is === "older") c.say(takeBackWords(back));
    if (!names || back?.is !== "goes") return void c.add();
    if (!(await takeOut(f, names.without(back), back))) return;
    came = undefined;
    cameAt = 0;
    say("Taken back what " + whose(back.who) + " did." + (back.stay ? " " + back.stay + (back.stay === 1 ? " change stays." : " changes stay.") : "") + " Undo brings it back.");
  }
  /** What can't go by itself any more is in the versions from before. */
  function versionsBefore() {
    if (!active) return;
    if (f.inXR) c.signal("show:my-worlds"); else f.openWorlds?.();
    reset();
    history = active.world;
    display();
  }
  /** Undo: this world is as it was here, as a change of its own that can be undone, too. The one put together stays among its earlier versions. */
  async function undoJoined() {
    const it = joinedNow(), row = active, names = lasting?.names;
    if (!it || !row) return;
    const owner = who, recipe = f.world(), { event: _, address: __, ...info } = row;
    await library().put({ ...info, root: it.root, date: row.date - 1, parent: row.parent, count: recipe.edits.length }, recipe, false, names?.table(recipe));
    check(owner);
    rows = merge(rows, local());
    if (joinedNow() !== it || !await f.exchange(it.before)) return;
    joined = undefined;
    c.say("As it was on this device. The one put together is in My Worlds, " + row.name + ", Earlier versions.");
  }
  /** They asked for it, and it isn't open: it is offered again, and looked up anew at the next press. */
  function offerAgain(world: string) {
    if (arrived?.world !== world || !arrived.show) return;
    arrived.show = false;
    arrived.root = undefined;
    c.add();
  }
  /** Another device's newest waits for a press or for free hands. */
  let arrived: { world: string; root?: string | null; show?: boolean; later?: boolean; told?: boolean } | undefined;
  /** Versions somebody wants to keep, and what they are called. */
  const naming = new Map<string, string>();
  /** "Name this version": it gets a name in their files, and never makes room for others. */
  async function keepThis() {
    const row = active, root = f.root;
    if (!row || !intoFiles()) return save();
    const name = fromName(row.name, Date.now());
    if (row.root === root && isFiled(row)) return run("Naming this version…", async () => { await nameFile(row, name); });
    await save();
    if (active?.world === row.world && active.root === root) naming.set(versionOf(active), name);
  }
  async function nameFile(row: Pick<Entry, "world" | "root">, name: string) {
    const owner = who, sha256 = inFolder().all.find(([w, r]) => w === row.world && r === row.root)?.[2], own = signer.own;
    const file = sha256 && await files.idOf(row.world, sha256), got = file && own?.allowed ? await own.rename(file, name) : undefined;
    check(owner);
    if (got?.is !== "done") throw Error("This version is saved, but it couldn't be given a name. Try again in a moment.");
    madeItself(row, false);
    say("Named “" + name + "”. " + NAMED_STAY);
  }
  /** A version into their own folder. Nothing: it goes the usual way. */
  async function intoFolder(cloud: Cloud, doc: Document, over: string[]): Promise<{ row: Entry; unkept: string; remote: Entry[]; filed: true } | undefined> {
    const owner = who!, { info, recipe, made } = doc, { world, root } = info, wait = (stop: Stop, after: number) => new Waits(stop, after, f.inXR);
    if (!intoFiles() || !made) return;
    check(owner);
    // The account's list says what was deleted elsewhere, and whether an older page saved this world its own way meanwhile.
    const remote = await cloud.index();
    check(owner);
    rows = merge(rows, remote);
    await heed(cloud.marks);
    check(owner);
    // The last word on this world is that it was deleted, and no version came after that: a later clock on this one doesn't undo it.
    const last = mergeMarks(marks, cloud.marks).find((m) => m.world === world), later = Math.max(0, ...remote.filter((r) => r.world === world).map((r) => r.date), ...inFolder().all.filter(([w]) => w === world).map((v) => v[3]));
    const gone = last && last.name !== null && last.at >= later ? last : undefined;
    if (gone) {
      if (!mayUndo(info as Entry, gone.at, false)) throw new Since(gone.at);
      const back = { world, at: gone.at + 1, name: null };
      await cloud.decide(back);
      await heed([back]);
    }
    const top = remote.filter((r) => r.world === world).reduce<Entry | undefined>((a, b) => (a && a.date >= b.date ? a : b), undefined), known = top && [root, info.parent, ...over].includes(top.root);
    if (top && !known && !library().list().some((r) => key(r) === key(top))) throw new Newer("Another device saved a newer version. Open it first.");
    const edits = inOrder(await deviceEdits(owner, world), [...writer.unkept]);
    check(owner);
    const got = await new Outbox(() => signer.own, files, device, owner).send({ world, recipe, made, edits, info: { name: info.name, date: info.date, thumb: info.thumb, parent: info.parent }, also: [info.parent, ...over].filter((r): r is string => !!r) });
    check(owner);
    switch (got.is) {
      case "no": case "large": return;
      case "shut": throw new Stuck(new NewerForm().message);
      case "newer": throw new Behind("Another device saved a newer version.");
      case "full": throw wait({ is: "full" }, Date.now() + 3600_000);
      case "wait": {
        const at = got.after ?? (got.why === "today" ? dayEnds(Date.now()) : Date.now() + gaps[Math.min(tries, gaps.length - 1)]! * 1000);
        throw wait(got.why === "silent" ? unheard() : { is: "later", at }, at);
      }
    }
    // Read back from there, and it is this very version: only now anything here may go.
    noteFiled({ info: info as Entry, front: got.front });
    filedAt.set(world, got.front.at);
    filedApart.delete(world);
    if (library().has(info as Entry)) await dropEdits(owner, world, made).catch(() => {});
    check(owner);
    outOfTab();
    unsure.delete(world);
    inHand.delete(root);
    rows = merge(rows, local());
    const row = rows.find((r) => r.world === world && r.root === root) ?? (info as Entry);
    await thinOut(row).catch(() => {});
    check(owner);
    return { row, unkept: "", remote, filed: true };
  }
  /** Before something else writes to the account: the save under way stops where it is, and goes on afterwards. */
  async function hold() {
    // One that is next in line begins first, and stops at once.
    const until = Date.now() + 15_000;
    await whenFree(() => !asking, () => Date.now() < until, () => false, 50);
    sending?.cloud.stop();
    await sending?.done;
    await recording;
  }
  /**
   * Two pages of one browser share what is unfinished, and which places are in use: only one at a time writes a world to the
   * account. `wait`: how long for the other one, in ms; 0 asks once. Whether it ran.
   */
  async function alone(owner: string, work: () => Promise<unknown>, wait = 15_000): Promise<boolean> {
    if (!navigator.locks) return await work(), true;
    let ran = false;
    const mine = async (lock: Lock | null) => { if (lock) ran = true, await work(); };
    await navigator.locks.request("forge-account:" + owner, wait ? { signal: AbortSignal.timeout(wait) } : { ifAvailable: true }, mine).catch((e) => {
      if (ran || !wait) throw e;
      throw Error("Another page of the Forge is saving. Try again when it has finished.");
    });
    return ran;
  }
  const LESS_ROOM = "Saved on your other relays, but not on BitRelay: your room there is smaller than before.";
  /** What helps when there is no room: letting older versions go, or some of those kept by hand. */
  const roomHint = (cloud?: Cloud) => offered() ? " My Worlds → Make room." : stuck ? " " + NONE_CAN_GO : cloud?.inVain ? " Letting older versions go hasn't made enough room there yet." : cloud?.madeWay ? " The next one takes the place of an older one." : older?.agreed && older.kept.filter((k) => k.name !== null).length >= 5 ? " The versions you named take room too." : older?.earlier ? " Each world keeps its newest versions." : "";
  /** Only this page has it: closed, and it's gone. */
  const needsPage = (root: string) => noRoom.has(root) || near.lost || unnoted.has(root);
  const safeHere = (root: string) => (noRoom.has(root) ? "Keep this page open, this device is full. " : (near.lost || unnoted.has(root)) ? "Keep this page open until it's saved. " : "Kept on this device. ");
  /** Always with the name: the world that is being saved needn't be the one on screen. */
  const savingWords = (name: string) => "Saving " + name + " to your account…";
  /** Where a world of theirs is, in the words of the bar. The one on screen may have changes no version has yet. */
  const placeOf = (r: Entry): Where => sending?.world === r.world ? "going" : shownThere(r) ? "there" : "here";
  function placeWords(r: Entry, version = false) {
    if (!version && active?.world === r.world) { const said = whereKept(); if (said?.line) return said.line; }
    if (!r.event && lost.has(r.root)) return NOT_HERE;
    if (version) return shownThere(r) ? IN_ACCOUNT : r.event ? (answer.torn.has(r.event) ? NOT_COMPLETE : NOT_FOUND) : ONLY_THIS_DEVICE;
    const place = placeOf(r);
    if (place === "here" && r.event) return answer.torn.has(r.event) ? NOT_COMPLETE : NOT_FOUND;
    return place === "going" ? SAVING : place === "there" ? IN_ACCOUNT : who && rows.some((o) => o.world === r.world && shownThere(o)) ? CHANGES_HERE : ONLY_THIS_DEVICE;
  }
  /** On a headset's tile there is room for a few words only: what is wrong comes first there, and as short as it goes. */
  function amiss(r: Entry) {
    if (!f.inXR || history || active?.world !== r.world) return "";
    const line = twoIn(r.world) ? TWO : placeWords(r);
    return line !== TWO && whereOf(line) !== "look" ? "" : line.startsWith("Not kept") ? "Not kept" : line;
  }
  /** When it last changed, with what is on screen and in no version yet. */
  const changedAt = (r: Entry) => active?.world === r.world && f.root !== active.root ? Math.max(r.date, f.keptAt ?? 0) : r.date;
  /** The bar beside the map stands in sight with this world in it, and says how it is with it. */
  const inSight = (world: string) => !f.inXR && !!f.view.active && active?.world === world;
  /** A save that didn't get through: told where the bar doesn't show it already, and noted down in any case. */
  function tellFailed(words: string, world: string) {
    const as = { tool: "world", operation: "save" } as const;
    if (inSight(world)) f.issues.record(f, words.slice(0, 180), as); else f.warning(words.slice(0, 180), as);
  }
  /** The bar beside the map or on the wrist shows a save, so no message says the same: in a headset one comes at its end. */
  function sayGoing(info: { root: string; name: string }) {
    const words = safeHere(info.root) + savingWords(info.name);
    if (needsPage(info.root)) return say(words);
    status = words;
    c.add();
  }
  const nextWords = (root: string) => safeHere(root) + "It goes to your account next.";
  const onItsOwn = (root: string) => near.lost || noRoom.has(root) || unnoted.has(root) ? "" : " The rest goes on by itself.";
  /** Saves somebody pressed on this page and that weren't tried yet: when, by a clock nobody can set. */
  const pressed = new Map<string, number>();
  function pressedNow(info: Pick<Entry, "world" | "root">) {
    pressed.set(versionOf(info), performance.now());
    since(info.world);
  }
  /**
   * Whether a save may bring back its world, deleted at `at`. The press came after the deletion where it is only just made,
   * where the page knew of the deletion then, or by hours, as no two devices' clocks quite agree. Whatever waited asks first.
   */
  const mayUndo = (info: Entry, at: number, during: boolean) => marks.some((m) => m.world === info.world && m.name === null && m.at > at) ||
    (!during && (performance.now() - (pressed.get(versionOf(info)) ?? -Infinity) < 60_000 || (at + 2 * 3600_000 < info.date && !savedItself(info))));
  /** Nobody pressed for this version, so its time says nothing of what anybody wants. */
  const savedItself = ({ world, root }: Pick<Entry, "world" | "root">) => streamed.open && readStayed(near.getItem(madeAt()), 512).some(([w, r]) => w === world && r === root);
  /** Saves that would have undone a deletion: they stay on this device until somebody has answered. `answered`: this world's. */
  const sinceAt = () => localPrefix(who) + "since";
  function since(answered?: string, add?: Stayed) {
    const all = readStayed(near.getItem(sinceAt()));
    if (!add && !all.some(([w]) => w === answered)) return all;
    const rest = [...(add ? [add] : []), ...all.filter(([w]) => w !== (add?.[0] ?? answered))].slice(0, 64);
    try {
      if (rest.length) near.setItem(sinceAt(), JSON.stringify(rest)); else near.removeItem(sinceAt());
    } catch {
      /* Closed storage: the drawing is still among the deleted worlds. */
    }
    c.add();
    return rest;
  }
  const asksBack = (): Entry | undefined => {
    if (!who || main()) return;
    for (const [world, root] of since()) {
      const row = inHand.get(root)?.info ?? library().list().find((r) => r.world === world && r.root === root);
      if (row) return row as Entry;
    }
  };
  /** It would have undone a deletion, `at`: it stops here, stays on this device, and they are asked. */
  async function askBack(info: Entry, news: Mark[]) {
    const owner = who;
    await heed(news);
    if (owner !== who) return;
    since(undefined, [info.world, info.root]);
    const asks = sinceWords(info.name, !deletedHere(info.world));
    turned();
    if (busy) c.say(asks); else say(asks);
  }
  /** Deleted by this very device, as far as it remembers. */
  const deletedHere = (world: string) => !!who && savedHere(who).gone.some((g) => g.world === world);
  const question = () => { const row = asksBack(); return row ? sinceWords(row.name, !deletedHere(row.world)) : ""; };
  /**
   * These rows take each other's place, and some of them delete. Right after they have changed a press counts for none of them:
   * it was meant for the one that stood there before.
   */
  let changed = -Infinity;
  const turned = () => { changed = performance.now(); }, still = () => performance.now() - changed >= COMMENT_TOOL.still;
  const read = (act: () => void | Promise<void>) => () => { if (still()) { turned(); return act(); } };
  function bringSaveBack() {
    const row = asksBack()!, gone = marks.find((m) => m.world === row.world && m.name !== null);
    return run("Bringing back " + row.name + "…", async () => {
      const { event: _, address: __, ...info } = row;
      if (gone) await heed([{ world: gone.world, at: gone.at + 1, name: null }]);
      check(who);
      pressedNow(info);
      const next = { info, over: unconfirmed(merge(rows, library().list()), info as Entry) };
      note(next);
      tries = 0;
      held = false;
      presses++;
      waiting = next;
      sayGoing(info);
    }).then(() => { if (!sending && waiting) void sendNext(who!); });
  }
  async function deliver(cloud: Cloud, doc: Document, over: string[]) {
    const owner = who!, root = doc.info.root, filed = await intoFolder(cloud, doc, over);
    if (filed) return filed;
    check(owner);
    if (savingTest.who) throw new Stuck(ONLY_FOLDER);
    cloud.undoes = (at, during) => mayUndo(doc.info as Entry, at, during);
    cloud.unsent = unsent(owner);
    cloud.asksOnce = true;
    cloud.told = ({ done, of, wait }) => {
      if (owner !== who) return;
// The bar shows how far it is, and never goes back, also where a piece is tried once more.
      if (sending?.root === root && along(done, of) > sending.part) sending.part = along(done, of), sending.moved = Date.now();
      sendingNow = safeHere(root) + savingWords(doc.info.name) + (wait ? " Goes on in " + wait + " seconds." : "") + (round?.behind ? " " + round.behind : "");
      c.add();
    };
    cloud.filed = (world) => files.newest(world).then((v) => v?.written.list.holds, (e) => { throw e instanceof Late || e instanceof NewerForm ? e : new Stuck("A part of its last version is missing in your account. Save As sends yours, as a world of its own."); });
    cloud.plain = async (r) => tableless.has(r.event) || library().plain(r);
    const save = (n = 0): Promise<Entry[]> => cloud.save(doc, living(rows, marks), over).catch(async (e) => {
      // A slow relay may show another version at the second look. After a few it waits, like any that is late.
      if (!(e instanceof Untabled) || n > 2) throw e;
      // Opened while nobody could say whether it has a table, and saved since. Now it has to be known.
      doc = await withTable(doc, e.event, (event) => cloud.exact(event), (event) => cloud.tableOf(event));
      check(owner);
      if (!doc.made) tableless.add(e.event);
      else {
        const { made, recipe, info } = doc;
        inHand.set(info.root, doc);
        await Promise.resolve(library().put(info, recipe, false, made)).catch(() => {});
        check(owner);
        if (!lasting && active?.world === info.world) {
          const names = await Lasting.open(recipe, made, YOU, streamed.open);
          lasting = { world: info.world, names };
          if (library().has(info as Entry)) writer.goOn(names, owner, info.world, names.on);
        }
      }
      return save(n + 1);
    });
    const remote = await save();
    check(owner);
    rows = merge(rows, remote);
    outOfTab();
    await heed(cloud.marks);
    check(owner);
    if (!cloud.already) heardFull(cloud);
    await settle(cloud);
    check(owner);
    const row = remote.find((r) => key(r) === key(doc.info))!;
    if (!doc.made) tableless.add(row.event!);
    unsure.delete(row.world);
    // It was read whole before it was said to be there.
    answer.torn.delete(row.event!);
    answer.whole.add(row.event!);
    if (!cloud.already) heardLacking(row, cloud.bitrelay);
    if (cloud.bitrelay === "later") hearLater(row, cloud), askLater(row, cloud);
    if (cloud.thin) caring()?.put(row.world, row.root, cloud.thin);
    takeCare(true);
    const unkept = await Promise.resolve(library().put(row)).then(() => "", (e) => " · This device " + (noSpace(e) ? "has no room for a copy" : "couldn't keep a copy"));
    check(owner);
    inHand.delete(row.root);
    // The account gave it back whole, and this device has it: what led to it needn't stand here twice.
    if (streamed.open && !unkept && doc.made && library().has(row)) await dropEdits(owner, row.world, doc.made).catch(() => {});
    return { row, unkept, remote };
  }
  function goOnSending(seconds = gaps[Math.min(tries, gaps.length - 1)]) {
    clearTimeout(nextTry);
    const owner = who;
    // A test world's page measures: nothing goes on behind it.
    if (!owner || held || isTestMap(f.performanceSample?.test) || (!waiting && !unsent(owner).all().length)) return;
    nextTry = setTimeout(() => {
      if (owner !== who || !signed()) return;
      if (busy || sending) return goOnSending(5);
      void sendNext(owner);
    }, Math.min(seconds, 3700) * 1000);
  }
  /** The worlds of one press, and the versions no relay had room for: until when each of them waits, so that the others get their turn. */
  let round: Round | undefined;
  const fullUntil = new Map<string, number>();
  /** One of them that didn't have to be sent, or couldn't. As the last one it says how the round went. */
  function withoutSending(world: string, how: "stayed" | "gone" | "failed") {
    if (!round?.heard(world, how) || !round.over) return;
    if (round.of) say(round.words);
    if (round.done) round = undefined;
  }
  /** Whose save stands in line. Somebody else who has signed in since isn't kept waiting by it. */
  let asking: string | undefined;
  async function sendNext(owner: string) {
    if (sending || asking === owner || held || owner !== who) return;
    asking = owner;
    // Another page is saving, or this one looks at the account. What somebody pressed is next in line. What goes by itself looks
    // again later, and finds what the other page left.
    const press = pressed.size > 0, mine = () => { if (asking === owner) asking = undefined; };
    let begun = false;
    try {
      const ran = await alone(owner, () => (begun = true, mine(), sendOne(owner)), press ? 15_000 : 0).catch((e) => { if (begun) throw e; return false; });
      if (!ran && owner === who) goOnSending(press ? 5 : 20);
    } finally {
      mine();
    }
  }
  async function sendOne(owner: string) {
    if (sending || owner !== who) return;
    if (busy) return goOnSending(5);
    // The one just saved, then the one that has waited longest.
    const list = unsent(owner), first = waiting, noted = first && list.of(first.info.world);
    const up = nextUp(list.all(), fullUntil), next = noted?.info.root === first?.info.root ? noted ?? up.next : first;
    waiting = undefined;
    if (!next) return up.at ? goOnSending((up.at - Date.now()) / 1000) : undefined;
    const { world, root } = next.info;
    // An old note never wins over a newer save, here or in the account. What isn't in the account then stands in My Worlds.
    const old = list.of(world);
    if (old && old.info.root === root && overtaken(old, merge(rows, library().list()))) {
      // The account has the newer one, from another device: what was saved here is told once, and never sent by itself.
      const elsewhere = !!merge(rows, library().list()).filter((r) => r.world === world).reduce((a, b) => (b.date > a.date ? b : a)).event;
      if (elsewhere) stays([world, (old.then ?? old).info.root]);
      list.drop(world, true);
      withoutSending(world, elsewhere ? "stayed" : "gone");
      c.add();
      return goOnSending(1);
    }
    let ended!: () => void, later: number | undefined;
    let cloud: Cloud | undefined;
    const from = presses;
    try {
      cloud = connect();
      failed.delete(world);
      sending = { world, root, name: next.info.name, part: along(0, 0), moved: Date.now(), cloud, done: new Promise<void>((resolve) => (ended = resolve)) };
      sendingNow = safeHere(root) + savingWords(next.info.name);
      c.add();
      const doc = inHand.get(root) ?? await library().get(next.info).catch((e) => {
        // It couldn't be read, or only a newer Forge can: that is no reason to forget that it has to be sent.
        if (e instanceof Closed || /newer Forge/.test(String(e))) throw new Unsure((e as Error).message, false);
        return null;
      });
      check(owner);
      // Without its own table only where this is how it was saved: whether the version before had one is the account's to say (`Untabled`).
      if (doc?.lacks && (!isUnsure(doc.lacks) || (doc.lacks === UNREAD && !library().bare(next.info)))) throw new Unsure(isUnsure(doc.lacks) ? new Closed().message : doc.lacks, false);
      // Deleted since: this save doesn't undo that, and doesn't vanish without a word either.
      const gone = doc && deleted(rows, marks).find((m) => m.world === world);
      if (gone) throw new Since(gone.at);
      // Read and damaged, or everything was read and it is nowhere on this device: there is nothing to go on with.
      if (!doc) {
        unread.add(root);
        list.drop(world);
        withoutSending(world, "failed");
        sendingNow = "";
        return;
      }
      const { row, unkept, remote, ...how } = await deliver(cloud, { ...doc, lacks: undefined, info: next.info }, next.over);
      if (active && key(active) === key(row)) active = row;
      if (streamed.open) {
        stops.delete(world);
        saver.saved(world, cuts.get(versionOf(next.info)));
        cuts.delete(versionOf(next.info));
      }
      if ("filed" in how) {
        // Only this very one leaves the line: another may have been saved meanwhile, here or on another page.
        if (list.of(world)?.info.root === root) list.drop(world);
        if ((waiting as Wanted | undefined)?.info.root === root) waiting = undefined;
        tries = 0;
        fullUntil.delete(versionOf(next.info));
        sendingNow = "";
        const several = round?.heard(world, "in") ? round : undefined;
        if (several?.done) round = undefined;
        const name = naming.get(versionOf(row));
        naming.delete(versionOf(row));
        if (name) await nameFile(row, name).catch((e) => say((e as Error).message));
        else if (several?.over) say(several.words);
        else if (!pressed.has(versionOf(next.info))) c.add();
        else if (f.inXR) c.say(row.name + " is in your account");
        else if (!inSight(world)) say("Saved to your account · " + row.name);
        tellSize(row, fileOf(doc).length / MAX_BYTES);
        return;
      }
      if ((waiting as Wanted | undefined)?.info.root === root) waiting = undefined;
      tries = 0;
      sendingNow = "";
      fullUntil.delete(versionOf(next.info));
      // Nothing went out: what was heard when it did still holds.
      const noted = lacksOf(row), bitrelay = !cloud.already ? cloud.bitrelay : noted === "today" || (noted === "later" && !stillOwed()) ? undefined : noted;
      const size = fileOf(doc).length / MAX_BYTES, several = round?.heard(world, bitrelay && bitrelay !== "later" && !cloud.asksSignIn ? "public" : "in") ? round : undefined;
      // Saved without a press: the line beside the name says it, and nothing else.
      if (streamed.open && !pressed.has(versionOf(next.info)) && !several && !cloud.revived) {
        if (!busy) { status = "Saved to your account · " + row.name; c.add(); }
        tellSize(row, size);
        await cloud.tidy();
        cloud.yields = () => !!waiting;
        if (!waiting) await putBack(cloud, remote).catch(() => {});
        if (!waiting) await nameOthers(cloud).catch(() => {});
        if (!waiting) await weigh(cloud, row).catch(() => {});
        return;
      }
      const words = (bitrelay === "later" || cloud.thin?.length || caring()?.since(row) !== undefined ? "Saved. More copies are on their way." + (bitrelay === "full" ? " " + ROOM_FULL + roomHint(cloud) : "") : bitrelay === "full" && smaller() ? LESS_ROOM : bitrelay === "full" ? "Saved, but your room for worlds on BitRelay is full. Only public relays have this version." + roomHint(cloud)
        : bitrelay === "relay" ? "Saved on public relays. BitRelay has no room just now." : bitrelay && !cloud.asksSignIn ? "Saved on public relays. BitRelay takes no more today." : "Saved to your account · " + row.name) + unkept + (size > 0.85 ? " · Nearly as large as a world can be (" + Math.min(100, Math.round(size * 100)) + " %)" : "");
      const all = several?.over ? several.words + (bitrelay === "full" ? (smaller() ? " " + LESS_ROOM : " " + ROOM_FULL + roomHint(cloud)) : "") : (several && several.count + (cloud.thin?.length ? " More copies are on their way." : "")) ?? words;
      if (several?.done) round = undefined;
      const pressedMore = () => waiting as Wanted | undefined;
      if (cloud.revived) {
        undone = [...undone.filter((u) => u.world !== world), { ...cloud.revived, how: "back" }];
        turned();
        say(backWords(row.name, cloud.revived.versions));
      }
      // What they pressed last isn't there yet: "Saved" would be read as if it were.
      else if (pressedMore()) say(pressedMore()!.info.world === world ? nextWords(pressedMore()!.info.root) : all + (/[.!?]$/.test(all) ? " " : ". ") + pressedMore()!.info.name + " goes next.");
      // "In your account" stands beside the map already. A message saying it again would still be there when the next save begins.
      else if (all === "Saved to your account · " + row.name && inSight(world)) { if (!busy) { status = all; c.add(); } }
      // The wrist may be shut: there it is said once, at the end.
      else if (all === "Saved to your account · " + row.name && f.inXR) { if (!busy) status = all; c.say(row.name + " is in your account"); c.add(); }
      else if (busy) c.say(all); else say(all);
      await cloud.tidy();
      // The save is through. What comes now is for others, and never makes it look undone.
      // Another save that somebody has pressed goes before it: the end of that one does the same.
      cloud.yields = () => !!pressedMore();
      if (!pressedMore()) await putBack(cloud, remote).catch(() => {});
      if (!pressedMore()) await nameOthers(cloud).catch(() => {});
      if (!pressedMore()) await weigh(cloud, row).catch(() => {});
    } catch (wrong) {
      if (owner !== who || who !== account(signer)) {
        sendingNow = "";
        return;
      }
      const e = waitsFor(wrong);
      if (e) {
        const at = e.after && new Date(e.after).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        if (e.after) later = (e.after - Date.now()) / 1000;
        tries++;
        // A browser that can't note it down goes on with it while this page is open.
        if (!unsent(owner).of(world)) waiting ??= next;
        if (cloud && e instanceof Full) {
          heardFull(cloud), offer(cloud);
          // Where room was just made for it, it goes on in that place. Otherwise another world may still fit.
          if (!cloud.madeWay && list.of(world)) {
            fullUntil.set(versionOf(next.info), e.after!);
            round?.heard(world, "full");
            if (nextUp(list.all(), fullUntil).next) later = 1;
          }
        }
        if (streamed.open) {
          if (e instanceof Unsigned || e instanceof Stuck) stops.delete(world); else stops.set(world, e instanceof Waits ? e.stop : at ? { is: "later", at: e.after! } : unheard());
          saver.sent();
        }
        if (e instanceof Waits) {
          fullUntil.set(versionOf(next.info), e.after!);
          if (nextUp(list.all(), fullUntil).next) later = 1;
          sendingNow = safeHere(root) + e.message;
        } else if (e instanceof Unsigned) {
          round = undefined;
          sendingNow = safeHere(root) + next.info.name + " isn't in your account yet: BitLogin didn't sign it. It goes there with your next save, or when you press Save.";
          failed.set(world, sendingNow);
          tellFailed(sendingNow, world);
        // Others needn't wait for this one.
        } else if (e instanceof Unsure) {
          fullUntil.set(versionOf(next.info), e.after ?? Date.now() + gaps[Math.min(tries, gaps.length) - 1]! * 1000);
          const several = round?.heard(world, "failed") && round.over ? round : undefined, why = next.info.name + " isn't in your account yet. " + e.message;
          if (several?.done) round = undefined;
          if (nextUp(list.all(), fullUntil).next) later = 1;
          sendingNow = (e.here ? safeHere(root) : "") + why + (several ? " " + several.words : round ? " " + round.count : "");
          if (e instanceof Stuck) failed.set(world, sendingNow);
          if (e instanceof Stuck && toldOf.get(versionOf(next.info)) !== why) {
            toldOf.set(versionOf(next.info), why);
            tellFailed(why, world);
          }
        } else sendingNow = safeHere(root) + (e instanceof Full ? (cloud?.bitrelay === "full" ? ROOM_FULL + " Your other devices don't have this save yet." : "Your account has no more room.") + (roomHint(cloud) || " Save to Files keeps a second copy.") + " It tries again at " + at + "." : e instanceof Today ? "Your relays take no more saves today. The rest goes on at " + at + "." : at ? "BitLogin takes more saves at " + at + "." + onItsOwn(root) : "Still sending " + next.info.name + " to your account.") + (round ? " " + (e instanceof Full ? round.words : round.count) : "");
      } else if (wrong instanceof Behind && active?.world === world && !f.unwritten) {
        // Theirs opens with what was built here on top of it, and that is the next version. All of it is on this device.
        list.drop(world, true);
        inHand.delete(root);
        sendingNow = "";
        withoutSending(world, "stayed");
        void lookAgain(world);
      } else if (wrong instanceof Since) {
        list.drop(world, true);
        // The one drawing no device has stays in this page.
        if (!noRoom.has(root)) inHand.delete(root);
        fullUntil.delete(versionOf(next.info));
        sendingNow = "";
        withoutSending(world, "gone");
        await askBack(next.info as Entry, cloud?.marks ?? []);
      } else {
        list.drop(world);
        inHand.delete(root);
        fullUntil.delete(versionOf(next.info));
        sendingNow = "";
        // The advice is to open it again: then its edits are asked for, table or none.
        beside.found.add(world);
        const elsewhere = !noRoom.has(root);
        if (elsewhere) stays([world, root]), saidRefused.add(world);
        // The list is read again, so that the line beside the name knows of the other device's version, too.
        if (busy) pendingRefresh = true; else void refreshNow();
        const several = round?.heard(world, elsewhere ? "stayed" : "failed") ? round : undefined;
        if (several?.done) round = undefined;
        const words = several?.over && elsewhere ? several.words : (several?.over ? several.words + " " : "") + (elsewhere ? refusedWords(next.info.name)
          : "Not saved. Use Save to Files. " + (wrong as Newer).message);
        if (!busy) status = words.slice(0, 180);
        if (elsewhere) tellFailed(words, world); else f.warning(words.slice(0, 180), { tool: "world", operation: "save" });
      }
    } finally {
      pressed.delete(versionOf(next.info));
      sending = undefined;
      ended?.();
      if (owner === who) {
        // The others would ask as well. Also where the save got there and only what comes after it wasn't signed.
        if (cloud?.unsigned) (held = presses === from) || (later = 1);
        if (busy) c.add(); else display();
        goOnSending(sendingNow ? later : 1);
      }
    }
  }
  addEventListener("online", () => { if (!sending) goOnSending(3); care?.again(); saver.online(); });
  // Changing devices begins with leaving this one. A page that is only hidden goes on, and one that closes has a moment.
  document.addEventListener?.("visibilitychange", () => { if (document.hidden) void saver.leave(); });
  addEventListener("pagehide", () => void saver.leave());
  kit.editorXR?.()?.addEventListener?.("sessionend", () => {
    void saver.leave();
    // Out of the headset, what waited there opens.
    if (arrived && arrived.root !== f.root) void lookAgain(arrived.world);
  });
  /** From four fifths of what a world can hold on, once, and once more at nine tenths: in strokes like those it has. */
  const sizeTold = new Map<string, number>();
  function tellSize({ world, count }: Pick<Entry, "world" | "count">, part: number) {
    const step = part >= .9 ? 90 : part >= .8 ? 80 : 0;
    if (step <= (sizeTold.get(world) ?? 0)) return;
    sizeTold.set(world, step);
    const more = count ? Math.floor((1 - Math.min(1, part)) * count / part / 10) * 10 : 0;
    c.say(more ? "Nearly full: room for about " + more.toLocaleString("en-US") + " more strokes." : "Nearly full: " + Math.min(100, Math.floor(part * 100)) + " % of its room is used.");
  }
  /** Nothing is left to press: all of it is there, and no version waits to be kept. */
  const isThere = () => { const said = whereKept(); return said?.where === "there" && !said.presses.some((p) => p === "save" || p === "keep-this"); };
  /** Whether the account's list has been read since signing in, and drawings that are listed here and can't be read. */
  let listed = false;
  const unread = new Set<string>(), testNames = Object.values(testMaps).map((m) => m.name.split(" m")[0]!);
  /** Worlds of this account that never got there, and nothing sends them: an older Forge lost its notes when the browser was full. */
  let seen: { of: unknown[]; rows: Entry[]; stayed: Entry[] } | undefined;
  const behind = () => onlyHere().rows, stayed = () => onlyHere().stayed;
  function onlyHere(): Pick<NonNullable<typeof seen>, "rows" | "stayed"> {
    if (!who || !listed || isTestMap(f.performanceSample?.test)) return { rows: [], stayed: [] };
    // Asked for with every look at the menu: worked out only when something it is made of has changed.
    const lib = library(), of = [who, rows, marks, unread.size, waiting, device.getItem(lib.prefix + "library"), near.getItem(lib.prefix + "sending"), near.getItem(lib.prefix + "stayed"), near.getItem(lib.prefix + "both"), near.getItem(lib.prefix + "in-folder")];
    if (seen && of.every((v, i) => v === seen!.of[i])) return seen;
    const here = lib.list(), all = living(merge(rows, here), marks), kept = readStayed(near.getItem(lib.prefix + "stayed"));
    seen = {
      of,
      // One that stayed would be refused again.
      rows: notSent(here, all, unsent(who).all()).filter((r) => !isFiled(r) && !kept.some(([world, root]) => r.world === world && r.root === root) && !unread.has(r.root) && r.root !== waiting?.info.root && !testNames.some((n) => r.name.startsWith(n))),
      stayed: stayedHere(kept, here, all).filter((r) => !unread.has(r.root) && !pairOf(r.world)),
    };
    return seen;
  }
  /** Note that a save stayed here, or that its owner has answered. One of each world: what is saved here later has it in it. */
  function stays(it: Stayed, answered = false) {
    const at = localPrefix(who) + "stayed", rest = readStayed(near.getItem(at)).filter(([world]) => world !== it[0]), all = answered ? rest : [it, ...rest].slice(0, 64);
    try {
      if (all.length) near.setItem(at, JSON.stringify(all)); else near.removeItem(at);
    } catch {
      /* Closed storage: the version is still under the world's older ones. */
    }
    c.add();
  }
  /** A copy is a world of its own from then on, and My Worlds offers to save it. */
  async function openStayed() {
    const row = stayed()[0], owner = who;
    if (!row) return;
    await load(() => retrieve(row), true);
    if (owner === who && f.root === row.root && active && active.world !== row.world) stays([row.world, row.root], true);
  }
  function sendBehind(only?: Entry[]) {
    const all = living(merge(rows, library().list()), marks);
    // The newest goes first: the one noted down first is sent first. Those that BitLogin didn't sign are noted already.
    const these = only ?? behind(), before = held ? unsent(who!).all().map((s) => s.info) : [], both = [...these, ...before];
    for (const r of these) {
      pressedNow(r);
      note({ info: r, over: unconfirmed(all, r) });
    }
    round = both.length > 1 ? new Round(both) : undefined;
    tries = 0;
    held = false;
    presses++;
    sendingNow = round ? "Saving " + both.length + " worlds to your account, the newest first." : savingWords(both[0]!.name);
    c.add();
    if (!sending) void sendNext(who!);
  }
  // Old drawings leave the small store while nothing else is going on.
  const quiet = () => f.ready && !busy && !sending && !f.hydrating && !f.busyDrawing && !f.placing && !f.inXR && !f.playing && typeof document !== "undefined" && !document.hidden &&
    !isTestMap(f.performanceSample?.test) && !f.pen.speaking;
  const move = () => setTimeout(() => void (quiet() ? moveOld(quiet) : Promise.resolve(false)).then((done) => { if (!done) move(); }), 5000);
  move();
  // A refresh must leave an independently readable local revision, even if
  // an account index already lists the root. No automatic uploads.
  let verifiedRefresh: (() => boolean) | undefined;
  const safe = () => !busy && !sending && f.ready && !f.hydrating && !f.busyDrawing && !f.placing &&
    !f.team?.active && !f.team?.blocked && !f.stream?.editing && !f.pen.book?.draft &&
    (!f.bench || f.bench.safeToRefresh) && who === account(signer);
  // Before an agent is let in, this version is kept twice: as the world itself, and beside it as a world of its own that nobody
  // builds on. To go back is to put that drawing into the world again (`goBack`). Once versions on the device can carry a name
  // of their own, both are versions of the one world, and the second goes (docs/backlog/forge-agents-build-too.md).
  const besideKey = () => localPrefix(who) + "agent-before";
  const besides = (): KeptAside[] => { try { const all: unknown = JSON.parse(near.getItem(besideKey()) ?? "[]"); return Array.isArray(all) ? all.filter((b: KeptAside) => b && validId(b.world) && typeof b.of === "string" && Number.isFinite(b.at)) : []; } catch { return []; } };
  const isBeside = (world: string) => besides().some((b) => b.world === world);
  const free = () => !busy && f.ready && !f.hydrating && !f.busyDrawing;
  const beforeWhat = () => active?.world ?? openGuest?.world ?? f.root ?? "";
  f.keepAside = async (agent) => {
    const owner = who, root = f.root, here = () => library().list().some((r) => r.root === root && !isBeside(r.world));
    if (!here()) {
      if (!await whenFree(free, () => owner === who && f.root === root, () => false, 100)) throw Error("The world changed.");
      await save(undefined, false, true);
      check(owner);
      if (!here()) throw Error("No room on this device.");
    }
    const lib = library(), of = beforeWhat(), mine = living(rows, marks), all = besides();
    // Kept already, for an earlier yes: that one is the way back now.
    const same = all.find((b) => b.of === of && mine.some((r) => r.world === b.world && r.root === root));
    if (same) return near.setItem(besideKey(), JSON.stringify([same, ...all.filter((b) => b !== same)]));
    const now = new Date(), plain = asideName(active?.name ?? openGuest?.name ?? unnamed(), agent);
    const doc = snapshot(mine.some((r) => r.name === plain) ? asideName(active?.name ?? openGuest?.name ?? unnamed(), agent, now) : plain), twin = mine.find((r) => r.root === root);
    // A page that opens finds its world by its content, the newest first: that has to stay the world itself.
    if (twin) doc.info.date = twin.date - 1000;
    await lib.put(doc.info, doc.recipe, false, doc.made);
    check(lib.who);
    near.setItem(besideKey(), JSON.stringify([{ world: doc.info.world, of, at: now.getTime() }, ...all].slice(0, 200)));
    rows = merge(rows, lib.list());
    // The three newest of a world stay. An older one goes where every deleted world goes, and comes back from there.
    const old = besides().filter((b) => b.of === of).slice(BESIDES).flatMap((b) => living(rows, marks).find((r) => r.world === b.world && !r.event) ?? []);
    if (!old.length) return;
    c.say(old.length === 1 ? "“" + old[0]!.name + "” goes to Deleted worlds, where it stays for " + BACK_DAYS + " days." : old.length + " older ones from before " + agent + " go to Deleted worlds, where they stay for " + BACK_DAYS + " days.");
    await heed(old.map((r) => ({ world: r.world, at: Math.max(Date.now(), r.date), name: r.name })));
  };
  f.goBack = async () => {
    const of = beforeWhat(), root = f.root, last = besides().find((b) => b.of === of), row = last && living(rows, marks).find((r) => r.world === last.world), doc = row && await library().get(row).catch(() => null);
    if (!doc || f.root !== root) return false;
    // What they built since goes too, so all of it is a version of the world first.
    if (f.saveState().kept === "none") {
      if (!await whenFree(free, () => f.root === root, () => false, 100)) return "busy";
      await save(undefined, false, true);
      if (f.saveState().kept === "none") return "unkept";
    }
    return f.root === root && await f.exchange(doc.recipe);
  };
  f.keepAfter = async () => {
    const owner = who, end = Date.now() + 60_000;
    if (!await whenFree(free, () => owner === who && Date.now() < end, () => false, 300)) return;
    const { kept } = f.saveState();
    if (kept === "none" || (kept === "device" && who)) await save(undefined, false, true);
  };
  f.saveState = () => {
    const { root } = f, row = rows.find((r) => r.root === root && !isBeside(r.world));
    return { account: !!who, kept: row?.event || (row && isFiled(row)) ? "account" : who && !held && (sending?.root === root || waiting?.info.root === root || inHand.has(root!)) ? "going" : row ? "device" : "none" };
  };
  // The answer to a deletion is given where it is asked, never by a row that says something else.
  f.saveNow = () => { const row = asksBack(); return row && row.world === active?.world ? c.say(question() + " My Worlds has both answers.") : save(); };
  /** What is on screen is kept neither on this device nor in the account. */
  const nowhere = () => f.unkept && !rows.some((r) => r.root === f.root);
  f.leavingCosts = () => costsSomething({
    drawing: f.unfinished,
    // Being the open one says nothing: a full device keeps none of it. The list has only what this device or the account keeps.
    unkept: !!shutIn || nowhere() || tabHolds,
    saving: !!sending || !!handing || (busy && writes(job)),
    comment: f.pen.unsaved,
    model: !!f.bench && !f.bench.safeToRefresh,
  });
  f.refreshSafe = () => {
    const final = verifiedRefresh;
    verifiedRefresh = undefined;
    return safe() && (!final || final());
  };
  f.prepareRefresh = async () => {
    verifiedRefresh = undefined;
    if (!safe()) return false;
    const owner = who, prefix = f.prefix, root = f.root, stream = f.stream;
    const current = () => safe() && owner === who && prefix === f.prefix && root === f.root && stream === f.stream;
    if (!stream) {
      const lib = new Library(device, prefix === "forge:" ? null : owner);
      if (lib.prefix !== prefix) return false;
      const doc = snapshot();
      await comeBack(lib, root);
      if (!current()) return false;
      await lib.put(doc.info, doc.recipe, true, doc.made);
      if (lib.who) unsent(lib.who).draft(doc.info.world, doc.info.root);
      if (!current() || !await lib.get(doc.info) || !lib.list().some(r => r.root === root) ||
          device.getItem(prefix + "last") !== root) return false;
    }
    if (!current()) return false;
    verifiedRefresh = () => {
      if (!current()) return false;
      if (!stream && !owner && root) window.history.replaceState({ ...window.history.state, forgeGuestRefresh: root }, "");
      return true;
    };
    return true;
  };
  // Both scene changes and benchmark navigation must leave the current edit recoverable.
  async function preserveDraft(owner: string | null, root: string | null, tour = false) {
    check(owner);
    if (!f.ready || root !== f.root) throw Error("Landscape changed. Open again when ready.");
    if (!f.stream && !f.temporarySpeedScene && (f.world().edits.length || f.world().studio || (tour && !untouched(f.world()))) && root !== active?.root && root !== together && !rows.some((r) => r.root === root)) {
      const draft = snapshot();
      // A guest drawing must not be silently promoted to an account save.
      const lib = new Library(device, f.prefix === "forge:" ? null : owner);
      await lib.put(draft.info, draft.recipe, false, draft.made);
      if (tour && (!lib.has(draft.info) || !await lib.get(draft.info)))
        throw Error("The draft could not be verified. Save a copy before starting the tour.");
      if (lib.who) unsent(lib.who).draft(draft.info.world, draft.info.root);
      check(owner);
      if(!f.ready||root!==f.root)throw Error("Landscape changed. Open again when ready.");
    }
  }
  // Resolve and verify everything first. Preserve unsaved edits locally before changing scenes.
  type Visit = {atlas:WorldAtlas;at:Address;seed:number;terrain:string};
  let visit:Visit|undefined;
  /** How often the menu came up on this page. */
  let menus = 0;
  // Whether the account may try the test further down.
  const named = askOnce(mayTest, () => c.add());
  c.onSignal((name) => { if (name === "menuOpen") menus++, named.opened(); });
  f.worldsOpened = () => named.opened();
  /** What is open as a landscape is asked for makes room for it once it stands. One opened since stays: pressing My Worlds then isn't for nothing. */
  function menusNow() {
    const was = menus, list = !!f.worldsShown?.();
    return {
      worlds() { if (list || !f.worldsShown?.()) f.closeWorlds?.(); },
      menu() { if (menus === was && !kit.editingBlocked?.()) kit.closeEditor?.(); },
    };
  }
  function load(get: () => Promise<{ recipe: Recipe; made?: Made; edits?: EditRecord[]; lacks?: string; kept?: Base; shut?: string; apart?: true; tell?: string; info?: Entry; head?:AtlasHead; stream?:BlossomTiles; visit?:Visit }>, copy = false, play = false, sample?:"highlands"|"bellwater640"|"palmbay640-2"|"fern-falls", example:string|undefined=sample, test?:AbortSignal) {
    const close = menusNow();
    return run("Opening landscape…", async () => {
      const owner = who, session = accountSession,
        root = f.root;
      if (!f.ready) throw Error("Finish sculpting first.");
      const { recipe, made, edits, lacks, kept, tell, apart, shut: why = isUnsure(lacks) ? undefined : lacks, info, stream, head, visit:nextVisit } = await get();
      const names = made && info && !stream ? await Lasting.open(recipe, made, YOU, streamed.open) : undefined;
      // What this device has of it, so that the first change brings along what it stands on and isn't here.
      const has = streamed.open && names ? await deviceEdits(owner, info!.world).catch(() => undefined) : undefined;
      const current = () => owner === account(signer) && session === accountSession;
      test?.throwIfAborted();
      if (!current()) throw Error("Account changed.");
      await preserveDraft(owner, root);
      test?.throwIfAborted();
      coming = info && { name: copy ? copyAs ?? title(Array.from(info.name).slice(0, 29).join("") + " copy") : info.name, after: f.stream ? undefined : root };
      if (coming) { status = "Opening " + coming.name + "…"; c.add(); }
      if (test && f.speedCommand && test === f.sculptVisit?.signal && example === "lantern-tarn") rememberDrawing();
      await f.load(recipe, localPrefix(owner), current,stream,test);
      maker.close();
      if (!current()) throw Error("Account changed.");
      if(sample)f.openSample(sample);
      if(example)f.mapNamed?.(ourMaps[example]);
      previewFor(f)?.reset();
      level = undefined;
      taken = undefined;
      reviewAfterLogin = undefined;
      wasOpen = undefined;
      saveOnceIn = 0;
      check(owner);
      reset();
      f.wrist.home();
      f.panel = "terrain";
      browse.close();
      close.worlds();
      // Its save may have reached the account while it was being opened.
      active = info && !copy && !stream ? rows.find((r) => r.event && key(r) === key(info)) ?? info : undefined;
      openGuest = undefined;
      lasting = names && { world: info!.world, names };
      writer.rest();
      began = { recipe, world: info?.world, plain: !made && !lacks && !stream };
      // Not on one side of a choice, or where something is missing: there the drawing alone is kept, until a save.
      if (has && active && !why && tell !== UNASKED && isNewest(active)) {
        names!.heard(edits ?? []);
        writer.goOn(names!, owner, active.world, kept ? made!.from[0]! : names!.on, undefined, edits, new Set(has.map((e) => e.n)));
      }
      saver.left();
      drawingNot = false;
      arrived = undefined;
      const before = active && !why ? joins.get(active.world) : undefined;
      joins.clear();
      joined = before && { world: active!.world, root: f.root!, before, until: Date.now() + 120_000 };
      if (streamed.open && active && owner && !why) saver.opened(active.world, (has ?? []).filter((e) => !covers(numbersIn((kept?.made ?? made)!), { [e.by]: numberOf(e.n).n })), shownThere(active));
      together = kept && !copy ? f.root : null;
      onTop = kept && made && active ? { root: active.root, knew: numbersIn(made) } : undefined;
      if (active) {
        if (why) shut.set(active.world, why); else shut.delete(active.world);
        if (lacks && !why && !(lacks === UNREAD && library().bare(active))) unsure.set(active.world, lacks); else unsure.delete(active.world);
      }
      neighbour.clear();
      visit=nextVisit;
      loadedRoot=f.root;
      readWhole();
      currentAtlas=head&&active?{head,world:active.world,prefix:localPrefix(owner)}:undefined;
      heads=undefined;
      if(stream){
        f.arrivePublished();
        close.menu();
        if(!quietly)say("Streaming "+info!.name+(stream.spatial?" · Edit to sculpt locally. Save for all tools.":" · Edit loads a verified local copy."));
        return;
      }
      // Take the complete snapshot before starting the asynchronous view transition.
      try {
        if (info && copy) {
          const doc = snapshot(coming!.name);
          await keep(doc).catch((e) => {
            check(owner);
            // Without an account there is no other place for it.
            if (!owner) throw e;
            unkeptHere(doc);
          });
        }
        // Without its table it isn't noted down as if it had none.
        else if (info && !lacks) {
          try {
            await library().put(info, kept?.recipe ?? recipe, false, kept ? kept.made : made);
            // The last drawing is now this version with its edits, in one. A page that opens later finds the version by this.
            const from = onTop && f.root === together && f.goesOnFrom?.();
            if (from) await device.write(f.prefix, [[f.prefix + "begun", begunText(from.at, f.root!, { ...from, opened: true })]]).catch(() => {});
          } catch (e) {
            check(owner);
            const doc = inTab.find((d) => d.info === info);
            if (!doc) throw e;
            unkeptHere(doc);
          }
          images.forget(info.root);
        }
      } finally {
        f.explore(false);
      }
      check(owner);
      rows = merge(rows, local());
      if (play) f.arrivePublished();
      else f.inspectEntrance();
      close.menu();
      // That the large store is silent says nothing of this world. The account is asked below, and a save asks again.
      const more = lacks === UNREAD ? tell : lacks ?? tell;
      if (openedAs !== "") say(why && !copy ? why : copy ? (active && library().has(active) ? (who ? "Opened a copy. It's only on this device so far: save it to your account." : "Opened a copy. It's only in this browser.") : "Opened a copy. This device couldn't keep it: save it to your account.") : openedAs ? openedAs + (more ? " " + more : "") : "Opened " + (active?.name ?? "new landscape") + (more ? ". " + more : ""));
      // The account may have what is missing here. One without a table may have edits beside it too: the last look at the list
      // knows, and where it didn't ask about this world, it is asked now.
      if (active && who && isNewest(active) && (made || (lacks === UNREAD && active.event && !tableless.has(active.event)) || beside.found.has(active.world) || !beside.asked.has(active.world) || files.here)) void lookAfter(active, kept ?? { recipe, made }, { recipe, made }, lacks);
      if (active && apart) void findOther(active, { recipe, made });
      if (joinedNow()) c.say(JOINED + ".");
      void settleLeft();
    },test);
  }
  const isNewest = (row: Entry) => rows.find((r) => r.world === row.world)?.root === row.root;
  /** A version with the edits this device has for it. An older one is shown as it was. */
  const complete = async (row: Entry, doc: Base & Table): Promise<Opened & Table & { info: Entry }> => {
    const newest = isNewest(row), ours: Opened & Table & { info: Entry } = { info: row, ...(newest ? await withOurs(who, row.world, doc) : doc) };
    // The folder said that it has a later one: that one opens at once, instead of this one first and then the other.
    const at = filedAt.get(row.world) ?? 0;
    if (!newest || ours.shut || at <= Math.max(0, ...inFolder().all.filter(([world]) => world === row.world).map((f) => f[3]))) return ours;
    return await Promise.race([filedNow(row, doc, ours).catch(() => undefined), new Promise<undefined>((done) => setTimeout(done, 8000))]) ?? ours;
  };
  /** What the folder has of this world that isn't in what is shown. Nothing where that is all there is. No answer: this throws. */
  async function filedNow(row: Entry, base: Base, shown: Base, edits: readonly EditRecord[] = []): Promise<(Opened & { info: Entry }) | undefined> {
    const owner = who!, front = await files.newest(row.world);
    if (!front || (shown.made && covers(numbersIn(shown.made), front.written.list.holds))) return;
    const filed = await files.open(front);
    check(owner);
    const got = await withFiled(owner, row.world, base, shown, filed, edits);
    check(owner);
    if (got?.apart && !got.kept) filedApart.set(row.world, filed); else filedApart.delete(row.world);
    if (!got) return;
    if (!got.shut && shown.made && !covers({ ...front.written.list.holds, ...Object.fromEntries(edits.map((e) => [e.by, numberOf(e.n).n])) }, numbersIn(shown.made))) joins.set(row.world, shown.recipe);
    return { ...got, info: got.shut ? row : await takeIn(filed, row) };
  }
  /** Whether the account has edits from another device, and first the table that may be `lack`ing here. The world is open already, and nobody waits for the answer. */
  /** Others' work is just going into the open world. */
  let landing = false;
  /**
   * What `got` has more than the open world goes into it as it stands, also under somebody who walks there: what can't show
   * right at their feet just now waits there, and is part of the world already (forge.ts `takeIn`). Only where both are the
   * same version with changes after it, of the same landscape and size. No: it takes opening the world again.
   */
  async function landHere(row: Entry, got: Opened, still: () => boolean): Promise<boolean> {
    const owner = who, names = lasting?.world === row.world ? lasting.names : undefined, { made, edits, kept } = got;
    if (!names || !made || !edits || !kept) return false;
    const on = await stampOf(kept.recipe, kept.made), here = new Set((await deviceEdits(owner, row.world).catch(() => [])).map((e) => e.n));
    const same = () => still() && lasting?.names === names && writer.on(owner, row.world) === on;
    if (!same() || !(await whenFree(() => f.ready && !busy && !sending && !f.hydrating, same, () => false))) return false;
    if (!landsOn(f.world(), got.recipe)) return false;
    landing = true;
    let told = false, stands = false, lost: string[] = [];
    try {
      const said = await f.takeIn(got.recipe, () => {
        const shown = f.world(), steps = same() && !busy && !sending ? names.take(shown, got.recipe, made, edits, got.told) : undefined;
        if (!steps) return;
        told = true;
        writer.arrived(edits, here);
        lost = noRoomFor(shown.studio?.paint, got.recipe.studio?.paint, edits, got.told ?? new Map(), names.tag);
        return names.toPage(shown, steps);
      });
      stands = said === undefined;
    } catch (e) {
      console.warn("Forge: what another device placed couldn't land here.", e);
    } finally { landing = false; }
    if (!stands) {
      // It counts as there and isn't on screen: no edit may be told from that. The world opens again with all of it instead.
      if (told) writer.rest();
      return false;
    }
    if (arrived?.world === row.world) arrived = undefined;
    joins.delete(row.world);
    came = undefined;
    cameAt = Date.now();
    c.add();
    if (lost.length) say(`A world holds ${maxOwn} effects of its own, and your other device had made one, too. There was no room for ${lost.map((n) => `"${n}"`).join(" and ")}: where you placed it, the ready-made one nearest to it plays.`);
    return true;
  }
  async function lookAfter(row: Entry, base: Base, shown: Base, lacks?: string) {
    const owner = who!, root = f.root, still = () => owner === who && active?.world === row.world;
    if (row.event && (lacks === UNREAD || lacks === UNREACHED)) {
      const doc = await tableFor(row, base.recipe, (event) => new Cloud(signer).exact(event), (event) => new Cloud(signer).tableOf(event)).catch(() => undefined);
      if (!still() || !doc || doc.lacks === UNREACHED) return;
      if (doc.lacks) {
        (isUnsure(doc.lacks) ? unsure : shut).set(row.world, doc.lacks);
        return say(doc.lacks);
      }
      unsure.delete(row.world);
      const { recipe, made } = doc;
      if (made) {
        // Nothing on screen changes: the names are there from now on, and for the next save.
        await Promise.resolve(library().put(row, recipe, false, made)).catch(() => {});
        const names = await Lasting.open(recipe, made, YOU, streamed.open);
        if (!still()) return;
        lasting ??= { world: row.world, names };
        if (lasting.names === names && library().has(row)) writer.goOn(names, who, row.world, names.on);
        base = shown = { recipe, made };
      } else {
        tableless.add(row.event);
        if (beside.asked.has(row.world) && !beside.found.has(row.world) && !files.here) return;
      }
    }
    const slot = new Cloud(signer).edits(row.world);
    slot.catch(() => {});
    // Their own folder first: a version there may have those edits in it.
    const filed = await filedNow(row, base, shown, (await slot.catch(() => undefined))?.edits).catch((e) => {
      if (e instanceof NewerForm) return { ...shown, shut: e.message, info: row } as Opened & { info: Entry };
      // Read, and not whole: what is open stays, and can be saved here.
      if (!(e instanceof Late) && still()) unsure.set(row.world, BROKEN), say(BROKEN);
      return undefined;
    });
    const got = filed ?? await withTheirs(owner, row.world, base, shown, () => slot).catch(() => undefined);
    // No answer: a save asks again before it writes anything.
    if (!got || !still()) return;
    if (!filed && !got.shut && shown.made && base.made) {
      const theirs = { ...numbersIn(base.made), ...(await slot.catch(() => undefined))?.upTo };
      if (!covers(theirs, numbersIn(shown.made))) joins.set(row.world, shown.recipe);
    }
    if ((streamed.open && !filed && !got.shut && await landHere(row, got, still)) || !still()) return;
    const inHand = () => f.playing || !!f.placing || f.unfinished || !!f.team?.active || !!f.team?.blocked || f.pen.unsaved;
    // Nobody in a headset has the world opened anew under them: there it waits for their press, or until they are out.
    if (streamed.open && !got.shut && f.inXR) arrived = { ...(arrived?.world === row.world ? arrived : { world: row.world }), root };
    if (!got.shut && await whenFree(() => f.ready && !busy && !f.hydrating && !inHand() && (!arrived || !f.inXR || !!arrived.show), () => still() && f.root === root, () => {
      const wait = !arrived?.told && (inHand() || (!!arrived && f.inXR && !arrived.show));
      if (wait && arrived) arrived.told = true;
      if (wait) say(streamed.open ? NEWER_HERE + "." + (f.inXR ? "" : " They open when you are back in the editor.") : "Newer changes from another device came in. They open when you are back in the editor.");
      return wait;
    })) {
      await load(async () => ({ ...got, info: filed?.info ?? row }));
      return offerAgain(row.world);
    }
    // They drew on meanwhile. Nothing is lost by that: the next send finds the same, and so does the press.
    if (streamed.open && !got.shut) return offerAgain(row.world);
    // Two sides, as the opening found: it is said already, and the choice is there or on its way.
    if (!still() || (filed?.apart && shut.has(row.world))) return;
    shut.set(row.world, got.shut ?? "This world has newer changes from another device. Open it again to see them. Save As keeps yours as a world of its own.");
    say(shut.get(row.world)!);
    if (got.apart) void findOther(row, shown);
  }
  async function fullCopy(name?:string){
    const stream=f.stream, free=()=>!busy&&!f.hydrating&&f.ready;
    if(!stream)return;
    // Pressed while the list is read or the ground comes in: it saves right after, instead of not at all.
    if(!free()){
      const until=Date.now()+15000;
      if(!await whenFree(free,()=>f.stream===stream&&Date.now()<until,()=>false,200))return;
    }
    if(tooNew(f.recipe().studio))return f.refuse(comingNext);
    f.hydrating=true;
    const owner=who, prefix=stream.home??f.prefix;
    try{
      await load(async()=>{
        const recipe=await stream.editable();
        const info={...stream.index.info,...(name?{name:title(name)}:{})};
        return {info,recipe};
      },true);
      if(f.stream||owner!==who||!active||active.root!==f.root)return;
      if(!stream.bundled)for(const p of stream.allPins)remember(p);
      // The strokes go from their own place only once this device has them in the copy.
      if(stream.editing&&library().has(active)){
        const key=stream.draftKey(prefix);
        // What another tab built there since stays: this copy hasn't got it.
        const ours=JSON.stringify(stream.overlay);
        await device.write(key,[[key+"last",now=>now===null||now===ours?"[]":now]]).catch(()=>say("Copy saved. What you built is still in the shared world here, too."));
        for(const e of allBack(prefix))if(e.back!.in===key+"last")markBack(e.key,active.world);
        await findBuilt();
        c.add();
      }
    }finally{f.hydrating=false;}
  }
  f.builtIn=()=>void findBuilt().then(()=>c.add());
  f.builtApart=(stream,home)=>{
    if(stream!==f.stream)return f.builtIn!();
    const {info}=stream.index;
    twoTabs={stream,theirs:{root:info.root,name:info.name,home,...(stream.post?{post:stream.post}:{map:stream.map})}};
    say(tabWords());
    f.builtIn!();
  };
  /** `exactly`: only with these strokes. Where another tab has put others in their place, nothing begins. */
  function editStream(exactly?:string){
    const stream=f.stream;
    if(!stream||busy||f.hydrating||!f.ready)return;
    if(!stream.spatial||stream.editing)return void fullCopy();
    const owner=who,session=accountSession,prefix=f.prefix,from=stream.home,home=from??prefix,key=stream.draftKey(home);
    const mine=()=>session===accountSession&&owner===who&&owner===account(signer)&&stream===f.stream&&prefix===f.prefix;
    f.hydrating=true;
    stream.cancel();
    return run("Getting your tools ready…",async()=>{
      await device.prepare(key);
      const kept=device.getItem(key+"last")??"[]", strokes=JSON.parse(kept);
      check(owner,session);
      if(exactly!==undefined&&kept!==exactly)return;
      if(stream!==f.stream||!f.ready)throw Error("Landscape changed. Try again.");
      stream.home=home;
      stream.stands=kept;
      try{await f.startRegionalEdit(strokes,mine);}
      // The tools didn't come out: next time it is asked anew whose strokes these are.
      catch(e){stream.home=from;throw e;}
    }).finally(()=>{f.hydrating=false;});
  }
  f.editStream=()=>editStream();
  const retrieve = (row: Entry, seen?: Recipe) => {
    const owner = who;
    return retrieveOf(library(), row, (event) => new Cloud(signer).exact(event), seen, (event) => new Cloud(signer).tableOf(event)).then(
      (doc) => { if (!row.event) lost.delete(row.root); return doc; },
      (e) => { if (owner === who && e instanceof Lost) lost.add(row.root); throw e; });
  };
  if (f.far) f.far.shelf = {
    rows: () => {
      const seen = new Set<string>();
      return living(rows,marks).filter(r => !seen.has(r.world) && seen.add(r.world));
    },
    name: row => labels.name(row), image, use: skybox,
  };
  function skybox(row = selected!, current = () => selected === row) {
    const owner = who, session = accountSession, root = f.root, destination = f.recipe();
    return run("Preparing scenery…", async () => {
      const valid = () => owner === who && owner === account(signer) && session === accountSession &&
        f.recipe() === destination && f.root === root && current() && living(rows,marks).includes(row) &&
        !f.playing && !f.team?.active && !f.team?.blocked && !f.stream;
      const verify = () => {
        check(owner,session);
        if (f.far && (f.team?.active || f.team?.blocked || f.stream)) throw Error("Use a full copy outside co-op to change scenery.");
        if (!f.ready || f.root !== root || (f.far && !valid())) throw Error("World changed. Choose it again.");
      };
      verify();
      const { recipe } = await retrieve(row);
      verify();
      const backdrop = asBackdrop(recipe);
      if (f.far) {
        await f.skybox.prepare(backdrop.source);
        verify();
      }
      await f.change({ ...f.blockout.state, backdrop }, undefined, undefined, f.far ? valid : undefined);
      if (!f.blockout.state.backdrop || root === f.root) return;
      check(owner,session);
      reset();
      f.panel = "lighting";
      if (f.far) {
        f.setMode("off");
        if (f.inXR) { f.wrist.open("sky"); c.signal("show:forge"); }
        else { f.closeWorlds?.(); f.openInspector?.("Sky"); }
        say("Far scenery added. Adjust it under Sky.");
      } else say("Skybox added · Adjust in Lighting. Visible at ground level.");
    });
  }
  function open(copy = false) {
    const row = selected!;
    return load(async () => complete(row, await retrieve(row)), copy || !isNewest(row));
  }
  let loadedRoot:string|null=null;
  async function stageNext(from:Visit,step:Address,signal:AbortSignal,focus:{x:number;z:number}){
    const at:Address=[from.at[0]+step[0],from.at[1]+step[1]];
    const release=await from.atlas.get(...at);
    signal.throwIfAborted();
    if(!release)return;
    const doc=release.format===RELEASE ? await openRelease(release,signal) : await BlossomTiles.start(release,false,signal,focus);
    signal.throwIfAborted();
    const {seed,district}=doc.recipe;
    if(!district||district[0]!==at[0]||district[1]!==at[1]||seed!==from.seed||
        canonical(doc.recipe.terrain)!==from.terrain)throw Error("District does not match this atlas.");
    return doc;
  }
  async function localNext(head:AtlasHead,at:Address,signal:AbortSignal){
    const db=await openAtlasDevice(localPrefix(who));
    try{
      signal.throwIfAborted();
      return await readDistrict(new WorldAtlas(db.store,head.root),at);
    }finally{db.close();}
  }
  const eligible=()=>f.playing&&!f.view.active&&!busy&&!f.team?.active&&!f.stream?.editing&&
    !f.hydrating&&f.mechanics.held===undefined&&!f.canRedo&&f.root===loadedRoot&&f.mapSide===640&&!!kit.shiftDistrict;
  async function prepare(x:number,z:number,step:Address,signal:AbortSignal){
    const from=visit,head=attached(),r=f.recipe(),here=r.district,session=accountSession;
    if(!here)return;
    const at:Address=[here[0]+step[0],here[1]+step[1]];
    const focus={x:step[0]?-step[0]*316:x,z:step[1]?-step[1]*316:z};
    const current=()=>!signal.aborted&&session===accountSession&&who===account(signer)&&eligible()&&from===visit&&
      head===attached()&&f.recipe().district?.[0]===here[0]&&f.recipe().district?.[1]===here[1];
    const doc=from?await stageNext(from,step,signal,focus):head?await localNext(head,at,signal):undefined;
    if(!doc||!current()||doc.recipe.seed!==r.seed||canonical(doc.recipe.terrain)!==canonical(r.terrain))return;
    const stage=await f.prepareDistrict(doc.recipe,step,focus,signal,"stream" in doc?doc.stream as BlossomTiles:undefined);
    if(!stage)return;
    return {stage,current,at,from,step,info:doc.info};
  }
  const neighbour=new DistrictStage<Awaited<ReturnType<typeof prepare>>>(16);
  let walking=false;
  f.approachDistrict=(x,z)=>{
    f.districtExit=undefined;
    if(walking)return;
    if((!visit&&!currentAtlas)||(!x&&!z)||!eligible()||(!visit&&!attached())){neighbour.clear();return;}
    neighbour.approach(x,z,(step,signal)=>prepare(x,z,step,signal));
    const next=neighbour.ready;
    if(!next)return;
    if(!next.current()){neighbour.clear();return;}
    const distance=x*next.step[0]+z*next.step[1];
    if(distance<318||Math.abs(next.step[0]?z:x)>318||!f.clearPass(next.stage,x,z))return;
    f.districtExit=next.step;
    // Exact boundary vertices belong to either side. Require positive
    // overshoot so a stationary player cannot oscillate on a shared edge.
    if(distance<=320)return;
    walking=true;
    void f.crossDistrict(next.stage,next.current).then(ok=>{
      if(!ok)return;
      loadedRoot=f.root;
      if(next.from)visit={...next.from,at:next.at};
      else if(currentAtlas){
        // Keep the persisted head as the CAS parent until an explicit save.
        active=next.info;
        currentAtlas.world=active.world;
      }
      previewFor(f)?.reset();
      reset();
    }).catch(()=>say("Could not cross this district. Open Worlds to travel."))
      .finally(()=>{walking=false;neighbour.clear();f.districtExit=undefined;});
  };
  function openDistrict(source:string|Visit, step:Address=[0,0]){
    if(f.stream?.editing||f.hydrating||f.team?.active)return say("Save a full copy or finish co-op before travelling.");
    return load(async()=>{
      const session=accountSession, owner=who, initial=typeof source==="string";
      const link=initial?signedAtlas(await exactPublicEvent(source)):source;
      check(owner,session);
      await prepareHosts();
      check(owner,session);
      const atlas="atlas" in link ? link.atlas : remoteAtlas(link);
      const at:Address=[link.at[0]+step[0],link.at[1]+step[1]];
      neighbour.clear();
      check(owner,session);
      const release=await atlas.get(...at);
      check(owner,session);
      if(!release)throw Error("No published district at "+at.join(", ")+".");
      const doc=release.format===RELEASE ? await openRelease(release) : await BlossomTiles.start(release);
      const {seed,district}=doc.recipe, terrain=canonical(doc.recipe.terrain);
      if(!district||district[0]!==at[0]||district[1]!==at[1]||
        (!initial&&(seed!==source.seed||terrain!==source.terrain)))throw Error("District does not match this atlas.");
      if(f.stream?.editing||f.hydrating)throw Error("Save a full copy before travelling.");
      return {...doc,visit:{atlas,at,seed,terrain}};
    },true,true);
  }
  const fromRef = (s: string, latest = false) =>
    loadShared(
      () => resolveWorld(s, signer, latest || (s.startsWith("https://") && new URL(s).searchParams.get("latest") === "1")),
      true,
    );
  const strokesOf = async (root: string, home = localPrefix(who)): Promise<unknown[]> => {
    const at = home + "regions:" + root + ":";
    await device.prepare(at);
    try {
      const strokes: unknown = JSON.parse(device.getItem(at + "last") ?? "[]");
      return Array.isArray(strokes) ? strokes : [];
    } catch {
      return [];
    }
  };
  async function findBuilt() {
    const owner = who, own = localPrefix(owner), found: From[] = [];
    // Signed in, what was built on this device before that is there too, after their own.
    for (const of of new Set([own, GUEST])) for (const { home, root } of [...(await device.regions(of).catch(() => [])).map((root) => ({ home: of, root })), ...await device.asides(of).catch(() => [])]) {
      const from = readFrom(root, await device.body(home + "regions:" + root + ":from").catch(() => null));
      if (from && (await strokesOf(root, home)).length) found.push(home === own ? from : { ...from, home });
    }
    if (owner === who) built = found;
  }
  const GUEST = localPrefix(null);
  /** The shared world on screen where the account had built already when they signed in: what is on screen stays apart from that. */
  let apartAt = "";
  const builtApart = () => !!who && !!f.stream?.editing && f.stream.home === GUEST && apartAt === f.stream.index.info.root;
  const isOnScreen = (b: From) => b.root === f.stream?.index.info.root && (b.home ?? localPrefix(who)) === (f.stream.home ?? localPrefix(who));
  const beforeSignIn = (b: From) => (isAside(b.home) ? " in another tab" : "") + (who && b.home && ownerOf(b.home) === GUEST ? " before you signed in" : "");
  /** Another tab built in the shared world on screen: where that stands. What is on screen has a place of its own since. */
  let twoTabs: { stream: BlossomTiles; theirs: From } | undefined;
  const tabApart = () => !!f.stream?.editing && f.stream === twoTabs?.stream && isAside(f.stream.home);
  const canOpen = (b: From) => !!b.post || !!b.map;
  const tabWords = () => "Another tab built in " + twoTabs!.theirs.name + ", too. Both are kept: what is on screen goes on in a place of its own." +
    (canOpen(twoTabs!.theirs) ? "" : " Save a full copy to find it again later.");
  /**
   * They signed in with the tools out in a shared world. Where the account has built nothing there on this device, what is on
   * screen becomes the account's. Where it has, nothing goes over anything: what is on screen goes on in its own place, both
   * stay, and it is said.
   */
  async function carryStrokes() {
    const stream = f.stream, owner = who;
    if (!stream || !owner || stream.home !== GUEST) return;
    const here = () => who === owner && f.stream === stream && stream.home === GUEST;
    const from = stream.draftKey(GUEST), home = localPrefix(owner), to = stream.draftKey(home);
    try {
      await device.prepare(to);
      for (let put = ""; await whenFree(() => f.ready && !f.hydrating, here, () => false, 200); ) {
        if (!stream.editing) return;
        const ours = JSON.stringify(stream.overlay);
        let theirs = false;
        await device.write(to, [
          // Looked at in the same step it is written in: another tab may be building there.
          [to + "last", (now) => ((theirs = !!now && now !== "[]" && now !== put && now !== ours) ? now! : ours)],
          ...(stream.post ? [[to + "from", (now: string | null) => now ?? JSON.stringify({ name: stream.index.info.name, post: stream.post })] as [string, (now: string | null) => string]] : []),
        ]);
        if (!here()) return;
        if (theirs) {
          apartAt = stream.index.info.root;
          await findBuilt();
          say(apartWords());
          return;
        }
        put = ours;
        // A stroke came in meanwhile: that one has to stand there first.
        if (JSON.stringify(stream.overlay) !== ours) continue;
        stream.home = home;
        stream.stands = ours;
        if (stream.post) stream.postKept = to;
        await device.write(from, [[from + "last", (now) => (now === null || now === ours ? "[]" : now)]]);
        return void await findBuilt();
      }
    } catch { /* Not written: it goes on where it was, and is found there. */ } finally { c.add(); }
  }
  const ofAccount = () => built.find((b) => !b.home && b.root === apartAt);
  const apartWords = () => (f.stream!.overlay.length ? "What you built in " + f.stream!.index.info.name + " before you signed in is on screen. This account has built here before, too. Both are kept"
    : "This account has built in " + f.stream!.index.info.name + " before. That isn't on screen, and it is kept") + (ofAccount() ? "." : ": open this world again to see it.");
  /** Strokes from before a post was kept beside them: it is kept now, while a relay still has it. */
  async function keepPost(post: NostrEvent) {
    const root = getTagValue(post, "x") ?? "", at = localPrefix(who) + "regions:" + root + ":";
    if (!isHex64(root) || built.some((b) => !b.home && b.root === root) || !(await strokesOf(root)).length) return;
    const from: From = { root, name: (await inspectPost(post)).info.name, post };
    await device.write(at, [[at + "from", JSON.stringify({ name: from.name, post })]]);
    if (!built.some((b) => !b.home && b.root === root)) built.push(from);
  }
  /** The world itself comes from its files, and their strokes from this browser. */
  async function openBuilt(from: From) {
    // One sentence at the end, not one for every step.
    quietly = true;
    try {
      return await openQuietly(from);
    } finally {
      quietly = false;
    }
  }
  async function fromPost(post: NostrEvent, lost = "The files of this world can't be loaded right now.") {
    const { tiles } = await inspectPost(post);
    if (!tiles) throw Error("This world can't be opened here.");
    const doc = await BlossomTiles.start(tiles).catch(() => { throw Error(lost); });
    doc.stream.post = post;
    return doc;
  }
  async function openQuietly(from: From) {
    await load(async () => {
      const doc = from.post ? await fromPost(from.post, "The files of this world can't be loaded right now. What you built is still in this browser.") : await BlossomTiles.example(from.map);
      doc.stream.home = from.home ?? localPrefix(who);
      doc.stream.postKept = doc.stream.draftKey(doc.stream.home);
      return doc;
    }, !from.map, false, from.map === "bellwater640" ? from.map : undefined);
    const here = () => !!f.stream && f.stream.post?.id === from.post?.id && f.stream.map === from.map;
    // The list may be read again just now, and the ground is still coming in.
    if (!here() || !await whenFree(() => !busy && f.ready && !f.hydrating, here, () => false, 200)) return false;
    await f.editStream?.();
    if (f.exploring && f.stream?.editing) f.explore(false);
    if (f.stream?.editing) void carryStrokes();
    return !!f.stream?.editing;
  }
  // ---- Taking a published world down (take-down.ts).
  /** What the relays have of a world of theirs, as last looked up. `null`: being looked up. */
  const outs = new Map<string, Out | null>(), looked = new Map<string, number>();
  /** What was taken down, and where a place hasn't answered yet: kept on this device. */
  let downs: Down[] = [];
  /** The question whether to take this one down. `from`: where they come back to. */
  let taking: { world: string; name: string; from: "world" | "list" | "delete"; copy?: "here" | "last" | "unknown"; large?: boolean } | undefined;
  let sharedWorld = "";
  const downsAt = () => localPrefix(who) + "downs";
  const keepDowns = () => { try { near.setItem(downsAt(), JSON.stringify(downs)); } catch { /* It is asked of the relays again. */ } };
  /** Worlds of theirs known to be public, so that this stands at them before a relay has answered, too. */
  let published = new Set<string>();
  function markPublic(world: string, on: boolean) {
    if (published.has(world) === on) return;
    if (on) published.add(world);
    else published.delete(world);
    try { near.setItem(localPrefix(who) + "published", JSON.stringify([...published].slice(-500))); } catch { /* It is asked of the relays again. */ }
  }
  /** What this device knows of what this person published and took down. */
  let publicOf: string | null | undefined;
  function readPublic() {
    if (publicOf === who) return;
    publicOf = who;
    outs.clear();
    taking = undefined;
    downs = who ? readDowns(near.getItem(downsAt()), who) : [];
    try {
      const all: unknown = who ? JSON.parse(near.getItem(localPrefix(who) + "published") ?? "[]") : [];
      published = new Set((Array.isArray(all) ? all : []).filter((w) => typeof w === "string"));
    } catch { published = new Set(); }
  }
  const doorOf = (world?: string) => (openDoors ?? catalog).find((d) => d.world === world && d.author === who);
  /** Not one that is being taken down already: its deletion is signed and goes on by itself. */
  const isPublic = (world?: string) => {
    if (!world || doorOf(world) || !signed()) return false;
    const out = outs.get(world), named = new Set(downs.filter((d) => d.world === world).flatMap((d) => d.ids));
    return out?.reached ? out.posts.some((p) => !named.has(p.id)) : published.has(world);
  };
  async function lookPublic(world: string, again = false) {
    const owner = who;
    if (!owner || !signed() || (!again && outs.get(world)?.reached)) return;
    if (outs.get(world) === null) return;
    outs.set(world, null);
    c.add();
    const got = await lookOut(owner, world).catch((): Out => ({ posts: [], at: [], silent: [], reached: false, before: false }));
    if (owner !== who) return;
    outs.set(world, got);
    looked.set(world, Date.now());
    if (got.posts.length) markPublic(world, true);
    else if (got.reached && !got.silent.length) markPublic(world, false);
    if (taking?.world === world) await lookForCopy();
    c.add();
  }
  /** Whether they have what is public themselves, or something newer: in the account, or whole on this device. */
  async function lookForCopy() {
    const it = taking, post = it && outs.get(it.world)?.posts[0];
    if (!it || !post) return;
    const root = getTagValue(post, "x"), own = living(rows, marks).filter((r) => r.world === it.world && (r.root === root || r.date > post.created_at * 1000));
    let copy: NonNullable<typeof taking>["copy"] = listed ? "last" : "unknown";
    for (const r of own) if (r.event || await hereOf(r) === "whole") { copy = "here"; break; }
    // A door may have been added since this page was built.
    if (!openDoors) openDoors = await currentDoors().catch(() => undefined);
    const large = !!(await inspectPost(post).catch(() => undefined))?.release;
    if (taking === it) { it.copy = copy; it.large = large; }
  }
  function askDown(world: string, name: string, from: NonNullable<typeof taking>["from"]) {
    if (from === "list") browse.close();
    taking = { world, name, from };
    c.add();
    // Every post has to be named: what was seen a while ago is looked up again.
    const fresh = outs.get(world)?.reached && Date.now() - (looked.get(world) ?? 0) < 60_000;
    void (fresh ? lookForCopy().then(() => c.add()) : lookPublic(world, true));
  }
  /** Back to where the question was asked from. */
  function keepIt() {
    const from = taking?.from;
    taking = undefined;
    if (from === "list") browse.show("My posts");
    else display();
  }
  /** What is public comes to My Worlds, as a world of theirs again. */
  function saveOut() {
    const it = taking!, owner = who!;
    let row: Entry | undefined;
    return run("Saving on this device…", async () => {
      const post = outs.get(it.world)?.posts[0];
      if (!post) return;
      const doc = await openPost(post), lib = library();
      check(owner);
      // One that was deleted here comes back as a world of its own: under the old one it would stay hidden.
      const world = marks.some((m) => m.world === it.world && m.name !== null) || rows.some((r) => r.world === it.world) && !living(rows, marks).some((r) => r.world === it.world) ? id() : it.world;
      const info = { ...doc.info, world, parent: null, date: Date.now() };
      await lib.put(info, doc.recipe, false, world === doc.info.world ? doc.made : undefined);
      check(owner);
      if (!await lib.get(info)) throw Error("This device didn't keep the copy of " + it.name + ".");
      check(owner);
      rows = merge(rows, lib.list());
      row = rows.find((r) => key(r) === key(info));
      if (taking === it) it.copy = "here";
      say(it.name + " is in My Worlds now.");
    }).then(() => { if (row && !row.event && owner === who) sendBehind([row]); });
  }
  /** From the press itself: BitLogin's question may need a window of its own. */
  function takeDown() {
    if (busy) return c.say("Please wait for My Worlds.");
    if (savingTest.who) return say(NOTHING_PUBLIC);
    const it = taking!, owner = who!, out = outs.get(it.world)!, posts = out.posts;
    let asked: Promise<NostrEvent | null> = Promise.resolve(null), over = false;
    const land = async (event: NostrEvent) => {
      let down: Down = { world: it.world, name: it.name, event, ids: posts.map((p) => p.id), wait: out.at, silent: out.silent, at: Date.now(), closed: false, took: false };
      // Written down before it is sent: with the page closed in between, it goes on from here.
      const left = (d: Down) => d.more?.filter((e) => !down.ids.includes(e));
      downs = withDown(downs.map((d) => (d.world === it.world && d.more ? { ...d, more: left(d)?.length ? left(d) : undefined } : d)), down);
      keepDowns();
      down = await sendDown(down);
      check(owner);
      settleDown(down);
      const from = taking === it ? it.from : undefined;
      if (from) taking = undefined;
      // The world is still to be deleted, or not: that question stands there again.
      if (from !== "delete") removing = false;
      sayDown(downWords(down));
    };
    const put = (): Asking => {
      const answer = asked = signer.propose(deletionOf(posts)).catch(() => null);
      // Out of a headset the window may open only at a second press, when the first asking is over.
      void answer.then((event) => { if (over && owner === who && isDeletionOf(event, owner, posts)) void run("Taking it down…", () => land(event)); });
      return { shown: true, gone: answer.then(() => undefined) };
    };
    const opened = signer.vr.includes("post") ? put() : outOfVr(c, put, "allow");
    return run("Taking it down…", async () => {
      await opened.gone;
      const event = await asked;
      over = true;
      check(owner);
      // BitLogin's question stood in the menu's place.
      if (f.inXR && signer.vr.includes("post")) c.signal("show:my-worlds");
      if (!isDeletionOf(event, owner, posts)) {
        if (taking === it) taking = undefined;
        return say("Nothing was changed. " + it.name + " is still public.");
      }
      await land(event);
    });
  }
  function settleDown(down: Down) {
    const before = downs.find((d) => d.event.id === down.event.id);
    downs = withDown(downs, down);
    keepDowns();
    if (down.more?.length) {
      // It stands somewhere under a post nobody had seen.
      if ((before?.more?.length ?? 0) < down.more.length) outs.delete(down.world);
      return markPublic(down.world, true);
    }
    if (!down.closed) return;
    outs.delete(down.world);
    markPublic(down.world, false);
    if (sharedWorld === down.world) shared = sharedWorld = "";
  }
  /** The same deletion once more, to those who haven't answered. Nobody is asked anything. */
  let trying: Promise<void> | undefined;
  const tryDowns = (these = downs.filter((d) => stillTried(d)).slice(0, 8)) => trying ??= (async () => {
    const owner = who;
    for (const d of these) {
      const now = await sendDown(d).catch(() => d);
      if (owner !== who) return;
      if (downs.some((o) => o.event.id === d.event.id)) {
        // Pressed "Fine" or published again meanwhile: that stands.
        const { fine, again } = downs.find((o) => o.event.id === d.event.id)!;
        settleDown({ ...now, fine, again, ...(again ? { more: undefined } : {}) });
      }
      c.add();
    }
  })().finally(() => { trying = undefined; });
  /** The one they are told of here: this world's, or in the list the newest. */
  const downHere = () => taking || removing || (!selected && main()) ? undefined : downs.find((d) => stillTold(d) && (!selected || d.world === selected.world));

  const downSaid = () => { const d = downHere(); return d ? downWords(d) : ""; };
  /** Said once: at the world where they see it, else as a notice. */
  const sayDown = (words: string) => {
    status = words;
    if (words !== downSaid() || (!f.inXR && !f.worldsShown?.())) c.say(words);
    c.add();
  };

  /** Opens what somebody else shared. Where it is gone, it says so, and what they built there still opens. */
  async function loadShared(get: () => ReturnType<Parameters<typeof load>[0]>, copy: boolean, play = false) {
    let gone: typeof taken;
    await load(async () => {
      try {
        return await get();
      } catch (e) {
        if (!(e instanceof TakenDown) && !(e instanceof Missing)) throw e;
        const post = e instanceof TakenDown ? e.post : undefined, d = post && getTagValue(post, "d");
        const [name] = await Promise.all([e instanceof TakenDown ? makerName(e.author) : "", findBuilt()]);
        if (post) await keepPost(post).catch(() => {});
        const mine = built.find((b) => b.post?.id === e.id) ?? built.find((b) => post && b.post?.pubkey === post.pubkey && getTagValue(b.post, "d") === d);
        const root = post && getTagValue(post, "x"), child = root && living(rows, marks).find((r) => r.parent === root);
        const copy = child ? living(rows, marks).find((r) => r.world === child.world) : undefined;
        gone = {
          words: e instanceof TakenDown ? takenWords(name) : mine ? "This world can't be found right now." : e.message,
          down: e instanceof TakenDown,
          // Offered only where it can be opened: from this device, or from the account.
          mine, copy: copy && !copy.event && await hereOf(copy) === "lost" ? undefined : copy,
        };
        e.message = gone.words;
        throw e;
      }
    }, copy, play);
    if (!gone) return;
    if (gone.mine) {
      if (!await openBuilt(gone.mine)) return;
      gone.words += " " + STILL_YOURS;
    }
    taken = gone;
    // Said once: where the list is open, it stands on top of it.
    status = gone.words;
    c.add();
    // Opening closed the menu. The sentence and the button for it stay in sight, beside the world.
    if (!gone.mine) {
      if (!f.inXR && !kit.editorCovered?.() && !f.worldsShown?.()) c.say(gone.words);
      return;
    }
    if (f.inXR) return c.signal("show:my-worlds");
    kit.closeEditor?.();
    const until = Date.now() + 3000;
    if (await whenFree(() => !kit.editorCovered?.(), () => taken === gone && Date.now() < until, () => false, 100)) f.openWorlds?.();
    else if (taken === gone) c.say(gone.words);
  }
  const browse = browser(
    kit,
    () => busy,
    (row, play) => {
      const latest = living(rows, marks).find((r) => r.world === row.world);
      const mine = who === row.author && (!latest || latest.root === row.root);
      void loadShared(
        async () => {
          if(play && row.tiles){
            const start=BlossomTiles.start(row.tiles);
            start.catch(()=>{});
            if(row.event && !row.door)await stillThere(row.event);
            const doc=await start;
            doc.stream.post=row.event;
            return doc;
          }
          const doc = await row.read();
          const details=row.details??doc.details;
          if(mine && details)priorDoor={author:row.author,world:row.world,root:row.root,details};
          return mine && latest ? await complete(latest, await retrieve(latest, doc.recipe)) : doc;
        },
        play || !mine,
        play,
      );
    },
    (row)=>void run("Checking game HUD…",async()=>{
      const owner=who,root=f.root;
      const doc=await row.read();
      check(owner);
      if(!f.ready||f.root!==root||doc.info.root!==row.root)throw Error("World changed. Choose the post again.");
      const game=doc.recipe.studio?.game;
      if(!game?.pieces.length)throw Error("This world uses the standard interface.");
      if(f.playing)f.explore(false);
      if(f.playing)throw Error("Return to Edit first.");
      browse.close();f.closeWorlds?.();
      f.wrist.home();
      c.run("fg-tab-hud");
      previewFor(f)?.review(game,row.author,row.post);
      if(f.inXR||kit.editorCovered?.())c.signal("show:forge");
      else f.openInspector?.()
    }),
    (post)=>void keepPost(post).then(()=>c.add()).catch(()=>{}),
    (row) => askDown(row.world, row.name, "list"),
  );
  const actions: UiAction[] = [...browse.actions];
  const add = (a: UiAction) => {
    if (speedPage && oldSpeedRow(a.id)) return;
    const hidden = a.hidden;
    actions.push({ ...a, section: "my-worlds", hidden: () => busy || browse.active() || (maker.page!=="library" && !main()) || !!hidden?.() });
  };
  // While a drawing is only in this page, these are all the Forge has in the menu (alone.ts).
  actions.push({ id: "fg-alone", section: "my-worlds", kind: "line", tone: "warn", label: () => (shutIn ? aloneSays(shutIn).words : ""), hidden: () => !shutIn, act() {} },
    ...["fg-alone-in", "fg-alone-keep", "fg-alone-leave"].map((id): UiAction => ({ id, section: "my-worlds", label: () => (shutIn && aloneSays(shutIn).presses.find(([i]) => i === id)?.[1]) || "",
      hidden: () => !shutIn || !aloneSays(shutIn).presses.some(([i]) => i === id), act: () => { if (shutIn) aloneSays(shutIn).presses.find(([i]) => i === id)?.[2](); } })));
  const none = () => !selected || removing || !!taking,
    main = () => makingRoom || !!taking || !!selected || !!history || bin || loose || choosing || !!droppingLeft || !!confirm || !!reviewAfterLogin;
  const maker=newWorld({
    refresh:()=>c.add(), blocked:()=>busy||browse.active()||main()||!!shutIn, xr:()=>f.inXR,
    name:()=>nameNow()??"the current world",
    pause:()=>f.pen.unsaved?"Finish your comment before changing worlds.":
      f.unfinished||f.placing?"Finish the current edit before changing worlds.":
      f.bench&&!f.bench.safeToRefresh?"The model in Studio isn't kept outside this world. Open Studio and press Keep in this browser.":
      f.team?.active?"End co-op before changing worlds.":
      asksBack() && asksBack()!.world===active?.world?"Return to Your worlds to answer the question about this save.":"",
    unsaved:()=>f.stream ? !!f.stream.overlay.length :
      !untouched(f.world()) && (f.saveState().kept==="none" || (noRoom.has(f.root??"") && f.saveState().kept!=="account")),
    save:()=>f.saveNow(),
    create:recipe=>load(async()=>({recipe})),
  });
  actions.push(...maker.rows);
  /** Nothing opens this one: its file isn't on this device any more, and the account never had it. */
  const closed = () => none() || (lost.has(selected!.root) && !selected!.event);
  /** A question that takes something away stands there: the question first, then its yes, then "Keep it". */
  const takesAway = () => removing || !!dropping || !!taking || droppingGuests || !!droppingLeft;
  const back = () => {
    reviewAfterLogin = undefined;
    if (taking) return keepIt();
    if (removing) removing = false;
    else if (dropping) dropping = undefined;
    else if (droppingGuests) droppingGuests = false;
    else if (droppingLeft) droppingLeft = undefined;
    else if (makingRoom) makingRoom = false;
    else if (selected) selected = undefined;
    else reset();
    display();
  };
  c.addSection({ id: "world-settings", label: "World Settings", icon: "look",
    note: () => "Visitor permissions apply in play mode. Save the world to keep changes." });
  c.addSection({ id: "my-worlds", label: "My Worlds", icon: "save",
    workspace:()=>f.inXR && !busy && !shutIn && !confirm && !removing && !taking && !makingRoom && !reviewAfterLogin ? worldsSheet([tourOpen,maker.page,maker.revision,pictureVersion].join("-")) : undefined,
    // The sentence about a world that is gone is a row of its own, on top.
    // While a drawing waits for its account to come back, nothing of that account is told.
    note: () => shutIn || (maker.page!=="library" && !busy && !sendingNow && status===guestWords(0)) ? "" : (!busy && sendingNow) || ((taken && !main() && status === taken.words) || (takesAway() && status === counted) || (status && [downSaid(), undoneLine(), asksBack() && question()].includes(status)) ? "" : status) });
  const motion = () => motionOf(f.blockout.state);
  const unavailable = () => f.playing || !!confirm;
  actions.push({
    id:"fg-access-issues",section:"world-settings",kind:"line",hidden:unavailable,
    label:()=>f.issues.summary(),act(){},
  });
  const adjust = (patch: Partial<Motion>) => {
    if (unavailable() || !f.ready) return;
    return f.change({ ...f.blockout.state, motion: { ...motion(), ...patch } })
      .catch(err => f.refuse(err.message));
  };
  actions.push({
    id:"fg-access-map-size", section:"world-settings", kind:"line", hidden:unavailable,
    label:()=> "Map size · " + f.mapSide + " m per side. Resizing keeps positions and can be undone.", act() {},
  });
  for (const side of mapSides) actions.push({
    id:"fg-access-map-"+side, section:"world-settings", hidden:unavailable,
    label:side+" × "+side+" m", on:()=>side===f.mapSide,
    act:async()=>{
      if (unavailable() || side===f.mapSide) return;
      if (busy || attached() || visit) return f.refuse("Finish My Worlds or open a standalone copy first.");
      if (await f.resizeMap(side)) c.say("Map resized to "+side+" m per side. Undo to restore.");
    },
  });
  for (const [key, title] of [["ground", "Ground terrain"], ["swim", "Swimming"]] as const)
    actions.push({
      id: "fg-access-" + key, section: "world-settings", hidden: unavailable,
      label: () => title + (motion()[key] ? " · On" : " · Off"), on: () => motion()[key],
      act: () => adjust({ [key]: !motion()[key] }),
    });
  for (const [key, title] of [["gravity", "Gravity"], ["buoyancy", "Swimmer buoyancy"]] as const)
    actions.push({
      id: "fg-access-" + key, section: "world-settings", kind: "slider", label: title,
      hidden: () => unavailable() || (key === "buoyancy" && !motion().swim),
      slider: { max: () => 200, value: () => motion()[key], text: () => motion()[key] + "%" },
      act: value => {
        const n = Math.round(Number(value));
        if (value != null && n >= 0 && n <= 200 && n !== motion()[key]) return adjust({ [key]: n });
      },
    });
  actions.push({
    id: "fg-access-motion-help", section: "world-settings", kind: "line",
    hidden: () => unavailable() || (!motion().swim && !!motion().gravity && motion().ground),
    label: () => [
      !motion().ground && "Terrain is preserved. Build floors or use zero gravity.",
      (motion().swim || !motion().gravity) && "Rise with Space or X. Descend with Q or left grip.",
      motion().swim && "Below 50% buoyancy you sink.",
    ].filter(Boolean).join(" "), act() {},
  });
  c.worldMenu({ name: "Forge", icon: "raise", deskArch: true, tabs: ["forge", "world-settings", "my-worlds", "forge-sculpt-test", ...(speedPage ? ["forge-speed"] : [])] });
  actions.push({ id: "fg-status", section: "my-worlds", kind: "line", label: () => (!busy && sendingNow) || status, hidden: () => !busy && !sendingNow, act() {} });
  for (const [id, name] of [
    ["official", "Official"],
    ["community", "Community"],
    ["mine", "My posts"],
  ] as const)
    add({
      id: "fg-browse-" + id,
      label: name === "My posts" ? "My published worlds" : name + " worlds",
      icon: "look",
      hidden: () => main() || (id === "mine" && !signed()),
      act: () => browse.show(name),
    });
  // True once the map is in. Where it was refused or failed, the builder has been told why.
  const openOurs = (key: "lantern-tarn" | "crowded-1", name: string) => async (signal?:AbortSignal) => {
    const was=f.recipe();
    await load(async()=>{
      const result=await opening(new URL("/?recipe=/"+key+".json",location.href),signal);
      if(result.refused)throw Error(name+" unavailable. Try again.");
      return result;
    },false,false,undefined,key,signal);
    return !signal?.aborted && f.recipe()!==was;
  };
  const openLantern = f.openLantern = openOurs("lantern-tarn", "Lantern Tarn");
  f.openCrowded = openOurs("crowded-1", "The crowded map");
  f.openBellwater = async (arrival) => {
    const was=f.recipe();
    f.arriving=arrival;
    try{await load(async()=>({recipe:(await import("./stress640.js")).stressWorld640()}),false,true,undefined,"bellwater640",arrival.signal);}finally{f.arriving=undefined;}
    return f.recipe()!==was;
  };
  // A test's page, or back from one. Whatever is being drawn is kept on this device before the page changes.
  /** Why the last press didn't open a test. It stands where the press was, until the next one: the headline is out of sight. */
  let unopened = "", opened: ReturnType<typeof setTimeout> | undefined;
  const leaveFor = async (path: Parameters<typeof openForgePage>[0], text: string, doing: string, test?: Test | (() => void)) => {
    clearTimeout(opened);
    unopened = "";
    if (busy) {
      unopened = "Not opened yet. My Worlds is still busy: " + status + " Press again when that's done.";
      f.warning(unopened, { tool: "world", operation: "load" });
      return c.add();
    }
    await run(text, async () => {
      try {
        await leave(path, doing, test);
      } catch (e) {
        unopened = "Not opened. " + (e instanceof Error ? e.message : "Try again.");
        throw e;
      }
    });
    if (unopened) return;
    // This page is gone by then, unless the browser held on to it.
    opened = setTimeout(() => {
      unopened = "It is still opening. If nothing happens, press again.";
      status = "";
      f.warning(unopened, { tool: "world", operation: "load" });
      c.add();
    }, 10_000);
  };
  const leave = async (path: Parameters<typeof openForgePage>[0], doing: string, test?: Test | (() => void)) => {
    if (f.team?.active) throw Error("Leave co-op before " + doing + ".");
    if (f.busyDrawing || f.hydrating || !f.ready) throw Error("Finish editing before " + doing + ".");
    const stream = f.stream;
    if (stream?.editing && (device.getItem(stream.draftKey(stream.home ?? f.prefix) + "last") ?? "[]") !== JSON.stringify(stream.overlay))
      throw Error("Your last stroke here isn't kept yet. Save a full copy before leaving.");
    await preserveDraft(who, f.root);
    if (typeof test === "function") test(); else if (test) carry(test);
    openForgePage(path, f.inXR);
  };
  // The station in the world starts it too, also where its row has stepped back.
  if (!speedPage) f.speedTest = () => void leaveFor("/?example=stress640", "Opening performance test…", "starting a performance test", "speed");
  f.leaveTest = () => void leaveFor("/", "Opening Forge…", "going back");
  // Worlds that save by themselves, for those who may try it (saving-test.ts). It says what it does before it does anything.
  let explains = false;
  /** What earlier tests left in their files. Looked for when the row is pressed. */
  let tested: TestWorld[] = [], sureTested = false;
  // Just after a sign-in or a reload nobody has said yet whether the folder may be read: it looks again while the row stands open.
  let lookingTested = 0;
  const lookTested = async () => {
    const at = who, look = ++lookingTested;
    for (let i = 0; i < 40; i++) {
      const all = await testWorlds(signer.own).catch(() => undefined);
      if (at !== who || look !== lookingTested || !explains) return;
      if (all) { tested = all; return c.add(); }
      await new Promise((r) => setTimeout(r, 3000));
    }
  };
  const mayTry = () => {
    const at = signed() ? who : null;
    return !savingTest.who && named.may(at);
  };
  const hasTested = () => mayTry() && explains && tested.length > 0;
  const row = (a: Omit<UiAction, "section">): UiAction => ({ ...a, section: "my-worlds" });
  // It stands with the other tests, in Dev Worlds (dev-menu.ts). A build without that page has it here.
  const savingRows = [
    row({ id: "fg-saving", icon: "save", label: SAYS.row + "…", hidden: () => !mayTry() || explains, act() { explains = true; tested = []; sureTested = false; c.add(); void lookTested(); } }),
    row({ id: "fg-saving-what", kind: "line", label: SAYS.what, hidden: () => !mayTry() || !explains, act() {} }),
    row({ id: "fg-saving-safe", kind: "line", label: SAYS.safe, hidden: () => !mayTry() || !explains, act() {} }),
    row({ id: "fg-saving-vr", kind: "line", label: SAYS.vr, hidden: () => !mayTry() || !explains || !f.inXR, act() {} }),
    row({ id: "fg-saving-stays", kind: "line", label: SAYS.stays, hidden: () => !mayTry() || !explains, act() {} }),
    row({ id: "fg-saving-go", icon: "play", tone: "primary", label: SAYS.go, hidden: () => !mayTry() || !explains, act: () => void leaveFor("/", "Opening the test…", "starting the test", () => startTest(who!)) }),
    row({ id: "fg-saving-no", icon: "close", label: SAYS.no, hidden: () => !mayTry() || !explains, act() { explains = false; c.add(); } }),
    row({ id: "fg-saving-left", icon: "close", label: () => SAYS.remove(tested.length), hidden: () => !hasTested() || sureTested, act() { sureTested = true; c.add(); } }),
    row({ id: "fg-saving-sure", kind: "line", label: () => SAYS.sure(tested.length), hidden: () => !hasTested() || !sureTested, act() {} }),
    row({ id: "fg-saving-keep", icon: "check", label: SAYS.keep, hidden: () => !hasTested() || !sureTested, act() { sureTested = false; c.add(); } }),
    row({ id: "fg-saving-delete", icon: "close", tone: "warn", label: SAYS.yes, hidden: () => !hasTested() || !sureTested, act: () => run("Deleting the test worlds…", async () => {
      try { await deleteTestWorlds(signer.own!, tested); tested = []; } finally { sureTested = false; void lookTested(); }
      say(SAYS.gone);
    }) }),
  ];
  if (!hasDevWorld()) for (const a of savingRows) add({ ...a, hidden: () => main() || !!a.hidden?.() });
  add({ id: "fg-saving-on", kind: "line", label: SAYS.on, hidden: () => main() || !savingTest.who, act() {} });
  add({ id: "fg-saving-end", icon: "close", label: SAYS.end, hidden: () => main() || !savingTest.who, act: () => void leaveFor("/", "Opening Forge…", "ending the test") });
  // One press runs a test and sends its result (quest-tests.ts, share-tests.ts). The ones still of use are doors of the dev
  // world, in its halls and on its menu page (dev-menu.ts). `?tests=all` in the address shows every test here, for whoever
  // works on what they measure.
  // A build without the dev world has them here: there is no other way to them.
  const others = () => main() || (hasDevWorld() && params.get("tests") !== "all");
  add({ id: "fg-tests", kind: "line", label: "Performance tests", hidden: others, act() {} });
  add({ id: "fg-test-goes", kind: "line", label: "One press starts a test. " + goesWhere, hidden: others, act() {} });
  add({ id: "fg-test-why", kind: "line", label: () => unopened, hidden: () => main() || !unopened, act() {} });
  const pages = (rows: readonly (readonly [id: string, example: "stress640" | "palmbay640", test: Test, label: string])[]) => {
    for (const [id, example, test, label] of rows) add({
      id: "fg-test-" + id, icon: "play", label, hidden: others,
      act: () => void leaveFor(`/?example=${example}`, "Opening performance test…", "starting a performance test", test),
    });
  };
  // Read before the press: closing BitBrowser later would end the test. Agents can stay open, hidden, for up to half an
  // hour after its menu closes, and a message arriving there could cost a frame. BitBrowser says when this line can go.
  add({ id: "fg-test-size-first", kind: "line", label: "Before the smaller-picture test: Close BitBrowser completely and open it again first. Don't open Agents before the test.", hidden: others, act() {} });
  pages([["size", "stress640", "size", "Smaller picture · BitBrowser only"]]);
  pages([["stress640", "stress640", "speed", "Speed test · Bellwater 640 m"]]);
  pages([
    ["palmbay640", "palmbay640", "nature", "Trees, land and sea · Palm Bay 640 m"],
  ]);
  // Read before the press, like the line above.
  add({ id: "fg-test-shadows-first", kind: "line", label: "Before Sun shadows: Close BitBrowser completely and open it again. Then headset on. It takes about 5 minutes, visits three places by itself, and switches the sun's shadows on and off for you. You see them best in the last one, where the sky is clear. Your own setting comes back afterwards. At the end the result goes to BitPulse, if sharing is on.", hidden: others, act() {} });
  pages([["shadows", "stress640", "shadows", "Sun shadows · BitBrowser only"]]);
  add({ id: "fg-test-costs-first", kind: "line", label: "Before What costs what: Close BitBrowser completely and open it again. Then headset on, controllers in hand. It takes about 8 minutes, visits four places by itself, and the picture looks wrong on purpose. At the end the result goes to BitPulse, if sharing is on.", hidden: others, act() {} });
  pages([["costs", "stress640", "costs", "What costs what · BitBrowser only"]]);
  add({ id: "fg-test-rooms", icon: "look", label: "In the works · Valley and foothills first", hidden: others, act: () => void leaveFor(newRooms, "Opening the valley…", "opening the valley") });
  add({ id: "fg-test-sculpt", icon: "raise", label: "Sculpting · Lantern Tarn and a crowded map", hidden: () => others() || !f.sculptTest, act: () => f.sculptTest?.() });
  add({ id: "fg-test-house", icon: "raise", label: "Watch a house go up · Bellwater", hidden: () => others() || !f.houseTest, act: () => f.houseTest?.() });
  add({
    id:"fg-test-fern",icon:"look",label:"Fern Falls · Open for LOD comparison",hidden:others,
    act:()=>void load(async()=>{
      const result=await opening(new URL("/?recipe=/examples/fern-falls.json",location.href));
      if(result.refused || await stateRoot(result.recipe)!==fernRoot)throw Error("Fern Falls could not be verified. Reopen Forge and try again.");
      return result;
    },false,true,"fern-falls"),
  });
  pages([["order", "stress640", "order", "Drawing order · BitBrowser only"]]);
  add({
    id: "fg-test-room", icon: "vr", label: "Empty room · two browsers compared, sends nothing", hidden: others,
    act: () => void leaveFor("/empty-room/", "Opening the empty room…", "starting a performance test"),
  });
  add({
    id: "fg-test-stress", icon: "look", label: "Bellwater 320 m · BitPulse", hidden: others,
    act: () => void leaveFor("/?example=stress", "Opening Bellwater 320 m…", "opening it"),
  });
  add({
    id:"fg-test-lantern",icon:"look",label:"Lantern Tarn · Builders · 640 m",hidden:others,
    act:()=>void openLantern(),
  });
  add({
    id: "fg-login",
    icon: "key",
    label: () => "Sign in at " + (signer.host || "BitLogin"),
    hidden: () => signed() || signer.device || !!droppingLeft,
    act() {
      if (account(signer) || signer.device) return;
      if (signer.guest) {
        // The kit's primary guest action creates an account. A returning builder wants their existing one.
        if (!c.run("sign-in-from-phone") && !signer.unlock()) say("Open BitPortal to sign in.");
      } else if (!c.run("signer")) say("Open BitPortal to sign in.");
    },
  });
  add({
    id: "fg-secure",
    icon: "key",
    label: "Secure this guest as a new account",
    hidden: () => !signer.guest || !!who || signer.device,
    act() {
      if (signer.guest && !account(signer)) c.run("signer");
    },
  });
  const atlasParam=params.get("atlas");
  add({id:"fg-atlas-link",icon:"link",label:"Open linked public atlas",hidden:()=>main()||!atlasParam,
    act:()=>openDistrict(atlasParam!)});
  add({id:"fg-atlas-open",kind:"field",fits:"plain",label:"Open public atlas link",hidden:main,act:s=>{
    const text=(s??"").trim();
    let ref:string|null=text;
    try{if(text.startsWith("https://"))ref=new URL(text).searchParams.get("atlas");}catch{ref=null;}
    if(ref)return openDistrict(ref);
    say("Paste an atlas link or nevent.");
  }});
  for(const [name,x,z] of [["east",1,0],["west",-1,0],["north",0,-1],["south",0,1]] as const){
    add({id:"fg-atlas-visit-"+name,hidden:()=>main()||!visit||!!f.stream?.editing||!f.playing,
      label:()=>"Travel "+name+" from "+visit?.at.join(", "),act:()=>visit&&openDistrict(visit,[x,z])});
  }
  add({
    id: "fg-link",
    icon: "link",
    label: "Open linked world as a copy",
    tone: "primary",
    hidden: () => !link || main() || !!taken?.down,
    act: () => fromRef(link!, params.get("latest") === "1"),
  });
  add({ id: "fg-taken-line", kind: "line", label: () => taken!.words, hidden: () => !taken || main(), act() {} });
  add({ id: "fg-taken-copy", icon: "folder", tone: "primary", label: () => "Open your copy · " + taken!.copy!.name, hidden: () => !taken?.copy || !!taken.mine || main(),
    act() { selected = taken!.copy; return open(); } });
  add({ id: "fg-taken-others", icon: "look", tone: () => taken?.copy ? "normal" : "primary", label: "See other worlds", hidden: () => !taken || !!taken.mine || main(), act: () => browse.show("Community") });
  add({ id: "fg-guest-built", kind: "line", icon: "save", hidden: () => main() || !builtApart(), act() {}, label: apartWords });
  add({ id: "fg-guest-built-copy", icon: "save", tone: "primary", hidden: () => main() || !builtApart() || !f.stream?.overlay.length, label: "Save what's on screen as a world of its own", act: () => fullCopy() });
  add({ id: "fg-guest-built-open", icon: "folder", hidden: () => main() || !builtApart() || !ofAccount(), label: "Open what the account built", act: async () => {
    const from = ofAccount()!;
    if (await openBuilt(from)) say("What you built in " + from.name + ". Save a full copy to use every tool.");
  } });
  add({ id: "fg-guest-tab", kind: "line", icon: "save", hidden: () => main() || !tabApart(), act() {}, label: tabWords });
  add({ id: "fg-guest-tab-open", icon: "folder", hidden: () => main() || !tabApart() || !canOpen(twoTabs!.theirs), label: "Open what the other tab built", act: async () => {
    const from = twoTabs!.theirs;
    if (await openBuilt(from)) say("What the other tab built in " + from.name + ". Save a full copy to use every tool.");
  } });
  for (let i = 0; i < 8; i++) {
    const at = () => built.filter((b) => !isOnScreen(b) && !(builtApart() && b === ofAccount()) && !(tabApart() && b.root === twoTabs!.theirs.root && (b.home ?? localPrefix(who)) === twoTabs!.theirs.home))[i];
    add({ id: "fg-built-" + i, icon: "folder", label: () => "What you built in " + at()!.name + beforeSignIn(at()!), hidden: () => main() || !at(), act: async () => {
      const from = at()!;
      if (await openBuilt(from)) say("What you built in " + from.name + beforeSignIn(from) + ". Save a full copy to use every tool.");
    } });
  }
  add({
    id:"fg-door", icon:"link", label:"Publish or update a door…", hidden:()=>main()||f.playing,
    act:()=>run("Preparing door…",async()=>{
      const doc=snapshot();
      await review(doc,policy(),false,true);
      const prior=priorDoor?.author===who && priorDoor.world===doc.info.world ? priorDoor : undefined;
      door=new DoorDraft(prior?.details,prior?.root===doc.info.root);
      status="Review your entrance and public listing. The host approves each door.";
    }),
  });
  add({
    id: "fg-save",
    icon: "save",
    // Beside a question its answer is the bright one, and right after deleting it is Undo.
    tone: () => (asksBack() || goneNow() ? "normal" : "primary"),
    // While it asks about this very world, both answers say what becomes of it, and Save isn't a third.
    // Nor while just this is being saved. What is built meanwhile can be saved too, and waits its turn.
    hidden: () => main() || nothingHere() || sending?.root === f.root || (!f.stream && isThere()) || (!!asksBack() && asksBack()!.world === active?.world),
    label: () => f.stream ? "Save a full copy" : whereKept()?.presses.includes("keep-this") ? PRESSES["keep-this"] :
      f.team?.active && !f.team.hosting
        ? "Save a co-op copy"
        : (who ? "Save to account" : "Save locally") +
          " · " +
          (nameNow() ?? (level && level.root === f.root ? level.name + " copy" : unnamed())),
    act: () => (!f.stream && whereKept()?.presses.includes("keep-this") ? keepThis() : save()),
  });
  // Immutable local atlas heads are independent of ordinary account saves.
  // Switching is explicit while only one editable district can be resident.
  let heads:AtlasHead[]|undefined, atlasPage=0;
  let currentAtlas:{head:AtlasHead;world:string;prefix:string}|undefined;
  const editable=()=>!f.playing&&!f.stream&&!f.team?.active&&!f.hydrating&&!f.busyDrawing&&!f.placing&&f.ready;
  const attached=()=>currentAtlas && active?.world===currentAtlas.world && currentAtlas.prefix===localPrefix(who)
    ? currentAtlas.head:undefined;
  add({id:"fg-districts",label:()=>heads?"Close local districts":"Local districts · Experimental",
    hidden:()=>main()||!editable(),
    act(){
      if(heads){heads=undefined;display();return;}
      void run("Checking local districts…",async()=>{
        const owner=who,session=accountSession,db=await openAtlasDevice(localPrefix(owner));
        try{
          const saved=await db.list();
          check(owner,session);
          heads=saved;
          atlasPage=0;
        }finally{db.close();}
      });
    }});
  const outside=()=>main()||!heads||!editable();
  add({id:"fg-district-info",kind:"line",hidden:outside,act(){},
    label:()=> "Only in this browser, signed in or not: clearing its site data deletes every district. Save before switching. Sculpt strokes continue across edges. Water simulation and objects stay in one district. Account saves cover the current district only."});
  function district(step:Address,resume?:AtlasHead){
    if(outside())return;
    void load(async()=>{
      const owner=who,session=accountSession,prefix=localPrefix(owner),root=f.root,prev=resume??attached();
      const valid=()=>session===accountSession&&owner===account(signer)&&who===owner&&f.root===root&&editable();
      const source=resume?undefined:snapshot();
      const db=await openAtlasDevice(prefix);
      try{
        const atlas=new WorldAtlas(db.store,prev?.root??null);
        if(resume){
          const doc=await readDistrict(atlas,resume.at);
          if(!doc||!valid())throw Error("Cannot reopen this district.");
          return {...doc,head:resume};
        }
        if(!source||!valid())throw Error("Finish editing before switching districts.");
        const name=prev?.name??source.info.name;
        const next=await editDistrict(atlas,source,name,step,districtReuse);
        const head:AtlasHead={name,id:prev?.id??id(),root:next.atlas.root!,at:next.current.recipe.district!};
        await db.promote(prev,head,valid);
        if(!valid())throw Error("The scene changed. Reopen the saved atlas.");
        return {...next.current,head};
      }finally{db.close();}
    });
  }
  const small=()=>outside()||f.recipe().boundsMm[3]!==320000;
  // A public atlas contains only explicitly selected, already published revisions.
  let lastPost:PublicDistrict|undefined, atlasRef="";
  const chosen=new Map<string,PublicDistrict>();
  let staging:Awaited<ReturnType<typeof stageAtlas>>|undefined;
  const noAtlas=()=>outside()||!signed();
  add({id:"fg-atlas-add",hidden:()=>noAtlas()||!lastPost||!!staging,
    label:()=>"Include last public post · "+lastPost?.at.join(", "),act(){
      if(!signed()||!lastPost||staging||lastPost.event.pubkey!==who)return;
      chosen.set(String(lastPost.at),lastPost);
      display();
    }});
  add({id:"fg-atlas-details",kind:"line",hidden:()=>noAtlas()||!chosen.size,
    label:()=>"Public atlas · "+chosen.size+" districts · start at "+chosen.values().next().value?.at.join(", ")+
      ". Each file stays public even if you cancel. Use the same Blossom folder throughout.",act(){}});
  let selectionPage=0;
  for(let i=0;i<4;i++){
    const pick=()=>Array.from(chosen.values())[selectionPage*4+i];
    add({id:"fg-atlas-item-"+i,hidden:()=>noAtlas()||!pick(),
      label:()=>{const p=pick();return p?(staging?"Included ":"Remove ")+p.at.join(", ")+" · "+p.event.id.slice(0,12):"";},
      act(){const p=pick();if(!p||staging)return;chosen.delete(String(p.at));selectionPage=0;display();}});
  }
  add({id:"fg-atlas-next",hidden:()=>noAtlas()||chosen.size<=4,label:"Review more districts",act(){
    selectionPage=(selectionPage+1)%Math.ceil(chosen.size/4);display();
  }});
  add({id:"fg-atlas-check",hidden:()=>noAtlas()||!chosen.size||!!staging,label:"Verify selected public districts",
    act:()=>run("Verifying published files…",async()=>{
      const owner=who;
      if(!owner||!signed())throw Error("Sign in to review the atlas.");
      const session=accountSession, selection=[...chosen.values()];
      const guard=()=>check(owner,session);
      await prepareHosts();
      guard();
      const next=await stageAtlas(owner,selection,undefined,guard);
      guard();
      staging=next;
      say("Districts verified. Approve each public index file.");
    })});
  add({id:"fg-atlas-file",tone:"warn",hidden:()=>noAtlas()||!staging||staging.progress[0]===staging.progress[1],
    label:()=>"Save public atlas index "+((staging?.progress[0]??0)+1)+" / "+staging?.progress[1],
    act:()=>run("Verifying atlas file…",async()=>{
      const owner=who, stage=staging;
      if(!stage||!owner)throw Error("Review first.");
      await stage.save(signer,()=>{check(owner);if(stage!==staging)throw Error("Review again.");});
      say("Public file verified.");
    })});
  add({id:"fg-atlas-post",tone:"warn",hidden:()=>noAtlas()||!staging||staging.progress[0]!==staging.progress[1],
    label:"Sign and publish public atlas",act:()=>run("Checking public atlas…",async()=>{
      const owner=who,stage=staging;
      if(!stage||!owner)throw Error("Review first.");
      const current=()=>owner===who&&signed()&&stage===staging;
      const note=await stage.review(()=>{if(!current())throw Error("Review again.");});
      const ref=await postAtlas(note,signer,current);
      if(!current())throw Error("Account changed.");
      atlasRef=ref;
      staging=undefined;
      say("Published atlas. Copy the link below.");
    })});
  add({id:"fg-atlas-clear",hidden:()=>noAtlas()||!chosen.size,label:"Clear public selection",act(){
    staging=undefined;chosen.clear();selectionPage=0;display();
  }});
  add({id:"fg-atlas-copy",kind:"copy",hidden:()=>main()||!atlasRef,label:"Copy last public atlas link",
    copy:()=>location.origin+"/?atlas="+atlasRef,act(){}});
  add({id:"fg-district-save",hidden:small,label:()=>attached()?"Save district "+(f.recipe().district??attached()!.at).join(", "):"Start local atlas from 640 m copy",
    act:()=>district([0,0])});
  for(const [dir,x,z] of [["east",1,0],["west",-1,0],["north",0,-1],["south",0,1]] as const)
    add({id:"fg-district-"+dir,hidden:()=>small()||!attached(),label:"Save and open "+dir,act:()=>district([x,z])});
  for(let i=0;i<5;i++){
    const entry=()=>heads?.[atlasPage*5+i];
    add({id:"fg-district-resume-"+i,hidden:()=>outside()||!entry(),
      label:()=>{const h=entry();return h?"Resume "+h.name+" · "+h.at.join(", "):"Resume district";},
      act:()=>{const h=entry();if(h)district([0,0],h);}});
  }
  add({id:"fg-district-more",hidden:()=>outside()||heads!.length<=5,label:"More local atlases",act:()=>{
    atlasPage=(atlasPage+1)%Math.ceil(heads!.length/5);display();
  }});
  add({
    id: "fg-back",
    icon: "previous",
    label: () => (selected && history ? "Back to versions" : "Back to My Worlds"),
    hidden: () => takesAway() || makingRoom || !selected && !history && !bin && !loose && !choosing && !confirm && !reviewAfterLogin,
    act: () => back(),
  });
  const roomed = () => !!who && !main() && offered();
  add({ id: "fg-room", icon: "save", label: () => "Make room" + (going.length ? " · " + plural(going.length, "older version") : "") + "…", hidden: () => !roomed(), act() { reviewRoom(true); c.add(); } });
  add({ id: "fg-room-why", kind: "line", hidden: () => !roomed() || notNow, act() {},
    label: () => going.length ? "Every save stays in your account until it is full. Older versions can make room for new ones."
      : ROOM_FULL + " Older versions can make room for new ones." });
  const noneLeft = () => !!who && !main() && stuck;
  add({ id: "fg-room-none", kind: "line", tone: "warn", hidden: () => !noneLeft(), act() {}, label: () => ROOM_FULL + " " + NONE_CAN_GO + (f.inXR ? " " + ROOM_LATER : "") });
  add({ id: "fg-room-page", icon: "door", label: "Get more room", detail: "Opens your account at BitRelay", hidden: () => !noneLeft() || f.inXR, act: () => void window.open(ROOM_PAGE, "_blank", "noopener") });
  add({ id: "fg-room-ask", kind: "line", hidden: () => !makingRoom, act() {}, label: () => roomQuestion(going, !!isFull(), isFull() ? 0 : roomShare) });
  add({ id: "fg-room-yes", icon: "close", tone: "warn", label: () => going.length ? "Let " + plural(going.length, "older version") + " go" : "Let older versions go", hidden: () => !makingRoom, act: makeRoom });
  add({ id: "fg-room-no", icon: "previous", label: "Not now", careful: false, hidden: () => !makingRoom, act: notNowRoom });
  add({ id: "fg-room-which", icon: "list", label: "Which ones?", careful: false, on: () => whichShown, hidden: () => !makingRoom, act() { whichShown = !whichShown; c.add(); } });
  add({ id: "fg-room-list", kind: "line", hidden: () => !makingRoom || !whichShown, act() {}, label: () => whichOnes(going, !!isFull()) });
  add({
    id: "fg-count",
    kind: "line",
    icon: "list",
    label: () =>
      bin
        ? "Deleted worlds · Choose one to bring it back" + (who && binned().some(inAccount) ? ". In your account that works for " + BACK_DAYS + " days." : "")
        : loose
        ? "Not saved yet · Drawings kept on this device"
        : choosing
        ? "From before you signed in · Press a world to leave it out" + (guests.length > pageSize ? " · " + (page + 1) + " / " + Math.ceil(guests.length / pageSize) : "")
        : shown.length
        ? (history ? "Versions" : "Worlds") + " · " + (page + 1) + " / " + Math.ceil(shown.length / pageSize)
        : "Save a landscape to see it here.",
    hidden: () => makingRoom || !!taking || !!selected || !!confirm || droppingGuests || !!droppingLeft || !shown.length && !bin && !loose && !choosing && nothingHere(),
    act() {},
  });
  add({ id: "fg-silent", kind: "line", label: ACCOUNT_SILENT, hidden: () => !who || !answer.silent || !!answer.events || main(), act() {} });
  let more=false;
  add({id:"fg-worlds-more",label:"More",hidden:()=>!f.inXR||main(),on:()=>more,act(){more=!more;}});
  add({id:"fg-sort",label:()=>alphabetical?"Sort by recent":"Sort by name",hidden:()=>main()||shown.length<2,
    act(){alphabetical=!alphabetical;page=0;display();}});
  add({id:"fg-rename",kind:"field",holds:()=>selected?labels.name(selected):"",
    label:"Rename on this device",hidden:()=>none()||!!history||isOther(selected),
    act(value){
      if(!selected || none() || history || isOther(selected))return;
      try{labels.rename(selected,value??"");say("The saved name stays “"+selected.name+"”.");display();}
      catch{say("This device couldn't keep the new name.");}
    }});
  for (let i = 0; i < pageSize; i++) {
    const row = () => shown[page * pageSize + i];
    add({
      id: "fg-tile-" + i,
      kind: "tile",
      picture: () => (row() ? image(row()) : null),
      mark: () => (row() && shownThere(row()) && !amiss(row()) ? "check" : "save"),
      label: () => (isOther(row()) ? otherWords(putAside()!.pair.chose === "here" ? "there" : "here", row()!.date, asideOnlyHere(putAside()!.pair)) : row() ? ((history && keptName(older, row().event)) || (history ? row().name : labels.name(row()))) + (history ? " · " + dated(row()) : (amiss(row()) ? " · " + amiss(row()) : (row().world === active?.world ? " · " + OPEN_NOW : "") + " · " + (twoIn(row().world) ? TWO : placeWords(row())))) + (history && row().root === onScreen() ? " · on screen now" : "") : ""),
      hidden: () => makingRoom || !!taking || !!selected || bin || loose || choosing || !!confirm || !row(),
      act() {
        selected = row();
        // Its file may be gone from this device: then it says so before somebody tries.
        if (selected) void hereOf(selected).then(() => c.add());
        if (selected) void lookPublic(selected.world);
      },
    });
    const gone = () => bin ? binned()[page * pageSize + i] : undefined;
    add({
      id: "fg-gone-" + i,
      icon: "rewind",
      label: () => (gone() ? deletedName(gone()) + " · deleted " + when(gone()!.at) + daysWords(gone()!) : ""),
      hidden: () => !gone(),
      act: () => bringBack(gone()!),
    });
    const before = () => choosing && !droppingGuests ? guests[page * pageSize + i] : undefined;
    add({ id: "fg-before-" + i, kind: "tile", picture: () => (before() ? image(before()!) : null), mark: () => (before() && !leftOut.has(before()!.world) ? "check" : "close"), hidden: () => !before(),
      label: () => (before() ? before()!.name + " · " + (leftOut.has(before()!.world) ? "left out" : dated(before()!)) : ""),
      act() { const g = before()!; if (!leftOut.delete(g.world)) leftOut.add(g.world); c.add(); } });
    const draft = () => loose && !dropping ? drafts[page * pageSize + i] : undefined;
    add({ id: "fg-loose-" + i, icon: "play", label: () => draft() ? (draft()!.small ? "Go on · one step apart · " : "Go on · ") + draftWords(draft()!) : "", hidden: () => !draft(), act: () => goOn(draft()!) });
    add({ id: "fg-loose-delete-" + i, icon: "close", label: "Delete this drawing…", hidden: () => !draft(), act() { dropping = draft(); c.add(); } });
  }
  add({
    id: "fg-prev",
    icon: "previous",
    label: "Previous",
    hidden: () => makingRoom || !!selected || !!confirm || droppingGuests || !!droppingLeft || page === 0,
    act() {
      page--;
    },
  });
  add({
    id: "fg-next",
    icon: "next",
    label: "Next",
    hidden: () => makingRoom || !!selected || !!confirm || droppingGuests || !!droppingLeft || (page + 1) * pageSize >= count(),
    act() {
      page++;
    },
  });
  add({
    id: "fg-details",
    kind: "tile",
    picture: () => (selected ? image(selected) : null),
    label: () => selected ? history ? selected.name : labels.name(selected) : "",
    hidden: () => !selected || !!taking,
    act() {},
  });
  add({
    id: "fg-meta",
    kind: "line",
    label: () =>
      selected
        ? [
            ...(removing ? [] : [placeWords(selected, !!history)]),
            (removing ? "Last changed " : "Saved ") + (removing ? when(changedAt(selected)) : dated(selected)),
          ].filter((s) => s !== NOT_HERE).concat(removing ? [] : madeOf(selected.count, ...(holds.get(selected.root) ?? [0, 0, 0] as const))).filter(Boolean).join(" · ")
        : "",
    hidden: () => !selected || !!taking,
    act() {},
  });
  add({
    id: "fg-waits",
    kind: "line",
    tone: "warn",
    // Whoever is here now is somebody else, or may be: it says neither whose it is, nor what.
    label: "A drawing here isn't saved anywhere yet. Its account gets it back by signing in. Keep this tab open.",
    hidden: () => !waitsInTab || main(),
    act() {},
  });
  add({
    id: "fg-lost",
    kind: "line",
    tone: "warn",
    label: "This device no longer has this world.",
    // One that the account has opens as always. It may never have been on this device.
    hidden: () => none() || !!selected!.event || !lost.has(selected!.root),
    act() {},
  });
  add({
    id: "fg-open",
    icon: "play",
    tone: "primary",
    label: "Open world",
    hidden: () => closed() || !!history,
    act: () => open(),
  });
  add({
    id: "fg-play-save",
    icon: "step",
    label: "Playtest a copy",
    hidden: closed,
    act() {
      const row = selected!;
      return load(() => retrieve(row), true, true);
    },
  });
  add({ id: "fg-skybox", icon: "look", label: f.far ? "Use as far scenery" : "Use as 3D skybox", hidden: closed, act: () => skybox() });
  add({
    id: "fg-copy",
    icon: "repeat",
    label: () => (history ? "Restore as a copy" : "Open as a copy"),
    hidden: () => closed() || isOther(selected),
    act: () => open(true),
  });
  add({ id: "fg-two-instead", icon: "play", tone: "primary", label: "Go on with this one instead", hidden: () => closed() || !isOther(selected), act: () => void goOnInstead(selected!) });
  add({ id: "fg-two-own", icon: "repeat", label: "Make it a world of its own", hidden: () => closed() || !isOther(selected), act: () => void madeItsOwn(selected!) });
  add({
    id: "fg-history",
    icon: "rewind",
    label: "Earlier versions",
    hidden: () => none() || !!history,
    act() {
      history = selected!.world;
      selected = undefined;
      page = 0;
      display();
    },
  });
  const mine = () => (history && selected?.event && who && older ? keptName(older, selected.event) : undefined);
  add({ id: "fg-keep-now", kind: "line", icon: "check", hidden: () => none() || !mine(), act() {}, label: () => "Kept as “" + mine() + "”" });
  add({ id: "fg-keep", kind: "field", holds: () => mine() ?? "", icon: "save", label: () => (mine() ? "Change the name" : "Name this version"), hidden: () => none() || mine() === undefined,
    act(name) {
      const words = title(name ?? "");
      if (!words) return c.say("Type a name for this version.");
      void keepVersion(selected!, words);
    } });
  add({ id: "fg-keep-not", icon: "close", label: "Don't keep it any longer", hidden: () => none() || !mine(), act: () => keepVersion(selected!, null) });
  add({
    id: "fg-exact",
    kind: "copy",
    icon: "link",
    label: "Copy private version · nevent",
    hidden: () => none() || !selected?.event || !who,
    copy: () => (selected?.event && who ? eventRef(selected.event, who) : ""),
    act() {},
  });
  add({
    id: "fg-latest",
    kind: "copy",
    icon: "link",
    label: "Copy private latest · naddr",
    hidden: () => none() || !selected?.address || !who,
    copy: () => (selected?.address && who ? headRef(selected.address, who) : ""),
    act() {},
  });
  add({ id: "fg-down-door", kind: "line", label: "This world has a door, and stays open.", hidden: () => none() || !!history || !doorOf(selected!.world), act() {} });
  add({ id: "fg-down-world", icon: "close", label: "Take it down…", hidden: () => none() || !!history || !isPublic(selected!.world) || !!downHere()?.more?.length, act: () => askDown(selected!.world, selected!.name, "world") });
  const outNow = () => (taking ? outs.get(taking.world) : undefined);
  // BitLogin's question in a headset names only so many.
  const tooMany = () => f.inXR && signer.vr.includes("post") && (outNow()?.posts.length ?? 0) > HEADSET_MOST;
  /** An earlier post that is known and that nobody shows just now. */
  const missed = () => downs.some((d) => d.world === taking?.world && d.more?.length) && !!outNow()?.silent.length;
  const asks = () => !!taking && !!outNow()?.posts.length && !tooMany() && !doorOf(taking.world);
  add({
    id: "fg-down-ask", kind: "line", hidden: () => !taking, act() {},
    label() {
      const out = outNow(), { name, copy } = taking!;
      if (!out || (out.posts.length && !copy)) return "One moment…";
      if (!out.reached) return nobodyReached(name);
      if (doorOf(taking!.world)) return "This world has a door, and stays open.";
      if (tooMany()) return "Take it down on a phone or computer.";
      if (!out.posts.length && missed()) return earlierPublic(name) + " The place that keeps it isn't answering. Try again later.";
      if (!out.posts.length) return name + " isn't public any more.";
      return copy === "last" ? "This is your last copy. Save it first." : copy === "unknown" ? "I can't see a copy of this in your worlds. Save it first."
        : downQuestion(name, !!taking!.large);
    },
  });
  add({ id: "fg-down-save", icon: "save", tone: "primary", label: "Save it to My Worlds", hidden: () => !asks() || !taking!.copy || taking!.copy === "here", act: saveOut });
  add({ id: "fg-down-yes", icon: "close", tone: "warn", label: "Take it down", hidden: () => !asks() || taking!.copy !== "here", act: takeDown });
  add({ id: "fg-down-look", icon: "repeat", label: "Try again", hidden: () => !taking || !outNow() || (outNow()!.reached && (!!outNow()!.posts.length || !missed())), act: () => lookPublic(taking!.world, true) });
  add({ id: "fg-down-told", kind: "line", icon: "link", label: () => (downHere() ? downWords(downHere()!) : ""), hidden: () => !downHere(), act() {} });
  add({ id: "fg-down-more", icon: "close", label: "Take it down…", hidden: () => !downHere()?.more?.length, act: () => { const d = downHere()!; askDown(d.world, d.name, "world"); } });
  add({ id: "fg-down-again", icon: "repeat", label: "Try again", hidden: () => !downHere() || !!downHere()!.more?.length, act() {
    const d = downHere()!;
    return run("Taking it down…", async () => {
      await trying;
      await tryDowns([d]);
      const now = downs.find((o) => o.event.id === d.event.id);
      if (now) sayDown(downWords(now));
    });
  } });
  add({ id: "fg-down-fine", icon: "check", label: "Fine", hidden: () => !downHere()?.closed || !!downHere()!.more?.length, act() {
    const d = downHere()!;
    downs = downs.map((o) => (o === d ? { ...o, fine: true } : o));
    keepDowns();
    c.add();
  } });
  add({ id: "fg-delete", icon: "close", label: "Delete world…", hidden: () => none() || !!history, act() {
    // Its mark for the other devices is a record the test doesn't sign.
    if (savingTest.who && rows.some((r) => r.world === selected!.world && isFiled(r))) return say(SAYS.later);
    removing = true;
    askAbout(selected!.world);
    void lookPublic(selected!.world);
    currentDoors().then((now) => { openDoors = now; c.add(); }, () => {});
  } });
  add({
    id: "fg-delete-ask", kind: "line", hidden: () => !removing, act() {},
    label() {
      const own = rows.filter((r) => r.world === selected?.world);
      const label = selected ? labels.name(selected) : "";
      const name = selected && label !== selected.name ? label + " (saved as “" + selected.name + "”)" : label;
      if (about.again) return deleteAgain(name, !own.some(r => r.event));
      return deleteQuestion(name, own.some((r) => r.event), doorOf(selected?.world)?.name ?? (openDoors ? null : undefined), isPublic(selected?.world));
    },
  });
  add({ id: "fg-down-too", icon: "close", label: "Take it down…", hidden: () => !removing || !isPublic(selected?.world), act: () => askDown(selected!.world, selected!.name, "delete") });
  add({ id: "fg-delete-yes", icon: "close", tone: "warn", label: () => "Delete " + (selected ? labels.name(selected) : "world"), hidden: () => !removing, act: remove });
  add({ id: "fg-undelete", icon: "rewind", tone: "primary", label: () => "Undo · bring " + deletedName(goneNow()) + " back", hidden: () => main() || !goneNow(), act: () => { const m = goneNow(); if (m) return bringBack(m); } });
  add({ id: "fg-as", icon: "note", kind: "field", label: "Save as", hidden: () => main() || nothingHere(), act: (name) => save(name ?? "") });
  const policy = () => visitorPolicy(f.blockout.state.visitors ?? (level ?? defaults));
  let settings = false;
  add({
    id: "fg-visitors", icon: "people", hidden: main,
    label: () => settings ? "Hide visitor settings" : "Visitor settings",
    act() { settings = !settings; c.add(); },
  });
  add({ id: "fg-refresh", icon: "repeat", label: "Refresh My Worlds", hidden: main, act() { asked = true; outs.clear(); return refreshNow(); } });
  add({ id: "fg-missing", icon: "look", label: "Look for missing worlds", hidden: () => main() || !signed(), act: () => lookForMissing(false) });
  add({ id: "fg-further", icon: "look", label: "Keep looking", hidden: () => main() || !signed() || further?.who !== who, act: () => lookForMissing(true) });
  // Shown while everything else here waits.
  actions.push({ id: "fg-stop", section: "my-worlds", icon: "close", label: "Stop looking", hidden: () => looking !== "going" || browse.active(),
    act() { looking = "stop"; c.add(); } });
  add({ id: "fg-drop-ask", kind: "line", hidden: () => !dropping, act() {},
    label: () => dropping ? "Delete this drawing (" + draftWords(dropping) + ")? " + (sure ? "It is only on this device and can't be brought back." : "Your account's list couldn't be read, so it may be saved there. On this device it can't be brought back.") + (dropping.kin ? " Others begun the same way stay." : "") : "" });
  add({ id: "fg-drop-yes", icon: "close", tone: "warn", label: "Delete drawing", hidden: () => !dropping, act: () => drop(dropping!) });
  const told = () => !!who && !main() && guests.length > 0, it = (n: number) => (n === 1 ? "it" : "them");
  const chooseGuests = () => { choosing = true; page = 0; display(); };
  add({ id: "fg-guest-line", kind: "line", icon: "save", hidden: () => !told() || quietGuests(), act() {},
    label: () => plural(guests.length, "world") + " from before you signed in " + (guests.length === 1 ? "is" : "are") + " on this device." });
  add({ id: "fg-guest-look", icon: "save", hidden: () => !told() || quietGuests(), label: () => "Save " + it(guests.length) + " to your account…", act: chooseGuests });
  add({ id: "fg-guest-later", icon: "close", label: "Not now", hidden: () => !told() || quietGuests(), act() {
    try { near.setItem(laterAt(), JSON.stringify(guests.map((g) => g.world))); } catch { /* Asked again on the next visit. */ }
    c.add();
  } });
  add({ id: "fg-earlier", icon: "save", hidden: () => !told() || !quietGuests(), label: () => "From before you signed in · " + plural(guests.length, "world"), act: chooseGuests });
  add({ id: "fg-bring-yes", icon: "save", tone: "primary", hidden: () => !choosing || droppingGuests || !chosenGuests().length, act: bringChosen,
    label: () => "Save " + plural(chosenGuests().length, "world") + " to your account" });
  add({ id: "fg-bring-drop", icon: "close", hidden: () => !choosing || droppingGuests || !asideGuests().length, act() { droppingGuests = true; c.add(); },
    label: () => "Delete " + (asideGuests().length === 1 ? asideGuests()[0]!.name : "the " + asideGuests().length + " left out") + " from this device…" });
  add({ id: "fg-bring-ask", kind: "line", hidden: () => !droppingGuests, act() {}, label: () => {
    const these = asideGuests();
    return "Delete " + (these.length > 3 ? "the " + these.length + " worlds you left out" : these.map((g) => g.name).join(", ")) + " from this device? Signed out, Deleted worlds can bring " + it(these.length) + " back.";
  } });
  add({ id: "fg-bring-sure", icon: "close", tone: "warn", hidden: () => !droppingGuests, label: () => "Delete " + plural(asideGuests().length, "world"), act: dropGuests });
  const few = () => behind().length + heldBack();
  add({ id: "fg-behind-line", kind: "line", label: () => behindWords(few()), hidden: () => main() || !few(), act() {} });
  add({ id: "fg-behind-save", icon: "save", label: () => few() === 1 ? "Save it to your account" : "Save them to your account", hidden: () => main() || !few(), act: () => sendBehind() });
  add({ id: "fg-since-line", kind: "line", hidden: () => !asksBack(), act() {}, label: question });
  add({ id: "fg-since-back", icon: "folder", tone: "primary", label: "Bring it back", hidden: () => !asksBack(), act: read(bringSaveBack) });
  add({ id: "fg-since-leave", icon: "close", label: "Leave it deleted", hidden: () => !asksBack(),
    detail: () => (asksBack() && asksBack()!.world === active?.world ? "What's on screen stays, as a new world." : ""), act: read(() => {
    const { world, root } = asksBack()!;
    since(world);
    inHand.delete(root);
    // What is on screen stays, and is a new world from here on.
    if (active?.world === world) active = undefined;
    c.add();
  }) });
  add({ id: "fg-undone-line", kind: "line", hidden: () => !undoneNow(), act() {}, label: undoneLine });
  // Where "Bring it back" stood the harmless one stands.
  add({ id: "fg-undone-keep", icon: "check", label: "Keep it", hidden: () => !undoneNow(), act: read(() => { const u = undoneNow(); undone = undone.filter((o) => o !== u); c.add(); }) });
  add({ id: "fg-undone-delete", icon: "close", tone: "warn", label: () => (undoneNow()?.how === "back" ? "Delete it again" : "Delete it"), hidden: () => !undoneNow(), act: read(() => {
    const { world, how } = undoneNow()!;
    selected = undoneRow();
    askAbout(world);
    // The question about this one was answered already. Deleted by another device, it is asked here for the first time.
    if (how !== "saving") return remove();
    removing = true;
    c.add();
  }) });
  add({ id: "fg-stayed-line", kind: "line", hidden: () => main() || !stayed().length, act() {},
    label: () => stayed()[0] ? twoWords(stayed()[0]!.name) : "" });
  add({ id: "fg-stayed-open", icon: "folder", label: "Open it as a world of its own", hidden: () => main() || !stayed().length, act: openStayed });
  add({ id: "fg-stayed-fine", icon: "close", label: "Don't show this again", hidden: () => main() || !stayed().length,
    act() { const row = stayed()[0]; if (row) stays([row.world, row.root], true); } });
  add({ id: "fg-loose", icon: "save", label: () => whole() ? "Not saved yet · " + whole() : "Not saved yet · small steps", hidden: () => main() || !drafts.length,
    act() { loose = true; page = 0; } });
  add({ id: "fg-bin", icon: "rewind", label: () => "Deleted worlds · " + binned().length, hidden: () => main() || !binned().length,
    act() { bin = true; page = 0; void startDays().catch(() => { /* They begin the next time. */ }); } });
  // One for each trip that never came back. This tab's own opens by itself first.
  const stillLeft = () => (comingBack === "opening" ? [] : envelopes.filter((e) => e.prefix === localPrefix(who) && (comingBack || e.key !== tourLeft?.key))), fullOfLeft = () => stillLeft().length >= mostLeft;
  const leftName = (e?: Envelope) => e?.name ?? "Unsaved drawing", leftAt = (e?: Envelope) => when(e?.at ?? 0);
  /** What is on screen is kept first, as on the way through a door. Else it stays there, and the sentence says why. */
  const keptFirst = async () => {
    const owner = who, session = accountSession, { stream, prefix } = f;
    let kept = false;
    await run("Keeping what is open…", () => departForTour(f, () => check(owner, session), saving, (at) => device.getItem(at), async () => {
      if (stream) await device.prepare(stream.draftKey(stream.home ?? prefix));
      await preserveDraft(owner, f.root, true);
    }, () => { kept = true; }));
    return kept;
  };
  /** Tried, and not open: then nothing is promised of it. */
  const wontOpen = (e?: Envelope) => !!e && (e.key === tourLeft?.key || stayedShut.has(e.key));
  add({ id: "fg-again-line", kind: "line", icon: "repeat", hidden: () => main() || !fullOfLeft(), label: "These drawings are still waiting", act() {} });
  for (let i = 0; i < mostLeft; i++) {
    const it = () => stillLeft()[i], id = "fg-again" + (i ? "-" + i : ""), hidden = () => main() || !it();
    // Five of each stand in pairs, Open beside Remove.
    add({ id, icon: "repeat", tone: () => (fullOfLeft() ? "normal" : "primary"), hidden, label: () => (fullOfLeft() ? "Open " + leftName(it()) : "Open what you left again · " + leftName(it())),
      detail: () => "You left it on " + leftAt(it()) + ". " + (it()?.back ? "You had it open again since, and something else stands in its place now." : wontOpen(it()) ? "It couldn't be opened just now." : "Nothing of it is lost."), act: async () => {
        const left = it();
        if (left && await keptFirst() && !await openLeft(left) && left.prefix === localPrefix(who)) say(leftName(left) + " couldn't be opened. It still waits here.");
      } });
    // At the limit, and for one that couldn't be opened: it may never open again, and nobody is held up by that.
    add({ id: id + "-remove", icon: "close", hidden: () => hidden() || !(fullOfLeft() || wontOpen(it()) || it()!.back), label: () => "Remove " + leftName(it()), detail: () => "You left it on " + leftAt(it()) + ".",
      act() { droppingLeft = it(); askedAt = performance.now(); c.add(); } });
  }
  add({ id: "fg-again-ask", kind: "line", hidden: () => !droppingLeft, act() {},
    label: () => "Remove " + leftName(droppingLeft) + ", which you left on " + leftAt(droppingLeft) + "? What you built there is gone for good, unless it is saved in My Worlds too." });
  add({ id: "fg-again-sure", icon: "close", tone: "warn", hidden: () => !droppingLeft, label: () => "Remove " + leftName(droppingLeft), act() {
    // It may stand where the hand just pressed.
    const left = droppingLeft;
    if (!left || left.prefix !== localPrefix(who) || performance.now() - askedAt < 500) return;
    droppingLeft = undefined;
    if (tourLeft?.key === left.key) tourLeft = comingBack = undefined;
    void dropLeft(left.key).then(lookLeft);
    lookLeft();
  } });
  add({
    id: "fg-draft",
    icon: "rewind",
    label: "Resume last draft on this device",
    hidden: () => main() || !hasDraft(),
    act: () => resume(),
  });
  function resume(expected?: string) {
    return load(() => draftOf(expected));
  }
  async function draftOf(expected?: string): ReturnType<Parameters<typeof load>[0]> {
    const prefix = localPrefix(who);
    const root = device.getItem(prefix + "last");
    const info = root ? lastIn(root) : undefined;
    if (!root || (expected && expected !== root && expected !== info?.root)) throw Error("Draft changed. Refresh My Worlds.");
    // One that My Worlds has: from this device, or from the account where this device doesn't have all of it any more.
    if (info) return complete(info, await retrieve(info));
    const text = await device.body(prefix + root).catch(() => null);
    let kept: unknown;
    try { kept = JSON.parse(text ?? "null"); } catch { /* Not whole. */ }
    if (kept && needsNewer(kept)) throw Error(newerWords(1));
    const recipe = await drawnHere(prefix, root);
    if (!recipe) throw Error("This device no longer has this world.");
    return { recipe };
  }
  /** `?resume=1` put a guest's last drawing on screen as it was written down. Where it is a saved world with edits beside it, that world opens, with all of them. */
  let asWritten = !offerDraft && !link && !level && new URL(location.href).searchParams.get("resume") === "1";
  async function resumed() {
    const lib = library(), root = f.root, row = !active && root && f.prefix === lib.prefix && root === device.getItem(lib.prefix + "last") ? lastIn(root, lib) : undefined;
    asWritten = false;
    const doc = row && await lib.get(row).catch(() => undefined), got = doc && await complete(row, doc);
    if (got && (got.kept || got.shut)) await soon(() => (f.root === root && !active ? load(async () => got) : undefined));
  }
  function hasDraft() {
    try {
      return !!device.getItem(localPrefix(who) + "last");
    } catch {
      return false;
    }
  }
  add({
    id:"fg-pump-house",icon:"look",label:"Pump House · Effects & lighting",hidden:main,
    act:()=>load(async()=>{
      const result=await opening(new URL("/?recipe=/pump-house.json",location.href));
      if(result.refused)throw Error("Pump House unavailable. Try again.");
      return result;
    },false,false,undefined,"pump-house"),
  });
  add({
    id:"fg-ferry",icon:"look",label:"Ferry Inn · Edit 640 m",
    hidden:main,act:()=>load(async()=>({recipe:(await import("./ferry-trial.js")).ferryTrial()}),false,false,undefined,"ferry"),
  });
  add({
    id:"fg-region640",icon:"play",label:"Bellwater · Stream & sculpt 640 m",hidden:main,
    act:()=>load(()=>BlossomTiles.example(),false,false,"bellwater640"),
  });
  add({
    id:"fg-bellwater640",icon:"look",label:"Bellwater · Edit 640 m",hidden:main,
    act:()=>load(async()=>({recipe:(await import("./stress640.js")).stressWorld640()}),false,false,"bellwater640"),
  });
  add({
    id:"fg-bellwater",icon:"look",label:"Bellwater Pass · Edit 320 m",hidden:main,
    act:()=>load(async()=>{
      const {highlands,highlandGroves}=await import("./highlands.js");
      const recipe=highlands();
      // A playable showcase can regenerate these stands. An editor copy
      // needs each tree in the recipe for selection, removal and replay.
      recipe.studio!.plants=[...(recipe.studio!.plants??[]),...highlandGroves().flat()];
      return {recipe};
    },false,false,"highlands"),
  });
  add({
    id:"fg-split-falls",icon:"look",label:"Split Falls · Layered streams",hidden:main,
    act:()=>load(async()=>{
      const result=await opening(new URL("/?recipe=/split-falls.json",location.href));
      if(result.refused)throw Error("Split Falls unavailable. Try again.");
      return result;
    },false,false,undefined,"split-falls"),
  });
  add({
    id:"fg-oak-grove",icon:"look",label:"Oak Grove · Compare three styles",hidden:main,
    act:()=>load(async()=>{
      const result=await opening(new URL("/?recipe=/oak-grove.json",location.href));
      if(result.refused)throw Error("Oak Grove unavailable. Try again.");
      return result;
    },false,false,undefined,"oak-grove"),
  });
  add({
    id: "fg-woodland-dive", icon:"play", label:"Woodland Dive · Game HUD example", hidden:main,
    act:()=>load(async()=>{
      const result=await opening(new URL("/?example=woodland-dive",location.href));
      if(result.refused)throw Error("Woodland unavailable. Try again.");
      return result;
    },false,true,undefined,"woodland-dive"),
  });
  add({
    id: "fg-reference",
    kind: "field",
    fits: "plain",
    icon: "link",
    label: "Open nevent or naddr",
    hidden: main,
    act: (s) => fromRef(s ?? ""),
  });
  add({
    id:"fg-download", label:"Download world · unencrypted", icon:"save", hidden:()=>main()||f.inXR,
    act:()=>run("Preparing file…",async()=>{
      const doc=snapshot();
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([new Uint8Array(fileOf(doc))],{type:"application/json"}));
      link.download=doc.info.name+".forge.json";
      try{link.click();status="Download requested. Check your downloads before closing.";}
      finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
    })
  });
  add({
    id:"fg-import", kind:"file", label:"Open local world as copy", icon:"bag", hidden:()=>main()||f.inXR,
    act:(_,file)=>load(async()=>{
      if(!file||file.size>MAX_BYTES) throw Error("Choose a Forge world up to 1 MB.");
      return fromFile(new Uint8Array(await file.arrayBuffer()));
    },true)
  });
  add({
    id: "fg-files",
    icon: "bag",
    label: "Open from BitLogin Files",
    hidden: () => main() || !who,
    act: () =>
      load(async () => {
        const file = await signer.pickFile();
        if (!file) throw Error("No file selected.");
        return fromFile(file.bytes);
      }, true),
  });
  add({
    id: "fg-backup",
    icon: "save",
    label: "Save private copy to Files",
    hidden: () => main() || !who,
    act: () =>
      run("Waiting for Files…", async () => {
        const doc = snapshot();
        const saved = await signer.saveFile({
          name: doc.info.name + ".forge.json",
          type: "application/json",
          private: true,
          bytes: fileOf(doc),
        });
        say(saved?.private ? "Private file saved." : "Private save not confirmed.");
      }),
  });
  add({
    id: "fg-size-check",
    icon: "size",
    label: "Check world size",
    hidden: main,
    act: () =>
      run("Measuring this revision…", async () => {
        const doc = snapshot();
        const size = await storageSize(doc);
        if (doc.info.root !== f.root) throw Error("World changed. Check again.");
        const post = size.message ? "Public post ≈ " + size.message + " bytes" : "Public sharing needs Blossom";
        const account = size.parts ? "Account data · " + size.parts + (size.parts === 1 ? " part" : " parts") : "Use Files";
        say(post + " · " + account + " · File " + size.file + " bytes");
      }),
  });
  // Metadata is always regenerated. Reuse authorized content hashes from this
  // visit only. The final share still reopens and verifies every dependency.
  function reusePages(parts:Pending[],pins:Pin[]){
    if(parts[0]?.slot!=="scene")return;
    while(pins.length<parts.length){
      const {body,...part}=parts[pins.length],prior=verified.get(part.hash);
      if(!prior||prior.bytes!==part.bytes||prior.decoded!==part.decoded)break;
      pins.push({...part,url:prior.url});
    }
  }
  // Branch hashes depend on the exact public URLs confirmed by the signer.
  // Stage the next approvals separately. A cancelled review or failed manifest
  // must never expose a publish button for an incomplete file list.
  async function approvals(prepared:Pending[],known:Pin[]){
    const files=prepared.slice(),locations=known.slice();
    reusePages(files,locations);
    if(files[0]?.slot==="scene" && locations.length===files.length){
      files.push(...await reuse.branches(locations));
      reusePages(files,locations);
    }
    return {files,locations};
  }
  async function review(doc: Document, policy?: Policy, forceFiles = false, localPreview=false) {
    const owner = who, session = accountSession;
    const size = await storageSize(doc, policy);
    check(owner,session);
    const prepared = forceFiles || !size.message || doc.recipe.boundsMm[3]===320000 ? await prepareParts(doc,true,reuse) : [];
    check(owner,session);
    const next=await approvals(prepared,[]);
    check(owner,session);
    if ((!signed() && !localPreview) || !f.ready || doc.info.root !== f.root) throw Error("Landscape or account changed.");
    parts=next.files;
    pins=next.locations;
    publishSize = parts[0]?.slot==="scene" ? "Public Blossom · Scene + "+(prepared.length-1)+" files, then indexes. "+prepared.filter(p=>verified.has(p.hash)).length+" already verified. Uploads stay public if cancelled." : parts[0]?.slot==="base"
      ? "Public Blossom · Base + "+(parts.length-1)+" terrain tiles. Approve each file. Files stay public even if you cancel."
      : parts.length
      ? "Public Blossom files · " + parts.reduce((n, p) => n + p.bytes, 0) + " bytes. Uploaded files stay public even if you cancel the post."
      : "About " + size.message + " bytes · " + size.encoded + "/" + POST_CHARS + " encoded characters. Relay limits vary.";
    status = "Review before sharing.";
    listing = policy;
    confirm = doc;
    void lookPublic(doc.info.world);
  }
  add({
    id: "fg-share",
    icon: "link",
    label: "Share current landscape publicly…",
    hidden: () => main() || !!reviewAfterLogin,
    act() {
      if (!signed()) {
        if (!f.ready || !f.root) return say("Finish editing before sharing.");
        reviewAfterLogin = f.root;
        say(signer.device ? "Sign in with a full account to publish." :
          signer.guest ? "Secure this account or sign in to review your post." : "Sign in to review your post.");
        return;
      }
      return run("Checking public post size…", () => review(snapshot()));
    },
  });
  add({
    id: "fg-use-files",
    icon: "bag",
    label: () => confirm && confirm.recipe.boundsMm[3]>=160000 ? "Use streaming Blossom tiles…" : "Use public Blossom files…",
    hidden: () => !confirm || !signed() || !!parts.length,
    act: () => run("Packaging game…", () => review(confirm!, listing, true)),
  });
  add({ id: "fg-new-link", kind: "line", label: "You get a new link. The old one stays closed, so send the new one.", act() {},
    hidden: () => !confirm || !(downs.some((d) => d.world === confirm!.info.world) || outs.get(confirm.info.world)?.before) });
  add({
    id: "fg-warning",
    kind: "line",
    label: () => "Anyone can read and copy “" + confirm?.info.name + "” and its edits." +
      (pins.length ? " Verified on " + [...new Set(pins.map(p => new URL(p.url).host))].join(", ") + "." : ""),
    hidden: () => !confirm,
    act() {},
  });
  add({ id: "fg-warning-lines", kind: "line", label: "Everybody can also read every line your characters say, even ones they never hear.", act() {},
    hidden: () => !confirm?.recipe.studio?.scenes?.length });
  add({
    id: "fg-post-size",
    kind: "line",
    label: () => publishSize,
    hidden: () => !confirm,
    act() {},
  });
  const editingDoor=()=>confirm&&listing?door:undefined;
  const doorAction=(statusText:string,task:(draft:DoorDraft,valid:()=>void)=>Promise<void>)=>run(statusText,async()=>{
    const draft=editingDoor(),doc=confirm,owner=who,session=accountSession;
    if(!draft||!doc)throw Error("Open the door panel again.");
    const valid=()=>{
      check(owner,session);
      if(draft!==editingDoor()||doc!==confirm||!f.ready||doc.info.root!==f.root||f.playing)
        throw Error("World changed. Review the entrance again.");
    };
    valid();
    await task(draft,valid);
    valid();
    status="Review your public door details.";
  });
  add({id:"fg-door-title",kind:"field",holds:()=>confirm?.info.name??"",hidden:()=>!editingDoor(),label:()=>"Door name · "+confirm?.info.name,
    act(v){if(confirm&&v?.trim()&&title(v)){confirm.info.name=title(v);c.add();}}});
  doorRows(add,editingDoor,()=>c.add(),
    ()=>doorAction("Capturing the entrance…",async(draft,valid)=>draft.capture(await f.captureEntrance(valid))),
    file=>doorAction("Preparing gallery…",async draft=>{if(file)await draft.append(file);}),
    ()=>doorAction("Checking public file…",async(draft,valid)=>{
      if(!signed())throw Error("Sign in before uploading.");
      await draft.upload(signer,valid);
    }),()=>f.inXR,signed);
  add({
    id: "fg-listing",
    icon: "link",
    hidden: () => !confirm || !!door,
    label: () => (listing ? "Door candidate · Switch to post only" : "Post only · Configure a door"),
    act() {
      listing = listing ? undefined : policy();
      c.add();
    },
  });
  for (const [key, label] of [
    ["items", "Portable items"],
    ["skins", "Player skins"],
    ["npc", "Local guide"],
    ["companion", "Local companion"],
  ] as const) {
    const toggle: UiAction = {
      id: "fg-policy-" + key,
      icon: "look",
      hidden: () => confirm ? !listing : main() || !settings,
      label: () => label + " · " + ([true, "allowed"].includes(policy()[key]) ? "On" : "Off"),
      act: () => run("Updating visitor settings…", async () => {
        if (f.playing) throw Error("Return to Edit to change visitor settings.");
        if (f.team?.active || !f.ready) throw Error("Finish editing and end co-op to change visitor settings.");
        const owner = who, session = accountSession;
        const next = policy();
        if (key === "items") next.items = next.items === "none" ? "allowed" : "none";
        else next[key] = !next[key];
        const reviewing = confirm, external = !!parts.length;
        confirm = undefined;
        clearParts();
        listing = undefined;
        await f.change({ ...f.blockout.state, visitors: next });
        check(owner,session);
        if (!reviewing) {
          status = "Visitor settings updated. Save to keep this revision.";
          return;
        }
        const updated=snapshot();
        if(door){
          updated.info.name=reviewing.info.name;
          updated.info.world=reviewing.info.world;
        }
        await review(updated, next, external, !!door);
      }),
    };
    add(toggle);
    actions.push({ ...toggle, id: "fg-access-" + key, section: "world-settings",
      hidden: () => f.playing || !!confirm });
  }
  add({
    id: "fg-list-info",
    kind: "line",
    hidden: () => !confirm || !listing,
    label: "Signs these settings with the post. A Cyberspace listing needs site approval and a separate signature.",
    act() {},
  });
  add({
    id: "fg-upload",
    icon: "bag",
    tone: "warn",
    label: () => {
      const part = parts[pins.length];
      return part ? (verified.has(part.hash) ? "Check public " : "Save public ") + (part.slot==="branch"?"region index":part.system??part.region?.layer??part.slot) + (part.region?" "+part.region.cell:"") +
        " · " + part.bytes + " bytes · " + (pins.length + 1) + "/" + parts.length : "Files verified";
    },
    hidden: () => !confirm || !signed() || pins.length >= parts.length,
    act: () => run("Checking public file…", async () => {
      const doc = confirm, owner = who, part = parts[pins.length];
      if (!doc || !part) throw Error("Review files first.");
      const current = () => confirm === doc && signed() && owner === who && f.ready && doc.info.root === f.root;
      const pin = await savePart(part, signer, current, verified.get(part.hash));
      if (!current()) throw Error("Review the current revision again.");
      remember(pin);
      const next=await approvals(parts,[...pins,pin]);
      if(!current())throw Error("Review the current revision again.");
      parts=next.files;
      pins=next.locations;
      say(pins.length === parts.length ? "Files verified. Review before posting." : "Verified. Continue with the next file.");
    }),
  });
  add({
    id: "fg-publish",
    icon: "note",
    tone: "warn",
    label: () => door ? "Publish public post for door review" : "Publish public Nostr post",
    hidden: () => !confirm || !signed() || !!door && !door.ready || pins.length !== parts.length,
    act: () =>
      run("Publishing…", async () => {
        const doc = confirm!;
        if (!doc || pins.length !== parts.length || doc.info.root !== f.root || !signed()) throw Error("Landscape or account changed.");
        const options = listing && { ...listing };
        if (options) {
          if (!f.ready) throw Error("Finish editing before sharing a door.");
          const check = f.checkEntrance();
          if (!check.ok) throw Error("Check the entrance. " + check.message);
        }
        const owner = who, session = accountSession;
        const details=door?.details();
        const ref = await share(doc, signer, options, pins.length ? pins : undefined,
          () => session === accountSession && confirm === doc && owner === who && f.ready && doc.info.root === f.root,
          event=>{lastPost=doc.recipe.district && pins.length ?
            {event,ref:eventRef(event.id,event.pubkey,1),at:[...doc.recipe.district]}:undefined;},details);
        check(owner,session);
        confirm = undefined;
        clearParts();
        if(owner&&details)priorDoor={author:owner,world:doc.info.world,root:doc.info.root,details};
        door=undefined;
        shared = ref;
        sharedWorld = doc.info.world;
        outs.delete(doc.info.world);
        markPublic(doc.info.world, true);
        // It is public again, on purpose: what is left of the old one goes on quietly.
        downs = downs.map((d) => (d.world === doc.info.world ? { ...d, fine: true, again: true, more: undefined } : d));
        keepDowns();
        if (doc.info.root === f.root) {
          try{await keep(doc)}catch{check(owner);return say("Post verified. Copy your link below. Device save unavailable.")}
        }
        say(
          options
            ? "Posted for review. Copy the public nevent for the Forge publisher."
            : "Published. Copy your public link below.",
        );
      }),
  });
  add({
    id: "fg-post",
    kind: "copy",
    label: "Copy last public nevent",
    copy: () => shared,
    hidden: () => main() || !shared,
    act() {},
  });
  add({
    id: "fg-url",
    kind: "copy",
    label: "Copy latest public world link",
    copy: () => location.origin + "/?open=" + shared + "&latest=1",
    hidden: () => main() || !shared,
    act() {},
  });
  actions.push(...inputRows(f,false,()=>f.playing||!!confirm));
  add({ id: "fg-keep-it", icon: "previous", hidden: () => !takesAway(), act: back,
    label: () => (droppingGuests && !removing && !dropping && !taking && asideGuests().length !== 1 ? "Keep them" : "Keep it") });
  // The builder's own worlds come first in My Worlds; everything else keeps the order it is written in. "Dev Worlds"
  // stands ahead of them: in the plain menu it would else be under the whole list.
  const first = ["status", "again", "back", "undelete", "since", "undone", "taken", "details", "meta", "down", "waits", "lost", "login", "secure", "guest", "save", "as", "dev", "behind", "stayed", "count", "bring-yes", "tile", "before", "gone", "prev", "next", "built", "bring", "room", "browse", "tests", "test", "refresh", "bin", "missing", "further", "stop", "earlier", "draft"];
  const place = (a: UiAction) => {
    if(exampleRow(a.id))return first.length+1;
    const n = a.section === "my-worlds" ? first.indexOf(/^fg-(bring-yes$|(?:tile|gone|before|guest|bring|room|browse|test|again|behind|stayed|since|undone|taken|built)(?=-)|down(?=-(?:told|again|fine|more)$)|[a-z]+$)/.exec(a.id)?.[1] ?? "") : -1;
    return n < 0 ? first.length : n;
  };
  // One directory for the desk and wrist. Never hide a decision about a
  // save or a lost account behind the directory.
  const available = () => !busy && !shutIn && !main() && !browse.active() && maker.page === "library";
  const showingTour = () => tourOpen && available() && hasDevWorld();
  /** Out of this drawing, once it is kept and the way back to it is written down: to the dev world's halls, or through one of its doors. */
  const saving = () => !!(sending || handing || tabHolds || shutIn || main() || (active && asksBack()?.world === active.world));
  const depart = (name: string, go: () => void) => {
    if (!showingTour()) return;
    const owner = who, session = accountSession;
    void run("Opening " + name + "…", async () => {
      let key = "", gone = false, left: Left | null = null;
      try {
        await departForTour(
          f, () => check(owner, session),
          saving,
          (at) => device.getItem(at),
          async () => {
            await preserveDraft(owner, f.root, true);
            left = await whatIsOpen();
            await settleLeft();
            // Nothing is open here. What this tab left before still waits, and its key stays.
            if (!left) return;
            if (allLeft(f.prefix).length >= mostLeft) {
              // Their rows stand in My Worlds, under the list of doors.
              closeDoors();
              throw Error("Five drawings are still waiting in My Worlds. Open or remove one of them before you leave.");
            }
            const drawing = "root" in left ? worldText(f.world()) : undefined;
            // Those that are back make room for it, the oldest first. One whose place something else has taken goes last.
            const spare = allBack(f.prefix).sort((a, b) => Number(astray.has(a.key)) - Number(astray.has(b.key)));
            while (spare.length && spare.length + allLeft(f.prefix).length >= mostLeft) await dropLeft(spare.shift()!.key);
            const seal = async () => !!(key = noteTourLeft(f.prefix, left!)) && await sealLeft(key, drawing);
            let sealed = await seal();
            while (!sealed && spare.length) {
              if (key) await dropLeft(key);
              await dropLeft(spare.shift()!.key);
              sealed = await seal();
            }
            if (!sealed) throw Error("strokes" in left ? "This browser has no room for the way back. Save a full copy of the landscape before leaving."
              : "This browser keeps nothing for this tab, so there would be no way back here. Your drawing stays open.");
          },
          () => {
            // One more stroke since the envelope was closed.
            if (left && f.stream && (left as { strokes?: string }).strokes !== (f.stream.editing ? JSON.stringify(f.stream.overlay) : undefined)) throw Error("Finish editing before leaving.");
            go();
            gone = true;
          },
        );
      } finally {
        if (key && !gone) await dropLeft(key);
        lookLeft();
      }
    });
  };
  const closeDoors = () => { tourOpen = false; };
  // The Library's way to what can only be looked at so far: the same list of doors, opened from there.
  if (hasDevWorld()) f.visitLibraryExamples = () => {
    tourOpen = true;
    c.add();
    // On the arm the menu has to be turned to that page as well, or the tools stay in front of it.
    if (f.inXR) { kit.editMenu?.("my-worlds"); c.signal("show:my-worlds"); }
    else f.openWorlds?.();
  };
  // The Forge's own door leads here.
  const throughDoor = (door: DevDoor) => {
    if (door.to.path === "/?tour=return") return closeDoors();
    // A check or a choice of dates must not begin a departure or put our drawing away.
    if (!door.resolved && door.to.path && sources.has(door.to.path)) {
      const path = throughLevel(door.to.path, words => c.say(words));
      if (!path) return;
      door = {...door, to:{path}, resolved:true};
    }
    depart(door.name, () => goThrough(kit, door, f.inXR));
  };
  for (const action of actions) {
    if (action.section !== "my-worlds" || action.id === "fg-status") continue;
    const hidden = action.hidden;
    action.hidden = () => showingTour() || !!hidden?.();
  }
  actions.push(
    // One way to everything we have made, as a list and as halls to walk (dev-menu.ts, dev-world.ts).
    { id: "fg-dev", section: "my-worlds", icon: "door", label: "Dev Worlds",
      hidden: () => tourOpen || !available() || !hasDevWorld(), act() { refreshDoors(); tourOpen = true; } },
    ...devMenu(kit, { tests: savingRows, hidden: () => !showingTour(), go: throughDoor, back: closeDoors,
      halls: () => depart("Dev Worlds", () => { noteDevDoor(null); openForgePage(DEV_WORLD, f.inXR); }) }),
  );
  let speedOrigin: {root:string;session:symbol;undo:()=>void;empty?:Recipe} | undefined;
  let speedView: {session:symbol;recipe:WeakRef<Recipe>} | undefined;
  function rememberDrawing() {
    if (!f.root || f.stream || f.temporarySpeedScene) return;
    const history = f.undoMark(true), tool = rememberSpeedTool(f), world = f.world();
    speedOrigin = {root:f.root,session:accountSession,undo(){ history(); tool(); },empty:untouched(world) ? world : undefined};
  }
  const speedDrawing = () => {
    const origin = speedOrigin;
    if (!origin || origin.session !== accountSession || f.root === origin.root && !f.temporarySpeedScene) return;
    const row = living(rows,marks).find(row => row.root === origin.root);
    if (row || origin.empty) return {origin,row};
  };
  if (speedPage) speedScreen(kit,f,() => !tourOpen && available(),{
    async prepare(resuming) {
      const owner = who, session = accountSession;
      await departForTour(f, () => check(owner,session),
        () => !!(sending || handing || tabHolds || shutIn || main() || (active && asksBack()?.world === active.world)),
        key => device.getItem(key), () => preserveDraft(owner,f.root,true), () => {});
      if (!resuming) speedView = {session,recipe:new WeakRef(f.recipe())};
      // Even at the same root, editing and undoing during a pause changes Redo.
      // Refresh the return mark on personal departures, never on a test map or stream.
      rememberDrawing();
      rows = merge(rows,local());
    },
    originalView: () => speedView?.session === accountSession && speedView.recipe.deref() === f.recipe(),
    canReturn: () => !!speedDrawing(),
    async restore() {
      const drawing = speedDrawing();
      if (!drawing) return;
      const {origin,row} = drawing, owner = who, before = f.recipe();
      await load(async () => {
        const doc = row ? await complete(row,await retrieve(row)) : {recipe:origin.empty!};
        check(owner,origin.session);
        return doc;
      },!!row && !isNewest(row));
      if (origin.session === accountSession && before !== f.recipe() && origin.root === f.root) {
        origin.undo();
        speedOrigin = undefined;
      }
    },
    manual: test => void leaveFor("/?example=stress640", "Opening performance test…", "starting a performance test", test),
    async room(recipe,signal) {
      const was = f.recipe();
      await load(async () => { signal.throwIfAborted(); return {recipe}; },false,true,undefined,undefined,signal);
      return was !== f.recipe();
    },
    async open(map,signal) {
      await load(async () => {
        signal.throwIfAborted();
        const data = map === "fern-falls" ? await opening(new URL("/?recipe=/examples/fern-falls.json",location.href),signal) : await BlossomTiles.example(map,signal);
        if (map === "fern-falls" && await stateRoot(data.recipe) !== fernRoot) throw Error("Test map unavailable.");
        signal.throwIfAborted();
        return data;
      },false,map === "fern-falls",map,map,signal);
    },
  });
  c.add(...actions.sort((a, b) => place(a) - place(b)).map((a) => shutRow(a, () => !!shutIn)));
  let messages = signer.more.includes("messages");
  f.pen.reviews.restore(signer);
  signer.onChange(() => {
    const next = account(signer);
    const allowed = signer.more.includes("messages");
    if (shutIn) {
      messages = allowed;
      // Anybody else gets this page only once it began anew.
      return next === shutIn.owner ? comesOut() : undefined;
    }
    if (next && next === who && allowed && !messages) f.pen.reviews.restore(signer);
    messages = allowed;
    if (next === who) {
      if (!who && !busy)
        status = signer.device
          ? OWN_KEY
          : guestWords(living(rows, marks).length);
      return;
    }
    previewFor(f)?.reset();
    const previous = who, was = active;
    let doc: Document | undefined, only = false;
    // What is built in somebody else's shared room is theirs to keep.
    if (previous && !f.stream && f.root && nowhere() && !(f.team?.active && !f.team.hosting)) {
      // The version that was to go, else what is on screen now. In the middle of a stroke there is none yet.
      try { doc = inHand.get(f.root) ?? snapshot(); } catch { /* Then this page is all there is of it. */ }
      only = !doc || !holdInTab(localPrefix(previous), doc);
    }
    inTab = [];
    clearTimeout(reading);
    answer = unasked();
    if (previous) reviewAfterLogin = undefined;
    const commenting = !previous && f.pen.enabled && f.panel === "comments";
    if (f.pen.enabled) f.setMode("off");
    if (!previous && next) handOver();
    accountSession = Symbol();
    f.far?.close();
    clearTimeout(nextTry);
    care?.stop();
    hands?.stop();
    care = hands = undefined;
    sending?.cloud.stop();
    inHand.clear();
    round = undefined;
    fullUntil.clear();
    toldOf.clear();
    held = false;
    pressed.clear();
    openedLists = new Map();
    saver.stop();
    stops.clear();
    cuts.clear();
    naming.clear();
    sizeTold.clear();
    saidNow.clear();
    joins.clear();
    joined = arrived = undefined;
    drawingNot = false;
    files = new Files(() => signer.own);
    filedAt = new Map();
    filedApart.clear();
    noRoom.clear();
    unnoted.clear();
    unread.clear();
    listed = false;
    waiting = undefined;
    sendingNow = "";
    tries = 0;
    currentAtlas=undefined;
    heads=undefined;
    hadWorlds = !previous && living(rows, marks).length > 0;
    who = only ? null : next;
    // The test is for the account that pressed. Anybody else gets the Forge as it is for everybody.
    if (endsHere(who)) return anew();
    if (!only) f.pen.reviews.restore(signer);
    // Another account's offer begins anew, with all its time to be asked.
    halt?.();
    suggested = null;
    step = undefined;
    fromNewer = toldLate = false;
    seekingFrom = 0;
    lost.clear();
    failed.clear();
    active = wasOpen = undefined;
    taken = undefined;
    built = [];
    priorDoor=undefined;
    shared = "";
    staging=lastPost=visit=undefined;
    chosen.clear();selectionPage=0;atlasRef="";
    verified.clear();
    reuse.clear();
    districtReuse.clear();
    neighbour.clear();
    browse.close();
    rows = [];
    guests = [];
    older = undefined;
    going = [];
    earlier = [];
    makingRoom = notNow = whichShown = stuck = false;
    roomShare = 0;
    roomIs = undefined;
    alphabetical=more=false;
    images.clear();
    maker.close();
    reset();
    display();
    if (previous && only) shutAway(previous, was, doc);
    else if (previous && f.prefix !== "forge:") {
      // Clear the previous account's in-memory terrain and history even on a shared headset.
      f.group.visible = false;
      leavingOnPurpose();
      location.reload();
    } else {
      f.prefix = localPrefix(who);
      // Signed in from Comments: they come back, now this account's.
      if (commenting) {
        c.run("fg-tab-comments");
        f.commentsBack = !f.inXR;
      }
      if (busy) pendingRefresh = true;
      else void refreshNow();
      void carryStrokes();
    }
  });
  // On a sign-in's own card, too: one yes for all worlds. Said only by a page that saves there.
  if (streamed.open) signer.useOwnFiles({ name: "the Forge", saves: "worlds" });
  const initialRefresh = refreshNow();
  if (link||atlasParam||arriving) kit.editMenu?.("my-worlds");
  // An arrival carrying a post must offer its Open action when reporting ready.
  return link ? initialRefresh : undefined;
}
