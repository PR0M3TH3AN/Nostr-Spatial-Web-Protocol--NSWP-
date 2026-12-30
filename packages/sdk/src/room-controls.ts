/**
 * The room's part of the menu: joining and leaving, the microphone, chat, the list of who is here and a card for
 * each, screens and music shared, blocking, and the visitor's public feed. It asks a `Presence` and never a
 * renderer, so it is the same in a world drawn with Three.js and in one made with another engine.
 */
import { VISITOR_DEFAULTS } from "@nswp/core";
import * as THREE from "three";
import { askClientForMic, clientRoomWord, clientSpokeMenu, mayShareScreen, micLentHere, screenNotHere } from "./client-frame.js";
import { clientBelieved } from "./index.js";
import { CHAT_LIMITS, emojiOnly, cleanLightningAddress, DEFAULT_RELAYS, guestName, DELETION_KIND, encodeNpub, shortNpub, verifyEvent, type NostrEvent, type SignerMore } from "@nswp/core";
import { askOwn, relaysOf, sendWell } from "./relay-book.js";
import { type Member, type RoomSession } from "./room.js";

import { sayWhole, type Controls } from "./ui/model.js";
import { rowHere } from "./ui/row-here.js";
import { askedName } from "./ui/row-now.js";
import { outOfVr, whenScreenGone } from "./ui/vr-aside.js";
import { askWorldSigner } from "./signer-ask.js";
import { vrOrAside } from "./ui/vr-way.js";
import { justCarriedOut, SIGN_IN_WISH_MS, signInFirst, signInStarts, wishOnceSignedIn } from "./ui/sign-in-here.js";
import { fileFaultLine, ownHostsOnly, setOwnHostsOnly } from "./file-hosts.js";
import { arrivesUnseen, chatSwitch, modelsSwitch, picturesSwitch, unseenSwitch } from "./visitor-switches.js";
import { sizeSwitch } from "./own-size.js";
import { showsPictures } from "./picture.js";
import { onChatChange, showsChat } from "./ui/chat.js";
import { ago, FEED_LIMITS, type FeedSource } from "./ui/feed.js";
import { rgb } from "./ui/theme.js";
import { addFollowingControls, type Following, type FollowingHand } from "./following.js";
import { createMessages } from "./messages.js";
import type { PersonLines } from "./person-lines.js";
import { addMessagingControls, type Messaging, type MessagingHand } from "./messaging.js";
import { createSessions } from "./sessions.js";
import { addSessionsControls, type SessionsTab } from "./sessions-tab.js";
import { sessionsRelayHere } from "@nswp/core";
import { hereAs, onHereAs, paymentIsOpen, signerNamed, unansweredWords, worldPeople, worldSigner } from "./ui/identity.js";
import type { Panel, Panels } from "./panels.js";
import type { Sounds } from "./sound.js";
import { LEVEL_WORDS, levelStep, nextLevel } from "./sound-store.js";

import type { Presence } from "./presence.js";
import { wasRefreshed } from "./stay.js";
import { refusedForNow, refusedWords } from "./refused.js";
import { CHECKING_PAID, closedWord, NOT_PAID, paymentClosed, tipEnded, type PayAnswer } from "./pay-answer.js";

/**
 * Which lobby of an open room this is, past the first (the world's "lobby-2", or an open room by name's "cyberspace-2"),
 * or null in the first.
 */
function openLobbyOf(sessionName: string, base: string | null): string | null {
  const m = sessionName.match(/^(.*)-(\d+)$/);
  return m && m[1] === (base ?? "lobby") ? m[2]! : null;
}

function roomNameFromHash(hash: string): string | null {
  for (const part of hash.replace(/^#/, "").split("&")) {
    if (part.startsWith("room=")) {
      try {
        const v = decodeURIComponent(part.slice(5));
        if (/^[A-Za-z0-9_-]{4,48}$/.test(v)) return v;
      } catch {
        /* not a room name */
      }
    }
  }
  return null;
}

/** What is behind an address's `#` without a private room's name: whatever else is there stays. */
function hashWithoutRoom(hash: string): string {
  const rest = hash.replace(/^#/, "").split("&").filter((part) => part && !part.startsWith("room="));
  return rest.length ? `#${rest.join("&")}` : "";
}

export interface Travelling {
  /** They are in this place's open room. A private room doesn't travel: the next place's open room is other people. */
  joined: boolean;
  /** Their microphone is on. */
  mic: boolean;
  /** Named people they blocked here during this visit, for their own client to ask about. */
  blocked: string[];
}

/** Where a page keeps whether its visitor was joined, so a refresh doesn't put them out of the room. This tab only. */
const JOINED_KEY = () => `nswp:joined:${location.pathname}`;

/** What signs a post for the visitor when they send one out from their public feed. */
export interface RoomNotes {
  /** Whether a note can be signed now. While it can't, posting isn't offered. */
  ready(): boolean;
  /** Sign a note. Null, or a rejection, if it won't be signed. What comes back is checked before it is sent anywhere. */
  sign(note: { kind: number; content: string; tags: string[][] }): Promise<NostrEvent | null>;
  /** Be told when `ready()` may have changed. */
  onChange?(fn: () => void): unknown;
  /** A signer is there and the visitor hasn't unlocked it for this place: posting is offered, and leads there first. */
  locked?(): boolean;
  /** Start unlocking it, from a press. False if nothing could be opened. */
  unlock?(): boolean;
  /** Whether that is a panel in the visitor's client rather than a window (signer.ts, `panel`). */
  panel?(): boolean;
  /**
   * Put a note of a careful kind to the visitor themselves, at their sign-in address (signer.ts, `propose`): what
   * deleting a post takes. Left out where nothing can ask them, and then no post offers to be deleted.
   */
  propose?(note: { kind: number; content: string; tags: string[][] }): Promise<NostrEvent | null>;
  /** Where that happens, as an address to name, or null. */
  host?(): string | null;
  /** A signer was named and didn't answer: then what to say about it. Null when that isn't so. */
  unanswered?(): string | null;
  /** Whose key signs, once it can: their feed is that key's posts. Left out, the feed shows only what is sent from here. */
  pubkey?(): string | null;
  /** What to call them over their feed: their name, or null for the short form of their key. */
  who?(): string | null;
  /**
   * The site each post is marked with by whatever signs it, as a host to name, or null for none. A client whose
   * sign-in marks what it signs says so here, and the visitor is told where they write.
   */
  marked?(): string | null;
}

/** What follows and unfollows someone for the visitor: from a person's card in a room, and in Following (protocol/14-people-and-messages.md). */
export type RoomFollows = FollowingHand;

export function addRoomControls(
  controls: Controls,
  presence: Presence,
  opts: {
    search?: string;
    onState?: (state: Record<string, unknown> | null) => void;
    /**
     * The visitor arrived joined: their own client says they were among people where they came from
     * (`arrival.read().context`, its `joined` and `mic`). The open room is joined without asking again.
     */
    arrived?: { joined?: boolean; mic?: boolean; blocked?: string[] } | null;
    /**
     * Whether a visitor is in the open room as soon as they arrive (protocol/06-rooms.md, "Arriving in the room").
     * `"seen"`, the default: in the room and seen at once, their microphone off, unless they turned "Arrive unseen" on.
     * `"asked"`: nobody joins until they press Join, for a world that is one visitor's alone (a single-player game, a
     * quiet library). Staying joined from the world before, and a refresh, join either way.
     * "offline": private workspace. No joins, including invitations, arrivals and refreshes.
     */
    arrive?: "seen" | "asked" | "offline";
    /**
     * The visitor's panels. With them, a screen someone shares in the room can be watched: it opens on a panel
     * of the watcher's own, which they move, size and put away like any other. Without them nobody here can watch.
     */
    panels?: Panels | null;
    /**
     * The place's sounds. With them, a visitor can share the music they are playing with people near them, and
     * choose to hear what others share: both off until they turn them on.
     */
    sounds?: Sounds | null;
    /** False where this world wants no shared music: a concert, a library. Its visitors' own music still plays for them. */
    sharedMusic?: boolean;
    /**
     * The usual relays: where the visitor's own relay list is looked for, and where a post goes when they have
     * published none (or too thin a one). Left out, the kit's own list. A post goes to the relays the visitor
     * says they write to (NIP-65), and their earlier posts are read from the same.
     */
    noteRelays?: string[];
    /**
     * What signs a post when the visitor sends one out. Left out, the page's own signer: the hidden one
     * their client named, unlocked in that client's window (`worldSigner()`), which is what a world has. A
     * visitor's own client, in a room of its own where they are already signed in, gives its own.
     */
    notes?: RoomNotes;
    /**
     * What follows and unfollows someone when the visitor asks (protocol/14-people-and-messages.md). Left out,
     * the page's own signer, once the visitor has let this world do so. A visitor's own client gives its own.
     */
    follows?: RoomFollows;
    /**
     * What sends and reads the visitor's private messages (protocol/14-people-and-messages.md). Left out, the
     * page's own signer, once the visitor has let this world do so. A visitor's own client gives its own.
     */
    messages?: MessagingHand;
    /**
     * A few lines about someone, for their card in People and in Following: where they stand on this world's
     * boards, which of its achievements they show (person-lines.ts). Left out, a card says nothing of that.
     */
    about?: PersonLines | null;
    /** Whether the visitor is in a headset: a window that opens can't be seen from in there. */
    presenting?: () => boolean;
    /**
     * What sends a tip when the visitor asks (docs/plans/paying-for-things.md, 7.5): a person, by their key, or
     * with no `to` this place itself. Left out, the page's own signer, which puts it to the visitor at their
     * sign-in address. A visitor's own client gives its own. Resolves what became of it (`PayAnswer`), or only
     * whether it went: a false then reads as one that wasn't finished, never as money that didn't go. Null
     * where nothing here can send one: then no tip is offered at all.
     */
    tip?: ((o: { to?: string; sats: number }) => Promise<boolean | PayAnswer>) | null;
    /**
     * Whether this place takes tips. Left out, it is read from the place's own `/.well-known/nswp.json`, which
     * names an address for them (`tip`) if it does: the same file the visitor's sign-in address reads the address
     * from. The address itself is never passed here. False for a place that should offer no such row.
     */
    tipsWorld?: boolean;
  } = {},
): { refresh(): void; travelling(): Travelling; following: Following; messaging: Messaging; rejoinAsSignedIn(): Promise<boolean> } {
  const useTone = new URLSearchParams(opts.search ?? location.search).get("mic") === "tone";
  // For tests: a drawn picture that changes, in place of the browser's screen picker.
  const useTestScreen = new URLSearchParams(opts.search ?? location.search).get("screen") === "test";
  const canShare = useTestScreen || typeof navigator.mediaDevices?.getDisplayMedia === "function";
  // In another site's frame the browser may refuse this page the screen whatever is pressed. Where it says so, the
  // row is not offered and two lines say why. Where it doesn't say, the row stays and a refusal says what may be why.
  const mayShare = useTestScreen ? true : mayShareScreen();
  const notHere = screenNotHere();
  const sounds = opts.sharedMusic === false ? null : (opts.sounds ?? null);
  const offline = opts.arrive === "offline";
  let invited = offline ? null : roomNameFromHash(location.hash);
  let busy = false;
  /** On the way from a private room, or an invitation to one, to everyone here (`room-everyone`). */
  let toEveryone = false;
  /**
   * A join on its way and nobody in the room yet, whoever began it: an arrival joins by itself, for up to a few seconds;
   * Join, pressed; or the page takes them from one room to another (`presence.joining`). The room's keys stand on the bar
   * meanwhile, faint, and a press on them only says so: every key keeps its place and its number until the room is
   * joined, or the join has failed.
   */
  const joining = (): boolean => !presence.session && (busy || presence.joining === true);
  /** A press on a key that waits for the room. Said only, never kept as the Room row's words: it is over in a moment. */
  const notYet = (what = ""): void => controls.say(`Still joining the room.${what}`);
  /** They pressed Leave in this tab: then nothing joins them again unasked here, a refresh included. */
  let leftHere = false;
  try {
    leftHere = sessionStorage.getItem(JOINED_KEY()) === "left";
  } catch {
    /* no storage */
  }
  /** This page is about to load again to take up the microphone its client just lent it: the room is kept with it on. */
  let reloadingForMic = false;
  let last = offline ? "This workspace is private." : invited
    ? "You were invited to a private room. Joining shows your IP address to the others in it."
    : "Joining lets you see and hear others here. It shows your IP address to them.";
  /** Said for a moment, and kept as the Room row's words until a room's own status takes over: whole there. */
  const tell = (text: string, more?: string) => {
    last = sayWhole(text, more);
    controls.say(text, more);
  };
  const status = () => {
    const s = presence.session;
    if (!s) return last;
    const others = s.members.length;
    const now = Date.now();
    const lost = [...unreachedAt.values()].filter((at) => now - at < UNREACHED_HELD_MS).length;
    const reached = s.status === "no-relays" ? "can't reach any relay" : others === 0 ? (lost ? "nobody else connected" : "nobody else here yet") : others === 1 ? "1 other person here" : `${others} other people here`;
    const who = lost && s.status !== "no-relays" ? `${reached}, and ${lost === 1 ? "1 person" : `${lost} people`} couldn't be reached` : reached;
    const thin = thinRelays && s.status !== "no-relays" && s.relays.length >= 2 && s.relayCount < 2 ? ` ${relaysWords(s)}` : "";
    // Say how the others see this visitor: by a name their own client vouched for, or as a guest.
    const as = s.self.guest ? "" : ` You are here as ${s.self.name}.`;
    const lobby = presence.roomPrivate ? null : openLobbyOf(s.name, presence.roomName);
    return `${presence.roomPrivate ? "Private room" : lobby ? `Open room, Lobby ${lobby}` : "Open room"}: ${who}.${thin}${as}${presence.micOn ? " Your microphone is on." : ""}${presence.musicOn ? ` Your music is offered to people near you: ${presence.musicListeners === 0 ? "nobody is hearing it" : presence.musicListeners === 1 ? "1 person is hearing it" : `${presence.musicListeners} people are hearing it`}.` : ""}${presence.screenOn ? ` You are sharing your screen: ${presence.screenViewers === 0 ? "nobody is watching" : presence.screenViewers === 1 ? "1 person is watching" : `${presence.screenViewers} people are watching`}.` : ""}`;
  };
  // ---- Following (protocol/14-people-and-messages.md). A world follows for its visitor only once they have let
  // it, at their own sign-in address. So the first press here says what is wanted and opens that address's window;
  // what they pressed is done when the answer comes back.
  const askSigner = askWorldSigner(controls, { presenting: () => !!opts.presenting?.() });
  const signedInHere = () => (signerNamed() && worldSigner().state === "unlocked" ? worldSigner().pubkey : null);
  const worldFollows = (): RoomFollows => ({
    people: worldPeople(),
    pubkey: signedInHere,
    allowed: () => worldSigner().more.includes("follows"),
    ask: (then) => askSigner("follows", "change who you follow", then),
  });
  const worldMessages = (): MessagingHand => ({
    messages: createMessages({
      hand: {
        pubkey: signedInHere,
        ready: () => worldSigner().more.includes("messages"),
        seal: (to, text) => worldSigner().seal(to, text),
        open: (wrap) => worldSigner().unwrap(wrap),
        reach: (relays) => worldSigner().reach(relays),
      },
      known: (pubkey) => !!follows().people.follows()?.includes(pubkey),
      ...(opts.noteRelays ? { relays: opts.noteRelays } : {}),
    }),
    pubkey: signedInHere,
    allowed: () => worldSigner().more.includes("messages"),
    ask: (then) => askSigner("messages", "send and read your private messages", then),
  });
  let followsKept: RoomFollows | null = null;
  const follows = (): RoomFollows => (followsKept ??= opts.follows ?? worldFollows());
  // ---- Tips (docs/plans/paying-for-things.md, 7.5 and 7.6). A world says who and how much, and nothing else: the
  // visitor's sign-in address finds where the money goes, shows them, and pays at their press there. Nothing is
  // owned afterwards, and nobody takes a share. Three amounts and no more: a row to type a number in is a row a
  // headset can't use, and the visitor's own limit is theirs to keep at their sign-in address.
  const TIP_AMOUNTS = [21, 100, 500] as const;
  const tipper = opts.tip === null ? null : (opts.tip ?? ((o: { to?: string; sats: number }) => worldSigner().tipAnswer(o)));
  /** Whose amounts are showing: a person's key, "world", or nobody's. */
  let tipping: string | null = null;
  /**
   * Tips whose page was closed with nothing said, by whom they were for. First their sign-in address may still say how it
   * ended (`checking`); after that nobody knows whether they went, and only their wallet shows it. Until they have been to
   * look, no amount is offered for that person again.
   */
  const unsureTips = new Map<string, { sats: number; checking: boolean }>();
  /** The line that sends them to their wallet, while it holds: till they tip again, or hear how that one ended. */
  let lookLine = "";
  const lookNoMore = (): void => {
    if (lookLine) controls.unsay?.(lookLine);
    lookLine = "";
  };
  const lookAtTip = (to: string | null): void => {
    unsureTips.delete(to ?? "world");
    // Their wallet, where this page can show it: You's own row for it.
    if (!controls.run("wallet")) tell((lookLine = `Look in your wallet at ${worldSigner().host ?? "your sign-in address"}: it shows whether the tip went.`));
    refresh();
  };
  /** `key`: whose rows these are. The amounts go as one is pressed, so the row over them says how it stands. */
  const sendTip = (key: string, to: string | null, name: string, sats: number): void => {
    if (paymentIsOpen(worldSigner())) return;
    const row = rowHere(controls, `${key}-tip`, () => !to || presence.people().find((m) => m.pubkey === chosen)?.identity === to);
    const tipped = `${sats} sats to ${name}`;
    const notKnown = (said: string) => tell(row.unknown(`Your ${sats} sats may have gone.`, () => lookAtTip(to), said));
    /** How it ended, once that is known. */
    const ended = (answer: PayAnswer | boolean): void => {
      const said = tipEnded(answer, sats, name);
      const is = typeof answer === "object" ? answer.is : answer ? "paid" : "refused";
      if (is === "paid") return tell(row.done(said));
      if (is === "declined") return tell(row.no(NOT_PAID, tipped));
      // Their sign-in address's own words, whole: more than a row has room for.
      row.clear();
      tell(said);
    };
    const host = notes.host?.() ?? worldSigner().host ?? "your sign-in address";
    tipping = null;
    if (!tipper) return;
    lookNoMore();
    tell(row.working(`Asking ${askedName(host)}…`, tipped));
    // Money is BitLogin's own screen to ask: in a headset, out of VR for a moment for it (ui/vr-aside.ts).
    outOfVr(
      controls,
      () => {
        const going = tipper({ sats, ...(to ? { to } : {}) })
          .catch((): PayAnswer => ({ is: "unanswered" }))
          .then((answer) => {
            if (typeof answer !== "object" || answer.is !== "unanswered") return ended(answer);
            const who = to ?? "world";
            const mine = { sats, checking: !!answer.later };
            unsureTips.set(who, mine);
            if (!answer.later) {
              notKnown(tipEnded(answer, sats, name));
              return refresh();
            }
            tell(row.working(CHECKING_PAID));
            refresh();
            void closedWord(answer.later).then((word) => {
              if (word || unsureTips.get(who) !== mine) return;
              mine.checking = false;
              notKnown(paymentClosed(sats));
              refresh();
            });
            // Whenever it is heard of: said, and nothing is left to look for.
            void answer.later.then((after) => {
              if (after.is === "unanswered" || (after.is === "refused" && !after.words)) return;
              if (unsureTips.get(who) === mine) unsureTips.delete(who);
              lookNoMore();
              ended(after);
              refresh();
            });
          });
        return { shown: true, gone: going };
      },
      "buy",
    );
    refresh();
  };
  /** The rows for tipping someone: one to say so, and under it the amounts, shown only once it is pressed. */
  const tipRows = (key: string, section: string, to: string | null, name: string, ask: string): { id: string }[] => {
    const rows: { id: string }[] = [{ id: `${key}-tip` }];
    const unsure = unsureTips.get(to ?? "world");
    if (unsure !== undefined) {
      controls.add({
        id: `${key}-tip`,
        section,
        icon: "key",
        label: unsure.checking ? CHECKING_PAID : `We don't know yet whether your ${unsure.sats} sats went to ${name}. Look again`,
        short: unsure.checking ? "Checking…" : "Look again",
        act: () => (unsure.checking ? tell(CHECKING_PAID) : lookAtTip(to)),
      });
      return rows;
    }
    controls.add({
      id: `${key}-tip`,
      section,
      icon: "key",
      on: () => tipping === (to ?? "world"),
      label: ask,
      short: "Tip",
      act: () => {
        tipping = tipping === (to ?? "world") ? null : (to ?? "world");
        refresh();
      },
    });
    if (tipping === (to ?? "world")) {
      for (const sats of TIP_AMOUNTS) {
        rows.push({ id: `${key}-tip-${sats}` });
        controls.add({ id: `${key}-tip-${sats}`, section, icon: "check", label: `${sats} sats to ${name}`, act: () => sendTip(key, to, name, sats) });
      }
    }
    return rows;
  };
  /** Whether this place takes tips: as it was told, or as its own file says, once that has been read. */
  let takesTips = opts.tipsWorld ?? false;
  if (opts.tipsWorld === undefined && typeof fetch === "function") {
    void fetch("/.well-known/nswp.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((file: { tip?: unknown } | null) => {
        takesTips = !!cleanLightningAddress(file?.tip);
        if (takesTips) refresh();
      })
      .catch(() => undefined);
  }
  /** The world's own tip rows, taken away and put back as they open and close. */
  let worldTipRows: string[] = [];
  const tendWorldTip = (): void => {
    for (const id of worldTipRows) controls.remove(id);
    worldTipRows = [];
    // Only for someone signed in here: a tip is paid from their own wallet, at their sign-in address.
    if (!tipper || !takesTips || !follows().pubkey()) return;
    worldTipRows = tipRows("world", "travel", null, "this world", "Tip this world").map((r) => r.id);
  };
  // Who they follow, in a tab of its own: the same in every world and at their home (following.ts).
  const following = addFollowingControls(controls, {
    follows: follows(),
    ...(opts.noteRelays ? { relays: opts.noteRelays } : {}),
    keyboard: () => opts.panels?.keyboard ?? null,
    ...(opts.presenting ? { presenting: opts.presenting } : {}),
    ...(opts.about ? { about: opts.about } : {}),
    more: (who) => [{ id: "following-write", icon: "chat", label: `Write to ${who.name}, privately`, act: () => messaging.write(who.pubkey) }],
  });
  // Their private messages, in a tab of their own, and a conversation on its own panel (messaging.ts).
  const messaging: Messaging = addMessagingControls(controls, {
    hand: opts.messages ?? worldMessages(),
    profiles: following.profiles,
    panels: opts.panels ?? null,
    ...(opts.presenting ? { presenting: opts.presenting } : {}),
  });
  // The owner's Claude Code sessions, where this page's own server carries his Sessions relay, and only through
  // this page's own signer: BitLogin signs for that one relay address, and for a page served from it (sessions.ts).
  let sessionsTab: SessionsTab | null = null;
  if (signerNamed() && !opts.messages) {
    void sessionsRelayHere().then((url) => {
      if (!url) return;
      const sessions = createSessions({
        url,
        hand: {
          pubkey: signedInHere,
          auth: (relay, challenge) => worldSigner().sessionsAuth(relay, challenge),
          seal: (to, text, replyTo) => worldSigner().sessionsSeal(to, text, replyTo),
          open: (wrap) => worldSigner().sessionsOpen(wrap),
        },
      });
      sessionsTab = addSessionsControls(controls, { sessions, pubkey: signedInHere });
    });
  }
  // Signed in, signed out, or let do more: what the tabs offer changes with it.
  if (signerNamed()) {
    worldSigner().onChange(() => {
      if (!opts.follows) following.refresh();
      if (!opts.messages) messaging.refresh();
      sessionsTab?.refresh();
    });
  }
  const followPress = (key: string, name: string, adding: boolean) => following.press(key, name, adding, () => presence.people().find((m) => m.pubkey === chosen)?.identity === key);

  const refresh = () => {
    const s = presence.session;
    opts.onState?.(
      s ? { name: s.name, private: presence.roomPrivate, status: s.status, self: s.self.pubkey, members: s.members.map((m) => m.pubkey), relays: s.relayCount, mic: presence.micOn, screen: presence.screenOn, music: presence.musicOn, musicListeners: presence.musicListeners, sharing: s.members.filter((m) => m.sharing).map((m) => m.pubkey), watching: [...watching.keys()] } : null,
    );
    controls.addSection({ id: "room", label: "Room", icon: "room", note: status });
    tendChat();
    tendFeed();
    people();
    tendWorldTip();
    remember();
  };
  // What a refresh needs to put the visitor back among the people they were with.
  const remember = () => {
    if (offline) return;
    try {
      if (reloadingForMic) sessionStorage.setItem(JOINED_KEY(), "mic");
      else if (presence.session) sessionStorage.setItem(JOINED_KEY(), presence.micOn ? "mic" : "joined");
      else if (leftHere) sessionStorage.setItem(JOINED_KEY(), "left");
      else if (!busy && !joining()) sessionStorage.removeItem(JOINED_KEY());
    } catch {
      /* no storage: a refresh leaves the room, as before */
    }
  };
  const microphone = async (): Promise<boolean> => {
    try {
      const track = useTone
        ? presence.testTone()
        : (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })).getAudioTracks()[0]!;
      await presence.setMicrophone(track);
      return true;
    } catch {
      return false;
    }
  };
  // Who else is here: one entry each, in their own colour. Selecting one shows where they are.
  // ---- Screens. Someone sharing theirs is never put in front of anyone: each person chooses to watch, and what
  // they watch hangs on a panel of their own. A room is open to strangers, and a picture nobody asked for is the
  // easiest way to spoil one.
  const watching = new Map<string, { video: HTMLVideoElement; texture: THREE.VideoTexture | null; panel: Panel | null }>();
  const sharers = new Set<string>();
  const stopWatching = (pubkey: string, panelGone = false) => {
    const w = watching.get(pubkey);
    if (!w) return;
    watching.delete(pubkey);
    presence.watch(pubkey, false);
    w.video.srcObject = null;
    w.texture?.dispose();
    if (!panelGone) w.panel?.close();
  };
  const startWatching = (m: Member) => {
    const stream = presence.screenOf(m.pubkey);
    if (!opts.panels || !stream || watching.has(m.pubkey)) return false;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    const w: { video: HTMLVideoElement; texture: THREE.VideoTexture | null; panel: Panel | null } = { video, texture: null, panel: null };
    watching.set(m.pubkey, w);
    // The panel opens when the first picture arrives, at the shape it arrives in.
    const show = () => {
      if (w.panel || watching.get(m.pubkey) !== w || !video.videoWidth || !video.videoHeight) return;
      w.texture = new THREE.VideoTexture(video);
      w.texture.colorSpace = THREE.SRGBColorSpace;
      w.panel = opts.panels!.open(
        { kind: "custom", title: `${m.name}'s screen`, texture: w.texture, aspect: video.videoWidth / video.videoHeight, onClose: () => stopWatching(m.pubkey, true) },
        { keep: false },
      );
      refresh();
    };
    video.addEventListener("loadedmetadata", show);
    video.addEventListener("resize", show);
    void video.play().catch(() => {});
    presence.watch(m.pubkey, true);
    return true;
  };
  const testScreen = (): MediaStreamTrack => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const g = canvas.getContext("2d")!;
    let n = 0;
    const draw = () => {
      g.fillStyle = "#10243a";
      g.fillRect(0, 0, 1280, 720);
      g.fillStyle = "#ffd166";
      g.font = "64px sans-serif";
      g.fillText(`A shared screen, frame ${++n}`, 80, 380);
    };
    draw();
    const timer = setInterval(draw, 200);
    const track = canvas.captureStream(10).getVideoTracks()[0]!;
    track.addEventListener("ended", () => clearInterval(timer));
    return track;
  };

  let listed: string[] = [];
  /** What is offered about the person last selected, and the way back for anyone blocked. */
  let extras: string[] = [];
  let chosen: string | null = null;
  /**
   * The room is being joined again as whoever signs for them now, or was a moment ago: until then whoever they had
   * chosen is waited for, since the others come into sight one after another. 0 where nobody is.
   */
  let backBy = 0;
  let headcount = 0;
  let toldOfMusic = false;
  // Who is blocked is always in sight here, in a room or out of one, with the way to undo it beside each name.
  const blockedNote = () => {
    const n = presence.blocked().length;
    const e = presence.blockedElsewhere;
    return `${n === 0 ? "" : `You have blocked ${n === 1 ? "1 person" : `${n} people`} here: you don't see or hear each other. Unblock anyone below. `}${
      e === 0 ? "" : `${e === 1 ? "1 person is" : `${e} people are`} blocked wherever you go: that list is kept by the place you set out from, and is changed there. `
    }`;
  };
  // The visitor's own list came with them. Nobody on it is connected to, from the first moment.
  if (opts.arrived?.blocked?.length) presence.blockAlso(opts.arrived.blocked);
  const recorders = new Set<string>();
  /** Choose someone: from the list, or by pressing the picture over their head. What can be done about them follows. */
  const choose = (m: Member) => {
    chosen = m.pubkey;
    people();
    presence.pointOut(m.pubkey);
    // A name is not unique and a mark can be matched, so the key behind a name is one action away, in full.
    controls.say(m.identity ? `${m.name} is under the column of light. Their key: ${encodeNpub(m.identity)}` : `${m.name} is under the column of light. A guest: nobody has vouched for who they are.`);
  };
  // A picture over someone's head is a button, and pressing it is choosing them.
  presence.onPerson((pubkey) => {
    const m = presence.people().find((x) => x.pubkey === pubkey);
    if (!m) return;
    choose(m);
    // And what can be done about them is put in front of the visitor: the menu, on People.
    controls.signal("show:people");
  });
  // Whether this visitor sees pictures at all. It is theirs, and goes with them from world to world.
  controls.add(picturesSwitch(controls));
  // Whether they are drawn at their own size in a headset, and the one line on what that tells others (own-size.ts).
  controls.add(...sizeSwitch(controls));
  // Whether this visitor sees people's own models, where this world draws them (protocol/05-looks.md). Theirs, and it travels.
  if (presence.drawsModels())
    controls.add(modelsSwitch(controls));
  // Where other people's files may be fetched from (protocol/17-items.md, "Where a file is fetched from"): from where
  // their notes say, unless the visitor keeps them to the hosts they use. Theirs, and the stricter way goes with them.
  controls.add({
    id: "files-own-hosts",
    section: "people",
    icon: "link",
    on: () => ownHostsOnly(),
    label: () => (ownHostsOnly() ? "Only load files from hosts I use: on" : "Only load files from hosts I use: off"),
    short: "Files",
    act: () => {
      setOwnHostsOnly(!ownHostsOnly());
      controls.say(
        ownHostsOnly()
          ? "Things people carry are fetched only from the file hosts you already use. Anything kept elsewhere is shown as a plain box, and its card says where it is kept."
          : "Things people carry are fetched from where their makers keep them. Each maker's site learns your address, and when you were near the thing, as visiting their world would.",
      );
    },
  });
  const people = () => {
    const here = presence.session ? presence.people() : [];
    // Someone came, or someone went: heard, as well as listed.
    if (presence.session && here.length !== headcount) controls.signal(here.length > headcount ? "join" : "leave");
    headcount = presence.session ? here.length : 0;
    for (const id of [...listed, ...extras]) controls.remove(id);
    extras = [];
    listed = here.map((m) => `person-${m.pubkey.slice(0, 12)}`);
    if (here.some((m) => m.pubkey === chosen)) backBy = 0;
    else if (Date.now() >= backBy) chosen = null;
    controls.addSection({
      id: "people",
      label: "People",
      icon: "people",
      note: () =>
        `${blockedNote()}${
          !presence.session
          ? (offline ? "This workspace is private." : "Join the room to see who else is here.")
          : here.length === 0
            ? "Nobody else is here yet."
            : here.some((m) => m.pubkey === chosen)
              ? "What they say about themselves is their own words. Muting and blocking are yours alone: nobody is told. Who you follow is public."
              : `${here.length === 1 ? "1 person is" : `${here.length} people are`} here with you. Select one, or press the picture over their head, to see who they are, and to mute their voice or their music, or block them.`
        }`,
      // Whoever was chosen, at the head of the section: who they are here, and what they say of themselves.
      card: () => {
        const who = here.find((m) => m.pubkey === chosen);
        if (!who) return null;
        return {
          title: who.name,
          // A guest account is proven by its key, and is still a guest: said so, as it is the same guest everywhere.
          tag: who.guest || who.guestAccount ? "Guest" : "By name",
          proven: !who.guest,
          // A name is not unique and a picture can be copied: the key behind them is what tells two people apart.
          sub: who.identity ? shortNpub(who.identity) : "Nobody has vouched for who they are.",
          copy: who.identity ? encodeNpub(who.identity) : "",
          text: who.guest ? "" : (who.about ?? ""),
          picture: !who.guest && showsPictures() ? (who.picture ?? "") : "",
          color: who.look.light,
          now: [
            // What they have done here, as they say. Only someone who came by name has anything to show.
            ...(who.identity ? (opts.about?.lines(who.identity) ?? []) : []),
            ...(who.recording ? ["Recording what they see"] : []),
            ...(who.sharing ? ["Sharing their screen"] : []),
            ...(who.music ? ["Sharing music"] : []),
            ...(presence.isMuted(who.pubkey) ? ["You have muted their voice"] : []),
            // Their own model, drawn as their simple look because its file didn't come: why, the Bag card's words.
            ...((fault) => (fault ? [`Their own model: ${fileFaultLine(fault)}`] : []))(presence.lookFault?.(who.pubkey) ?? null),
          ],
        };
      },
    });
    here.forEach((m, i) =>
      controls.add({
        id: listed[i]!,
        section: "people",
        kind: "swatch",
        color: m.look.light,
        label: () => `${m.name}${m.recording ? ", recording" : ""}${m.sharing ? ", sharing their screen" : ""}${m.music ? ", sharing music" : ""}`,
        act: () => choose(m),
      }),
    );
    // Said once a visit, to someone who hasn't turned shared music on: that it is there, and where the switch is.
    if (sounds && !toldOfMusic && !sounds.levels.hearShared && here.some((m) => m.music)) {
      toldOfMusic = true;
      controls.say(`${here.find((m) => m.music)!.name} is sharing music. To hear what people near you share, turn it on in Sound.`);
    }
    // A screen that is no longer offered, or whose owner has gone, comes down.
    for (const key of [...watching.keys()]) if (!here.some((m) => m.pubkey === key && m.sharing)) stopWatching(key);
    // Say it once when someone starts sharing. Nothing is shown until this visitor asks.
    for (const m of here) {
      if (m.sharing && !sharers.has(m.pubkey)) controls.say(opts.panels ? `${m.name} is sharing their screen. Select them in People to watch.` : `${m.name} is sharing their screen.`);
      if (m.sharing) sharers.add(m.pubkey);
      else sharers.delete(m.pubkey);
    }
    // The person last selected: stop hearing them, or stop being in a room with them. Both are this visitor's own
    // doing, on their own device, and nobody is told.
    const who = here.find((m) => m.pubkey === chosen);
    if (who?.sharing && opts.panels) {
      extras.push("person-watch");
      controls.add({
        id: "person-watch",
        section: "people",
        icon: "panel",
        on: () => watching.has(who.pubkey),
        label: () => (watching.has(who.pubkey) ? `Stop watching ${who.name}'s screen` : `Watch ${who.name}'s screen`),
        act: () => {
          if (watching.has(who.pubkey)) stopWatching(who.pubkey);
          else if (startWatching(who)) controls.say(`${who.name}'s screen is opening on a panel of your own. Put the panel away to stop.`);
          else controls.say(`${who.name}'s screen can't be shown here.`);
          refresh();
        },
      });
    }
    // Following them (protocol/14-people-and-messages.md): only someone who came by name can be followed, by a
    // visitor who is signed in here, or who can sign in from the press: it is done as soon as they have
    // (`signInFirst`). It is their own Nostr follow list that changes, the same one every other Nostr client reads.
    // The first time in a world, their sign-in address asks whether this world may.
    const me = follows().pubkey();
    const mayFollow = !!me || signInStarts(controls);
    if (who?.identity && mayFollow && who.identity !== me) {
      const them = who.identity;
      const people = follows().people;
      // Who they follow is looked for only where they have let this place change it: until then nothing is asked
      // of a relay about them, and the control says "Follow".
      if (follows().allowed() && people.follows() === null) void people.load().then(() => refresh());
      extras.push("person-follow");
      controls.add({
        id: "person-follow",
        section: "people",
        icon: "check",
        on: () => people.isFollowing(them) === true,
        label: () => (people.isFollowing(them) ? `Unfollow ${who.name}` : `Follow ${who.name}`),
        act: () => followPress(them, who.name, !people.isFollowing(them)),
      });
    }
    // Writing to them privately: to someone who came by name, as with following them.
    if (who?.identity && mayFollow && who.identity !== me) {
      const them = who.identity;
      extras.push("person-write");
      controls.add({ id: "person-write", section: "people", icon: "chat", label: `Write to ${who.name}, privately`, act: () => messaging.write(them) });
      // A tip to them: to someone who came by name (their key is what their sign-in address is asked about).
      if (tipper && me) for (const row of tipRows("person", "people", them, who.name, `Send ${who.name} a tip`)) extras.push(row.id);
    }
    if (who) {
      extras.push("person-mute", "person-music", "person-block");
      // Someone wearing a model of their own may be drawn as their simple look instead, for this visitor alone.
      if (who.model && presence.drawsModels()) {
        extras.push("person-simple");
        controls.add({
          id: "person-simple",
          section: "people",
          icon: "look",
          on: () => presence.isSimple(who.pubkey),
          label: () => (presence.isSimple(who.pubkey) ? `Show ${who.name}'s own model` : `Show ${who.name} as their simple look`),
          act: () => {
            const now = !presence.isSimple(who.pubkey);
            presence.showSimple(who.pubkey, now);
            controls.say(now ? `${who.name} is drawn as their simple look for you. They aren't told.` : `${who.name} is drawn as their own model again.`);
          },
        });
      }
      controls.add(
        {
          id: "person-mute",
          section: "people",
          icon: () => (presence.isMuted(who.pubkey) ? "mic" : "micOff"),
          on: () => presence.isMuted(who.pubkey),
          label: () => (presence.isMuted(who.pubkey) ? `Unmute ${who.name}'s voice` : `Mute ${who.name}'s voice`),
          act: () => {
            const now = !presence.isMuted(who.pubkey);
            presence.mute(who.pubkey, now);
            controls.say(now ? `You no longer hear ${who.name} speak. They still see and hear you, and aren't told.` : `You hear ${who.name} speak again.`);
          },
        },
        // Their music is a choice of its own: someone's voice without their music, or their music without their voice.
        ...(sounds
          ? [
              {
                id: "person-music",
                section: "people",
                icon: (() => (presence.isMusicMuted(who.pubkey) ? "sound" : "soundOff")) as () => "sound" | "soundOff",
                on: () => presence.isMusicMuted(who.pubkey),
                label: () => (presence.isMusicMuted(who.pubkey) ? `Unmute ${who.name}'s music` : `Mute ${who.name}'s music`),
                act: () => {
                  const now = !presence.isMusicMuted(who.pubkey);
                  presence.muteMusic(who.pubkey, now);
                  controls.say(
                    now
                      ? `You won't hear music ${who.name} shares. You still hear them speak.`
                      : sounds.levels.hearShared
                        ? `You hear ${who.name}'s music again when they share it and you are near.`
                        : `${who.name}'s music is no longer muted. To hear anyone's shared music, turn it on in Sound.`,
                  );
                },
              },
            ]
          : []),
        // What their items do, in a place that only allows items: muted, they can't reach this visitor, and none of
        // it is seen or heard. Where items are the game, nobody is out of their reach, and this isn't offered.
        ...(presence.itemsRule === "allowed"
          ? [
              {
                id: "person-mute-items",
                section: "people",
                icon: "close" as const,
                on: () => presence.isItemsMuted(who.pubkey),
                label: () => (presence.isItemsMuted(who.pubkey) ? `Unmute ${who.name}'s items` : `Mute ${who.name}'s items`),
                act: () => {
                  const now = !presence.isItemsMuted(who.pubkey);
                  presence.muteItems(who.pubkey, now);
                  controls.say(now ? `What ${who.name}'s items do can't reach you, and you won't see or hear it. They aren't told.` : `${who.name}'s items are no longer muted.`);
                },
              },
            ]
          : []),
        {
          id: "person-block",
          section: "people",
          icon: "exit",
          label: `Block ${who.name}`,
          act: () => {
            stopWatching(who.pubkey);
            const name = presence.block(who.pubkey);
            if (!name) return;
            chosen = null;
            controls.say(
              who.identity
                ? `${name} is blocked. You won't see or hear each other here, now or when they come back by that name. To them, you have left.`
                : `${name} is blocked for this visit. You won't see or hear each other. A guest gets a new key each visit, so it can't hold beyond this one.`,
            );
            refresh();
          },
        },
      );
    }
    // Anyone blocked can be let back, here, by the visitor who blocked them.
    for (const b of presence.blocked()) {
      const id = `unblock-${b.key.slice(0, 12)}`;
      extras.push(id);
      controls.add({
        id,
        section: "people",
        icon: "check",
        label: `Unblock ${b.name}${b.kept ? "" : " (blocked this visit)"}`,
        act: () => {
          presence.unblock(b.key);
          controls.say(`${b.name} is no longer blocked. You'll see each other again within half a minute if they are here.`);
          refresh();
        },
      });
    }
    // Say it once when someone starts recording: a light alone is easy to miss.
    for (const m of here) {
      if (m.recording && !recorders.has(m.pubkey)) controls.say(`${m.name} is recording what they see.`);
      if (m.recording) recorders.add(m.pubkey);
      else recorders.delete(m.pubkey);
    }
  };

  // ---- Written chat (protocol/06-rooms.md, "Words"): a few words to the people in the room, on the connection the
  // room already has. The controls hold the lines (ui/chat.ts); a flat screen draws them at its side, and a headset
  // on a panel of the visitor's own. Nothing is kept: leaving the room forgets all of it.
  let chatFor: RoomSession | null = null;
  /**
   * The people here who couldn't be connected to, and when that was last said of them. A room says it again after
   * each failed try (about every 45 seconds while they are here), so one not heard of for a while has gone.
   */
  const unreachedAt = new Map<string, number>();
  const UNREACHED_HELD_MS = 90_000;
  /** How long a room's relays are given to answer before fewer than two of them is said. */
  const RELAYS_SETTLE_MS = 10_000;
  /** This room reached fewer than two of its relays when they were looked at (and is said to while it lasts). */
  let thinRelays = false;
  const relaysWords = (s: RoomSession) => `Only ${s.relayCount} of ${s.relays.length} room relays answered here; people may not find you.`;
  let chatStops: (() => void)[] = [];
  const tendChat = () => {
    const s = presence.session;
    if (s === chatFor) return;
    for (const stop of chatStops) stop();
    chatStops = [];
    chatFor = s;
    unreachedAt.clear();
    thinRelays = false;
    controls.chat.detach();
    if (!s) return;
    controls.chat.attach(
      (text) => {
        // "/face 😀" shows an emoji on their face until they change it, to everyone here; "/face" alone clears it.
        // It isn't said to the room as words.
        const face = /^\/face(?:\s+(.*))?$/su.exec(text.trim());
        if (face) {
          const asked = (face[1] ?? "").trim();
          const emoji = asked ? emojiOnly(asked)?.[0] : "";
          if (emoji === undefined) return "Only an emoji goes on your face: /face 😀, or /face alone to clear it.";
          s.setFace(emoji);
          controls.chat.add({ note: true, text: emoji ? `Your face shows ${emoji} to everyone here until you change it: /face alone clears it.` : "Your face is your own again." });
          return null;
        }
        const how = s.say(text);
        if (how === "slow") return "That is a lot at once. Wait a moment, then send it again.";
        if (how === "said" && s.members.length === 0) controls.chat.add({ note: true, text: "Nobody else is in the room yet, so nobody read that." });
        return null;
      },
      {
        title: presence.roomPrivate ? "Private room chat" : "Room chat",
        // Someone would notice them go and come back: anyone else here, or their own microphone open. Alone with it
        // shut, a reload puts them back in the room as they were (JOINED_KEY), and nobody is any the wiser.
        company: () => (presence.session?.members.length ?? 0) > 0 || presence.people().length > 0 || presence.micOn,
      },
    );
    chatStops.push(
      s.on("said", (m, line) => {
        const mine = m.pubkey === s.self.pubkey;
        controls.chat.add({ id: line.id, who: m.name, text: line.text, mine, color: `#${m.color.toString(16).padStart(6, "0")}` });
        if (mine || !showsChat()) return;
        controls.signal("heard");
        // Heard as well as seen, from where they stand: nearer is louder and brighter, and it is on their side.
        if (!VISITOR_DEFAULTS.notificationSounds) return;
        const where = presence.whereIs(m.pubkey);
        opts.sounds?.play("chat", where ?? { distance: 3 });
      }),
      // Who comes and goes is said in the chat too. A moment is waited for a name: a pass is shown just after arriving.
      s.on("member", (m) => {
        setTimeout(() => {
          if (chatFor === s && s.members.includes(m)) controls.chat.add({ note: true, text: `${m.name} is here.` });
        }, 1500);
      }),
      s.on("leave", (m) => controls.chat.add({ note: true, text: `${m.name} left.` })),
      // Someone here who couldn't be connected to (room.ts, `unreached`): said once for each, and counted in the
      // room's line while they are still being tried, so "in the room" is never all it says.
      s.on("unreached", (pubkey) => {
        if (chatFor !== s) return;
        const first = !unreachedAt.has(pubkey);
        unreachedAt.set(pubkey, Date.now());
        if (first) tell(`Someone else is here (${guestName(pubkey)}), but your computers couldn't connect directly. Trying again.`);
        refresh();
      }),
      s.on("member", (m) => {
        if (unreachedAt.delete(m.pubkey)) refresh();
      }),
    );
    // A room that reached fewer than two of its relays, once they have had time to answer: others reaching other
    // relays may never find this visitor, so it is said, once, and kept in the room's line while it lasts.
    const relaysLook = setTimeout(() => {
      if (chatFor !== s || s.status === "no-relays" || s.relays.length < 2 || s.relayCount >= 2) return;
      thinRelays = true;
      tell(relaysWords(s));
      refresh();
    }, RELAYS_SETTLE_MS);
    chatStops.push(() => clearTimeout(relaysLook));
  };
  onChatChange(() => refresh());
  // ---- My public feed (protocol/10-identity.md, "Posting from a world"). What is written in a room stays in the
  // room. A post is another thing, in a window of its own: a public Nostr note, signed by the visitor's sign-in and
  // sent to relays from here, shown among the posts they have already made. It needs no room.
  const notes: RoomNotes = opts.notes ?? {
    ready: () => worldSigner().state === "unlocked",
    sign: (n) => worldSigner().sign(n),
    onChange: (fn) => worldSigner().onChange(fn),
    locked: () => worldSigner().state === "locked",
    unlock: () => worldSigner().unlock(),
    panel: () => worldSigner().panel,
    propose: (n) => worldSigner().propose(n),
    host: () => worldSigner().host,
    unanswered: () => (worldSigner().unanswered ? unansweredWords(worldSigner()) : null),
    pubkey: () => worldSigner().pubkey,
    who: () => hereAs()?.name || worldSigner().name,
  };
  const usualRelays = () => opts.noteRelays ?? DEFAULT_RELAYS;
  /**
   * Where this visitor's posts go and are read from: the relays they say they write to, in their own relay list
   * (NIP-65, kind 10002), by the relay book's rules for a person's list (relay-book.ts, `relaysOf`): asked for
   * when they open their feed or send a post, kept on the device once known, a miss never kept. Like their posts,
   * it is their own key's, asked of a relay only then.
   */
  const ownRelays = (key: string | null | undefined): Promise<string[]> => (key ? relaysOf(key, { usual: usualRelays(), mine: true }) : Promise.resolve([]));
  /** They pressed the row while signed out, and when: once they are signed in, their feed is what they asked for. */
  let wantsFeed = 0;
  const postNote = async (words: string): Promise<{ ok: boolean; said: string; id?: string; again?: boolean }> => {
    const signed = await notes.sign({ kind: 1, content: words, tags: [] }).catch(() => null);
    // Whatever signed it, what is sent on is checked first: a real signature, on a note, saying what was written.
    const note = signed && verifyEvent(signed) && signed.kind === 1 && signed.content === words ? signed : null;
    if (!note) return { ok: false, said: refusedWords("That wasn't sent: your sign-in said no."), ...(refusedForNow() ? { again: true } : {}) };
    // Their own relays, the ones that have been answering first, and a few of the usual ones if too few of theirs
    // are up (relay-book.ts).
    const to = await sendWell(note, { own: await ownRelays(note.pubkey), usual: usualRelays() }).catch(() => null);
    const kept = to?.took ?? 0;
    // Whose relays they were is said: their own list's, or the usual ones for someone who has published none.
    const n = to?.relays.length ?? 0;
    const own = to?.own ?? 0;
    const where = own === n ? `${kept} of your ${n} relays` : own ? `${kept} of ${n} relays: yours, and the usual ones because too few of your own were answering` : `${kept} of the ${n} usual relays: you have published no relay list of your own`;
    return kept ? { ok: true, said: `Sent out, to ${where}. Anyone can read it now.`, id: note.id } : { ok: false, said: "Signed, but no relay took it. It wasn't sent." };
  };
  /**
   * Delete one of their own posts (NIP-09): a deletion they sign themselves. No world's signer signs one on a
   * world's word, so it is put to them at their sign-in address, which shows them what it is (protocol/10-identity.md,
   * "Asking the person"), and sent to the relays their posts go to. A relay may honour it; a copy elsewhere may stay.
   */
  const removeNote = async (id: string): Promise<{ ok: boolean; said: string }> => {
    const host = notes.host?.() ?? "your sign-in address";
    const key = notes.pubkey?.();
    // Put to them on their sign-in address's own page: in a headset, out of VR for a moment for it (ui/vr-aside.ts),
    // unless they chose BitLogin inside VR for posts: then its question is drawn here (ui/vr-way.ts). Asked in the
    // press itself, so that a window it needs may open.
    let asked: Promise<NostrEvent | null> = Promise.resolve(null);
    // In a headset the question is put a moment after the press, once they have read why they are leaving VR.
    const opened = vrOrAside(
      controls,
      "post",
      () => {
        asked = (notes.propose?.({ kind: DELETION_KIND, content: "", tags: [["e", id], ["k", "1"]] }) ?? Promise.resolve(null)).catch(() => null);
        return { shown: true, gone: asked.then(() => undefined) };
      },
      "allow",
    );
    await opened.gone;
    const signed = await asked;
    // Whatever signed it, what is sent on is checked first: a real signature, by them, deleting this post and nothing else.
    const names = signed ? signed.tags.filter((t) => t[0] === "e" || t[0] === "a") : [];
    const note = signed && verifyEvent(signed) && signed.kind === DELETION_KIND && (!key || signed.pubkey === key) && names.length === 1 && names[0]![1] === id ? signed : null;
    if (!note) return { ok: false, said: refusedWords(`Not deleted: ${host} didn't sign it. Either you said no there, or it can't do this yet.`) };
    const to = await sendWell(note, { own: await ownRelays(note.pubkey), usual: usualRelays() }).catch(() => null);
    const kept = to?.took ?? 0;
    return kept ? { ok: true, said: `Deleted: ${kept} ${kept === 1 ? "relay was" : "relays were"} asked to drop it. A copy kept somewhere else may remain.` } : { ok: false, said: "Signed, but no relay took it. It wasn't deleted." };
  };
  /**
   * The visitor's own posts, asked of the relays their posts go to. This is the one thing a world asks a relay
   * about a person, and it is the visitor's own key, in their own browser, when they open their own feed.
   */
  const loadPosts = async (): Promise<FeedSource[] | null> => {
    const key = notes.pubkey?.();
    if (!key) return [];
    // Their posts get the first look of a person's own note (their relays and the usual ones, "none" never on one
    // relay's word), and not the waves: a feed is opened often, and has nothing to put back.
    const got = await askOwn({ kinds: [1], authors: [key], limit: FEED_LIMITS.kept }, key, { usual: usualRelays(), timeoutMs: 5000 });
    if (!got.events.length && got.state === "unreached") return null;
    // Their posts, and not their replies to other people: out of its thread a reply reads as nonsense.
    return got.events.filter((e) => e.pubkey === key && e.kind === 1 && !e.tags.some((t) => t[0] === "e")).map((e) => ({ id: e.id, text: e.content, at: e.created_at }));
  };
  /** Whose feed the controls hold: a key, "" for someone whose key isn't told, null for nobody. */
  let feedFor: string | null = null;
  const tendFeed = () => {
    const key = notes.ready() ? (notes.pubkey?.() ?? "") : null;
    if (key === feedFor) return;
    feedFor = key;
    if (key === null) return controls.feed.detach();
    // A world's signer marks each note with the world that asked. A client signing in its own room says whether
    // its sign-in marks what it signs, and with what.
    controls.feed.attach({ who: () => notes.who?.() || (key ? shortNpub(key) : "you"), marked: opts.notes ? (opts.notes.marked?.() ?? "") : location.host, send: postNote, load: loadPosts, ...(notes.propose ? { remove: removeNote } : {}) });
  };
  /** The other side of the panel the chat is on: at the side of a screen, and beside the menu in a headset (console-sheet.ts). */
  const openFeed = () => controls.signal("toggle:feed");
  notes.onChange?.(() => {
    tendFeed();
    if (notes.ready() && wantsFeed) {
      if (Date.now() - wantsFeed < SIGN_IN_WISH_MS) openFeed();
      wantsFeed = 0;
    }
    refresh();
  });

  // ---- Signing in or out here changes who the room sees. A room joined as one is left and joined again as the
  // other: a pass can't be shown late or taken back, and saying one thing while the room sees another is worse.
  let turning = false;
  /** Leave and join again as whoever signs for them now (`joinAgain`). `asked`: the page said who changed, so no test of the world's signer. */
  const asWhoTheyAre = async (asked = false): Promise<boolean> => {
    const s = presence.session;
    if (!s || busy || turning) return false;
    if (!asked && !!hereAs() === !s.self.guest) return false;
    turning = busy = true;
    // The card they pressed Follow on, say, is there again after it.
    backBy = chosen ? Infinity : 0;
    try {
      return await joinAgain(presence, { stopWatching: () => [...watching.keys()].forEach((key) => stopWatching(key)), microphone, tell, quiet: () => justCarriedOut(controls) });
    } finally {
      turning = busy = false;
      if (backBy) backBy = Date.now() + BACK_WITHIN_MS;
      refresh();
    }
  };
  if (signerNamed()) {
    worldSigner().onChange(() => void asWhoTheyAre());
    // A pass from the signer arrives a moment after signing in: then the room sees them by name.
    onHereAs(() => {
      void asWhoTheyAre();
      refresh();
    });
  }

  /** A room only for people who are signed in: joined once they are, as they had pressed Join, or arrived for it. */
  const joinSignedIn = async (): Promise<string> => {
    if (presence.session || busy) return "";
    busy = true;
    try {
      await presence.join(invited);
      leftHere = false;
      if (VISITOR_DEFAULTS.notificationSounds) controls.signal("join");
      last = "You are in the room: others here can see you.";
    } catch (err) {
      last = `Couldn't join: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      busy = false;
      refresh();
    }
    return last;
  };

  controls.add(
    {
      id: "room-chat",
      section: "room",
      hotbar: true,
      icon: "chat",
      label: () => {
        const n = controls.chat.view().unread;
        return n ? `Chat: ${n} new` : "Chat";
      },
      short: () => {
        const n = controls.chat.view().unread;
        return n ? `Chat ${n}` : "Chat";
      },
      on: () => controls.chat.view().unread > 0,
      hidden: () => !(presence.session || joining()) || !showsChat(),
      faint: () => !presence.session,
      act: () => {
        if (!presence.session) return joining() ? notYet(" Chat opens once you're in.") : undefined;
        // The panel at the side of a screen, and beside the menu in a headset (console-sheet.ts).
        controls.signal("toggle:chat");
      },
    },
    {
      id: "feed",
      section: "room",
      icon: "note",
      // It is here whenever there is something to post with, signed in or not: a row that isn't there can't be
      // found. Signed out, it says what comes first, and pressing it starts that.
      label: () => {
        if (notes.ready()) return "Send out a post";
        const host = notes.host?.() ?? "your sign-in address";
        return notes.unanswered?.() ? `Sending out a post isn't available: ${host} didn't answer` : `Send out a post: sign in at ${host} first`;
      },
      short: "Post",
      hidden: () => !(notes.ready() || notes.locked?.() || notes.unanswered?.()),
      act: () => {
        if (notes.ready()) return openFeed();
        const why = notes.unanswered?.();
        if (why) return tell(why);
        if (paymentIsOpen(worldSigner())) return;
        const host = notes.host?.() ?? "your sign-in address";
        // In a headset, signing in is the sign-in row's own: from their phone, out of VR for a moment (ui/vr-aside.ts).
        if (presence.presenting) return signInFirst(controls, "Sign in first to send out a post.", { then: () => void openFeed() });
        const here = !!notes.panel?.();
        // A world's own signer: as any press made signed out. A client signing in its own room tells no such thing.
        const wish = !opts.notes && signInStarts(controls);
        const unlocking = !!notes.unlock?.();
        wantsFeed = unlocking && !wish ? Date.now() : 0;
        if (unlocking && wish) wishOnceSignedIn(controls, { then: () => void openFeed() });
        tell(
          unlocking
            ? here
              ? `${host} is asking, here. Sign in there if it asks, and say yes. Then your public feed opens.`
              : `A window from ${host} has opened. Sign in there if it asks, and say yes. Then your public feed opens here.`
            : `Your browser held the window of ${host} back. Allow windows for this site. Nothing is typed in this world: ${host} asks.`,
        );
      },
    },
    chatSwitch(tell),
    unseenSwitch(tell),
    {
      id: "room-join",
      hidden: () => offline,
      section: "room",
      hotbar: true,
      icon: () => (presence.session ? "leave" : "room"),
      // Shown while a join is on its way too, never hidden (`joining`): faint then, and a press only says so.
      label: () => (presence.session ? "Leave the room" : joining() ? "Joining the room…" : "Join the room"),
      // "room" said on the bar too: inside a world, "Leave" alone read as leaving the world (BitPortal's stranger walk,
      // 2026-12-16: pressed to go home, the visitor stayed put and then saw "Join"). Home is the key ahead of it.
      short: () => (presence.session ? "Leave room" : joining() ? "Joining…" : "Join room"),
      on: () => !!presence.session,
      faint: () => busy || joining(),
      act: async () => {
        if (offline) return;
        // A press while a join is already on its way (arriving joins by itself) starts no second one.
        if (joining()) return notYet();
        if (busy) return controls.say("Just arriving. You can leave in a moment.");
        if (presence.session) {
          for (const key of [...watching.keys()]) stopWatching(key);
          presence.leave();
          leftHere = true;
          controls.signal("leave");
          tell("You left the room.");
          return refresh();
        }
        busy = true;
        try {
          await presence.join(invited);
          leftHere = false;
          if (VISITOR_DEFAULTS.notificationSounds) controls.signal("join");
        } catch (err) {
          const why = `Couldn't join: ${err instanceof Error ? err.message : String(err)}`;
          // A room only for people who are signed in: signing in starts there and then, as from You.
          if (/Sign in, then join\.$/.test(why)) {
            last = why;
            signInFirst(controls, why, { then: joinSignedIn });
          } else tell(why);
        } finally {
          busy = false;
          refresh();
        }
      },
    },
    // The way out of a private room to everybody: its name goes from the address and is forgotten, so Join and a refresh
    // mean the open room from here on. Leave alone keeps the invitation. Never on the bar, where it would move the keys.
    {
      id: "room-everyone",
      section: "room",
      icon: "people",
      label: "Join everyone here",
      hidden: () => offline || !(toEveryone || (presence.session ? presence.roomPrivate : invited !== null)),
      faint: () => busy,
      act: async () => {
        if (offline) return;
        if (busy) return void controls.say("Still joining the room.");
        busy = toEveryone = true;
        invited = null;
        history.replaceState(history.state, "", `${location.pathname}${location.search}${hashWithoutRoom(location.hash)}`);
        for (const key of [...watching.keys()]) stopWatching(key);
        const heard = presence.micOn;
        try {
          // What was said among friends isn't carried to everyone by itself.
          if (heard) {
            await presence.setMicrophone(null);
            controls.signal("micOff");
          }
          await presence.join(null);
          leftHere = false;
          if (VISITOR_DEFAULTS.notificationSounds) controls.signal("join");
          tell("You're with everyone here now", `Others here can see you.${heard ? " Your microphone is off: Mic, beside Leave, turns it on." : ""}`);
        } catch (err) {
          const why = `Couldn't join: ${err instanceof Error ? err.message : String(err)}`;
          if (/Sign in, then join\.$/.test(why)) {
            last = why;
            signInFirst(controls, why, { then: joinSignedIn });
          } else tell(why);
        } finally {
          busy = toEveryone = false;
          refresh();
        }
      },
    },
    {
      id: "room-mic",
      section: "room",
      hotbar: true,
      icon: () => (presence.micOn ? "mic" : "micOff"),
      label: () => (presence.micOn ? "Turn microphone off" : "Turn microphone on"),
      short: "Mic",
      on: () => presence.micOn,
      hidden: () => !(presence.session || joining()),
      faint: () => !presence.session,
      act: async () => {
        if (!presence.session) return joining() ? notYet(" Your microphone can go on once you're in.") : undefined;
        if (presence.micOn) {
          await presence.setMicrophone(null);
          controls.signal("micOff");
          return refresh();
        }
        // In a client's frame that may not have lent this page the microphone, the client is asked first, so the
        // browser is never asked for what it would refuse (protocol/02-doors.md, "The client has the menu"). A client
        // that lends it now, on this press, has the page load again to take it up: the room is kept with the microphone
        // on, and where they stood is kept as on any refresh (stay.ts). A headset session ends with any load; the way
        // back in is offered first.
        if (micLentHere() !== true && clientSpokeMenu()) {
          const answer = await askClientForMic();
          if (answer === "again") {
            reloadingForMic = true;
            remember();
            tell("Turning your microphone on: this place loads again to take it up.");
            setTimeout(() => location.reload(), 300);
            return;
          }
          if (answer === "no") {
            // In a headset this page draws the console, and the page above can't see a press on it, so it lends
            // nothing for one: the way is its own menu, out of the headset for a moment.
            tell(opts.presenting?.() ? "Your microphone is off here: the page this place is shown in lends it from its own menu. Leave VR for a moment and turn it on there." : "Your microphone is off here: the page this place is shown in didn't lend it. Turn it on there, in its own menu.");
            return refresh();
          }
        }
        if (await microphone()) controls.signal("micOn");
        else tell("The microphone is blocked or unavailable.");
        refresh();
      },
    },
    // ---- Music shared with people nearby. Both halves are off until the visitor turns them on: nobody's music
    // reaches anyone who didn't ask, and nobody's music leaves their device unless they offer it.
    ...(sounds
      ? [
          {
            id: "sound-share",
            section: "sound",
            icon: "sound" as const,
            on: () => presence.musicOn,
            label: () => (presence.musicOn ? "Sharing your music with people near you: on" : "Share your music with people near you"),
            hidden: () => !presence.session || sounds.jukebox.list().length === 0,
            act: async () => {
              if (presence.musicOn) {
                await presence.shareMusic(null);
                tell("You stopped sharing your music.");
                return refresh();
              }
              await presence.shareMusic(sounds.jukebox.output());
              tell(
                `Your music is offered to people near you. It reaches only those who have chosen to hear shared music, and fades with distance.${presence.micOn ? " With your microphone on, wear headphones, or they hear it twice." : ""}`,
              );
              refresh();
            },
          },
          {
            id: "sound-hear",
            section: "sound",
            icon: "sound" as const,
            on: () => sounds.levels.hearShared,
            label: () => (sounds.levels.hearShared ? "Hear music others share: on" : "Hear music others share: off"),
            act: () => {
              sounds.setLevels({ hearShared: !sounds.levels.hearShared });
              controls.say(sounds.levels.hearShared ? "You'll hear music that people near you share, quieter the further they are." : "You won't hear anyone's shared music.");
            },
          },
          {
            id: "sound-shared",
            section: "sound",
            hidden: () => !sounds.levels.hearShared,
            on: () => sounds.levels.shared > 0,
            label: () => `Others' music: ${LEVEL_WORDS[levelStep(sounds.levels.shared)]}`,
            act: () => sounds.setLevels({ shared: nextLevel(sounds.levels.shared) }),
          },
        ]
      : []),
    {
      id: "room-screen",
      section: "room",
      icon: "panel",
      on: () => presence.screenOn,
      label: () => (presence.screenOn ? "Stop sharing your screen" : "Share your screen"),
      // A phone or a headset's browser can't offer a screen. It can still watch one.
      hidden: () => !presence.session || !canShare || mayShare === false,
      act: async () => {
        if (presence.screenOn) {
          await presence.shareScreen(null);
          tell("You stopped sharing your screen.");
          return refresh();
        }
        try {
          const track = useTestScreen ? testScreen() : (await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false })).getVideoTracks()[0]!;
          await presence.shareScreen(track);
          tell("Your screen is offered to this room. It is sent only to people who choose to watch. Share one window if anything else on your screen is private.");
        } catch {
          tell(mayShare === null ? `Nothing was shared. ${notHere[0]} ${notHere[1]}` : "Nothing was shared.");
        }
        refresh();
      },
    },
    // Where this page is in a frame that doesn't hand the screen down: said, in place of a row that could only fail.
    { id: "room-screen-not-here", section: "room", kind: "line", icon: "panel", label: notHere[0], hidden: () => !presence.session || !canShare || mayShare !== false, act: () => {} },
    { id: "room-screen-how", section: "room", kind: "line", icon: "link", label: notHere[1], hidden: () => !presence.session || !canShare || mayShare !== false, act: () => {} },
    {
      id: "room-invite",
      section: "room",
      icon: "link",
      label: () => (presence.roomPrivate ? "Copy invite link" : "Make a private room"),
      hidden: () => !presence.session,
      act: async () => {
        if (offline) return;
        if (!presence.roomPrivate) {
          const bytes = crypto.getRandomValues(new Uint8Array(9));
          const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
          history.replaceState(history.state, "", `${location.pathname}${location.search}#room=${code}`);
          invited = code;
          await presence.join(code);
        }
        try {
          await navigator.clipboard.writeText(location.href);
          tell("Invite link copied. Anyone with it can join.");
        } catch {
          tell("Copy this page's address to invite someone.");
        }
        refresh();
      },
    },
  );
  // The visitor's volumes reach the room: how loud voices are, and whether and how loud to hear shared music.
  (opts.sounds ?? null)?.onChange((l) => {
    presence.setVolume(l.off ? 0 : l.voices);
    presence.setHearShared(!!sounds && !l.off && l.hearShared, l.shared);
  });

  // Staying joined. Two ways a visitor is in the room without pressing Join here: their own client brought them
  // from a place where they were joined, or this page was refreshed while they were. Either way they are told at
  // once, and Leave is where Join was.
  let kept: string | null = null;
  try {
    kept = wasRefreshed() ? sessionStorage.getItem(JOINED_KEY()) : null;
  } catch {
    /* no storage */
  }
  refresh();
  // Arriving in the room (protocol/06-rooms.md, "Arriving in the room"): with nothing else carrying them in, a visitor
  // is in the open room at once, seen, their microphone off, unless they arrive unseen, this world asks first, they
  // hold an invitation to a private room (asked about, as before), or they left the room in this tab.
  // Under a client, whether they arrive unseen is its word, in its first `has`: so that is waited for (below) before
  // deciding, and the switch read after it.
  const carried = carriedOver(opts.arrived, kept) ?? (!invited && !leftHere && opts.arrive !== "asked" ? { from: "arrived" as const, mic: false } : null);
  // A private room is entered by its link, never by a hint: arriving joined means the open room, and a visitor
  // holding an invitation who wasn't in the room is still asked.
  if (!offline && carried && (carried.from === "refresh" || !invited)) {
    busy = true;
    void (async () => {
      try {
        // Their own client's word first, up to `CLIENT_WORD_MS`: it says how they are seen (the look, decided as it comes,
        // index.ts), so they are joined as they will be seen; and, from its own record that their microphone was on
        // where they were (never a link's), the microphone is opened here at once, the browser asked now, and shown on
        // the bar before anything is said.
        const word = carried.from !== "refresh" ? await clientRoomWord(clientBelieved) : null;
        // Arriving unseen: nothing joined, Join where it always is.
        if (carried.from === "arrived" && arrivesUnseen()) return;
        await presence.join(carried.from === "refresh" ? invited : null);
        // Opened by the client's word and the arrival's together (`opensMic`).
        const open = opensMic(carried, word);
        // A frame the browser says has no microphone isn't asked for one unpressed: it is offered, one press away,
        // and that press asks the client.
        const lent = micLentHere() !== false;
        const heard = open && lent ? await microphone() : false;
        if (heard) refresh();
        // Joining can be done before the page has finished coming up. Words said then are words nobody reads, so
        // these wait until the visitor has had a moment to see where they are.
        const early = 2500 - performance.now();
        if (early > 0) await new Promise((done) => setTimeout(done, early));
        const said = carriedLine(carriedSaid(carried, word, lent), heard);
        tell(said.line, said.more);
      } catch (err) {
        const why = `${carried.from === "arrived" ? "Couldn't join" : "Couldn't stay joined"}: ${err instanceof Error ? err.message : String(err)}`;
        // A world whose rooms are for people who are signed in: signing in starts there, as from Join.
        if (/Sign in, then join\.$/.test(why)) {
          last = why;
          signInFirst(controls, why, { then: joinSignedIn });
        } else tell(why);
      } finally {
        busy = false;
        refresh();
      }
    })();
  }

  return {
    refresh,
    following,
    messaging,
    /**
     * After the page signs the visitor in or out without a reload (a client signing in its own room, say): the room
     * they are in is left and joined again as whoever signs for them now, as the kit does by itself when a world's own
     * signer changes. Screens they were watching are let go, their microphone is turned on again if it was on, and
     * they are told who the room sees: "The room sees you as Ada now." Resolves true once joined again; false, doing
     * nothing, where they are in no room or one is being joined or left already; false too, with words saying so, where
     * joining again didn't work.
     */
    rejoinAsSignedIn: () => asWhoTheyAre(true),
    // An open room travels as the world's does (Cyberspace's, by name, included): the next place's open room. A private
    // room doesn't: its people are not the next place's.
    travelling: () => ({ joined: !!presence.session && !presence.roomPrivate, mic: !!presence.session && !presence.roomPrivate && presence.micOn, blocked: presence.newlyBlocked() }),
  };
}

/** How long after joining again whoever they had chosen is waited for, in milliseconds. */
const BACK_WITHIN_MS = 20_000;

/** What `joinAgain` needs of the room: the visitor's place in it, and leaving and joining. */
export type RoomToJoinAgain = Pick<Presence, "session" | "micOn" | "roomName" | "roomPrivate" | "leave" | "join">;

/**
 * Leave the room the visitor is in and join it again, as whoever signs for them now: the same room, open or private,
 * the screens they were watching let go first, and their microphone turned on again if it was on. Says who the room
 * sees now, or that the microphone couldn't come back, or that joining again didn't work. Who the room sees isn't said
 * where that would cover what came of the press they signed in for (`quiet`). False where they are in no
 * room, or joining again failed.
 */
export async function joinAgain(room: RoomToJoinAgain, steps: { stopWatching: () => void; microphone: () => Promise<boolean>; tell: (words: string) => void; quiet?: () => boolean }): Promise<boolean> {
  if (!room.session) return false;
  const mic = room.micOn;
  const name = room.roomName;
  const open = !!name && !room.roomPrivate;
  steps.stopWatching();
  room.leave();
  try {
    await room.join(name, open ? { open } : {});
  } catch {
    steps.tell("You left the room, and joining it again didn't work. Join it again from here.");
    return false;
  }
  const heard = mic ? await steps.microphone().catch(() => false) : true;
  const seen = room.session?.self.guest ? "The room sees a guest now." : `The room sees you as ${room.session?.self.name} now.`;
  if (!heard || !steps.quiet?.()) steps.tell(heard ? seen : `${seen} Your microphone is off now: the browser didn't allow it. Mic, beside Leave, turns it on.`);
  return true;
}

/** How a visitor came into this page still among people: from the world before (`there`), or a refresh of this one. */
export interface Carried {
  /** From the world before (`there`), a refresh of this page, or simply arriving here (`arrived`). */
  from: "there" | "refresh" | "arrived";
  /**
   * Their microphone is opened here at once: on a refresh of this page, as this page kept it; or arriving from
   * another world where their own client's word said it was on there (`clientRoomWord`).
   */
  mic: boolean;
  /** Their microphone is offered here, one press away (Mic, beside Leave), and not opened. */
  offerMic?: boolean;
}

/**
 * Whether a visitor arrives still among people (protocol/02-doors.md, "Staying joined"). Coming from another world, they
 * join the open room, and a microphone is offered, one press away, never opened. A refresh of this page keeps what
 * this page kept for the tab, their own microphone included.
 */
export function carriedOver(arrived: { joined?: boolean; mic?: boolean } | null | undefined, kept: string | null): Carried | null {
  if (arrived?.joined) return { from: "there", mic: false, ...(arrived.mic === true ? { offerMic: true } : {}) };
  // "left": they pressed Leave in this tab; a refresh doesn't put them back.
  return kept && kept !== "left" ? { from: "refresh", mic: kept === "mic" } : null;
}

/**
 * Whether their microphone is opened here with no press: on a refresh, as this page kept it; or arriving from another
 * world, where two say so. Their client's own word that it was on there (`clientRoomWord`), since a link can be
 * anyone's; and the arrival's `mic`, which is what they let travel at the door, since they may have said no there after
 * the client made its record.
 */
export function opensMic(carried: Carried, word: { mic?: boolean } | null): boolean {
  return carried.mic || (carried.from === "there" && carried.offerMic === true && word?.mic === true);
}

/**
 * What they are told of (`carriedWords`): their microphone on; or off here and one press away, where the frame wasn't
 * lent it, and where their client said it was on but the arrival doesn't say it may come. It is never left behind
 * without a word: they said so at the door, or came by a client that writes only half of it.
 */
export function carriedSaid(carried: Carried, word: { mic?: boolean } | null, lent: boolean): Carried {
  const open = opensMic(carried, word);
  if (open && lent) return { from: carried.from, mic: true };
  if (open || (carried.from === "there" && word?.mic === true)) return { from: carried.from, mic: false, offerMic: true };
  return carried;
}

/** What a visitor is told once they are among people again: where their microphone stands, and the one press. */
export function carriedWords(carried: Carried, heard: boolean): string {
  if (carried.from === "arrived") return "You are in the room: others here can see you. Your microphone is off: Mic, beside Leave, turns it on. Leave is where Join was. Arrive unseen, in Room, keeps you out until you join.";
  const there = carried.from === "there" ? ", as you were where you came from" : "";
  if (heard) return `You are still in the room${there}: others here can see and hear you. Your microphone is on. Leave is where Join was.`;
  return `You are still in the room${there}: others here can see you.${carried.mic ? " Your microphone is off here: the browser didn't allow it." : ""}${carried.offerMic ? " Your microphone is off here: Mic, beside Leave, turns it on." : ""} Leave is where Join was.`;
}

/**
 * The same words as one line and the rest (the orchestrator, 2026-12-15: "It becomes one line, "You are in the
 * room", with a "More" that opens the rest in place. Sign in must never need a scroll on a phone or at a desk"). The
 * line is where they stand; the rest, behind More, is what others see and hear and the one press for the microphone.
 * In the menu's strip the line takes one line, so a tab's rows are never pushed out of sight by it
 * (docs/backlog/room-notice-one-line.md).
 */
export function carriedLine(carried: Carried, heard: boolean): { line: string; more: string } {
  const words = carriedWords(carried, heard);
  const line = carried.from === "arrived" ? "You are in the room" : "You are still in the room";
  const rest = words.slice(line.length).replace(/^[,:]\s*/, "");
  return { line, more: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

/**
 * The controls every world's view needs: enter or leave VR, and turn around.
 * Returns whether this device can enter VR at all.
 *
 * It also hides the flat HUD while a headset session runs. The page can't be
 * seen from inside one, and the console takes over.
 */
/**
 * The one thing asked of someone who has just arrived from a headset session:
 * a large way back in, over everything, that one press answers either way.
 * A browser won't let a page start a headset session unasked, so this is the
 * least that can be asked (protocol/02-doors.md).
 */
