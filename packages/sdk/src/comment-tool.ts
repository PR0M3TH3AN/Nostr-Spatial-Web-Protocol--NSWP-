/**
 * "Comment to an agent", in every world of the kit (`addViewControls` adds its rows, comment-row.ts, and this file comes
 * after the first picture): point at a spot or draw on what is
 * there, say or type a few words, and send it to one's own agents. Never by itself: at a press on "Send to: <session>",
 * where the visitor's sign-in address offers that to this world (comment-choice.ts), and otherwise laid ready in
 * BitAgents, where it waits until the visitor sends it from there (spatial-comment.ts).
 *
 * - **At a desk and by touch:** a press on the place is a pin, a press held and moved is a line. Dragging with the
 *   other mouse button looks round, and so does "Look round".
 * - **In a headset:** the trigger, with either hand. On what is there; in the air, from the hand's own tip.
 * - Where there is nothing to draw on, it is in the air at arm's length: a world needs nothing for this.
 *
 * While it is out, a press is the pen's and nothing of the world's. Opening the menu gives the presses back, and
 * closing it goes on. A comment is written down in this browser as it is drawn (comment-book.ts), and until it is
 * sent or thrown away it shows as a pin, in this browser alone. Where the browser can't keep it, the sheet says so
 * before anything is written, "Save for later" leaves the words on it, and sending needs no saving. With the tool away and no pins there is nothing in the
 * scene, no work in any frame, and no listener on the page.
 */
import * as THREE from "three";
import { COMMENT_LIMITS, COMMENT_NOT_GONE, type CommentStanding, type CommentMark, type Mm, type SpatialComment } from "@nswp/core";
import { createCommentBook, newCommentId, type CommentBook, type CommentKept } from "./comment-book.js";
import { COMMENT_BOOK, COMMENT_ROW_SAYS, commentPlace, commentRows, commentShelf } from "./comment-row.js";
import { COMMENT_COLOURS, commentPinHead, commentWidth, createCommentInk, type CommentInk } from "./comment-ink.js";
import { createCommentReach, type CommentReach } from "./comment-reach.js";
import { createCommentBoard, createCommentCard, type CommentBoard, type CommentButton, type CommentCard, type CommentSheetView } from "./comment-sheet.js";
import { createCommentWords, type CommentWords } from "./comment-words.js";
import { runningBuild } from "./fresh.js";
import { onKitFront } from "./kit-boards.js";
import { createMenuAim, holdHands, MENU_AIM, type MenuAim } from "./menu-aim.js";
import { freeMouseForTool } from "./mouse-free.js";
import type { RayHit } from "./press-pointer.js";
import { askWorldSigner } from "./signer-ask.js";
import { COMMENT_CHOICE, COMMENT_CHOICE_SAYS, commentNotYes, commentStandingSaid, commentWent, createCommentChoice, type CommentChoice, type CommentResult } from "./comment-choice.js";
import type { CommentSessionsLine } from "./signer.js";
import { outOfVr, windowsShownInVr } from "./ui/vr-aside.js";
import { commentGoesUp, sendCommentToAgents, type CommentSent } from "./spatial-comment.js";
import { worldSigner } from "./ui/identity.js";
import type { Controls } from "./ui/model.js";

export const COMMENT_TOOL = {
  /** Where a pin or a line hangs with nothing to draw on, in metres from the eyes or the hand. */
  arm: 0.7,
  /** How far in front of a hand's ray it draws in the air, in metres. */
  tip: 0.03,
  /** The least between two points of a line, in metres, and in widths of the line. */
  step: 0.008,
  stepWidths: 1.5,
  /** A line on a surface that leaps further than this, in metres or as a share of how far off it is, is lifted and set down again. */
  leap: 0.3,
  leapOf: 0.2,
  /** How long typed words rest before they are written down, in ms. */
  settle: 400,
  /** The sessions on one page of the list, and on the board in a headset, which has to stay within reach. */
  sessions: 6,
  sessionsVr: 4,
  /** For this long after the card has become another one, or its Send names another session, a press that sends or throws away is meant for what stood there before, in ms. */
  still: 500,
  /** How long one thrown away can be brought back, in ms. */
  bringBack: 8000,
} as const;

export const COMMENT_TOOL_WORDS = {
  row: COMMENT_ROW_SAYS.row,
  waiting: COMMENT_ROW_SAYS.waiting,
  point: "Point at a spot, or hold and draw",
  pointVr: "Trigger on a spot, or hold it and draw",
  look: "Drag to look round. Press Draw to go on.",
  comment: "Your comment",
  ask: "What should the agent know?",
  needsWords: "Say or type a few words, then send it.",
  most: "That is all one comment holds. Press Done.",
  full: `${COMMENT_BOOK.most} comments wait here. Send or throw away one first.`,
  saved: "Saved in this browser. Its pin stays where you made it.",
  notKept: "This browser won't keep it. It is here until you leave.",
  noRoom: "This browser's store is full. You can send, but not save.",
  noStore: "This browser saves nothing here. You can still send.",
  noRoomSave: "Not saved: this browser's store is full. Send it from here.",
  noStoreSave: "Not saved: this browser keeps nothing here. Send it from here.",
  thrown: "Thrown away.",
  thrownNote: "Pressed by mistake? You can bring it back for a few seconds.",
  bringBack: "Bring it back",
  allThatFits: `That is all that fits: ${COMMENT_LIMITS.text} characters.`,
  sending: "Laying it ready…",
  failed: "It couldn't be sent. Try again.",
  onItsWay: COMMENT_ROW_SAYS.onItsWay,
  who: "Who gets it?",
  sendTo: (name: string) => `Send to: ${name}`,
  /** In the list of who gets it: choosing sends. */
  sendNow: (name: string) => `Send to ${name}`,
  sendingTo: "Sending…",
  others: "Another agent",
  toAgent: "Send to an agent",
  inBitAgents: "You choose which one in BitAgents.",
  /** Why "Another agent" can't be pressed yet, or what else is behind it. */
  thereIn: "in BitAgents",
  afterYes: "after your yes",
  oneMoment: "one moment…",
  more: (n: number) => (n === 1 ? "1 other" : `${n} others`),
  known: (n: number) => (n === 1 ? "1 session" : `${n} sessions`),
  orLeave: "or leave it in BitAgents",
  outNote: "and come back in one press",
  chooseOne: "Choose who gets it",
  leave: "Leave it in BitAgents",
  allowOut: "Leave VR to allow it",
  lookAgain: "Look again",
  lookFirst: "Press to look for your computers.",
  sentOne: (text: string) => (text ? `You sent: ${text}` : "The drawing you sent"),
  unpinned: "Its pin is gone. What you sent stays sent.",
} as const;

/** What a world may say of itself, where the kit can't know. */
export interface CommentToolWorld {
  /** Which place this is, on a page with more than one: comments are kept for each apart. The page's path unless said. */
  place?: () => string;
  /** What a comment says of the world, over what the kit knows (its title, its address, the build it is). */
  world?: () => Partial<SpatialComment["world"]>;
  /** What this address is called in a sentence ("the Forge"), where they are told to allow it on their phone. "this site" unless said. */
  siteName?: string;
  /**
   * False: never straight to a session from here, even where their sign-in address offers it. A comment is laid ready
   * for BitAgents, as everywhere it isn't offered.
   */
  toSession?: false;
}

export interface CommentToolOptions extends CommentToolWorld {
  renderer: THREE.WebGLRenderer;
  rig: THREE.Object3D;
  camera: THREE.Camera;
  /** The scene, asked for as it is needed. */
  scene: () => THREE.Object3D;
  /** For tests: what the kit has for these otherwise. */
  send?: (comment: SpatialComment, later: (sent: CommentSent) => void) => Promise<CommentSent>;
  store?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  site?: string;
  words?: () => CommentWords;
  line?: () => CommentSessionsLine | null;
  who?: () => string | null;
  /** Told when who is signed in, or what their signer offers, may have changed. */
  onSigner?: (fn: () => void) => () => void;
}

/** What is out: nothing, the pen, the words, the list of who may get it, one that was sent, or one just thrown away. */
export type CommentStage = "off" | "draw" | "words" | "choose" | "sent" | "thrown";

/** What it hears of a headset session's triggers, each before anybody else on the page does. */
export interface CommentEars {
  selectstart(e: XRInputSourceEvent): void;
  select(e: XRInputSourceEvent): void;
  selectend(e: XRInputSourceEvent): void;
  end(): void;
}

export interface CommentTool {
  /** Out, as its row does. */
  start(): void;
  /** The next of those that wait here, out, as their row does. */
  next(): void;
  /** A headset session's triggers, for a page that listens for it (comment-row.ts): `watch` listens by itself. */
  hear(session: XRSession): CommentEars;
  /** Hear a headset session's triggers: said before three takes the session, so that the pen is asked first. */
  watch(session: XRSession): void;
  /** What a press on the card or the board does, by its button. */
  press(id: string): void;
  readonly state: { stage: CommentStage; hand: SpatialComment | null; waiting: readonly SpatialComment[]; note: string };
  /** What its card, or in a headset its board, shows while it is out. */
  readonly sheet: CommentSheetView | null;
  dispose(): void;
}

const commentMm = (p: THREE.Vector3): Mm => {
  const to = (n: number) => Math.round(Math.min(COMMENT_LIMITS.mm, Math.max(-COMMENT_LIMITS.mm, n * 1000))) + 0;
  return [to(p.x), to(p.y), to(p.z)];
};
/** Whether it says anything: a line does by itself, a spot only with words. */
const commentSays = (c: SpatialComment): boolean => !!c.text.trim() || c.marks.some((m) => m.pointsMm.length > 1);

export function addCommentTool(controls: Controls, o: CommentToolOptions): CommentTool {
  const { renderer, camera } = o;
  const canvas = renderer.domElement;
  const W = COMMENT_TOOL_WORDS;
  let stage: CommentStage = "off";
  /** The page of the list that is up, and when one was chosen from it, in the page's milliseconds. */
  let page = 0;
  let turned = -Infinity;
  let hand: SpatialComment | null = null;
  /** The one just thrown away, for as long as it can be brought back, and where it was thrown away from. */
  let bin: { one: SpatialComment; from: CommentStage; timer: ReturnType<typeof setTimeout> } | null = null;
  const emptyBin = () => {
    if (bin) clearTimeout(bin.timer);
    bin = null;
  };
  const tooSoon = () => performance.now() - turned < COMMENT_TOOL.still;
  let colour = COMMENT_COLOURS[0]!.hex;
  let air = false;
  let looking = false;
  let note = "";
  let sending = false;
  /** Why this browser wouldn't keep the one in hand, or the next one; null where it does. */
  let refused: "no-room" | "not-kept" | null = null;
  /** The comment "Save for later" has already said that of: a second press puts it away as it is, for this visit. */
  let toldOf = "";
  let menuUp = false;
  let session: XRSession | null = null;
  let gone = false;

  const presenting = () => renderer.xr.isPresenting;
  /** The pen has the presses now. */
  const taking = () => stage !== "off" && !menuUp && !gone;

  // ---- What waits here.
  let bookOf = "";
  let bookNow: CommentBook | null = null;
  const book = (): CommentBook => {
    const place = commentPlace(o);
    if (!bookNow || place !== bookOf) {
      bookOf = place;
      bookNow = createCommentBook(place, commentShelf(o));
    }
    return bookNow;
  };
  let settling: ReturnType<typeof setTimeout> | null = null;
  const heard = (how: CommentKept): CommentKept => {
    refused = how === "no-room" || how === "not-kept" ? how : null;
    return how;
  };
  const keep = (): CommentKept => {
    if (settling) clearTimeout(settling);
    settling = null;
    return hand ? heard(book().put(hand)) : "kept";
  };
  /** The one in hand, changed: another comment from now, as far as whoever has the last one can tell. */
  const change = (to: Partial<SpatialComment>, soon = false) => {
    if (!hand) return;
    const was = hand.id;
    hand = { ...hand, ...to, id: newCommentId() };
    heard(book().put(hand, was));
    if (soon) return;
    draw();
  };

  // ---- In the scene.
  let ink: CommentInk | null = null;
  let counted = 0;
  const draw = () => {
    const { list } = book();
    if (list.length !== counted) {
      counted = list.length;
      // Said again, so that a menu drawn before has the new number.
      controls.add(waitingRow);
    }
    if (!ink && !list.length && !hand) return;
    ink ??= createCommentInk();
    ink.show(list, hand);
    const scene = o.scene();
    if (!ink.mesh.visible) ink.mesh.removeFromParent();
    else if (ink.mesh.parent !== scene) scene.add(ink.mesh);
  };
  const raycaster = new THREE.Raycaster();
  raycaster.camera = camera as THREE.PerspectiveCamera;
  let reachMade: CommentReach | null = null;
  const reach = () => (reachMade ??= createCommentReach(o.scene(), (x) => x === o.rig || x === camera || x === ink?.mesh || x === board?.group || x === pen));
  const seenFrom = (): SpatialComment["view"] => {
    const at = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    camera.matrixWorld.decompose(at, turn, new THREE.Vector3());
    return { positionMm: commentMm(at), xyzw: turn.normalize().toArray() as [number, number, number, number], projection: camera.projectionMatrix.toArray(), scale: 1, xr: presenting() };
  };
  const newComment = (mark: CommentMark): SpatialComment => {
    const { title, address } = controls.view();
    const revision = runningBuild();
    const said = { name: title, address, revision: revision ?? "", ...o.world?.() };
    const token = (v: string | undefined) => (v && v.length <= COMMENT_LIMITS.token && /^[\x21-\x7e]+$/.test(v) ? v : null);
    const [id, at, build] = [token(said.id), token(said.address), token(said.revision)];
    const site = o.site ?? location.origin;
    return {
      type: "spatial-comment",
      version: 1,
      id: newCommentId(),
      created: Math.floor(Date.now() / 1000),
      site,
      world: { name: [...said.name.trim()].slice(0, COMMENT_LIMITS.name).join("") || new URL(site).host, ...(id ? { id } : {}), ...(at ? { address: at } : {}), ...(build ? { revision: build } : {}) },
      frame: "world-mm-y-up",
      anchorMm: mark.pointsMm[0]!,
      view: seenFrom(),
      marks: [mark],
      color: colour,
      weight: 1,
      text: "",
    };
  };

  // ---- The pen.
  let stroke: { by: unknown; mark: CommentMark; plane: THREE.Plane | null; last: THREE.Vector3 } | null = null;
  /** The marks that go on from the one before them, in one press: broken over an edge, or too long for one. Undone together. */
  const goesOn = new WeakSet<CommentMark>();
  const point = new THREE.Vector3();
  const tipOf = (ray: THREE.Ray, into: THREE.Vector3) => into.copy(ray.origin).addScaledVector(ray.direction, COMMENT_TOOL.tip);
  const setDown = (by: unknown, mode: CommentMark["mode"], at: THREE.Vector3, plane: THREE.Plane | null): boolean => {
    if ((hand?.marks.length ?? 0) >= COMMENT_LIMITS.marks) {
      note = W.most;
      refresh();
      return false;
    }
    const mark: CommentMark = { mode, pointsMm: [commentMm(at)] };
    // Written down as the line is finished: until then it is the one that waits, under the same id.
    hand = hand ? { ...hand, marks: [...hand.marks, mark] } : newComment(mark);
    stroke = { by, mark, plane, last: at.clone() };
    draw();
    return true;
  };
  /** The pen comes down, with the raycaster along it. */
  const penDown = (by: unknown): void => {
    if (stroke) return;
    note = "";
    if (!hand && book().list.length >= COMMENT_BOOK.most) {
      note = W.full;
      return refresh();
    }
    const { ray } = raycaster;
    if (air && presenting()) return void (setDown(by, "tip", tipOf(ray, point), null) && refresh());
    const hit = air ? null : reach().cast(raycaster);
    if (hit) return void (setDown(by, "surface", hit.point, null) && refresh());
    // Nothing there: a sheet of air at arm's length, facing them, for the whole of the line.
    point.copy(ray.origin).addScaledVector(ray.direction, COMMENT_TOOL.arm);
    const facing = camera.getWorldDirection(new THREE.Vector3());
    if (setDown(by, "plane", point, new THREE.Plane().setFromNormalAndCoplanarPoint(facing, point))) refresh();
  };
  const penMove = (): void => {
    if (!stroke || !hand) return;
    const { ray } = raycaster;
    const { mark, plane, last, by } = stroke;
    if (plane) {
      if (!ray.intersectPlane(plane, point) || point.distanceTo(ray.origin) > COMMENT_TOOL.arm * 6) return;
    } else if (mark.mode === "tip") tipOf(ray, point);
    else {
      const hit = reach().look(raycaster);
      if (!hit) return; // nothing there, or not the moment to look: the pen is lifted, and the line goes on where it lands
      point.copy(hit.point);
    }
    const gap = point.distanceTo(last);
    if (gap < Math.max(COMMENT_TOOL.step, commentWidth(hand) * COMMENT_TOOL.stepWidths)) return;
    // Over an edge to something far behind it: never a line through the air between the two.
    const leapt = mark.mode === "surface" && gap > Math.max(COMMENT_TOOL.leap, COMMENT_TOOL.leapOf * point.distanceTo(ray.origin));
    if (leapt || mark.pointsMm.length >= COMMENT_LIMITS.points) {
      const from = leapt ? point.clone() : last.clone();
      penUp();
      if (setDown(by, mark.mode, from, plane)) goesOn.add(stroke!.mark);
      return;
    }
    mark.pointsMm.push(commentMm(point));
    last.copy(point);
    ink!.add(point);
  };
  const penUp = (): void => {
    if (!stroke) return;
    stroke = null;
    change({});
    refresh();
  };

  // ---- A pin that waits, pressed with the tool away: its comment, out again.
  const head = new THREE.Sphere();
  const pinAt = (): SpatialComment | null => {
    const { ray } = raycaster;
    let near = Infinity;
    let found: SpatialComment | null = null;
    for (const c of book().list) {
      if (!ray.intersectSphere(commentPinHead(c, head), point)) continue;
      const far = point.distanceTo(ray.origin);
      if (far < near) [near, found] = [far, c];
    }
    if (!found || controls.view().playing) return null;
    const before = reach().cast(raycaster);
    return before && before.point.distanceTo(ray.origin) < near ? null : found;
  };
  const open = (c: SpatialComment) => {
    if (hand && stage !== "sent") keep();
    emptyBin();
    const sentOne = !!book().went(c.id);
    [hand, stage, note, looking] = [c, sentOne ? "sent" : "words", "", false];
    if (sentOne) void lookAfter();
    else lookWho();
    heard(book().room());
    draw();
    refresh();
  };

  // ---- Its words.
  let wordsMade: CommentWords | null = null;
  const words = (): CommentWords => {
    if (!wordsMade) {
      wordsMade = o.words?.() ?? createCommentWords({ scene: o.scene() as THREE.Scene, camera, accent: () => controls.theme.accent, session: () => session });
      wordsMade.onChange(() => stage === "words" && refresh());
    }
    return wordsMade;
  };
  const setWords = (text: string) => {
    if (!hand || text === hand.text) return;
    const fits = [...text].slice(0, COMMENT_LIMITS.text).join("");
    if (fits !== text) note = W.allThatFits;
    // The one that waits has the old words until these have rested a moment.
    hand = { ...hand, text: fits };
    if (settling) clearTimeout(settling);
    settling = setTimeout(settleWords, COMMENT_TOOL.settle);
  };
  const settleWords = () => {
    if (!settling) return;
    clearTimeout(settling);
    settling = null;
    change({}, true);
  };
  const typeWords = () => {
    settleWords();
    const c = hand;
    if (!c) return;
    note = "";
    void words()
      .type({ title: W.ask, value: c.text, maxLength: COMMENT_LIMITS.text })
      .then((text) => {
        if (text !== null && hand === c) setWords(text.trim());
        settleWords();
        refresh();
      });
    refresh();
  };
  const speakWords = () =>
    words().speak(
      (text) => {
        if (hand && stage === "words") setWords(`${hand.text} ${text}`.trim());
        settleWords();
        refresh();
      },
      (line) => {
        if (stage !== "words") return;
        if (line || note !== W.allThatFits) note = line;
        refresh();
      },
    );

  // ---- Away with it.
  const putAway = () => {
    wordsMade?.stop();
    emptyBin();
    [stage, hand, note, looking, stroke] = ["off", null, "", false, null];
    // What was there to draw on is let go: the next time may be in another world.
    reachMade = null;
    draw();
    refresh();
  };
  const throwAway = () => {
    if (settling) clearTimeout(settling);
    settling = null;
    if (!hand) return putAway();
    book().remove(hand.id);
    wordsMade?.stop();
    emptyBin();
    bin = { one: hand, from: stage, timer: setTimeout(putAway, COMMENT_TOOL.bringBack) };
    [stage, hand, note, looking, stroke] = ["thrown", null, "", false, null];
    draw();
    refresh();
  };
  const bringBack = () => {
    if (!bin) return putAway();
    [hand, stage] = [bin.one, bin.from];
    emptyBin();
    heard(book().put(hand));
    if (stage === "words") lookWho();
    draw();
  };
  const save = () => {
    settleWords();
    const how = keep();
    // Not kept: the words stay on the sheet, with why. Pressed again, it is put away for this visit.
    if (hand && how !== "kept" && (how === "full" || toldOf !== hand.id)) {
      toldOf = hand.id;
      wordsMade?.stop();
      [stage, looking, note] = ["words", false, how === "full" ? W.full : how === "no-room" ? W.noRoomSave : W.noStoreSave];
      return refresh();
    }
    putAway();
    controls.say(how === "kept" ? W.saved : W.notKept);
  };
  const wentAcross = (id: string, sent: CommentSent) => {
    if (sent.ok) {
      book().remove(id);
      if (hand?.id === id) putAway();
      else draw();
      controls.say(sent.said);
      refresh();
    } else if (hand?.id === id && stage === "words") {
      note = sent.said;
      refresh();
    } else controls.say(sent.said);
  };
  const send =
    o.send ??
    ((comment: SpatialComment, later: (sent: CommentSent) => void) =>
      sendCommentToAgents({ signer: worldSigner(), comment, ask: (then) => askWorldSigner(controls, { presenting })("messages", "send your comment to your agents", then), later }));

  // ---- Straight to a session of theirs, where their sign-in address offers it here.
  let choiceMade: CommentChoice | null = null;
  let stopSigner: (() => void) | null = null;
  /** Where those sent stand, as last heard: what has been said once isn't said again. */
  const stands = new Map<string, Omit<CommentStanding, "id">>();
  const quiet = new Map<string, ReturnType<typeof setTimeout>>();
  /** Only in a world of its own: inside a client, that client has the say on who gets it. */
  const lineNow = o.toSession === false ? () => null : o.line ?? (() => (o.send || commentGoesUp() ? null : worldSigner().commentLine));
  const choice = (): CommentChoice => {
    if (!choiceMade) {
      choiceMade = createCommentChoice({ line: lineNow, who: o.who ?? (() => (o.line ? "" : worldSigner().pubkey)) });
      let named: string | undefined;
      choiceMade.onChange((news) => {
        if (gone) return;
        // Another name on Send than they may have read: a press already on its way isn't for that one.
        const now = choiceMade!.chosen?.id;
        if (now !== named) turned = performance.now();
        named = now;
        // Allowed on the phone, or read after all, and heard of before they pressed again: nothing is left to do about it.
        if (choiceMade!.state === "ready") {
          phoneSaid = false;
          if (note === onPhone() || note === COMMENT_CHOICE_SAYS.unread || (note === COMMENT_CHOICE_SAYS.noComputer && !choiceMade!.noComputer)) note = "";
        }
        if (news) {
          void lookAfter();
          if (stage === "words" || stage === "choose") void choiceMade!.look();
        }
        refresh();
      });
      let offered = choiceMade.offered;
      stopSigner = (o.onSigner ?? ((fn) => (o.line || o.send ? () => {} : worldSigner().onChange(fn))))(() => {
        const now = choiceMade!.offered;
        if (gone || now === offered) return;
        offered = now;
        void lookAfter();
        if (stage === "words" || stage === "choose") lookWho();
        refresh();
      });
    }
    return choiceMade;
  };
  /** Read who may get it, as its words come out. What is known already stays up meanwhile. */
  const lookWho = () => {
    if (choice().offered) void choice().look();
  };
  const isUp = (id: string) => stage === "sent" && hand?.id === id;
  /** What became of one that was sent: its pin goes once a session has it, and it is a comment not sent again where nothing went. */
  const stood = ({ id, ...now }: CommentStanding, pressed = false) => {
    const { step } = now;
    const to = book().went(id);
    if (!to) return;
    // It can wait on for another reason, and that is news as well.
    const was = stands.get(id);
    const news = was?.step !== step || was.why !== now.why || was.until !== now.until || was.kept !== now.kept;
    stands.set(id, now);
    const line = commentStandingSaid(step, to, false, now);
    if (step === "given") {
      book().remove(id);
      if (hand?.id === id) putAway();
      else draw();
    } else if (COMMENT_NOT_GONE.includes(step)) {
      book().setWent(id, null);
      if (isUp(id)) {
        [stage, note] = ["words", line];
        lookWho();
      }
    }
    if (news && (step !== "sent" || pressed)) controls.say(line);
    refresh();
  };
  const lookAfter = async () => {
    const ids = book().list.flatMap((c) => (book().went(c.id) ? [c.id] : []));
    if (!ids.length || !choice().offered) return;
    for (const one of (await choice().standing(ids)) ?? []) if (!gone) stood(one);
  };
  /** In a headset whose browser shows no window there: their yes is given on the phone, or outside VR. */
  const noWindow = () => presenting() && !windowsShownInVr();
  /** They were told so, and it wasn't allowed yet: leaving VR for it is offered beside it. */
  let phoneSaid = false;
  const onPhone = () => COMMENT_CHOICE_SAYS.onPhone(o.siteName || "this site");
  /**
   * Whether they have allowed it meanwhile, on their phone say, with nothing opened and nobody taken out of VR. The list
   * itself says so: their sign-in address is never asked for the permission where it could show no window for it. Where
   * nothing is known, the phone isn't named: they may have allowed it there already.
   */
  const askHere = async () => {
    sending = true;
    note = COMMENT_CHOICE_SAYS.asking;
    refresh();
    const found = await choice().look(true);
    sending = false;
    if (gone) return;
    if (found !== "unread") phoneSaid = found === "ask";
    if (found === "ready") return goOn(hand?.id);
    if (stage === "words") note = found === "ask" ? onPhone() : found === "unread" ? COMMENT_CHOICE_SAYS.unread : bareNow();
    refresh();
  };
  /**
   * They pressed Send, and may be asked no more: with one session it goes there by itself, with several the list comes
   * up, where choosing sends. `id`: the comment they pressed it for.
   */
  const goOn = (id: string | undefined): void => {
    if (stage !== "words" || !hand || hand.id !== id || !commentSays(hand)) return refresh();
    const { targets, chosen } = choice();
    if (targets.length === 1 && chosen) return void sendStraight();
    note = bareNow();
    if (targets.length) [stage, note, page, turned] = ["choose", "", 0, performance.now()];
    refresh();
  };
  /** After a press of theirs: that their list holds no computer, where it holds none. */
  const bareNow = () => (choice().noComputer ? choice().nobody : "");
  /** Look at their press: what it found stands on the card, where the list holds no computer too. */
  const lookNow = async () => {
    await choice().look(true);
    if (gone) return;
    if (stage === "words" && !note) note = bareNow();
    refresh();
  };
  /** In a headset, out of VR for a moment for it where its browser shows no window there. On the page, right from the press. */
  const askThem = () => {
    let asked: Promise<boolean> = Promise.resolve(false);
    const id = hand?.id;
    outOfVr(
      controls,
      () => {
        asked = choice().allow();
        void asked.then((yes) => {
          if (yes) return goOn(id);
          if (stage === "words") note = commentNotYes();
          refresh();
        });
        return { shown: true, gone: asked.then(() => {}) };
      },
      "allow",
    );
  };
  const sendStraight = async () => {
    const c = hand;
    const to = choice().chosen;
    if (!c || !to) return;
    keep();
    sending = true;
    note = W.sendingTo;
    refresh();
    const sent = await choice()
      .send(c)
      .catch((): CommentResult => ({ went: false, step: null, said: W.failed }));
    sending = false;
    if (gone) return;
    if (!sent.went || !sent.step) {
      if (hand?.id === c.id && stage === "words") note = sent.said;
      else controls.say(sent.said);
      return refresh();
    }
    if (hand?.id === c.id) putAway();
    book().setWent(c.id, commentWent(to));
    stands.delete(c.id);
    draw();
    stood({ id: c.id, step: sent.step, ...(sent.why ? { why: sent.why } : {}), ...(sent.until ? { until: sent.until } : {}), ...(sent.kept ? { kept: true as const } : {}) }, true);
    if (sent.step !== "sent" || to.off) return;
    quiet.set(
      c.id,
      setTimeout(() => {
        quiet.delete(c.id);
        if (!gone && stands.get(c.id)?.step === "sent" && book().went(c.id)) controls.say(COMMENT_CHOICE_SAYS.quiet);
      }, COMMENT_CHOICE.quietMs),
    );
  };
  const sendIt = async (leave = false) => {
    settleWords();
    if (!hand || sending || !commentSays(hand)) return;
    wordsMade?.stop();
    if (!leave && choice().offered) return choice().state === "ask" ? (noWindow() ? askHere() : askThem()) : sendStraight();
    keep();
    const { id } = hand;
    sending = true;
    note = W.sending;
    refresh();
    // From the press itself: asking for messages may open a window.
    const sent = await send(hand, (later) => wentAcross(id, later)).catch((): CommentSent => ({ ok: false, said: W.failed }));
    sending = false;
    wentAcross(id, sent);
  };

  // ---- The card and the board: one description of both.
  const view = (): CommentSheetView => {
    const inVr = presenting();
    const cantSave = refused === "no-room" ? W.noRoom : refused ? W.noStore : "";
    if (stage === "draw") {
      const drawn = !!hand?.marks.length;
      return {
        title: looking && !inVr ? W.look : inVr ? W.pointVr : W.point,
        note: note || cantSave,
        buttons: [
          ...COMMENT_COLOURS.map((c): CommentButton => ({ id: `ink:${c.hex}`, label: c.name, swatch: c.hex, on: c.hex === (hand?.color ?? colour) })),
          { id: "air", label: air ? "Pen: in the air" : "Pen: on things", icon: "size", on: air },
          ...(inVr ? [] : [{ id: "look", label: looking ? "Draw" : "Look round", icon: "turn", on: looking } satisfies CommentButton]),
          { id: "undo", label: "Undo", icon: "rewind", off: !drawn },
          { id: "away", label: drawn ? "Throw away" : "Cancel", icon: "exit", careful: true },
          { id: "done", label: "Done", icon: "check", main: true, off: !drawn },
        ],
      };
    }
    if (stage === "sent") {
      const at = hand ? stands.get(hand.id) : undefined;
      const step = at?.step ?? "sent";
      const to = hand && book().went(hand.id);
      return {
        title: W.sentOne(hand?.text ?? ""),
        note: to ? commentStandingSaid(step, to, !!hand && !quiet.has(hand.id), at) : "",
        buttons: [
          // One that was found in the chat would stand there twice.
          ...(step === "unsure" && !at?.kept ? [{ id: "again", label: "Send again", icon: "chat" } satisfies CommentButton] : []),
          { id: "unpin", label: "Take the pin away", icon: "exit", careful: true },
          { id: "close", label: "Close", icon: "check", main: true },
        ],
      };
    }
    if (stage === "thrown")
      return {
        title: W.thrown,
        note: W.thrownNote,
        buttons: [
          { id: "bring-back", label: W.bringBack, icon: "rewind", main: true },
          { id: "close", label: "Close", icon: "check" },
        ],
      };
    if (stage === "choose") {
      const { targets, chosen, state } = choice();
      const most = inVr ? COMMENT_TOOL.sessionsVr : COMMENT_TOOL.sessions;
      const pages = Math.max(1, Math.ceil(targets.length / most));
      const at = page % pages;
      return {
        title: W.who,
        note: targets.length ? "" : state === "unread" ? COMMENT_CHOICE_SAYS.unread : state === "ready" ? choice().nobody : COMMENT_CHOICE_SAYS.looking,
        buttons: [
          ...targets.slice(at * most, (at + 1) * most).map((t): CommentButton => ({ id: `to:${t.id}`, label: hand && commentSays(hand) ? W.sendNow(t.name) : t.name, detail: t.detail, wide: true, on: t.id === chosen?.id })),
          ...(pages > 1 ? [{ id: "next", label: `More (${at + 1} of ${pages})`, icon: "look", wide: true } satisfies CommentButton] : []),
          { id: "leave", label: W.leave, icon: "chat", careful: true, off: sending },
          { id: "back", label: "Back", icon: "rewind" },
        ],
      };
    }
    const w = words();
    const says = !!hand && commentSays(hand);
    const who = choice();
    /**
     * Who gets it stands on the button itself, so that one press sends and they have read to whom. This row and the button
     * under it are there from the start and stay where they are, whatever is known: nothing else ever comes to stand where
     * Send was, nor Send where something else was.
     */
    const sends = (): CommentButton[] => {
      const { chosen, state, targets } = who;
      const off = !says || sending;
      const row = (b: Partial<CommentButton>): CommentButton => ({ id: "send", label: W.toAgent, icon: "chat", wide: true, main: true, careful: true, off, ...b });
      const beside = (detail: string, there = false): CommentButton => ({ id: "choose", label: W.others, detail, icon: "people", off: !there || sending });
      if (!who.offered) return [row({ detail: W.inBitAgents }), beside(W.thereIn)];
      if (state === "ask") return [row({ detail: COMMENT_CHOICE_SAYS.notAllowed }), phoneSaid && noWindow() ? { id: "allow-out", label: W.allowOut, detail: W.outNote, icon: "exit", careful: true, off: sending } : beside(W.afterYes)];
      if (state === "looking") return [row({ detail: COMMENT_CHOICE_SAYS.looking, off: true }), beside(W.oneMoment)];
      if (chosen) return [row({ label: W.sendTo(chosen.name), detail: chosen.detail }), beside(targets.length > 1 ? W.more(targets.length - 1) : W.orLeave, true)];
      if (targets.length) return [row({ id: "pick", label: W.chooseOne, detail: W.known(targets.length), icon: "people", careful: false, off: sending }), beside(W.orLeave, true)];
      // Most people have no computer connected: nothing is said of one until they press.
      if (who.noComputer) return [row({ id: "look-again", detail: W.lookFirst, careful: false, off: sending }), beside(W.orLeave, true)];
      return [row({ id: "look-again", label: W.lookAgain, detail: state === "unread" ? COMMENT_CHOICE_SAYS.unread : COMMENT_CHOICE_SAYS.none, icon: "turn", careful: false, off: sending }), beside(W.orLeave, true)];
    };
    return {
      title: W.comment,
      words: { value: hand?.text ?? "", most: COMMENT_LIMITS.text, empty: W.ask },
      note: note || cantSave || (says ? "" : W.needsWords),
      buttons: [
        ...(w.canSpeak ? [{ id: "say", label: w.speaking === "listening" ? "Stop" : w.speaking === "asking" ? "Go ahead" : w.speaking === "kept" ? "Try again" : "Say it", icon: "mic", on: w.speaking === "listening", off: w.speaking === "working" || sending } satisfies CommentButton] : []),
        ...(inVr ? [{ id: "type", label: "Type it", icon: "note", off: sending } satisfies CommentButton] : []),
        ...sends(),
        { id: "save", label: "Save for later", icon: "save" },
        { id: "more", label: "Draw more", icon: "look", off: sending },
        { id: "away", label: "Throw away", icon: "exit", careful: true, off: sending },
      ],
    };
  };
  const press = (id: string): void => {
    const was = stage;
    pressed(id);
    // Other buttons stand under that press now: its second half is for none of them that sends or loses something.
    if (stage !== was) turned = performance.now();
  };
  const pressed = (id: string): void => {
    if (stage === "off") return;
    if (tooSoon() && (id === "send" || id.startsWith("to:") || id === "leave" || id === "away" || (stage === "thrown" && id === "close"))) return;
    if (id.startsWith("to:")) {
      if (sending) return;
      choice().choose(id.slice(3));
      [stage, note] = ["words", ""];
      // Choosing is sending, where there is something to send and that session is still there.
      if (hand && commentSays(hand) && choice().chosen?.id === id.slice(3)) return void sendStraight();
    } else if (id === "choose" || id === "pick") {
      settleWords();
      wordsMade?.stop();
      [stage, note, page] = ["choose", "", 0];
      void lookNow();
    } else if (id === "next") [page, turned] = [page + 1, performance.now()];
    else if (id === "back") [stage, note] = ["words", ""];
    else if (id === "look-again") {
      note = "";
      void lookNow();
    } else if (id === "leave") {
      stage = "words";
      return void sendIt(true);
    } else if (id === "allow-out") {
      if (sending) return;
      settleWords();
      wordsMade?.stop();
      return askThem();
    } else if (id === "bring-back") bringBack();
    else if (id === "close") return putAway();
    else if (id === "again" && hand) {
      // They looked, and it isn't there: another comment from now, sent at their next press.
      const next = { ...hand, id: newCommentId() };
      book().setWent(hand.id, null);
      heard(book().put(next, hand.id));
      [hand, stage, note] = [next, "words", ""];
      lookWho();
      draw();
    } else if (id === "unpin" && hand) {
      book().remove(hand.id);
      putAway();
      return void controls.say(W.unpinned);
    } else if (id.startsWith("ink:")) {
      colour = id.slice(4);
      if (hand) change({ color: colour });
    } else if (id === "air") air = !air;
    else if (id === "look") looking = !looking;
    else if (id === "undo" && hand && !stroke) {
      note = "";
      let left = hand.marks.length - 1;
      while (left > 0 && goesOn.has(hand.marks[left]!)) left--;
      if (left) change({ marks: hand.marks.slice(0, left) });
      else {
        book().remove(hand.id);
        hand = null;
        draw();
      }
    } else if (id === "done" && hand) {
      [stage, note, looking] = ["words", "", false];
      lookWho();
      if (presenting() && !hand.text) return typeWords();
    } else if (id === "more") {
      settleWords();
      wordsMade?.stop();
      [stage, note] = ["draw", ""];
    } else if (id === "say") return speakWords();
    else if (id === "type") return typeWords();
    else if (id === "send") return void sendIt();
    else if (id === "save") return save();
    else if (id === "away") return throwAway();
    refresh();
  };
  let card: CommentCard | null = null;
  let board: CommentBoard | null = null;
  const refresh = () => {
    const now = taking();
    const inVr = presenting();
    freeMouseForTool(stage !== "off" && !inVr && !gone);
    listen(!gone && (stage !== "off" || book().list.length > 0));
    if (now && !inVr) {
      card ??= createCommentCard({ onPress: press, onWords: (text) => (setWords(text), refresh()) });
      card.show(view(), controls.theme);
    } else card?.hide();
    if (now && inVr && !wordsMade?.keys) {
      board ??= createCommentBoard(o.scene(), press);
      board.show(view(), controls.theme);
    } else board?.hide();
    ink?.beneath(now && inVr && !!wordsMade?.keys);
    if (now && inVr) run();
    else rest();
  };

  // ---- On the page: heard before the world, and only while there is something to hear for.
  let mine: number | null = null;
  const alongPointer = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
  };
  const stopped = (e: Event) => {
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
  };
  const drawing = () => taking() && stage === "draw" && !looking && !presenting();
  /** The press now down is the tool's: what a browser says of it as a mouse is too. */
  let swallow = false;
  const onPointer = (e: PointerEvent) => {
    if (e.type === "pointerdown") {
      if (mine !== null && drawing() && e.target === canvas) return stopped(e); // a second finger
      swallow = false;
      if (e.target !== canvas || e.button !== 0 || presenting() || menuUp || document.pointerLockElement) return;
      // Thrown away, and they go on with the world: that press is the world's, which has its mouse back for it.
      if (stage === "thrown" && !tooSoon()) putAway();
      if (!drawing() && !book().list.length) return;
      alongPointer(e);
      if (onKitFront(raycaster)) return; // a crossing's card, in front of everything
      if (drawing()) penDown("page");
      else {
        if (stage === "draw") return;
        const pin = pinAt();
        if (!pin || pin.id === hand?.id) return;
        settleWords();
        open(pin);
      }
      mine = e.pointerId;
      swallow = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* a press already over */
      }
      return stopped(e);
    }
    if (e.pointerId !== mine) return;
    if (stroke?.by === "page") {
      if (e.type === "pointermove") {
        // Every place it has been since the last frame, so that a quick line is round and not cornered.
        for (const at of e.getCoalescedEvents?.() ?? []) alongPointer(at), penMove();
        alongPointer(e);
        penMove();
      } else penUp();
    }
    if (e.type !== "pointermove") mine = null;
    stopped(e);
  };
  const onMouse = (e: MouseEvent) => {
    if (e.target !== canvas) return;
    if (e.type === "contextmenu" ? drawing() : swallow) stopped(e);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!taking() || presenting()) return;
    if (e.key === "Escape") {
      stopped(e);
      if (stage === "choose") return press("back");
      return hand && stage !== "sent" ? save() : putAway();
    }
    if (stage === "draw" && e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      stopped(e);
      press("undo");
    }
  };
  const onLeave = () => {
    penUp();
    settleWords();
  };
  let listening = false;
  const listen = (on: boolean) => {
    if (on === listening || typeof window === "undefined") return;
    listening = on;
    const way = on ? "addEventListener" : "removeEventListener";
    const first = { capture: true };
    for (const by of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window[way](by, onPointer as EventListener, first);
    for (const by of ["mousedown", "mouseup", "click", "dblclick", "contextmenu"]) window[way](by, onMouse as EventListener, first);
    window[way]("keydown", onKey as EventListener, first);
    window[way]("pagehide", onLeave);
  };

  // ---- In a headset: the session's own triggers, and one step a frame, only while the tool is out.
  const downBy = new Map<XRInputSource, "board" | "keys" | "pen" | "none">();
  const pose = new THREE.Matrix4();
  const alongHand = (source: XRInputSource, frame: XRFrame | undefined): boolean => {
    const space = renderer.xr.getReferenceSpace();
    const at = space && source.targetRaySpace ? frame?.getPose(source.targetRaySpace, space) : null;
    if (!at) return false;
    pose.fromArray(at.transform.matrix).premultiply((camera.parent ?? o.rig).matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(pose);
    raycaster.ray.direction.set(0, 0, -1).transformDirection(pose);
    return true;
  };
  const pulse = (source: XRInputSource | undefined, strong: number, ms: number) =>
    void (source?.gamepad?.hapticActuators?.[0] as unknown as { pulse?(strong: number, ms: number): unknown } | undefined)?.pulse?.(strong, ms);
  const noKeys = { pick: () => null };
  let menus: MenuAim | null = null;
  const aim = (): MenuAim =>
    (menus ??= createMenuAim(o.scene(), {
      own: () => (board?.up ? [board] : []),
      panels: {
        get keyboard() {
          return wordsMade?.keys ?? noKeys;
        },
        pick: (r) => wordsMade?.keys?.pick(r) ?? null,
        aim() {}, // each hand's key is lit by `keyboard.aim`
        press: (hit) => wordsMade?.keys?.press(hit),
        boards: () => wordsMade?.keys?.boards() ?? [],
      },
      tick: (i) => pulse(session?.inputSources[i], ...(MENU_AIM.tick as [number, number])),
      pressed: (i) => pulse(session?.inputSources[i], ...(MENU_AIM.pressed as [number, number])),
    }));
  // The pen's tip, in its colour, on the hand that draws.
  let pen: THREE.Mesh | null = null;
  const rays = [0, 1, 2, 3].map(() => new THREE.Ray());
  const met: (RayHit | null)[] = [];
  let penHand = -1;
  let ticking = false;
  let before = 0;
  const step = (t: number, frame: XRFrame) => {
    ticking = false;
    if (!session || !taking() || !presenting()) return;
    const dt = Math.min(0.1, Math.max(0, (t - before) / 1000));
    before = t;
    const hands: { hand: number; side: XRHandedness; down: boolean }[] = [];
    let i = -1;
    for (const source of session.inputSources) {
      i++;
      if (i >= rays.length || source.targetRayMode !== "tracked-pointer" || !alongHand(source, frame)) continue;
      // On the arch, that takes them to their menu: the page's own aim lights it.
      if (stroke?.by !== source && onKitFront(raycaster)) continue;
      rays[i]!.copy(raycaster.ray);
      hands.push({ hand: i, side: source.handedness, down: downBy.has(source) });
      if (stroke?.by === source) penMove();
    }
    const along = (n: number) => {
      raycaster.ray.copy(rays[n]!);
      return raycaster;
    };
    if (!hands.some((h) => h.hand === penHand)) penHand = (hands.find((h) => h.side === "right") ?? hands[0])?.hand ?? -1;
    const drawingNow = stage === "draw";
    const seen = aim().update(dt, camera, stroke ? [] : [...hands].sort((a, b) => Number(b.hand === penHand) - Number(a.hand === penHand)), {
      ray: along,
      world: (n) => {
        if (!drawingNow || air) return null;
        const hit = reach().look(along(n));
        if (hit !== undefined) met[n] = hit;
        return met[n] ? { hit: met[n]!, what: "mark" } : null;
      },
    });
    if (seen.what === "mark" && seen.hand !== null) penHand = seen.hand;
    board?.follow(camera);
    wordsMade?.keys?.update(t / 1000);
    if (drawingNow && penHand >= 0) {
      if (!pen) {
        pen = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }));
        pen.name = "nswp-comment-pen";
        pen.raycast = () => {};
        o.scene().add(pen);
      }
      (pen.material as THREE.MeshBasicMaterial).color.set(hand?.color ?? colour);
      tipOf(rays[penHand]!, pen.position);
      pen.visible = true;
    } else if (pen) pen.visible = false;
    again();
  };
  const again = () => {
    if (ticking || !session) return;
    ticking = true;
    session.requestAnimationFrame(step);
  };
  /** The hands are the tool's, and nothing else on the page is lit for them. */
  const run = () => {
    holdHands(aim());
    again();
  };
  const rest = () => {
    if (!menus) return;
    holdHands(null);
    menus.hide();
    if (pen) pen.visible = false;
  };
  const hear = (now: XRSession): CommentEars => {
    session = now;
    ticking = false;
    downBy.clear();
    return {
      selectstart(e) {
        const source = e.inputSource;
        if (taking() && presenting()) {
          const along = alongHand(source, e.frame);
          // The arch, and so the menu, is always theirs to press.
          if (along && onKitFront(raycaster)) return;
          stopped(e);
          downBy.set(source, "none");
          if (!along) return;
          const at = [...now.inputSources].indexOf(source);
          if (aim().down(raycaster, at)) return void downBy.set(source, "keys"); // a key: typed now
          if (aim().pick(raycaster)) return void downBy.set(source, "board");
          if (stage !== "draw" || stroke) return;
          penHand = at;
          downBy.set(source, "pen");
          penDown(source);
          pulse(source, 0.3, 15);
        } else if (stage === "off" && !menuUp && presenting() && book().list.length && alongHand(source, e.frame) && !onKitFront(raycaster)) {
          const pin = pinAt();
          if (!pin) return;
          stopped(e);
          downBy.set(source, "none");
          pulse(source, 0.5, 30);
          open(pin);
        }
      },
      // A press is the tool's to its end, whatever has come up meanwhile; one that began before it, the world's.
      select(e) {
        const how = downBy.get(e.inputSource);
        if (!how) return;
        stopped(e);
        if ((how !== "board" && how !== "keys") || !taking() || !alongHand(e.inputSource, e.frame)) return;
        if (how === "keys") {
          aim().up(raycaster, [...now.inputSources].indexOf(e.inputSource));
          return refresh();
        }
        const on = aim().pick(raycaster);
        if (!on) return;
        if (on.button) pulse(e.inputSource, 0.5, 30);
        aim().press(on);
        refresh();
      },
      selectend(e) {
        if (!downBy.delete(e.inputSource)) return;
        stopped(e);
        menus?.drop([...now.inputSources].indexOf(e.inputSource));
        if (stroke?.by === e.inputSource) penUp();
      },
      end() {
        if (session !== now) return;
        onLeave();
        session = null;
        ticking = false;
        downBy.clear();
        wordsMade?.stop();
      },
    };
  };
  const watch = (now: XRSession) => {
    const ears = hear(now);
    now.addEventListener("selectstart", ears.selectstart);
    now.addEventListener("select", ears.select);
    now.addEventListener("selectend", ears.selectend);
    now.addEventListener("end", ears.end);
  };
  const onSession = () => refresh();
  renderer.xr.addEventListener("sessionstart", onSession);
  renderer.xr.addEventListener("sessionend", onSession);

  const stopSignals = controls.onSignal((name) => {
    if (name !== "menuOpen" && name !== "menuClose") return;
    menuUp = name === "menuOpen";
    if (stage === "off") return;
    if (menuUp) penUp();
    refresh();
  });

  const start = () => {
    emptyBin();
    if (stage === "off" || stage === "thrown") {
      const { list } = book();
      if (list.length >= COMMENT_BOOK.most) {
        open(list[0]!);
        note = W.full;
      } else {
        [stage, note, looking] = ["draw", "", false];
        heard(book().room());
      }
    }
    refresh();
    controls.signal("closeMenu");
  };
  const next = () => {
    const { list } = book();
    const one = list[(list.findIndex((c) => c.id === hand?.id) + 1) % list.length];
    settleWords();
    if (one) open(one);
    controls.signal("closeMenu");
  };
  const [startRow, waitingRow] = commentRows({
    count: () => {
      const { list } = book();
      return { all: list.length, went: list.filter((c) => book().went(c.id)).length };
    },
    start,
    next,
  });
  controls.add(startRow, waitingRow);
  // Those that waited since last time, as their pins.
  if (book().list.length) {
    draw();
    refresh();
    void lookAfter();
  }

  return {
    start,
    next,
    hear,
    watch,
    press,
    get state() {
      return { stage, hand, waiting: book().list, note };
    },
    get sheet() {
      return stage === "off" ? null : view();
    },
    dispose() {
      onLeave();
      emptyBin();
      gone = true;
      stage = "off";
      refresh();
      stopSignals();
      stopSigner?.();
      choiceMade?.dispose();
      for (const t of quiet.values()) clearTimeout(t);
      renderer.xr.removeEventListener("sessionstart", onSession);
      renderer.xr.removeEventListener("sessionend", onSession);
      controls.remove("comment");
      controls.remove("comments-waiting");
      ink?.dispose();
      card?.dispose();
      board?.dispose();
      menus?.dispose();
      wordsMade?.dispose();
      pen?.removeFromParent();
    },
  };
}
