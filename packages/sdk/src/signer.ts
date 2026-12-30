/**
 * Signing from inside a world (protocol/10-identity.md, "Signing from a
 * world").
 *
 * A world never holds its visitor's key. It embeds a hidden signer served
 * by the visitor's own client, and asks it. This is the world's side of
 * that: the embed, the question, and the check on what comes back.
 *
 *   const signer = worldSigner();
 *   signer.unlock();                                   // from a press: opens the client's own window
 *   const note = await signer.sign({ kind: 1, content: "Hello" });   // null if locked or refused
 *
 * What a world can learn from it: whether it is unlocked, and then whose key
 * it holds. What it can never get: the key, a password, or a reason for a
 * refusal. Nothing is asked of the visitor here. The window that unlocks it
 * is the client's own page, which this page can't read.
 */
import { askClientForSignIn, clientPanelOpen, clientSignsInAt, onClientSignIn } from "./client-frame.js";
import { markSigningIn } from "./signing-in.js";
import { askWindowShown, watchWindowGone } from "./window-gone.js";
import { windowsShownInVr } from "./in-vr.js";
import { askedName, askWindowHeld, askWindowOpened } from "./ui/row-now.js";
import { checkDestination, cleanLine, isBagAdded, itemCoordinate, type BagAddRefusal, isListSubject, isOwnerListAsked, type OwnerListChange, isAchievementAsked, cleanFileBytes, cleanFileName, cleanFileType, cleanInvoice, cleanListing, cleanThingSold, cleanMessage, cleanTip, readReceipt, type Receipt, fileUrlNames, cleanMore, cleanWalletUri, PROPOSE_KINDS, provesPayment, cleanOrigin, cleanSlot, fitsInSave, isFollowAsked, isHex64, isReachAsked, isScoreAsked, isSealAsked, looksLikeWrap, isWhatWasAsked, looksLikeSave, readSignerReply, signerAddresses, signerAt, signerMessage, toLocal, verifyEvent, verifyRoomPass, WORLD_TAG, type NostrEvent, type PutAwayHow, type Message, type SealedMessage, type SignerMore, type SignerReply, type SignerRequest } from "@nswp/core";
import { BUY_TOO_OFTEN, PAYMENT_FIRST, PAYMENT_ON_ITS_WAY, QUESTION_FIRST, refusedWords, tellFailed, tellOpen, tellRefused, tellSlow } from "./refused.js";
import { createOwnFiles, type OwnFiles } from "./own-files.js";
import { forgetReceipts } from "./receipts-kept.js";
import type { PayAnswer } from "./pay-answer.js";
import type { RelayPublished } from "@nswp/core";
import { cleanBatchTitle, fileHash, FILE_BATCH, urlNamesHash, type FileBatchReason } from "@nswp/core";
import { ITEM_REFUSALS, isItemAsked, itemAskOf, type ItemFile, type ItemRefusal, type MadeDescription, type MadeFiles } from "@nswp/core";
import { BAG_ADD_REFUSALS, isLookAsked, isLookAskModel, LOOK_ASK_PARTS, LOOK_REFUSALS, lookAskValue, type LookAskModel, type LookAskParts, type LookRefusal } from "@nswp/core";
import { VR_CONFIRM, VR_TOKEN, type VrConfirm, type VrFile, type VrPart, type VrWallet } from "@nswp/core";
import { COMMENT_SESSION_REFUSALS, COMMENT_TO_SESSION, commentForSession, isCommentId, isCommentSession, readCommentBuild, type CommentBuild, type CommentSessionRefusal, type CommentSessions, type CommentStanding, type SessionKind, type SpatialComment } from "@nswp/core";
import { cleanChallenge, cleanSessionsText, isSessionsAuthAsked, isSessionsSealAsked, readSessionsMessage, type SessionsRumor } from "@nswp/core";

/** "none": the visitor has no client here that offers one. "locked": there is one, and it hasn't been unlocked for this world. */
export type SignerState = "none" | "locked" | "unlocked";

/** What `saveFiles` saved: each file in the order given, or null where it wasn't; and, where not all were, why. */
export interface FilesSaved {
  files: ({ sha256: string; url: string; size: number; already: boolean } | null)[];
  partial: boolean;
  /** The signer's reason, or "not-these-bytes" where what it named wasn't a file that was given. */
  reason: FileBatchReason | "not-these-bytes" | null;
}

/** Why nothing came of it: the signer's own reasons, `slow` (too many just now), or `unanswered`: nothing was heard, and nothing is known. */
export interface CommentSessionNo {
  refused: CommentSessionRefusal | "slow" | "unanswered";
}

/** A comment made here, straight to one of the visitor's own agent sessions (NSWP-19). The signer seals and sends it itself. */
export interface CommentSessionsLine {
  /**
   * The sessions it can go to, as last known; `onChange` tells when there is newer. `check`: have their computers look again
   * whether that agent can be started (`CommentComputer.startsNot`), only from their press on "Try again". The list comes at
   * once all the same, and changes when the look is over. Within a minute of the last one it is only the list.
   */
  sessions(o?: { check?: SessionKind }): Promise<CommentSessions | CommentSessionNo>;
  /**
   * Ask the visitor to let this world do it: once, on their sign-in address's own page, so from a press (in a headset,
   * `outOfVr`). True once they said yes, or had already. Where no page can be shown, `sessions` says whether they have
   * allowed it meanwhile, on their phone say: it is refused with `not-allowed` until then.
   *
   * `start`: that it may start a new session for a comment too, where the list says that this is still to be asked (`CommentStart.ask`).
   */
  allow(o?: { start?: boolean }): Promise<boolean>;
  /**
   * Send one, at the visitor's press, and hear where it stands. The id is the comment's and not the press's: pressed again,
   * give the same comment, and it never arrives twice. Thinned here where it is too large.
   *
   * `build`: leave to build in this world, along with it. **Only from the person's own press for that**, on this comment and
   * this session: neither the signer nor the kit can see the press. The answer then always says `build`: true where the
   * leave went along, false where only the comment did. True may still turn false (`standing`, after `onChange`). A leave
   * that is wrong, or over, is refused with `build`, and then the comment doesn't go either: make a new one at their next press.
   *
   * `after`: the session that a new one goes on from, so that it is told what was said there last. **Only from their press on a
   * button that says so**, and only where the list says that it can (`CommentStart.after`). Where it can't, it is refused with
   * `after`, and nothing goes.
   */
  send(session: string, comment: SpatialComment, build?: CommentBuild, o?: { after?: string }): Promise<CommentStanding | CommentSessionNo>;
  /** Where these stand. One left out isn't known here: never "not sent". Null where nothing could be asked. */
  standing(ids: readonly string[]): Promise<CommentStanding[] | null>;
  /** The sessions, or where a comment stands, may have changed: ask again. */
  onChange(fn: () => void): () => void;
}

/** How a question drawn here ended, after their yes. `unheard`: nothing certain came. `refused`: it didn't do it, in its `words` where it gave any. */
export interface VrAnswered {
  confirm: string;
  is: "done" | "refused" | "unheard";
  words: string;
}
/** Whether a question is about money: how it ended is then never guessed. */
export const vrMoney = (c: Pick<VrConfirm, "what">): boolean => c.what === "pay" || c.what === "buy" || c.what === "take";
const howAnswered = (c: VrConfirm, reply: SignerReply | null): VrAnswered => {
  const how = (is: VrAnswered["is"], words = ""): VrAnswered => ({ confirm: c.confirm, is, words });
  if (!reply) return how("unheard");
  if (reply.t !== "refused") return how("done");
  // It says no without a word of why: of money that is nothing certain.
  return reply.why === "unclear" || (vrMoney(c) && !reply.words && reply.why !== "declined") ? how("unheard") : how("refused", reply.words);
};

export interface WorldSigner {
  /** Sending a comment straight to a session of the visitor's; null where their signer doesn't offer it to this world, or to a guest. */
  readonly commentLine: CommentSessionsLine | null;
  readonly state: SignerState;
  /** Whose key it holds, once unlocked. */
  readonly pubkey: string | null;
  /** What the client calls them, once unlocked, or null. Their own choice of name, not a fact. */
  readonly name: string | null;
  /** Where their picture is, as their sign-in address read it from their own profile, or null. For their own card. */
  readonly picture: string | null;
  /** What they wrote about themselves there, or null. Their own words. */
  readonly about: string | null;
  /**
   * Whether the signer will still be unlocked for this world the next time its page is loaded: true, false, or
   * null where it is locked or doesn't say. False means this visit only: the visitor is asked again next time.
   */
  readonly remembered: boolean | null;
  /**
   * Whether the signer took this world's whole family at the sign-in (BitLogin's `family`): true, so one sign-in
   * carries to every world under its registrable domain; false, not taken; null where it was not asked (no domain
   * of its own, or not https) or the signer says nothing of it, which is "not offered".
   */
  readonly family: boolean | null;
  /**
   * Whether who it is unlocked as is a guest account the signer made for the family (BitLogin's `guest`), not yet
   * secured: true; false, an account; null where it is locked or says nothing of it. A guest has a key of its own,
   * the same in every world of the family, and may do less (no wallet, no messages; protocol/10-identity.md).
   */
  readonly guest: boolean | null;
  /**
   * Whether it holds only a device key, the identity's own key staying on their phone (protocol/10-identity.md,
   * "A device's own key"): true while unlocked so. Its passes come with a grant (`passWithGrant`), and it refuses
   * anything else the identity signs: the visitor is told "do this from your phone".
   */
  readonly device: boolean;
  /**
   * The VR way (BitLogin's docs/vr-way.md): the parts of BitLogin this world may draw in VR, as the visitor chose at
   * the pairing (`["wallet", "files", "buy", "post", "lists"]`), or none. Where a part is here, a careful ask of
   * that part comes back as a question to draw (`confirming`) and not as BitLogin's own page.
   */
  readonly vr: readonly VrPart[];
  /**
   * A careful question BitLogin put to be drawn in VR, in its own words and amounts, and when it was shown (ms), or
   * null. Draw exactly its words, and answer with `confirm`. It goes after a minute, unanswered.
   */
  readonly confirming: (VrConfirm & { shown: number }) | null;
  /**
   * Answer the question that is up, from the visitor's press: yes (with the one file pressed, for a pick; for an
   * Allow, the account chosen, by its number) or no. A yes sooner than 0.9 s after it was shown, or anything after a
   * minute, is not sent: false. What was asked then finishes as BitLogin's answer says.
   */
  confirm(yes: boolean, file?: string, account?: number): boolean;
  /**
   * Told once for each question they said yes to here (`confirm`), as soon as it is known how that ended, for whoever
   * drew it. Returns how to stop being told.
   */
  onAnswered?(fn: (how: VrAnswered) => void): () => void;
  /** The VR way off for this world, at once, from the visitor's press. On again only at a pairing, on their phone. */
  vrOff(): void;
  /**
   * Whether this world's Allow may be asked inside VR (the signer's state says `allowInVr`): then, in a headset,
   * `askAllow` after `want`, from the press, in place of `unlock`.
   */
  readonly allowInVr: boolean;
  /**
   * Put this world's Allow, as `want` last said it, to the visitor inside VR, from their press: "drawn" once the
   * signer's question is up (`confirming`, `what: "allow"`, answered with `confirm`), or "refused" where it said no or
   * nothing in time. Then open its own window as before (`unlock`). Nothing is sent where `allowInVr` is false.
   */
  askAllow(): Promise<"drawn" | "refused">;
  /**
   * BitLogin's words where it said no and said why, in the VR way ("Do this on BitLogin's own page.", "Add sats,
   * then ask again."), as they come; and the kit's own line where a payment is open (`paymentFirst`), in any mode.
   * Returns how to stop being told.
   */
  onRefusedWords(fn: (words: string) => void): () => void;
  /**
   * The VR way's wallet (BitLogin's docs/vr-way.md, "What the frame answers"), where the visitor chose it: what it
   * holds; an invoice to receive `sats` by, and its claim once paid (`claimed`); paying an invoice and taking a
   * token, each put to them first as a question (`confirming`). Null where the wallet isn't theirs to draw here,
   * where it said no (its words come to `onRefusedWords`), or where nothing came back in time.
   */
  walletState(): Promise<VrWallet | null>;
  walletReceive(sats: number, mint?: string): Promise<{ invoice: string; quote: string; sats: number } | null>;
  walletClaim(quote: string): Promise<VrWallet | null>;
  walletSend(invoice: string): Promise<{ preimage: string | null } | null>;
  /** `walletSend`, saying what became of it (`PayAnswer`). */
  walletSendAnswer(invoice: string): Promise<PayAnswer>;
  walletTake(token: string): Promise<VrWallet | null>;
  /**
   * The VR way's files: the visitor's files as BitLogin lists them, one opened, and one saved into this world's own
   * folder there (put to them first as a question). Null as for the wallet.
   */
  filesList(): Promise<VrFile[] | null>;
  fileOpen(file: string): Promise<{ name: string; type: string; bytes: Uint8Array } | null>;
  fileSave(file: { name: string; type?: string; bytes: Uint8Array | ArrayBuffer; private?: boolean }): Promise<{ name: string; size: number; private: boolean } | null>;
  /** The visitor's client, as a host to name in words, or null. */
  readonly host: string | null;
  /**
   * What the visitor let this world do beyond a note and a reaction (protocol/10-identity.md, "Asking for more"):
   * "follows", or nothing. Empty while it is locked, and from a signer that offers none of it.
   */
  readonly more: readonly SignerMore[];
  /**
   * What this signer can be asked for at all, as it says ("Asking for more"), or null where it doesn't say. A
   * name that is missing has no question in its window: asking would open a window that says nothing of it.
   */
  readonly offers: readonly SignerMore[] | null;
  /**
   * True when a signer was named for this visitor (in the arrival, or
   * outright) and has had time to answer, and hasn't: it couldn't be
   * loaded, or the browser kept it out. Then there is something to say.
   */
  readonly unanswered: boolean;
  /** True while it is being asked again because the visitor pressed for it (`retry`), and hasn't answered yet. */
  readonly asking: boolean;
  /**
   * True while the visitor is signing in here: from the press that opened the sign-in address's window, its panel or
   * its phone page (`unlock`, `signInFromPhone`, `createFromPhone`, `secureInWindow`), until they are signed in as an
   * account, the window it opened has been shut a few seconds, or five minutes pass (one minute where that window read
   * closed as it opened, so that nobody can tell when it goes). Meanwhile the page is not to be reloaded (fresh.ts asks
   * `signingIn()` in signing-in.ts), and this signer's frame is never loaded again by itself.
   */
  readonly signingIn: boolean;
  /**
   * Where the signer is being asked for on this page, when that is a
   * development server's copy and not the real address: something to name
   * when it didn't answer. Null on a real site.
   */
  readonly copy: string | null;
  /**
   * Open the client's window, where the visitor unlocks it for this world.
   * Call it from a press: a browser opens a window for nothing else. False
   * if there is no signer, or no window could be opened. Where this world
   * is shown inside a client that draws the sign-in address's own panel
   * over it (`panel`), that is asked for instead, and no window opens.
   */
  unlock(): boolean;
  /**
   * Sign in from the visitor's phone, for a headset (BitLogin's "Way 1"): its own page, `<sign-in address>/headset/`,
   * opened as a window of its own from the visitor's press, never the client's panel, whose address bar would be the
   * world's. It finds this signer through its opener, so no "noopener". `opened`: whether the window opened (false:
   * the browser refused, nobody can sign in here, or they are signed in already as an account). A guest can: their
   * real account takes the guest's place. `done`: once it has closed, the signer is asked how it stands, once, and
   * this says whether they are signed in now as an account, not a guest. Closed without pairing, they are as they were.
   */
  signInFromPhone(): { opened: boolean; done: Promise<boolean> };
  /**
   * Make an account from the visitor's phone, for the guest a headset is using (BitLogin's "Create an account using
   * Phone"): its page `<sign-in address>/headset/#create`, as `signInFromPhone`. The guest becomes an account with the
   * same key and everything it has. `done` says whether they are signed in now, and no longer a guest.
   */
  createFromPhone(): { opened: boolean; done: Promise<boolean> };
  /**
   * Make an account for the guest in the sign-in address's own window, `<its window>#secure` (BitLogin's "secure the
   * guest that opened it", BitLogin 170): for a browser that shows windows over a headset's world (BitBrowser), where
   * the phone isn't needed. The window finds this signer through its opener, as `unlock()`'s does, and makes the
   * guest it uses an account with the same key and everything it has. Call it from a press. False for anyone but a
   * guest, where there is no signer, or where no window could be opened. The signer says when they are an account.
   */
  secureInWindow(): boolean;
  /**
   * Whether a payment is open: a payment, a tip, a wallet send or a purchase, put to the visitor and not answered yet.
   * True brings it to the front where it is in a window, and has the kit say "Finish the payment that's open first."
   * (`onRefusedWords`). Meanwhile nothing else is put to them, and no other page of the sign-in address is opened: each
   * comes back at once as not asked. False again as soon as it is answered, its page is closed, its time has run out,
   * or they are signed out. Ask it before a press that would open the sign-in address some other way.
   */
  paymentFirst(): boolean;
  /**
   * Put a note of a careful kind to the visitor themselves: their profile
   * (0), a deletion (5) or their relay list (10002). The signer signs none
   * of these on a world's word: the sign-in address shows the visitor what
   * it is, in words, on its own page (its panel in a client that has one,
   * else its window), and signs it only at their press there. Call it from
   * a press. Resolves with the signed note, checked, or null: they said no,
   * closed it, took longer than five minutes, or the signer doesn't do this.
   */
  propose(note: { kind: number; content: string; tags?: string[][] }): Promise<NostrEvent | null>;
  /**
   * Ask the visitor for a wallet connection for this world, the same way.
   * Call it from a press. Resolves with a Nostr Wallet Connect address
   * this world may spend with, within what the wallet allows, or null.
   */
  wallet(): Promise<string | null>;
  /**
   * Ask the visitor to pay a Lightning invoice this world made, the same
   * way: their sign-in address shows them the amount and pays at their
   * press. Call it from a press. Resolves null if they didn't pay; else
   * with the payment's `preimage` where their wallet was given one, and
   * `proven`: whether that preimage really is this invoice's proof. A
   * world that hands over something of value should go by `proven`, or
   * by its own word from whoever it made the invoice with: "paid" with
   * no proof is the sign-in address's say-so and nothing more. The world
   * learns nothing else: no balance, no wallet, never a token.
   */
  pay(invoice: string): Promise<{ preimage: string | null; proven: boolean } | null>;
  /**
   * `pay`, saying what became of it (`PayAnswer`): null from `pay` may be a payment nothing was heard of in time, and a
   * world that offers to pay again should know the difference.
   */
  payAnswer(invoice: string): Promise<PayAnswer>;
  /**
   * Offer the visitor a file to keep among their own files, kept by their
   * sign-in address on servers they chose. Their sign-in address shows them
   * where it would go (a folder of this world's, unless they choose
   * another) and saves it only at their press there. `private`, the
   * default, is sealed so that only they can read it. Call it from a
   * press. Resolves null if they didn't save it; else with the name they
   * saved it under, its size, whether privately, and `url`: where it is
   * kept, only for a public file, and only if that address really names
   * these bytes. A world can't list their files or read this one back: it
   * asks for it with `pickFile`. At most 25 MB.
   */
  saveFile(file: { name: string; type?: string; bytes: Uint8Array | ArrayBuffer; private?: boolean }): Promise<{ name: string; size: number; private: boolean; url: string | null } | null>;
  /**
   * Whether `saveFiles` can be asked: the signer saves many public files at one press. False for one that doesn't
   * (a guest, a headset's own key, an older sign-in address): then save them one at a time, with `saveFile`.
   */
  readonly filesAtOnce: boolean;
  /**
   * Offer the visitor many public files to keep at one press (the Forge's publish, 2026-12-21: the owner was asked
   * once for each of up to ~160 files). Their sign-in address shows `title`, how many files and how much, where they
   * go, and "then one post" with `post`; at their press it saves every one, telling `progress` after each. With
   * `post`, the next note this world asks to sign, within 10 minutes, isn't asked about again. Call it from a press.
   * Public files only, at most `FILE_BATCH` (200 files, 200 MB, 25 MB each). Resolves null where it can't be asked
   * (`filesAtOnce` false, or a file that isn't sound), or they said no; else each file in the order given, where it
   * is kept, or null where it wasn't saved (`partial`, with why). An address is passed on only if it names exactly
   * that file's bytes. Nothing else may be asked of them while it runs: a new question ends this one.
   */
  saveFiles(batch: { title: string; files: { name: string; type?: string; bytes: Uint8Array | ArrayBuffer }[]; post?: boolean }, progress?: (done: number, total: number) => void): Promise<FilesSaved | null>;
  /**
   * This site's own folder among their files (own-files.ts; protocol/10-identity.md, "A site's own folder"): allowed once,
   * and kept from then on with no question at each save. Null where it can't be had: an older sign-in address, a guest, a
   * headset's own key. Then save as before. `onChange` tells when it comes or goes, and when their yes does.
   */
  readonly own: OwnFiles | null;
  /**
   * Say once, as the page starts, that this site keeps files in a folder of its own: its line then stands in the one Allow
   * of a sign-in, on a phone too. It asks nobody anything by itself. `name` and `saves`: what the site is
   * called in a sentence, and what it saves there ("the Forge", "worlds").
   */
  useOwnFiles(o?: { name?: string; saves?: string }): void;
  /**
   * Ask the visitor to hand this world one of their files: they browse
   * their own files on their sign-in address's page, choose one, and say
   * yes. Call it from a press. Resolves with the file (already opened, if
   * it was private), or null. What comes back is a stranger's file as far
   * as the world's code is concerned: show it, never run it.
   */
  pickFile(): Promise<{ name: string; type: string; bytes: Uint8Array; url: string | null } | null>;
  /**
   * Ask the visitor to tip someone: a person, by their key, or (with no
   * `to`) this world itself. The world says who and how much and nothing
   * else: their sign-in address finds where the money goes (the person's
   * own profile, or this world's own `/.well-known/nswp.json`), shows it,
   * and pays at their press. Call it from a press. Resolves true if it
   * was paid, false if not; never why not. Nothing is owned afterwards.
   */
  tip(o: { to?: string; sats: number }): Promise<boolean>;
  /** `tip`, saying what became of it (`PayAnswer`): false from `tip` may be a tip nothing was heard of in time. */
  tipAnswer(o: { to?: string; sats: number }): Promise<PayAnswer>;
  /**
   * Ask the visitor to buy a listing (`30078:<seller>:<name>`). Their
   * sign-in address reads the listing, shows what it is, whose, and what
   * it costs, pays, and keeps the receipt. Call it from a press. Resolves
   * null if they didn't buy; else with the receipt, checked here as well:
   * really signed by a selling service the kit knows, for this listing,
   * and theirs. `delivery` is what the purchase released, where the
   * listing releases something. Something already held costs nothing.
   * `proof` is what others are shown beside a paid thing held or worn,
   * where the service signed one: never the receipt.
   *
   * Null doesn't say nothing was paid: `buyAnswer` tells those apart, and is the one to choose words by.
   */
  buy(listing: string): Promise<(Receipt & { event: NostrEvent; delivery: string | null; proof: string | null }) | null>;
  /** `buy`, saying what became of it (`BuyAnswer`): what a visitor is told about their money comes from this. */
  buyAnswer(listing: string): Promise<BuyAnswer>;
  /**
   * Whether the visitor already holds this listing, with no question put
   * to them. Null if they don't, or if this world may not be told: a
   * world is told only of its own listings and of things bought through
   * it. A world loaded again may hear "none" for something held until
   * their sign-in address has next been shown here; `buy` then brings it
   * back and charges nothing. Checked here like any receipt. It can't say
   * whether the receipt was taken back: only the selling service can.
   * `proof` as for `buy`.
   */
  have(listing: string): Promise<(Receipt & { event: NostrEvent; proof: string | null }) | null>;
  /** `have`, telling "they don't" from "no answer came" (`HaveAnswer`): the second says nothing of what they have. */
  haveAnswer(listing: string): Promise<HaveAnswer>;
  /**
   * Whether `unlock()` shows a panel in the visitor's client rather than a
   * window: this world is in the frame of a client that has one, for this
   * signer's own address (client-frame.ts). Something to choose words by.
   */
  readonly panel: boolean;
  /**
   * The sign-in address's own page (BitLogin's `/connect/`), for the kit to open the visitor's own things at, never
   * for a world to read anything from. Null before the signer has been found, and for the test signer; missing from a
   * signer of an older shape, handed over.
   */
  readonly page?: string | null;
  /**
   * Load the signer again and ask it once more: for one that was named and said nothing. False if there is nothing
   * to ask again (none was named, or it has answered).
   */
  retry(): boolean;
  /** Lock it again for this world. The visitor's own doing, from the world's menu. */
  lock(): void;
  /** Ask for a note to be signed. Null if it is locked, or it refused, or what came back wasn't what was asked. */
  sign(note: { kind: number; content: string; tags?: string[][] }): Promise<NostrEvent | null>;
  /**
   * Ask for a room pass for this world, for the session key whose public key is given
   * (protocol/10-identity.md, "A pass from the signer"). Null if it is locked, or it refused, or it is a signer
   * that makes none, or what came back isn't a pass by the key it holds, for this site and that session.
   */
  pass(session: string): Promise<NostrEvent | null>;
  /**
   * The same, with the grant behind the pass where the signer's own device key made it (protocol/10-identity.md,
   * "A device's own key"): the two travel together, in the arrival context and in a room. Null as for `pass`, and
   * where the grant doesn't check out for this site.
   */
  passWithGrant(session: string): Promise<{ pass: NostrEvent; device?: NostrEvent } | null>;
  /**
   * The last pass asked for was refused only because this site has asked for much in a short while (`why: "slow"`):
   * a pass may come later. `seekPass` waits and asks again by itself. False, or missing, for any other no.
   */
  readonly passSlow?: boolean;
  /**
   * The last pass asked for got no answer from a signer that isn't answering just now: a pass may come later, as for
   * `passSlow`. False, or missing, for a signer that is there and makes no passes, which says nothing to the asking.
   */
  readonly passSilent?: boolean;
  /**
   * Ask for something to be kept for this world, in a slot (protocol/12-saves.md). What comes back is a signed
   * save that only the visitor can read: this page sends it to their relays. Null if it is locked, or it
   * refused, or it is a signer that keeps nothing, or what came back isn't a save by the key it holds.
   */
  save(slot: string, data: string): Promise<NostrEvent | null>;
  /** Where this world's save in a slot is kept: the `d` to ask a relay for. Null as for `save`. */
  find(slot: string): Promise<string | null>;
  /** Have a save opened. Null if it isn't this world's, or isn't theirs, or as for `save`. */
  open(event: NostrEvent): Promise<{ slot: string; data: string; at: number } | null>;
  /**
   * Say what this world would like to be let do. It approves nothing: the signer remembers it for its own window,
   * so call `unlock()` after it, from the same press, for the visitor to be shown it. False where there is no
   * signer to tell.
   */
  want(more: readonly SignerMore[]): boolean;
  /**
   * Follow or unfollow one person, for a visitor who let this world do so (protocol/14-people-and-messages.md).
   * `list` is the newest follow list of theirs that could be found, or null where they have said they follow
   * nobody yet. What comes back is their new list, signed, for this page to send to their relays. Null if it is
   * locked, or they haven't allowed it, or it refused, or what came back isn't that list with that one change.
   */
  follow(list: NostrEvent | null, change: { add: string } | { remove: string }): Promise<NostrEvent | null>;
  /**
   * Change one person on this world's own lists, for a visitor who is one of its keepers (protocol/10-identity.md,
   * "The owner's screen"). Asked on the sign-in address's own page every time: no standing permission is needed or
   * granted. `list` is the newest list of theirs for `world` and that change found, or null with `none` true where
   * it was looked for and there is none. What comes back is the new list, signed, for this page to send to relays:
   * null if it is locked, or refused, or what came back isn't exactly that list with that one change.
   */
  guests(o: { world: string; list: NostrEvent | null; change: OwnerListChange; key: string; none?: boolean }): Promise<NostrEvent | null>;
  /**
   * Have a private message written and sealed, for a visitor who let this world send them
   * (protocol/14-people-and-messages.md). What comes back is the message and its two seals: one for its reader,
   * one for the visitor to read back. This page wraps each and sends it. Null if it is locked, or they haven't
   * allowed it, or it refused, or what came back isn't that message, sealed by the key it holds.
   */
  seal(to: string, text: string): Promise<SealedMessage | null>;
  /** Have a wrapped message opened: one a relay gave this page, sent to the visitor. Null as for `seal`, or if it isn't a message for them. */
  unwrap(wrap: NostrEvent): Promise<Message | null>;
  /** Have the list of where their private messages reach them signed. Null as for `seal`. */
  reach(relays: readonly string[]): Promise<NostrEvent | null>;
  /**
   * The owner's Sessions relay (BitLogin's `docs/sessions-relay.md`, R5a; sessions.ts), for a page served from the
   * relay's own address. Its sign-in (NIP-42) for `relay`, the address this page connected to, and its challenge:
   * the signed kind 22242 to send as `["AUTH", event]`. Null if it is locked, or refused (the relay isn't the one
   * their person set, or is off, or this isn't its site), or what came back isn't exactly that.
   */
  sessionsAuth(relay: string, challenge: string): Promise<NostrEvent | null>;
  /**
   * A message to one of their sessions, written and sealed by the signer: to the session, and to the visitor for
   * their own copy. This page wraps each (kind 1059) and sends them. Null as for `sessionsAuth`, or for a session
   * the signer hasn't seen announce itself.
   */
  sessionsSeal(to: string, text: string, replyTo?: string): Promise<{ message: SessionsRumor; seals: [NostrEvent, NostrEvent] } | null>;
  /**
   * A wrap from the Sessions relay, opened: the message read at a session thread's length, with its reply, subject
   * and start. "not-sessions" for a wrap that isn't of the threads (or a reply whose session hasn't been opened yet:
   * open the announcements first, or ask again). Null as for `sessionsAuth`.
   */
  sessionsOpen(wrap: NostrEvent): Promise<Message | "not-sessions" | null>;
  /** Whether it sends the visitor's records to BitRelay as them, as its state last said. False for a guest. */
  readonly canRelayPublish: boolean;
  /**
   * Have a record signed here a moment ago sent to BitRelay as the visitor, so that it counts towards their account's
   * room. Null where it can't be asked, was refused, or said nothing in a minute. `publishWithRoom` (relay-room.ts)
   * asks this at the right time; call that instead.
   */
  relayPublish(event: NostrEvent): Promise<RelayPublished | null>;
  /**
   * About how full the visitor's room for worlds' records at BitRelay is, in percent and in steps of five, as the sign-in
   * address said with the last record it sent on. Null while it has said nothing of it for this account.
   */
  readonly relayRoom: number | null;
  /**
   * Have the visitor's score signed (protocol/15-scores.md): for this world, on one of its boards. Any world its
   * visitor has unlocked may ask; a score is public, so ask only when the visitor has said to post it. What
   * comes back is for this page to send to relays. Null if it is locked, or it refused, or it is a signer that
   * signs no scores, or what came back isn't that score, by the key it holds, marked for this site.
   */
  score(world: string, board: string, score: number, said?: { title?: string; format?: "number" | "time" }): Promise<NostrEvent | null>;
  /**
   * Have it signed that the visitor holds one of this world's achievements (protocol/16-achievements.md). Any
   * world its visitor has unlocked may ask; it is public, so ask only when the visitor has said to show it. Null
   * as for `score`.
   */
  achieve(world: string, achievement: string, title: string): Promise<NostrEvent | null>;
  /**
   * Put one thing this world offers in the visitor's bag (BitLogin's `bagAdd`, its docs/bag-add.md): an account that
   * let this world `items`, or a guest. The signer finds the newest bag, puts the item last and signs; what comes back
   * is their bag, checked here (`isBagAdded`), for this page to publish. `bag` is the bag this page found, weighed only
   * as newer than any relay's. Only an item this world's own file offers (`items_offered`) is added.
   */
  bagAdd(item: string, bag?: NostrEvent | null): Promise<BagAdded>;
  /**
   * Ask the visitor to wear a look (NSWP-05, "Changing a look"): its parts, each on its list, and a model of their
   * own already saved where they keep their files (`saveFile`, or `publishLook`, which does both). Their signer builds
   * the note, shows it in words on its own page and signs it at their press there, and publishes it to their relays.
   * Call it from a press. What comes back is checked: their key, really signed, exactly the look asked for. Or a
   * refusal, with why where the signer may say (`guest`, `parts`, `model`, `slow`); null for a plain no.
   */
  look(parts: LookAskParts, model?: LookAskModel): Promise<LookAsked>;
  /**
   * Ask the visitor to publish an item they made here (BitLogin's `item` ask): `makeItem`'s description and files.
   * Their signer saves the files where they keep theirs, builds the note naming them, shows it in words, and signs and
   * publishes it at one press. Call it from a press. What comes back is checked: their key, really signed, exactly that
   * item, each file at an address naming its hash. Or a refusal, with why where the signer may say; `unanswered`
   * where it never answered at all (a sign-in address that doesn't take items yet).
   */
  item(made: { item: MadeDescription; files: MadeFiles }): Promise<ItemAsked>;
  /** Be told when its state changes. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * Wait until it has said whether it is unlocked, or `ms` have passed. A signer that remembers this world
   * says so a moment after the page loads: this is how to not decide anything before it has.
   */
  whenAnswered(ms: number): Promise<void>;
  dispose(): void;
}

export interface WorldSignerOptions {
  /** First timeout only. In-place keeps the frame alive and leaves a full reload to the visitor. */
  retry?: "reload" | "in-place";
  /**
   * The Airlock of the client that brought the visitor (`arrival.returnAirlock()`), where it named no signer: the
   * signer is beside it. Never the world's own default Airlock: someone who opened the world's address themselves is
   * offered the world's signer (`under`), or none (protocol/10-identity.md, "Someone no client brought").
   */
  airlock?: string | null | undefined;
  /**
   * Or where the visitor's client said their signer is: usually
   * `arrival.signer()`. Its `signer/` and `connect/` pages are under that
   * address. Given, it is used in place of the Airlock's.
   */
  under?: string | null | undefined;
  /**
   * Or the signer and its window, named outright: for a site that isn't a
   * world, whose visitor arrived from no client. Both must be https
   * addresses on one origin.
   */
  at?: { signer: string; window: string };
  /** This page's query string, for tests (`signer=test` asks the client's window for a throwaway identity). */
  search?: string;
}

/** How long a world waits for an added item: the signer looks for the newest bag on several relays first. */
export const BAG_ADD_WAIT_MS = 20_000;

/** What came of asking to put one thing in the bag: their bag, signed, to publish (`had`: it was there already); or a refusal, with why where it says. */
export type BagAdded = { event: NostrEvent; had: boolean } | { refused: BagAddRefusal | null };

/** What came of asking the visitor to wear a look: the look note their signer signed (and published), or why not. */
export type LookAsked = { event: NostrEvent } | { refused: LookRefusal | null };

/** What came of asking the visitor to publish an item: the note their signer signed and published, with where its files were saved; or why not. */
export type ItemAsked = { event: NostrEvent; files: { model: ItemFile; thumb?: ItemFile; script?: ItemFile } } | { refused: ItemRefusal | null; unanswered?: true };

/**
 * What came of asking whether they hold something: "yours", with the receipt, checked here; "none", which their sign-in
 * address said, or a receipt that isn't one; "unanswered": nobody signed in, no answer in time, or a refusal.
 */
export type HaveAnswer = ({ is: "yours"; event: NostrEvent; proof: string | null } & Receipt) | { is: "none" } | { is: "unanswered" };

/**
 * What became of asking the visitor to buy. Only `declined`, and `refused` with `why: "slow"`, mean nothing was paid; only `unconfirmed` means money went.
 * - `bought`: with the receipt, checked here;
 * - `unconfirmed`: money went, and there is no receipt this world can be given yet. Never asked for as if anew;
 * - `declined`: they said no, before any payment;
 * - `refused`: the sign-in address said no in words of its own, which are what to show; or it was never asked, since
 *   another payment is open, and the words say to finish that one first. With `why: "slow"`, this site had asked too
 *   often and they were never asked: nothing was paid, for certain, and the same ask works again in a while;
 * - `unanswered`: nothing said for certain (it ran out, went wrong, or was a no that doesn't say which). With `later`,
 *   its page was closed with nothing said, and that is what is heard after all: look with `have` before asking again.
 */
export type BuyAnswer =
  | ({ readonly is: "bought" } & Receipt & { event: NostrEvent; delivery: string | null; proof: string | null })
  | { readonly is: "unconfirmed"; readonly order: string | null }
  | { readonly is: "declined" }
  | { readonly is: "refused"; readonly words: string; readonly why?: "slow" }
  | { readonly is: "unanswered"; readonly later?: Promise<BuyAnswer> };

const NONE: WorldSigner = {
  commentLine: null,
  state: "none",
  pubkey: null,
  name: null,
  picture: null,
  about: null,
  remembered: null,
  family: null,
  guest: null,
  device: false,
  vr: [],
  confirming: null,
  confirm: () => false,
  vrOff: () => {},
  allowInVr: false,
  askAllow: async () => "refused",
  onRefusedWords: () => () => {},
  walletState: async () => null,
  walletReceive: async () => null,
  walletClaim: async () => null,
  walletSend: async () => null,
  walletSendAnswer: async () => ({ is: "declined" }),
  walletTake: async () => null,
  filesList: async () => null,
  fileOpen: async () => null,
  fileSave: async () => null,
  host: null,
  more: [],
  offers: null,
  unanswered: false,
  asking: false,
  signingIn: false,
  retry: () => false,
  copy: null,
  unlock: () => false,
  signInFromPhone: () => ({ opened: false, done: Promise.resolve(false) }),
  createFromPhone: () => ({ opened: false, done: Promise.resolve(false) }),
  secureInWindow: () => false,
  paymentFirst: () => false,
  propose: () => Promise.resolve(null),
  wallet: () => Promise.resolve(null),
  pay: () => Promise.resolve(null),
  payAnswer: () => Promise.resolve({ is: "declined" }),
  saveFile: () => Promise.resolve(null),
  filesAtOnce: false,
  saveFiles: () => Promise.resolve(null),
  own: null,
  useOwnFiles() {},
  pickFile: () => Promise.resolve(null),
  tip: () => Promise.resolve(false),
  tipAnswer: () => Promise.resolve({ is: "declined" }),
  buy: () => Promise.resolve(null),
  buyAnswer: () => Promise.resolve({ is: "unanswered" }),
  have: () => Promise.resolve(null),
  haveAnswer: () => Promise.resolve({ is: "unanswered" }),
  panel: false,
  lock() {},
  sign: async () => null,
  pass: async () => null,
  passWithGrant: async () => null,
  save: async () => null,
  find: async () => null,
  open: async () => null,
  want: () => false,
  follow: async () => null,
  guests: async () => null,
  seal: async () => null,
  unwrap: async () => null,
  reach: async () => null,
  sessionsAuth: async () => null,
  sessionsSeal: async () => null,
  sessionsOpen: async () => null,
  canRelayPublish: false,
  relayRoom: null,
  relayPublish: async () => null,
  score: async () => null,
  achieve: async () => null,
  bagAdd: async () => ({ refused: null }),
  look: async () => ({ refused: null }),
  item: async () => ({ refused: null }),
  onChange: () => () => {},
  whenAnswered: async () => {},
  dispose() {},
};

/** A signer and its window named outright: both https, on one origin. Null for anything else. */
function namedAddresses(at: { signer: string; window: string }): { origin: string; signer: string; window: string } | null {
  try {
    const signer = new URL(at.signer);
    const win = new URL(at.window);
    if (signer.protocol !== "https:" || win.origin !== signer.origin) return null;
    return { origin: signer.origin, signer: signer.href, window: win.href };
  } catch {
    return null;
  }
}

/** How long the visitor has to answer a question put to them: as long as the sign-in address keeps it. */
const ASK_PERSON_MS = 5 * 60_000;
/** How long a "Not now" pressed in the menu waits for its word. The sign-in address gives its own page 0.7 s. */
const PUT_AWAY_MS = 2500;
/**
 * The sign-in address ends a question that ran out with the same plain no as a press on No, and its five minutes began a
 * moment before the kit's. So a plain no this near the end is taken as the question having run out, not as a no.
 */
const RAN_OUT_WITHIN_MS = 10_000;
/** How long a payment they said yes to in VR keeps new questions waiting, where nothing more is heard of it. */
const PAYING_MS = 100_000;
/** How long the client's panel has to say it is up, before a payment asked there is taken not to be on the screen. */
const PANEL_UP_MS = 10_000;
/** How long after the sign-in window it opened is shut signing in is still counted: the signer's answer comes then. */
const SIGN_IN_GRACE_MS = 3000;
/** How long a sign-in counts as going on whose window read closed as it opened, in milliseconds: nobody can tell when it goes. */
const SIGN_IN_UNSEEN_MS = 60_000;

/**
 * How long after its page was closed a question is still given its answer, where the page's last word is on its way.
 * With files being saved, each file told of may take longer.
 */
const CLOSED_GRACE_MS = 500;
const CLOSED_SAVING_MS = 10_000;

/**
 * The sign-in address's page, as it was shown: whether it is still up, how it is brought to the front, and being told
 * once that it was closed (what comes back stops the telling).
 */
type Page = { still(): boolean; front(): void; shut?(): void; whenGone(fn: () => void): () => void };

/** A signer for this page, from the visitor's client. With no client, or off a browser, one that is always "none". */
export function createWorldSigner(opts: WorldSignerOptions): WorldSigner {
  const real = opts.at ? namedAddresses(opts.at) : (signerAt(opts.under) ?? signerAddresses(opts.airlock));
  if (!real || typeof document === "undefined") return NONE;
  const test = new URLSearchParams(opts.search ?? location.search).get("signer") === "test";
  const watchers = new Set<() => void>();
  const pending = new Map<string, { asked?: { kind: number; content: string; tags: string[][] }; session?: string; done: (e: NostrEvent | null, device?: NostrEvent) => void; timer: ReturnType<typeof setTimeout> }>();
  /** Questions about saves, each with what its answer must be. A signer that keeps nothing says nothing: then there is none. */
  const kept = new Map<string, { answer: (reply: SignerReply | null) => void; timer: ReturnType<typeof setTimeout> }>();
  /** Questions of `kept` and `pending` whose page has been shown at their "asking": shown once, however often it is said. */
  const shownFor = new Set<string>();
  /** The page shown last for one of them, and which: it stands there while that question has no answer. */
  let shownAt: { id: string; page: Page } | null = null;
  const askAbout = <T>(request: SignerRequest, read: (reply: SignerReply) => T | null, ms = 8000): Promise<T | null> =>
    new Promise((done) => {
      const timer = setTimeout(() => {
        kept.delete(request.id);
        done(null);
      }, ms);
      kept.set(request.id, { answer: (reply) => done(reply ? read(reply) : null), timer });
      tell(request);
    });
  const haveAnswer = async (listing: string): Promise<HaveAnswer> => {
    const asked = cleanListing(listing) || cleanThingSold(listing);
    if (state !== "unlocked" || !frame || !asked) return { is: "unanswered" };
    const answer = await askAbout<HaveAnswer>({ t: "have", id: `h${++n}`, listing: asked }, (reply) => {
      if (reply.t === "none") return { is: "none" };
      if (reply.t !== "receipt") return null;
      const checked = readReceipt(reply.receipt, { listing: asked, buyer: pubkey ?? "" });
      return checked.ok ? { is: "yours", ...checked.receipt, event: reply.receipt, proof: reply.proof ?? null } : { is: "none" };
    });
    return answer ?? { is: "unanswered" };
  };
  /**
   * Questions put to the visitor themselves ("Asking the person"): answered twice. First "asking", at which the
   * sign-in address's page is shown; then, at their press there, the answer.
   */
  /**
   * `whole`: a no comes to the question with its words, whatever it says. `no`: they pressed No on the question drawn
   * here. `yes`: they pressed yes on it. `unpaid`: it ended with nothing they could have pressed yes to. `since`: when
   * they were last given their time. `money`: a payment, which a new question doesn't end (`paymentFirst`). `at`: where
   * it is answered. `up`: whether its page is still on the screen. `past`: another question was let by. `before`: the
   * questions asked before it, which end once the signer takes this one up. `closed`: a payment's page was closed with
   * nothing said, so whoever asked is told that much, and the answer is still listened for. `saving`: files are.
   * `heard`: the answer as it came.
   */
  type Put = { whole?: boolean; no?: boolean; yes?: boolean; unpaid?: boolean; since?: number; money?: boolean; past?: boolean; before?: string[]; at?: "drawn" | "page"; up?: Page; closed?: () => void; saving?: boolean; heard?: SignerReply; shown: boolean; finish: (reply: SignerReply | null) => void; timer: ReturnType<typeof setTimeout>; drawn?: () => void; progress?: (done: number, total: number) => void };
  const put = new Map<string, Put>();
  let state: SignerState = "none";
  let pubkey: string | null = null;
  let name: string | null = null;
  let picture: string | null = null;
  let about: string | null = null;
  let remembered: boolean | null = null;
  let family: boolean | null = null;
  let guest: boolean | null = null;
  let device = false;
  let passSlow = false;
  let passSilent = false;
  /** This signer has answered an asking for a pass, with one or with a no: it makes them. */
  let makesPasses = false;
  /** Whether anything was heard since a pass went unanswered for a while. */
  let heardSince = true;
  let vr: VrPart[] = [];
  let confirming: (VrConfirm & { shown: number; ask: string }) | null = null;
  let allowInVr = false;
  /** That the signer saves many public files at one press (`saveFiles`), as its state last said. */
  let filesAtOnce = false;
  /** That the signer sends their records to BitRelay as them (`relayPublish`), as its state last said. */
  let relayAsThem = false;
  /** How full their room there is (`relayRoom`), and whose. */
  let relayRoom: { who: string; share: number } | null = null;
  /** That a comment made here can go straight to a session of theirs, as its state last said. */
  let agentsHere = false;
  const lineHeard = new Set<() => void>();
  /** The press on a question, by its own id: which careful ask it answers. */
  const answering = new Map<string, string>();
  const wordsHeard = new Set<(words: string) => void>();
  const answeredHeard = new Set<(how: VrAnswered) => void>();
  const heard = (words: string | undefined): void => {
    if (!words || !vr.length) return;
    for (const fn of [...wordsHeard]) fn(words);
  };
  // This world's family, as BitLogin's word has it: `"https://*.<registrable domain>"` of its own origin. Asked for
  // once, before the first sign-in (the owner, 2026-11-25: "These logins should carry. especialy when on the same
  // domain."). None for a page with no registrable domain of its own (an address, a local name) or not on https.
  const ownFamily = (() => {
    try {
      const here = new URL(location.origin);
      if (here.protocol !== "https:") return "";
      const seen = checkDestination(here.origin);
      const domain = seen.ok ? seen.value.registrableDomain : null;
      return domain ? `https://*.${domain}` : "";
    } catch {
      return "";
    }
  })();
  let familyAsked = false;
  let more: SignerMore[] = [];
  let offers: SignerMore[] | null = null;
  // Where the signer and the window really are: the client's own addresses, or their copies on a development server.
  let origin = "";
  let windowAt = "";
  let frame: HTMLIFrameElement | null = null;
  let disposed = false;
  /** A signer someone named, as against one only looked for beside an Airlock that may have none. */
  const named = !!opts.at || !!signerAt(opts.under);
  /**
   * It has had the time a signer takes to load and answer. A signer that checks something before its first
   * answer (BitLogin's asks the visitor's relays whether this world was taken back, when it hasn't for days)
   * can take five seconds over it: ten is allowed before it is called silent.
   */
  let waited = false;
  /** The visitor pressed to have it asked again, and it hasn't answered yet. */
  let asking = false;
  /** One automatic retry, then only on a press. */
  let again = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  /**
   * Signing in, from a press (`signingIn`): until when at the latest, and the look at the window it opened. What it
   * marks in signing-in.ts is this token, not the signer, so that nothing there holds the signer.
   */
  const signInToken = {};
  let signingInNow = false;
  let signInCap: ReturnType<typeof setTimeout> | undefined;
  let signInLook: (() => void) | undefined;
  let signInGrace: ReturnType<typeof setTimeout> | undefined;
  const endSignIn = () => {
    clearTimeout(signInCap);
    signInLook?.();
    clearTimeout(signInGrace);
    markSigningIn(signInToken, false);
    if (!signingInNow) return;
    signingInNow = false;
    changed();
  };
  /**
   * The visitor pressed to sign in, and `opened` is the window it opened (null where it is a panel the client draws).
   * A window shut is given a few seconds for the signer's answer, which ends it sooner if they are signed in.
   */
  const beginSignIn = (opened: Window | null) => {
    if (disposed) return;
    endSignIn();
    signingInNow = true;
    markSigningIn(signInToken, true);
    signInCap = setTimeout(endSignIn, opened?.closed ? SIGN_IN_UNSEEN_MS : ASK_PERSON_MS);
    if (opened)
      signInLook = watchWindowGone(opened, () => void (signInGrace = setTimeout(endSignIn, SIGN_IN_GRACE_MS)));
    changed();
  };
  /** Where the frame was sent, to send it there again. */
  let signerUrl = "";
  const reload = () => {
    if (frame && signerUrl) frame.src = signerUrl;
  };
  /**
   * Give it the time, and say so when it runs out. A frame that never loaded (a moment without a network, a
   * browser that was busy) answers nothing however long it is waited for, so the first time the time runs out it
   * is normally loaded once more, quietly, before anyone is told it is silent.
   */
  const wait = () => {
    waited = false;
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (state !== "none" || disposed) return;
      // Never loaded again under someone signing in: the grant would go to a frame that is gone. Waited on instead.
      if (signingInNow) return wait();
      if (again === 0) {
        again = 1;
        if (opts.retry !== "in-place") {
          reload();
          return wait();
        }
        // Navigating a cross-origin frame can stall the render thread during
        // compositor teardown. Keep listening for late replies and expose
        // Retry now in case the original page never loaded at all.
        tell({ t: "state", id: `s${++n}` });
      }
      waited = true;
      asking = false;
      changed();
    }, 10_000);
  };
  wait();
  /** Whether the signer has answered at all. Until it has, it is asked again a few times. */
  let answered = false;
  const firstAnswer = new Set<() => void>();
  let n = 0;
  const changed = () => {
    for (const fn of watchers) fn();
  };
  const tell = (message: Parameters<typeof signerMessage>[0]) => {
    // A new ask: what is said of its answer is its own, never the last one's "not so fast".
    tellSlow(false);
    tellFailed(false);
    tellOpen("");
    post(message);
  };
  /** The same for what nobody pressed for (a save of the site's own folder, once a while): what is said now stays. */
  const post = (message: Parameters<typeof signerMessage>[0]) => frame?.contentWindow?.postMessage(signerMessage(message), origin);

  // This site's own folder (own-files.ts).
  let ownSite: { name: string; saves: string } | null = null;
  let ownWanted = false;
  const ownOffered = () => offers?.includes("own-files") === true;
  /** Before a sign-in, once: that its line stand in the Allow. Only to a signer that says it has the line. */
  const wantOwn = () => {
    if (ownSite === null || ownWanted || !ownOffered() || !(state === "locked" || guest === true)) return;
    ownWanted = true;
    post({ t: "want", id: `w${++n}`, more: ["own-files"] });
  };
  const ownFiles = createOwnFiles({
    post,
    nextId: () => `of${++n}`,
    who: () => (state === "unlocked" ? pubkey : null),
    allowed: () => state === "unlocked" && more.includes("own-files"),
    onChange: (fn) => (watchers.add(fn), () => void watchers.delete(fn)),
    show(id) {
      post({ t: "want", id, more: ["own-files"] });
      const page = showPage(true);
      if (!page) return null;
      let gone = false;
      page.whenGone(() => void (gone = true));
      // What a window says of itself isn't believed at once (window-gone.ts). A panel that never came up says nothing.
      return { still: () => !gone && (!!page.shut || page.still()) };
    },
    busy: () => (paymentFirst() ? refusedWords(PAYMENT_FIRST) : questionUp() ? QUESTION_FIRST : null),
    look: () => post({ t: "state", id: `s${++n}` }),
    site: () => ownSite ?? { name: "", saves: "" },
  });

  /** The client's panel as a page that was shown: up from its being asked for until it goes, or never came up. */
  const panelPage = (): Page => {
    const asked = Date.now();
    let was = clientPanelOpen();
    let gone = false;
    const told = new Set<() => void>();
    const off = onClientSignIn((open, failed) => {
      if (open) was = true;
      else if (was || failed) {
        gone = true;
        off();
        for (const fn of [...told]) fn();
      }
    });
    // It is over the world already: nothing to bring forward, and asking for it again would load it again.
    return { still: () => !gone && (was || Date.now() - asked < PANEL_UP_MS), front: () => {}, whenGone: (fn) => (told.add(fn), () => void told.delete(fn)) };
  };
  /** "Not now" on the row that waits: said to the signer, whose page decides. Null where it says nothing: an older one. */
  const puttingAway = new Map<string, (how: PutAwayHow | null) => void>();
  const putAway = (): Promise<PutAwayHow | null> =>
    new Promise((done) => {
      const id = `nn${++n}`;
      const end = (how: PutAwayHow | null) => {
        clearTimeout(timer);
        puttingAway.delete(id);
        done(how);
      };
      const timer = setTimeout(() => end(null), PUT_AWAY_MS);
      puttingAway.set(id, end);
      post({ t: "notNow", id });
    });
  /** Its window is up: known to whoever waits for it to close, and to the row whose press opened it (ui/row-now.ts). */
  const shownForRow = (opened: Window, money: boolean, question: boolean): Page => {
    askWindowShown(opened);
    const page: Page = { still: () => !opened.closed, front: () => opened.focus?.(), shut: () => opened.close?.(), whenGone: (fn) => watchWindowGone(opened, fn) };
    // BitBrowser doesn't bring a window forward yet: no "Show it" there that would do nothing.
    askWindowOpened({ name: askedName(new URL(windowAt).host), money, front: windowsShownInVr() ? null : page.front, still: page.still, whenGone: page.whenGone, ...(question ? { putAway } : {}) });
    return page;
  };
  /**
   * Show the sign-in address's own page, at the visitor's press: its panel, where this world is in the frame of a
   * client that has one for this address (client-frame.ts), and otherwise its window. Null if neither could be.
   */
  const showPage = (signIn = false, money = false, question = false): Page | null => {
    if (!windowAt) return null;
    if (!test && clientSignsInAt() === real.origin) {
      // Followed from before it is asked for, so that its coming up isn't missed.
      const up = panelPage();
      if (askClientForSignIn("ask")) {
        if (signIn) beginSignIn(null);
        return up;
      }
    }
    try {
      // A window of its own, never a tab the visitor would lose the world behind. It must keep its link to this
      // page: that is how it finds the signer here. So no "noopener".
      const opened = window.open(`${windowAt}${test ? "?signer=test" : ""}`, "nswp-connect", "popup,width=460,height=660");
      if (opened && signIn) beginSignIn(opened);
      if (!opened) return askWindowHeld(askedName(new URL(windowAt).host)), null;
      return shownForRow(opened, money, question);
    } catch {
      return null;
    }
  };
  /** The payment that is open now, if one is: asked, on the screen or on its way, and its answer not heard. */
  const openPayment = (): Put | null => {
    for (const [id, q] of put) {
      if (!q.money || q.past || q.no) continue;
      if (q.yes ? Date.now() - (q.since ?? 0) < PAYING_MS : q.at === "drawn" ? confirming?.ask === id : q.at === "page" ? q.up?.still() : true) return q;
    }
    return null;
  };
  let sayPaymentFirst: ReturnType<typeof setTimeout> | undefined;
  /** See `WorldSigner.paymentFirst`. */
  const paymentFirst = (): boolean => {
    const open = openPayment();
    if (!open) return false;
    try {
      open.up?.front();
    } catch {
      /* it is open all the same */
    }
    const words = open.yes ? PAYMENT_ON_ITS_WAY : PAYMENT_FIRST;
    tellOpen(words);
    // A moment after the press, so that whatever the press itself says doesn't take its place.
    clearTimeout(sayPaymentFirst);
    sayPaymentFirst = setTimeout(() => {
      for (const fn of [...wordsHeard]) fn(words);
    }, 0);
    return true;
  };
  /** A question of another kind that stands on the sign-in address's page, unanswered: brought to the front. */
  const questionUp = (): boolean => {
    const asked = shownAt && (kept.has(shownAt.id) || pending.has(shownAt.id)) ? shownAt.page : [...put.values()].find((q) => !q.money && q.at === "page" && q.up?.still())?.up;
    if (!asked?.still()) return false;
    try {
      asked.front();
    } catch {
      /* it is open all the same */
    }
    return true;
  };
  /** Whatever payment was open is waited for no longer by a new question. Its own answer is still listened for. */
  const letPast = (): void => {
    for (const q of put.values()) if (q.money) q.past = true;
  };
  /** The signer took this question up: the ones asked before it are over. One it says isn't put leaves them as they are. */
  const endBefore = (q: Put): void => {
    const before = q.before ?? [];
    delete q.before;
    for (const id of before) {
      const earlier = put.get(id);
      if (!earlier) continue;
      put.delete(id);
      clearTimeout(earlier.timer);
      earlier.finish(null);
      if (confirming?.ask === id) {
        confirming = null;
        changed();
      }
    }
  };
  /** Put a question to the visitor themselves, and read its answer. A signer that doesn't do this says nothing: then there is none. */
  const putToThem = <T>(request: SignerRequest, read: (reply: SignerReply) => T | null, o: { within?: number; drawn?: () => void; unanswered?: () => void; progress?: (done: number, total: number) => void; whole?: boolean; money?: boolean } = {}): Promise<T | null> => {
    // Not asked while a payment is open: the payment goes on untouched.
    if (paymentFirst()) return Promise.resolve(null);
    letPast();
    return new Promise((done) => {
      // One at a time, as the sign-in address keeps them: a new question ends the one before, once the signer takes it
      // up (`endBefore`). Not a payment: its answer is listened for until its own time is out.
      const before = [...put].filter(([, q]) => !q.money).map(([id]) => id);
      // Nothing at all within this: not even "asking" (once it comes, this is replaced by the person's own time).
      const timer = setTimeout(() => {
        put.delete(request.id);
        o.unanswered?.();
        done(null);
      }, o.within ?? 8000);
      put.set(request.id, { shown: false, finish: (reply) => done(reply ? read(reply) : null), timer, before, ...(o.whole ? { whole: true } : {}), ...(o.money ? { money: true } : {}), ...(o.drawn ? { drawn: o.drawn } : {}), ...(o.progress ? { progress: o.progress } : {}) });
      tell(request);
    });
  };

  /**
   * What became of a payment; or, once its page was closed with nothing said, that this isn't known, with what is heard
   * after all as `later`. Only the waiting ends: the question is listened to for as long as it would have been.
   */
  const unlessClosed = <A>(id: string, whole: Promise<A>): Promise<A | { is: "unanswered"; later: Promise<A> }> =>
    new Promise((done) => {
      void whole.then(done);
      const q = put.get(id);
      if (q) q.closed = () => done({ is: "unanswered", later: whole });
    });
  /** A question's page was closed: a payment is told of as above, and anything else is over, with nothing done. */
  const pageGone = (id: string): void => {
    const q = put.get(id);
    if (!q) return;
    if (q.money) return q.closed?.();
    put.delete(id);
    clearTimeout(q.timer);
    q.finish(null);
  };
  /** Put a payment to the visitor, and say what became of it. Shared by `pay`, `tip` and `walletSend`. */
  const putPayment = async (request: Extract<SignerRequest, { t: "pay" | "tip" | "walletSend" }>): Promise<PayAnswer> => {
    if (paymentFirst()) return { is: "refused", words: refusedWords(PAYMENT_FIRST) };
    const answered = putToThem<PayAnswer>(
      request,
      (reply) => {
        if (reply.t === "paid") {
          const preimage = reply.preimage ?? null;
          return { is: "paid", preimage, proven: !!preimage && request.t !== "tip" && provesPayment(request.invoice, preimage) };
        }
        if (reply.t !== "refused") return null;
        if (reply.why === "declined") return { is: "declined" };
        if (reply.why === "unclear") return { is: "unanswered" };
        if (reply.words) return { is: "refused", words: reply.words };
        // It doesn't say why, or a word this kit doesn't know: never a certain no, whenever it comes. After a yes pressed
        // here, after another question, or at the end of its time, nothing was heard.
        if (asked?.yes || asked?.past || (asked?.since !== undefined && Date.now() - asked.since >= ASK_PERSON_MS - RAN_OUT_WITHIN_MS)) return { is: "unanswered" };
        return { is: "refused", words: null };
      },
      { whole: true, money: true },
    );
    const asked = put.get(request.id);
    return unlessClosed(request.id, answered.then((a): PayAnswer => a ?? (asked?.unpaid || asked?.no ? { is: "declined" } : { is: "unanswered" })));
  };
  const payAnswer = async (given: string): Promise<PayAnswer> => {
    const invoice = cleanInvoice(given);
    return state === "unlocked" && frame && invoice ? putPayment({ t: "pay", id: `y${++n}`, invoice }) : { is: "declined" };
  };
  const walletSendAnswer = async (given: string): Promise<PayAnswer> => {
    const invoice = cleanInvoice(given);
    return vrAsk("wallet") && invoice ? putPayment({ t: "walletSend", id: `wp${++n}`, invoice }) : { is: "declined" };
  };
  const tipAnswer = async (o: { to?: string; sats: number }): Promise<PayAnswer> => {
    const sats = cleanTip(o.sats);
    if (state !== "unlocked" || !frame || sats === null || (o.to !== undefined && !isHex64(o.to))) return { is: "declined" };
    return putPayment({ t: "tip", id: `t${++n}`, sats, ...(o.to ? { to: o.to } : {}) });
  };

  const lineNo = (reply: SignerReply): CommentSessionNo | null => (reply.t !== "refused" ? null : { refused: reply.why === "slow" ? "slow" : (COMMENT_SESSION_REFUSALS.find((w) => w === reply.why) ?? "unanswered") });
  /** How long after its question the signer may still read a yes given before, elsewhere. */
  const YES_READ_MS = 5000;
  const UNANSWERED: CommentSessionNo = { refused: "unanswered" };
  /** How long a comment's sending is waited for; and how much longer with leave to build, since the signer first asks whether its computer is there. */
  const SENT_MS = 25_000;
  const LEAVE_TO_BUILD_MS = 5000;
  const commentLine: CommentSessionsLine = {
    // The signer gives computers a moment to answer afresh, and may have relays to reach first.
    sessions: (o) => (agentsHere && frame ? askAbout<CommentSessions | CommentSessionNo>({ t: "agents", id: `ag${++n}`, ...(o?.check ? { check: o.check } : {}) }, (reply) => (reply.t === "agents" ? { asOf: reply.asOf, computers: reply.computers } : lineNo(reply)), 15_000) : Promise.resolve(null)).then((got) => got ?? UNANSWERED),
    async allow(o) {
      if (!agentsHere || !frame) return false;
      const id = `aa${++n}`;
      const answer = putToThem({ t: "agentsAllow", id, ...(o?.start ? { start: true as const } : {}) }, (reply) => reply.t === "agents-allowed", { within: 15_000 });
      const asked = put.get(id);
      const yes = (await answer) ?? false;
      // The signer asks quickly, while a window can still open, and may read only then that they allowed it long ago.
      if (yes && asked?.up && Date.now() - (asked.since ?? 0) < YES_READ_MS) asked.up.shut?.();
      return yes;
    },
    async send(session, comment, build, o) {
      const fits = isCommentSession(session) ? await commentForSession(comment) : null;
      if (!fits) return { refused: "unreadable" };
      const leave = build === undefined ? null : readCommentBuild(build);
      if (build !== undefined && !leave) return { refused: "build" };
      if (o?.after !== undefined && !isCommentSession(o.after)) return { refused: "after" };
      if (!agentsHere || !frame) return UNANSWERED;
      const said = await askAbout<CommentStanding | CommentSessionNo>({ t: "agentsSend", id: `as${++n}`, to: session, ...fits, ...(leave ? { build: leave } : {}), ...(o?.after !== undefined ? { after: o.after } : {}) }, (reply) => (reply.t === "agents-sent" && reply.comment.id === fits.comment.id ? reply.comment : lineNo(reply)), leave ? SENT_MS + LEAVE_TO_BUILD_MS : SENT_MS);
      if (!said) return UNANSWERED;
      // Asked for, it is always said: a signer that says nothing of it sent the comment without.
      return leave && !("refused" in said) ? { ...said, build: said.build === true } : said;
    },
    async standing(ids) {
      const asked = [...new Set(ids)].filter(isCommentId).slice(0, COMMENT_TO_SESSION.asked);
      if (!agentsHere || !frame || !asked.length) return null;
      return askAbout({ t: "agentsComments", id: `ac${++n}`, ids: asked }, (reply) => (reply.t === "agents-comments" ? reply.comments.filter((c) => asked.includes(c.id)) : null), 15_000);
    },
    onChange(fn) {
      lineHeard.add(fn);
      return () => void lineHeard.delete(fn);
    },
  };

  const onMessage = (e: MessageEvent) => {
    // Only the signer itself is listened to: that frame, at that address.
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin) return;
    const reply = readSignerReply(e.data);
    if (!reply) return;
    heardSince = true;
    if (ownFiles.heard(reply)) return;
    // A signer holding only a device key says no to what only the identity's key may sign, and may say what to do.
    if (reply.t === "refused" && device) tellRefused({ device, words: reply.words ?? "" });
    // "Not so fast" is said of what the visitor did. A pass is the page's own asking, and is asked for again without a word.
    if (reply.t === "refused" && !pending.get(reply.id)?.session) tellSlow(reply.why === "slow"), tellFailed(reply.why === "failed");
    // Not put to them, since an earlier question is open there: said in the signer's words, or the kit's.
    if (reply.t === "refused" && reply.why === "open") tellOpen(reply.words || PAYMENT_FIRST);
    if (reply.t === "ready") {
      // The frame is new, and knows of no payment asked before.
      letPast();
      ownFiles.lost();
      ownWanted = false;
      asking = false;
      if (state === "none") state = "locked";
      // Before the first sign-in: that it be for this world's whole family. Asked once; an older signer says nothing.
      if (ownFamily && !familyAsked) {
        familyAsked = true;
        // And that a visitor nobody is signed in as be given the family's guest: the same guest in every world of it.
        tell({ t: "want", id: `w${++n}`, family: ownFamily, guest: true });
      }
      tell({ t: "state", id: `s${++n}` });
      return changed();
    }
    if (reply.t === "putAway") return puttingAway.get(reply.id)?.(reply.how);
    if (reply.t === "agents-changed") {
      for (const fn of [...lineHeard]) fn();
      return;
    }
    if (reply.t === "state") {
      answered = true;
      asking = false;
      if (!reply.unlocked || (reply.pubkey ?? null) !== pubkey) letPast();
      // Signed out here, or somebody else now: the receipts kept on this device go. "locked" alone says neither, as every
      // page starts so.
      if (reply.unlocked || state === "unlocked") forgetReceipts(reply.unlocked ? reply.pubkey : null);
      const asThemselves = state === "unlocked" && guest !== true;
      state = reply.unlocked ? "unlocked" : "locked";
      pubkey = reply.unlocked ? (reply.pubkey ?? null) : null;
      name = reply.unlocked ? (reply.name ?? null) : null;
      picture = reply.unlocked ? (reply.picture ?? null) : null;
      about = reply.unlocked ? (reply.about ?? null) : null;
      remembered = reply.unlocked ? (reply.remembered ?? null) : null;
      more = reply.unlocked ? cleanMore(reply.more) : [];
      if (reply.offers) offers = reply.offers;
      if (typeof reply.familyTaken === "boolean") family = reply.familyTaken;
      guest = reply.unlocked && typeof reply.guest === "boolean" ? reply.guest : null;
      device = reply.unlocked && reply.device === true;
      // Signed in as an account: whatever sign-in was going on is done.
      if (state === "unlocked" && guest !== true) endSignIn();
      vr = reply.unlocked ? [...(reply.vr ?? [])] : [];
      allowInVr = reply.allowInVr === true;
      filesAtOnce = reply.unlocked && reply.supportsFileBatch === true;
      relayAsThem = reply.unlocked && reply.guest !== true && reply.supportsRelayPublish === true;
      agentsHere = reply.unlocked && reply.agents === true;
      wantOwn();
      // Just signed in, with the folder's line in the Allow.
      if (ownWanted && !asThemselves && state === "unlocked" && guest !== true) ownFiles.lookForYes();
      // A question up stays only while the signer still lets it be drawn: its VR way, or for an Allow, allowInVr.
      if (confirming && !vr.length && !(allowInVr && confirming.what === "allow")) confirming = null;
      // The answer to a press on an Allow drawn in VR (`confirmed`): that question is done.
      const pressed = reply.id ? answering.get(reply.id) : undefined;
      if (pressed !== undefined) {
        answering.delete(reply.id!);
        const was = put.get(pressed);
        if (was) {
          put.delete(pressed);
          clearTimeout(was.timer);
          was.finish(reply);
        }
      }
      tellRefused({ device });
      for (const go of [...firstAnswer]) go();
      return changed();
    }
    // What the visitor's press on a question did: the answer to the careful ask it was put for.
    const askedFor = answering.get(reply.id);
    if (askedFor !== undefined) answering.delete(reply.id);
    const forAsk = askedFor ?? reply.id;
    const personal = put.get(forAsk);
    if (personal) {
      // "Not so fast" as the first answer: this one was never put to them, so nothing came of it, and an earlier one goes on.
      const notPut = reply.t === "refused" && reply.why === "slow" && askedFor === undefined && !personal.shown && personal.at === undefined;
      // Once it was put to them, the same word says nothing certain of a payment; and that one came to nothing never does.
      const lateSlow = reply.t === "refused" && (reply.why === "slow" || reply.why === "failed") && !!personal.money && !notPut;
      if (reply.t !== "refused" || (reply.why !== "open" && !notPut)) endBefore(personal);
      const end = (answer: SignerReply | null): void => {
        put.delete(forAsk);
        clearTimeout(personal.timer);
        if (confirming?.ask === forAsk) {
          // Drawn here, and still unpressed.
          personal.unpaid = !personal.yes;
          confirming = null;
          changed();
        }
        personal.finish(answer);
      };
      // Files being saved, after the person's press (`saveFiles`): told, and not the answer. Each file has as long as a
      // question does, from the one before.
      if (reply.t === "files-saving" && askedFor === undefined) {
        clearTimeout(personal.timer);
        personal.saving = true;
        personal.timer = setTimeout(() => end(null), personal.up?.still() === false ? CLOSED_SAVING_MS : ASK_PERSON_MS);
        try {
          personal.progress?.(reply.done, reply.total);
        } catch {
          /* the world's own: nothing of the signer's */
        }
        return;
      }
      // The VR way: a question to draw, in BitLogin's own words. It holds for a minute, and no longer.
      if (reply.t === "confirm" && askedFor === undefined) {
        const { t: _t, id: _id, ...asked } = reply;
        clearTimeout(personal.timer);
        personal.timer = setTimeout(() => {
          personal.unpaid = !personal.yes;
          end(null);
        }, VR_CONFIRM.withinMs);
        personal.at = "drawn";
        confirming = { ...asked, ask: forAsk, shown: Date.now() };
        personal.drawn?.();
        changed();
        return;
      }
      personal.heard = reply;
      // What isn't known of a payment is said by whatever asked for it.
      if (reply.t === "refused" && reply.why !== "unclear" && !lateSlow) heard(reply.words);
      // A refusal that says why (a look's) goes to the question, to be said; any other is no answer.
      if (reply.t !== "asking" || askedFor !== undefined) return end((reply.t === "refused" && (!reply.why || reply.why === "failed") && !personal.whole) || reply.t === "confirm" ? null : reply.t === "refused" && personal.no && reply.why !== "unclear" ? { ...reply, why: "declined" } : lateSlow ? { t: "refused", id: reply.id, why: "unclear" } : reply);
      if (personal.shown) return;
      personal.shown = true;
      // They have as long as the sign-in address keeps the question, and no longer.
      clearTimeout(personal.timer);
      personal.since = Date.now();
      personal.timer = setTimeout(() => end(null), ASK_PERSON_MS);
      // The page where they are asked: nothing to wait for if it can't be shown.
      const page = showPage(false, personal.money, true);
      if (page) {
        personal.at = "page";
        personal.up = page;
        const stop = page.whenGone(() => {
          if (put.get(forAsk) !== personal) return;
          if (!personal.saving) return void setTimeout(() => put.get(forAsk) === personal && pageGone(forAsk), CLOSED_GRACE_MS);
          clearTimeout(personal.timer);
          personal.timer = setTimeout(() => end(null), CLOSED_SAVING_MS);
        });
        const finish = personal.finish;
        personal.finish = (reply) => (stop(), finish(reply));
      } else {
        personal.unpaid = true;
        end(null);
      }
      return;
    }
    // A note to post, or a change of who they follow, that the sign-in address puts to the person first ("asking",
    // BitLogin's "are you sure?" for a visitor signed in with no Allow, docs/no-allow.md NA2): its page is shown, as
    // for any question put to them, and the answer comes later under the same id. Before, "asking" was taken for no
    // answer, the page never came up, and a signed-in visitor's post or follow failed (2026-12-16).
    if (reply.t === "asking") {
      const asked = kept.get(reply.id) ?? pending.get(reply.id);
      if (!asked || shownFor.has(reply.id)) return;
      shownFor.add(reply.id);
      const giveUp = () => {
        shownFor.delete(reply.id);
        const q = kept.get(reply.id);
        if (q) {
          kept.delete(reply.id);
          return q.answer(null);
        }
        const p = pending.get(reply.id);
        if (p) {
          pending.delete(reply.id);
          p.done(null);
        }
      };
      // They have as long as the sign-in address keeps the question, and no longer.
      clearTimeout(asked.timer);
      asked.timer = setTimeout(giveUp, ASK_PERSON_MS);
      // The page where they are asked: nothing to wait for if it can't be shown, or a payment is open on it.
      const page = paymentFirst() ? null : showPage(false, false, true);
      const over = () => {
        if ((kept.get(reply.id) ?? pending.get(reply.id)) !== asked) return;
        clearTimeout(asked.timer);
        giveUp();
      };
      if (!page) return over();
      shownAt = { id: reply.id, page };
      // Closed with nothing said: nothing was done, and nobody waits on.
      page.whenGone(() => void setTimeout(over, CLOSED_GRACE_MS));
      return;
    }
    shownFor.delete(reply.id);
    const question = kept.get(reply.id);
    if (question) {
      kept.delete(reply.id);
      clearTimeout(question.timer);
      if (reply.t === "refused") heard(reply.words);
      // A refusal that says why (bagAdd's) goes to the question, to be said; any other is no answer.
      return question.answer(reply.t === "refused" && (!reply.why || reply.why === "failed") ? null : reply);
    }
    const waiting = pending.get(reply.id);
    if (!waiting) return;
    pending.delete(reply.id);
    clearTimeout(waiting.timer);
    if (waiting.session) {
      makesPasses = true;
      passSlow = reply.t === "refused" && reply.why === "slow";
      passSilent = false;
    }
    // Only a signed note answers these: an answer about a save that nothing here asked for is dropped.
    if (reply.t !== "signed") return waiting.done(null);
    // What comes back is checked like anything else that arrives: a real signature, by the key it said it holds,
    // on the note that was asked for, marked for this world.
    const signed = reply.event;
    // A pass is checked as a pass from anyone is, and then for whose it is: the key this signer holds, for this
    // site, speaking for the session that was named. Its name and picture are its holder's own to say.
    // One made by the signer's device key is checked with the grant that came with it, and is then the identity's.
    if (waiting.session) {
      const grant = reply.device;
      const checked = verifyRoomPass(signed, { origin: location.origin, session: waiting.session, ...(grant ? { device: grant } : {}) });
      const theirs = checked.ok && checked.value.pubkey === pubkey;
      return waiting.done(theirs ? signed : null, theirs && grant && checked.value.device ? grant : undefined);
    }
    if (!waiting.asked) return waiting.done(null);
    const marked = Array.isArray(signed?.tags) && signed.tags.some((t) => t[0] === WORLD_TAG && t[1] === cleanOrigin(location.origin));
    waiting.done(verifyEvent(signed) && signed.pubkey === pubkey && marked && isWhatWasAsked(waiting.asked, signed) ? signed : null);
  };

  void (async () => {
    try {
      // A client's own addresses are followed to their copies on a development server. One named outright is used
      // as it is: whoever named it meant that one.
      const there = opts.at ? async (address: string) => address : toLocal;
      signerUrl = await there(real.signer);
      windowAt = await there(real.window);
      origin = new URL(signerUrl).origin;
      if (disposed) return;
      frame = document.createElement("iframe");
      frame.title = "Signer";
      frame.setAttribute("aria-hidden", "true");
      frame.tabIndex = -1;
      // It has nothing to show and is never seen. It is allowed nothing the page could lend it.
      frame.setAttribute("allow", "");
      frame.referrerPolicy = "no-referrer";
      frame.style.cssText = "position:fixed;left:-10px;top:-10px;width:1px;height:1px;border:0;visibility:hidden;pointer-events:none";
      addEventListener("message", onMessage);
      // A signer says nothing to a page whose address it doesn't know, and not every browser tells it. So it is
      // asked: once the frame has loaded, and a few times more in case its script wasn't listening yet.
      frame.addEventListener("load", () => {
        for (const after of [0, 400, 1200, 3000]) {
          setTimeout(() => {
            if (!answered && !disposed) tell({ t: "state", id: `s${++n}` });
          }, after);
        }
      });
      frame.src = signerUrl;
      document.body.append(frame);
    } catch {
      /* no signer: it stays "none" */
    }
  })();

  /** Whether a VR way ask may be put: signed in here, its frame up, and the visitor chose that part. */
  const vrAsk = (part: VrPart): boolean => state === "unlocked" && !!frame && vr.includes(part);
  const walletOf = (r: VrWallet): VrWallet => ({ balance: r.balance, mints: r.mints, ...(r.claimed !== undefined ? { claimed: r.claimed } : {}) });

  /** BitLogin's own headset page, from the visitor's press: to sign in from a phone, or to make the guest an account there. */
  const fromPhone = (mode: "" | "#create", ok: () => boolean): { opened: boolean; done: Promise<boolean> } => {
    const nothing = { opened: false, done: Promise.resolve(false) };
    if (!windowAt || paymentFirst()) return nothing;
    let win: Window | null = null;
    try {
      win = window.open(`${new URL(windowAt).origin}/headset/${mode}`, "bitlogin-headset", "popup");
    } catch {
      win = null;
    }
    if (!win) return askWindowHeld(askedName(new URL(windowAt).host)), nothing;
    const opened = win;
    beginSignIn(opened);
    const done = new Promise<boolean>((answer) => {
      const look = setInterval(() => {
        if (!opened.closed || disposed) return;
        clearInterval(look);
        // No word comes back from that page: the signer is asked how it stands now, once, and answers in a moment.
        tell({ t: "state", id: `s${++n}` });
        setTimeout(() => answer(ok()), 1500);
      }, 400);
    });
    return { opened: true, done };
  };

  const passWithGrant = (session: string): Promise<{ pass: NostrEvent; device?: NostrEvent } | null> => {
    if (state !== "unlocked" || !frame) return Promise.resolve(null);
    const id = `p${++n}`;
    return new Promise((answer) => {
      const done = (pass: NostrEvent | null, grant?: NostrEvent) => answer(pass ? { pass, ...(grant ? { device: grant } : {}) } : null);
      // A signer that makes no passes says nothing at all to this: then there is none. One that isn't answering says
      // nothing either, so after a while it is asked for its state, which every signer answers.
      let timer = setTimeout(() => {
        const waiting = pending.get(id);
        if (!waiting) return;
        heardSince = false;
        tell({ t: "state", id: `s${++n}` });
        waiting.timer = timer = setTimeout(() => {
          pending.delete(id);
          passSlow = false;
          passSilent = makesPasses || !heardSince;
          done(null);
        }, 3000);
      }, 5000);
      pending.set(id, { session, done, timer });
      tell({ t: "pass", id, session });
    });
  };

  return {
    get state() {
      return state;
    },
    get pubkey() {
      return pubkey;
    },
    get name() {
      return name;
    },
    get picture() {
      return picture;
    },
    get about() {
      return about;
    },
    get family() {
      return family;
    },
    get device() {
      return device;
    },
    get passSlow() {
      return passSlow;
    },
    get passSilent() {
      return passSilent;
    },
    get guest() {
      return guest;
    },
    get remembered() {
      return remembered;
    },
    get more() {
      return more;
    },
    get offers() {
      return offers;
    },
    get unanswered() {
      return named && waited && state === "none" && !disposed;
    },
    get asking() {
      return asking && state === "none" && !disposed;
    },
    get signingIn() {
      return signingInNow && !disposed;
    },
    retry() {
      if (!named || state !== "none" || disposed || !frame) return false;
      again++;
      asking = true;
      reload();
      wait();
      changed();
      return true;
    },
    get copy() {
      return origin && origin !== real.origin ? origin : null;
    },
    // The signer's real address, never a development server's copy of it: it is what the visitor should recognise.
    get host() {
      try {
        return new URL(real.origin).host;
      } catch {
        return null;
      }
    },
    get commentLine() {
      return agentsHere && state === "unlocked" && guest !== true ? commentLine : null;
    },
    get filesAtOnce() {
      return filesAtOnce;
    },
    get own() {
      return state !== "none" && frame && ownOffered() && guest !== true && !device ? ownFiles : null;
    },
    useOwnFiles(o = {}) {
      ownSite = { name: cleanLine(o.name, 48), saves: cleanLine(o.saves, 48) };
      wantOwn();
    },
    get panel() {
      // Only the panel of this signer's own address can find this signer: any other client's is no use here.
      return !test && clientSignsInAt() === real.origin;
    },
    get page() {
      return test || !windowAt ? null : windowAt;
    },
    unlock() {
      return state !== "none" && !paymentFirst() && !!showPage(true);
    },
    signInFromPhone() {
      // A guest can sign in to their real account from their phone too (BitLogin's own client offers it to one): only
      // someone signed in already as an account has nothing to do here.
      if (state === "none" || (state === "unlocked" && guest !== true) || !windowAt) return { opened: false, done: Promise.resolve(false) };
      return fromPhone("", () => state === "unlocked" && guest !== true);
    },
    createFromPhone() {
      // Only for a guest: it is the guest that becomes the account.
      if (state !== "unlocked" || guest !== true || !windowAt) return { opened: false, done: Promise.resolve(false) };
      return fromPhone("#create", () => state === "unlocked" && guest !== true);
    },
    secureInWindow() {
      // Only for a guest: it is the guest that becomes the account. A window of its own, as `unlock()`'s, linked to
      // this page so that it finds the signer here.
      if (state !== "unlocked" || guest !== true || !windowAt || paymentFirst()) return false;
      try {
        const opened = window.open(`${windowAt}${test ? "?signer=test" : ""}#secure`, "nswp-connect", "popup,width=460,height=660");
        if (!opened) return askWindowHeld(askedName(new URL(windowAt).host)), false;
        shownForRow(opened, false, false);
        beginSignIn(opened);
        return true;
      } catch {
        return false;
      }
    },
    paymentFirst,
    get vr() {
      return vr;
    },
    get confirming() {
      if (!confirming) return null;
      const { ask: _ask, ...shown } = confirming;
      return shown;
    },
    confirm(yes, file, account) {
      const c = confirming;
      if (!c || !frame) return false;
      const age = Date.now() - c.shown;
      if ((yes && age < VR_CONFIRM.guardMs) || age > VR_CONFIRM.withinMs) return false;
      // A pick is answered by one of the files it offered, and no other; an Allow as one of the accounts it offered.
      if (yes && c.what === "pick" && !c.files?.some((f) => f.id === file)) return false;
      const offered = c.what === "allow" && c.accounts?.some((a) => a.n === account);
      if (yes && c.what === "allow" && !offered) return false;
      confirming = null;
      changed();
      const id = `c${++n}`;
      answering.set(id, c.ask);
      // What the press does may take a moment (a payment, a purchase): as long as a question to the person may.
      const personal = put.get(c.ask);
      if (personal) {
        personal.no = !yes;
        if (yes) {
          personal.yes = true;
          const { finish } = personal;
          personal.finish = (reply) => {
            const how = howAnswered(c, personal.heard ?? null);
            for (const fn of [...answeredHeard]) fn(how);
            finish(reply);
          };
        }
        personal.since = Date.now();
        clearTimeout(personal.timer);
        personal.timer = setTimeout(() => {
          put.delete(c.ask);
          answering.delete(id);
          personal.finish(null);
        }, ASK_PERSON_MS);
      }
      tell({ t: "confirmed", id, confirm: c.confirm, yes, ...(yes && file ? { file } : {}), ...(c.what === "allow" ? { answer: yes ? ("allow" as const) : ("no" as const), ...(offered ? { account: account! } : {}) } : {}) });
      return true;
    },
    get allowInVr() {
      return allowInVr;
    },
    askAllow() {
      if (!allowInVr || !frame) return Promise.resolve("refused" as const);
      // A signer that says allowInVr answers at once: the press is still fresh enough for its window, if it says no.
      return new Promise((done) => {
        void putToThem({ t: "allow", id: `al${++n}` }, (reply) => (reply.t === "state" ? true : null), { within: 3000, drawn: () => done("drawn") }).then(() => done("refused"));
      });
    },
    vrOff() {
      if (!vr.length) return;
      // Off is the safe direction: at once here, whatever the signer says next.
      vr = [];
      confirming = null;
      changed();
      tell({ t: "vrOff", id: `o${++n}` });
    },
    onAnswered(fn) {
      answeredHeard.add(fn);
      return () => void answeredHeard.delete(fn);
    },
    onRefusedWords(fn) {
      wordsHeard.add(fn);
      return () => wordsHeard.delete(fn);
    },
    walletState() {
      if (!vrAsk("wallet")) return Promise.resolve(null);
      return askAbout({ t: "walletState", id: `ws${++n}` }, (reply) => (reply.t === "wallet-state" ? walletOf(reply) : null));
    },
    walletReceive(sats, mint) {
      if (!vrAsk("wallet") || !Number.isSafeInteger(sats) || sats < 1) return Promise.resolve(null);
      return askAbout({ t: "walletReceive", id: `wr${++n}`, sats, ...(mint ? { mint } : {}) }, (reply) => (reply.t === "invoice" ? { invoice: reply.invoice, quote: reply.quote, sats: reply.sats } : null));
    },
    walletClaim(quote) {
      if (!vrAsk("wallet") || !quote || quote.length > 200) return Promise.resolve(null);
      return askAbout({ t: "walletClaim", id: `wc${++n}`, quote }, (reply) => (reply.t === "wallet-state" ? walletOf(reply) : null));
    },
    async walletSend(invoice) {
      const answer = await walletSendAnswer(invoice);
      return answer.is === "paid" ? { preimage: answer.preimage } : null;
    },
    walletSendAnswer,
    walletTake(token) {
      const asked = token.trim();
      if (!vrAsk("wallet") || !VR_TOKEN.test(asked)) return Promise.resolve(null);
      return putToThem({ t: "walletTake", id: `wt${++n}`, token: asked }, (reply) => (reply.t === "wallet-state" ? walletOf(reply) : null));
    },
    filesList() {
      if (!vrAsk("files")) return Promise.resolve(null);
      return askAbout({ t: "filesList", id: `fl${++n}` }, (reply) => (reply.t === "files" ? reply.files : null));
    },
    fileOpen(file) {
      if (!vrAsk("files") || !/^[A-Za-z0-9_-]{1,80}$/.test(file)) return Promise.resolve(null);
      return askAbout({ t: "fileOpen", id: `fo${++n}`, file }, (reply) => (reply.t === "file" ? { name: reply.name, type: reply.type, bytes: reply.bytes } : null));
    },
    fileSave(file) {
      const name = cleanFileName(file.name);
      const bytes = cleanFileBytes(file.bytes);
      if (!vrAsk("files") || !name || !bytes) return Promise.resolve(null);
      return putToThem({ t: "fileSave", id: `fv${++n}`, name, type: cleanFileType(file.type), bytes, private: file.private !== false }, (reply) => (reply.t === "file-saved" ? { name: reply.name, size: reply.size, private: reply.private } : null));
    },
    propose(note) {
      const asked = { kind: note.kind, content: note.content, tags: note.tags ?? [] };
      if (state !== "unlocked" || !frame || !PROPOSE_KINDS.includes(asked.kind)) return Promise.resolve(null);
      // Checked as anything a signer hands back is: really signed, by the key it holds, exactly what was put to
      // them, and marked for this world.
      return putToThem({ t: "propose", id: `r${++n}`, event: asked }, (reply) => {
        if (reply.t !== "signed") return null;
        const signed = reply.event;
        const marked = Array.isArray(signed?.tags) && signed.tags.some((t) => t[0] === WORLD_TAG && t[1] === cleanOrigin(location.origin));
        return verifyEvent(signed) && signed.pubkey === pubkey && marked && isWhatWasAsked(asked, signed) ? signed : null;
      });
    },
    wallet() {
      if (state !== "unlocked" || !frame) return Promise.resolve(null);
      return putToThem({ t: "wallet", id: `v${++n}` }, (reply) => (reply.t === "wallet" ? cleanWalletUri(reply.uri) || null : null));
    },
    saveFile(file) {
      const name = cleanFileName(file.name);
      const bytes = cleanFileBytes(file.bytes);
      if (state !== "unlocked" || !frame || !name || !bytes) return Promise.resolve(null);
      return putToThem({ t: "file-save", id: `fs${++n}`, name, type: cleanFileType(file.type), bytes, private: file.private !== false }, (reply) =>
        // An address is passed on only for a public file, and only if it names exactly the bytes that were offered.
        reply.t === "file-saved" ? { name: reply.name, size: reply.size, private: reply.private, url: !reply.private && reply.url && fileUrlNames(reply.url, bytes) ? reply.url : null } : null,
      );
    },
    saveFiles(batch, progress) {
      const title = cleanBatchTitle(batch?.title);
      const asked = Array.isArray(batch?.files) ? batch.files : [];
      const files = asked.map((f) => ({ name: cleanFileName(f?.name), type: cleanFileType(f?.type), bytes: cleanFileBytes(f?.bytes) }));
      const sound = files.length > 0 && files.length <= FILE_BATCH.files && files.every((f) => f.name && f.bytes) && files.reduce((sum, f) => sum + f.bytes!.length, 0) <= FILE_BATCH.bytes;
      if (state !== "unlocked" || !frame || !filesAtOnce || !title || !sound) return Promise.resolve(null);
      const given = files as { name: string; type: string; bytes: Uint8Array }[];
      const hashes = given.map((f) => fileHash(f.bytes));
      const request = { t: "file-save-batch" as const, id: `fb${++n}`, title, files: given, ...(batch.post === true ? { post: true as const } : {}) };
      return putToThem<FilesSaved>(
        request,
        (reply) => {
          if (reply.t !== "files-saved") return null;
          // Each one named goes to the first file given with those bytes, not yet named, and only with an address that
          // names them. Anything else it names is no file of these.
          const out: FilesSaved["files"] = given.map(() => null);
          let stranger = false;
          for (const f of reply.files) {
            const at = hashes.findIndex((hash, i) => hash === f.sha256 && out[i] === null);
            if (at < 0 || !urlNamesHash(f.url, f.sha256)) stranger = true;
            else out[at] = { sha256: f.sha256, url: f.url, size: f.size, already: f.already === true };
          }
          const partial = reply.partial === true || out.some((f) => f === null);
          return { files: out, partial, reason: reply.reason ?? (partial ? (stranger || reply.partial !== true ? "not-these-bytes" : null) : null) };
        },
        progress ? { progress } : {},
      );
    },
    pickFile() {
      if (state !== "unlocked" || !frame) return Promise.resolve(null);
      return putToThem({ t: "file-pick", id: `fp${++n}` }, (reply) => (reply.t === "file" ? { name: reply.name, type: reply.type, bytes: reply.bytes, url: reply.url && fileUrlNames(reply.url, reply.bytes) ? reply.url : null } : null));
    },
    async tip(o) {
      return (await tipAnswer(o)).is === "paid";
    },
    tipAnswer,
    async buy(listing) {
      const answer = await this.buyAnswer(listing);
      if (answer.is !== "bought") return null;
      const { is: _is, ...got } = answer;
      return got;
    },
    async buyAnswer(listing) {
      const asked = cleanListing(listing) || cleanThingSold(listing);
      if (state !== "unlocked" || !frame || !asked) return { is: "unanswered" };
      if (paymentFirst()) return { is: "refused", words: refusedWords(PAYMENT_FIRST) };
      const id = `b${++n}`;
      const answer = putToThem<BuyAnswer>(
        { t: "buy", id, listing: asked },
        (reply) => {
          if (reply.t === "unconfirmed") return { is: "unconfirmed", order: reply.order ?? null };
          // Told only as the first answer: later, it comes here as "unclear".
          if (reply.t === "refused" && reply.why === "slow") return { is: "refused", words: BUY_TOO_OFTEN, why: "slow" };
          if (reply.t === "refused") return reply.why === "declined" ? { is: "declined" } : reply.why === "unclear" ? { is: "unanswered" } : reply.words ? { is: "refused", words: reply.words } : null;
          if (reply.t !== "bought") return null;
          // The word "bought" is not believed as theirs: the receipt is, if it is this listing's and this visitor's. But
          // a sign-in address that says it was paid is never answered with "nothing was charged".
          const checked = readReceipt(reply.receipt, { listing: asked, buyer: pubkey ?? "" });
          return checked.ok ? { is: "bought", ...checked.receipt, event: reply.receipt, delivery: reply.delivery ?? null, proof: reply.proof ?? null } : { is: "unconfirmed", order: null };
        },
        { whole: true, money: true },
      );
      return unlessClosed(id, answer.then((a): BuyAnswer => a ?? { is: "unanswered" }));
    },
    async have(listing) {
      const answer = await haveAnswer(listing);
      if (answer.is !== "yours") return null;
      const { is: _is, ...got } = answer;
      return got;
    },
    haveAnswer,
    async pay(invoice) {
      const answer = await payAnswer(invoice);
      return answer.is === "paid" ? { preimage: answer.preimage, proven: answer.proven } : null;
    },
    payAnswer,
    lock() {
      if (state === "unlocked") tell({ t: "lock", id: `l${++n}` });
    },
    sign(note) {
      if (state !== "unlocked" || !frame) return Promise.resolve(null);
      const asked = { kind: note.kind, content: note.content, tags: note.tags ?? [] };
      const id = `q${++n}`;
      return new Promise((done) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          done(null);
        }, 8000);
        pending.set(id, { asked, done, timer });
        tell({ t: "sign", id, event: asked });
      });
    },
    pass(session) {
      return passWithGrant(session).then((got) => got?.pass ?? null);
    },
    passWithGrant,
    save(slot, data) {
      if (state !== "unlocked" || !frame || !cleanSlot(slot) || !fitsInSave(data)) return Promise.resolve(null);
      // The world can't read what comes back, and doesn't need to: it checks that it is a save, really signed, by
      // the key this signer holds.
      return askAbout({ t: "save", id: `s${++n}`, slot, data }, (reply) => (reply.t === "signed" && verifyEvent(reply.event) && looksLikeSave(reply.event, pubkey) ? reply.event : null));
    },
    find(slot) {
      if (state !== "unlocked" || !frame || !cleanSlot(slot)) return Promise.resolve(null);
      return askAbout({ t: "find", id: `f${++n}`, slot }, (reply) => (reply.t === "found" ? reply.d : null));
    },
    open(event) {
      if (state !== "unlocked" || !frame || !verifyEvent(event) || !looksLikeSave(event, pubkey)) return Promise.resolve(null);
      return askAbout({ t: "open", id: `o${++n}`, event }, (reply) => (reply.t === "opened" ? { slot: reply.slot, data: reply.data, at: reply.at } : null));
    },
    want(asked) {
      // Only what this signer says it has a question for, where it says.
      const wanted = cleanMore([...asked]).filter((name) => (offers ? offers.includes(name) : name !== "own-files"));
      if (state === "none" || !frame || wanted.length === 0) return false;
      tell({ t: "want", id: `w${++n}`, more: wanted });
      return true;
    },
    follow(list, change) {
      const add = "add" in change ? change.add : undefined;
      const remove = "remove" in change ? change.remove : undefined;
      if (state !== "unlocked" || !frame || !more.includes("follows") || !isHex64(add ?? remove)) return Promise.resolve(null);
      // What comes back is checked as anything that arrives is: their own list, really signed, and exactly the one
      // handed over with that one change. A signer can't slip anyone else in, and nor can anything between.
      return askAbout({ t: "follow", id: `w${++n}`, list, ...(add ? { add } : { remove: remove! }) }, (reply) => (reply.t === "signed" && isFollowAsked(reply.event, { list, ...(add ? { add } : { remove: remove! }), pubkey }) ? reply.event : null));
    },
    guests(o) {
      if (state !== "unlocked" || !frame || !pubkey || !isListSubject(o.world) || !isHex64(o.key)) return Promise.resolve(null);
      if (o.list === null && o.none !== true) return Promise.resolve(null);
      const asked = { list: o.list, subject: o.world, change: o.change, key: o.key, pubkey };
      // Put to the person on the sign-in address's own page; what comes back is checked as anything that arrives
      // is: their own key, really signed, exactly that list with that one change, before it goes anywhere.
      return putToThem({ t: "guests", id: `g${++n}`, world: o.world, list: o.list, change: o.change, key: o.key, ...(o.none === true ? { none: true as const } : {}) }, (reply) => (reply.t === "signed" && isOwnerListAsked(reply.event, asked) ? reply.event : null));
    },
    seal(to, text) {
      const words = cleanMessage(text);
      if (state !== "unlocked" || !frame || !more.includes("messages") || !isHex64(to) || !words) return Promise.resolve(null);
      return askAbout({ t: "seal", id: `m${++n}`, to, text: words }, (reply) => (reply.t === "sealed" && isSealAsked(reply, { pubkey, to, text: words }) ? { message: reply.message, seals: reply.seals } : null));
    },
    unwrap(wrap) {
      if (state !== "unlocked" || !frame || !more.includes("messages") || !looksLikeWrap(wrap, pubkey ?? "")) return Promise.resolve(null);
      // The signer opened it and checked who wrote it. It is taken only if it is to or from the key it holds.
      return askAbout({ t: "unwrap", id: `m${++n}`, event: wrap }, (reply) => (reply.t === "message" && (reply.message.from === pubkey || reply.message.to.includes(pubkey ?? "")) ? reply.message : null));
    },
    reach(relays) {
      if (state !== "unlocked" || !frame || !more.includes("messages")) return Promise.resolve(null);
      return askAbout({ t: "reach", id: `m${++n}`, relays: [...relays] }, (reply) => (reply.t === "signed" && isReachAsked(reply.event, { pubkey, relays }) ? reply.event : null));
    },
    get canRelayPublish() {
      return relayAsThem;
    },
    relayPublish(event) {
      if (state !== "unlocked" || !frame || !relayAsThem || event.pubkey !== pubkey) return Promise.resolve(null);
      return askAbout({ t: "relayPublish", id: `rp${++n}`, event }, (reply) => {
        if (reply.t !== "relayPublished") return null;
        if (reply.room !== undefined) relayRoom = { who: event.pubkey, share: reply.room };
        return { ok: reply.ok, ...(reply.room === undefined ? {} : { room: reply.room }), ...(reply.said ? { said: reply.said } : {}), ...(reply.why ? { why: reply.why } : {}) };
      }, 60_000);
    },
    get relayRoom() {
      return state === "unlocked" && relayRoom?.who === pubkey ? relayRoom.share : null;
    },
    sessionsAuth(relay, challenge) {
      if (state !== "unlocked" || !frame || typeof relay !== "string" || relay.length > 300 || !cleanChallenge(challenge)) return Promise.resolve(null);
      // Signed by the key it holds, for exactly that relay and challenge, and nothing else: checked before it is sent.
      return askAbout({ t: "sessionsAuth", id: `s${++n}`, relay, challenge }, (reply) => (reply.t === "signed" && isSessionsAuthAsked(reply.event, { pubkey, relay, challenge }) ? reply.event : null));
    },
    sessionsSeal(to, text, replyTo) {
      const words = cleanSessionsText(text);
      if (state !== "unlocked" || !frame || !isHex64(to) || !words || (replyTo !== undefined && !isHex64(replyTo))) return Promise.resolve(null);
      const asked = { pubkey, to, text: words, ...(replyTo ? { replyTo } : {}) };
      return askAbout({ t: "sessionsSeal", id: `s${++n}`, to, text: words, ...(replyTo ? { replyTo } : {}) }, (reply) => (reply.t === "sessionsSealed" && isSessionsSealAsked(reply, asked) ? { message: reply.message, seals: reply.seals } : null));
    },
    sessionsOpen(wrap) {
      if (state !== "unlocked" || !frame || !looksLikeWrap(wrap, pubkey ?? "")) return Promise.resolve(null);
      // A message is taken only read as any is, and only to or from the key it holds.
      return askAbout({ t: "sessionsOpen", id: `s${++n}`, event: wrap }, (reply) => {
        if (reply.t === "refused") return reply.why === "not-sessions" ? ("not-sessions" as const) : null;
        return reply.t === "sessionsMessage" && pubkey ? readSessionsMessage(reply.message, pubkey) : null;
      });
    },
    score(world, board, score, said = {}) {
      if (state !== "unlocked" || !frame) return Promise.resolve(null);
      // What the board is called and how it counts go with the score, so it can be shown where the world isn't.
      const more = { ...(said.title ? { title: said.title } : {}), ...(said.format === "time" ? { format: "time" as const } : {}) };
      return askAbout({ t: "score", id: `c${++n}`, world, board, score, ...more }, (reply) => (reply.t === "signed" && isScoreAsked(reply.event, { pubkey, world, board, score, ...more, origin: location.origin }) ? reply.event : null));
    },
    bagAdd(item, bag) {
      const asked = itemCoordinate(item);
      if (state !== "unlocked" || !frame || !asked || !(guest === true || more.includes("items"))) return Promise.resolve({ refused: null });
      // The signer asks relays for the newest bag before it signs: longer than a plain question.
      return askAbout<BagAdded>(
        { t: "bagAdd", id: `ba${++n}`, item: asked, ...(bag ? { bag } : {}) },
        (reply) => (reply.t === "bagAdded" ? (isBagAdded(reply.event, { pubkey, item: asked }) ? { event: reply.event, had: reply.had === true } : { refused: null }) : reply.t === "refused" ? { refused: (BAG_ADD_REFUSALS as readonly unknown[]).includes(reply.why) ? (reply.why as BagAddRefusal) : null } : null),
        BAG_ADD_WAIT_MS,
      ).then((got) => got ?? { refused: null });
    },
    look(parts, model) {
      if (state !== "unlocked" || !frame || !pubkey) return Promise.resolve({ refused: null });
      if (guest === true) return Promise.resolve({ refused: "guest" });
      // Only parts on their lists, as the signer takes them: an editor that sent something wrong learns it here.
      const asked: LookAskParts = {};
      for (const part of LOOK_ASK_PARTS) {
        if (parts?.[part] === undefined) continue;
        const value = lookAskValue(part, parts[part]);
        if (!value) return Promise.resolve({ refused: "parts" });
        asked[part] = value;
      }
      if (model !== undefined && !isLookAskModel(model)) return Promise.resolve({ refused: "model" });
      // The model as the signer reads it, and nothing else of the object that was handed in.
      const m: LookAskModel | undefined = model && { url: model.url, format: model.format, sha256: model.sha256, ...(model.height !== undefined ? { height: model.height } : {}), ...(model.thumb ? { thumb: { url: model.thumb.url, sha256: model.thumb.sha256 } } : {}) };
      if (Object.keys(asked).length === 0 && !m) return Promise.resolve({ refused: "parts" });
      const who = pubkey;
      return putToThem<LookAsked>({ t: "look", id: `l${++n}`, look: asked, ...(m ? { model: m } : {}) }, (reply) =>
        reply.t === "signed"
          ? verifyEvent(reply.event) && isLookAsked(reply.event, { pubkey: who, parts: asked, ...(m ? { model: m } : {}) }) ? { event: reply.event } : { refused: null }
          : reply.t === "refused"
            ? { refused: (LOOK_REFUSALS as readonly unknown[]).includes(reply.why) ? (reply.why as LookRefusal) : null }
            : null,
      ).then((got) => got ?? { refused: null });
    },
    item(made) {
      if (state !== "unlocked" || !frame || !pubkey) return Promise.resolve({ refused: null });
      if (guest === true) return Promise.resolve({ refused: "guest" });
      if (!made?.item || !made.files?.model) return Promise.resolve({ refused: "item" });
      const who = pubkey;
      let unanswered = false;
      return putToThem<ItemAsked>(
        { t: "item", id: `i${++n}`, ...itemAskOf(made) },
        (reply) => {
          if (reply.t === "signed") {
            const files = verifyEvent(reply.event) ? isItemAsked(reply.event, { pubkey: who, item: made.item, files: made.files }) : null;
            return files ? { event: reply.event, files } : { refused: null };
          }
          return reply.t === "refused" ? { refused: (ITEM_REFUSALS as readonly unknown[]).includes(reply.why) ? (reply.why as ItemRefusal) : null } : null;
        },
        { unanswered: () => (unanswered = true) },
      ).then((got) => got ?? (unanswered ? { refused: null, unanswered: true as const } : { refused: null }));
    },
    achieve(world, achievement, title) {
      if (state !== "unlocked" || !frame) return Promise.resolve(null);
      return askAbout({ t: "achieve", id: `a${++n}`, world, achievement, title }, (reply) => (reply.t === "signed" && isAchievementAsked(reply.event, { pubkey, world, id: achievement, title, origin: location.origin }) ? reply.event : null));
    },
    onChange(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    whenAnswered(ms) {
      if (answered || disposed) return Promise.resolve();
      return new Promise((done) => {
        const go = () => {
          clearTimeout(timer);
          firstAnswer.delete(go);
          done();
        };
        const timer = setTimeout(go, ms);
        firstAnswer.add(go);
      });
    },
    dispose() {
      endSignIn();
      disposed = true;
      ownFiles.lost();
      for (const go of [...firstAnswer]) go();
      clearTimeout(waiting);
      removeEventListener("message", onMessage);
      frame?.remove();
      frame = null;
      for (const w of pending.values()) {
        clearTimeout(w.timer);
        w.done(null);
      }
      pending.clear();
      for (const k of kept.values()) {
        clearTimeout(k.timer);
        k.answer(null);
      }
      kept.clear();
      state = "none";
    },
  };
}
